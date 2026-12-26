// pnpm inspect-forms: every form's pages, with each place from layout.json drawn where the engine writes.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import fontUrl from '@formulare/engine/font.ttf?url';
import { pdfTargets } from '@formulare/engine/model';
import { LIFT, fillPdf, textSize } from '@formulare/engine/pdf';
import type { CheckSpot, Form, Layout, TextSpot } from '@formulare/engine/types';
import { catalog, loadForm } from '@formulare/forms';
import { sampleFill } from '../src/sample.ts';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** used: a question writes here. unused: in the form's `unused`. orphan: neither (the forms test fails). inline: a position given in form.ts. */
type Status = 'used' | 'unused' | 'orphan' | 'inline';
interface Place { id: string; name: string; spot: TextSpot | CheckSpot; status: Status; by: string[] }
interface Loaded { template: Uint8Array; places: Place[]; missing: string[] }

const STATUS_TEXT: Record<Status, string> = {
  used: 'used by a question',
  unused: 'left blank on purpose (in unused)',
  orphan: 'not used by any question, and not in unused',
  inline: 'position written in form.ts',
};
const NS = 'http://www.w3.org/2000/svg';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pagesEl = $('pages');
const tooltip = $('tooltip');

const store = {
  get: (key: string, fallback: string) => { try { return localStorage.getItem(`inspector:${key}`) ?? fallback; } catch { return fallback; } },
  set: (key: string, value: string) => { try { localStorage.setItem(`inspector:${key}`, value); } catch { /* private window */ } },
};
const settings = {
  /** Points to CSS pixels; 0 fits each page to the width. */
  zoom: Number(store.get('zoom', '0')),
  boxes: store.get('boxes', '1') === '1',
  names: store.get('names', '1') === '1',
  sample: store.get('sample', '0') === '1',
};

let current: Loaded | undefined;
let selected: string | undefined;
let renderToken = 0;
let renderedWidth = 0;
let painting: pdfjs.RenderTask[] = [];
const loaded = new Map<string, Promise<Loaded>>();
const fontBytes = fetch(fontUrl).then((r) => r.arrayBuffer());

// ---- Data ----

function collectPlaces(form: Form, layout: Layout): { places: Place[]; missing: string[] } {
  const by = new Map<string, string[]>();
  const inline: Place[] = [];
  for (const { target, field, option } of pdfTargets(form)) {
    const who = option ? `${field.key} = ${option.value}: ${option.label}` : `${field.key}: ${field.label}`;
    if (typeof target === 'string') by.set(target, [...(by.get(target) ?? []), who]);
    else inline.push({ id: `inline:${inline.length}`, name: who, spot: target, status: 'inline', by: [who] });
  }
  const unused = new Set(form.unused ?? []);
  const places = Object.entries(layout).map(([name, spot]): Place => ({
    id: name, name, spot, by: by.get(name) ?? [],
    status: by.has(name) ? 'used' : unused.has(name) ? 'unused' : 'orphan',
  }));
  const missing = [...by.keys(), ...unused].filter((name) => !(name in layout));
  return { places: [...places, ...inline], missing };
}

function load(id: string): Promise<Loaded> {
  if (!loaded.has(id)) {
    loaded.set(id, loadForm(id).then(async ({ form, layout, templateUrl }) => {
      const template = new Uint8Array(await (await fetch(templateUrl)).arrayBuffer());
      return { template, ...collectPlaces(form, layout) };
    }));
  }
  return loaded.get(id)!;
}

async function pdfBytes(item: Loaded): Promise<Uint8Array> {
  if (!settings.sample) return item.template.slice();
  const layout: Layout = Object.fromEntries(item.places.map((p) => [p.id, p.spot]));
  const { form, data } = sampleFill(layout);
  return fillPdf({ form, data, title: 'sample', layout, template: item.template, fontBytes: await fontBytes });
}

// ---- Drawing ----

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/** The place as a rectangle in page points, origin bottom-left. */
function bounds(spot: TextSpot | CheckSpot) {
  if ('check' in spot) {
    const [cx, cy, r] = spot.check;
    return { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r };
  }
  return { x: spot.x, y: spot.y, w: spot.w, h: LIFT + 0.8 * textSize(spot) };
}

function drawPlace(place: Place, top: number, left: number): SVGGElement {
  const { spot } = place;
  const b = bounds(spot);
  const X = (x: number) => x - left;
  const Y = (y: number) => top - y;
  const g = svg('g', { class: `place ${place.status}`, 'data-id': place.id });
  g.append(svg('rect', { class: 'box', x: X(b.x), y: Y(b.y + b.h), width: b.w, height: b.h }));
  if ('check' in spot) {
    g.append(svg('line', { x1: X(b.x), y1: Y(b.y), x2: X(b.x + b.w), y2: Y(b.y + b.h) }));
    g.append(svg('line', { x1: X(b.x), y1: Y(b.y + b.h), x2: X(b.x + b.w), y2: Y(b.y) }));
  } else if (spot.cells && spot.cells > 1) {
    const pitch = spot.w / spot.cells;
    for (let i = 1; i < spot.cells; i++) g.append(svg('line', { x1: X(b.x + i * pitch), y1: Y(b.y), x2: X(b.x + i * pitch), y2: Y(b.y + b.h) }));
  }
  const label = svg('text', { x: X(b.x), y: Y(b.y + b.h) - 1 });
  label.textContent = place.status === 'inline' ? place.name.split(':')[0] : place.name;
  g.append(label);
  return g;
}

async function render() {
  const token = ++renderToken;
  for (const paint of painting) paint.cancel();
  painting = [];
  const item = current;
  if (!item) return;
  const data = await pdfBytes(item);
  if (token !== renderToken) return;
  const task = pdfjs.getDocument({ data, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (token !== renderToken) return;
    const scroll = pagesEl.scrollTop / Math.max(1, pagesEl.scrollHeight);
    const frag = document.createDocumentFragment();
    const jobs: Promise<unknown>[] = [];
    const ratio = window.devicePixelRatio || 1;

    for (let n = 0; n < doc.numPages; n++) {
      const page = await doc.getPage(n + 1);
      if (token !== renderToken) return;
      // Rotation ignored, as in the engine: layout.json is in unrotated coordinates.
      const [left, bottom, right, top] = page.view;
      const width = right - left;
      const height = top - bottom;
      renderedWidth = pagesEl.clientWidth;
      const scale = settings.zoom || Math.max(0.5, (renderedWidth - 32) / width);
      const viewport = page.getViewport({ scale, rotation: 0 });

      const box = document.createElement('div');
      box.className = 'page';
      box.style.width = `${viewport.width}px`;
      box.style.height = `${viewport.height}px`;
      const number = document.createElement('span');
      number.className = 'number';
      number.textContent = `page ${n} (layout.json counts from 0)`;

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      const paint = page.render({ canvas, viewport: page.getViewport({ scale: scale * ratio, rotation: 0 }), annotationMode: pdfjs.AnnotationMode.DISABLE });
      painting.push(paint);
      jobs.push(paint.promise.catch(() => {})); // rejects when cancelled

      const overlay = svg('svg', { viewBox: `0 0 ${width} ${height}` });
      for (const place of item.places.filter((p) => p.spot.page === n)) overlay.append(drawPlace(place, top, left));
      const at = (e: MouseEvent) => {
        const r = overlay.getBoundingClientRect();
        const round = (v: number) => Math.round(v * 10) / 10;
        return { x: round(left + ((e.clientX - r.left) / r.width) * width), y: round(top - ((e.clientY - r.top) / r.height) * height) };
      };
      overlay.addEventListener('mousemove', (e) => {
        const { x, y } = at(e);
        $('cursor').textContent = `page ${n}  x ${x}  y ${y}`;
      });
      overlay.addEventListener('click', (e) => {
        if ((e.target as Element).closest('.place')) return;
        const { x, y } = at(e);
        const text = `"page":${n},"x":${x},"y":${y}`;
        navigator.clipboard?.writeText(text).then(() => toast(`Copied ${text}`), () => toast(text));
      });
      overlay.addEventListener('mouseleave', () => { $('cursor').textContent = ''; });

      box.append(number, canvas, overlay);
      frag.append(box);
    }
    pagesEl.replaceChildren(frag);
    pagesEl.scrollTop = scroll * pagesEl.scrollHeight;
    restoreScroll();
    markSelected();
    await Promise.all(jobs);
  } finally {
    // Each document has its own worker, which lives until this.
    void task.destroy();
  }
}

let toastTimer = 0;
function toast(text: string) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, 1600);
}

// ---- Selection, tooltip, lists ----

const placeById = (id: string | undefined) => current?.places.find((p) => p.id === id);

function describe(place: Place): string {
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  const who = place.by.length ? `<ul>${place.by.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
  const twice = place.status === 'used' && place.by.length > 1 ? '<div class="twice">used by more than one question</div>' : '';
  return `<strong>${esc(place.name)}</strong><div class="status">${STATUS_TEXT[place.status]}</div>${twice}${who}<pre>${esc(JSON.stringify(place.spot))}</pre>`;
}

function select(id: string | undefined, scroll = false) {
  selected = id;
  const place = placeById(id);
  const details = $('details');
  details.hidden = !place;
  if (place) details.innerHTML = describe(place);
  markSelected();
  if (place && scroll) {
    const el = pagesEl.querySelector<SVGGElement>(`.place[data-id="${CSS.escape(place.id)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    el.classList.remove('flash');
    void el.getBoundingClientRect();
    el.classList.add('flash');
  }
}

function markSelected() {
  for (const el of pagesEl.querySelectorAll('.place')) el.classList.toggle('selected', (el as SVGElement).dataset.id === selected);
  for (const el of $('place-list').querySelectorAll<HTMLElement>('li[data-id]')) {
    const on = el.dataset.id === selected;
    el.setAttribute('aria-selected', String(on));
    if (on) el.scrollIntoView({ block: 'nearest' });
  }
}

function fillPlaceList() {
  const list = $('place-list');
  const filter = $<HTMLInputElement>('place-filter').value.trim().toLowerCase();
  const places = (current?.places ?? [])
    .filter((p) => !filter || p.name.toLowerCase().includes(filter) || p.by.some((b) => b.toLowerCase().includes(filter)))
    .sort((a, b) => a.spot.page - b.spot.page || bounds(b.spot).y - bounds(a.spot).y || bounds(a.spot).x - bounds(b.spot).x);
  const items: HTMLElement[] = [];
  let page = -1;
  for (const p of places) {
    if (p.spot.page !== page) {
      page = p.spot.page;
      const heading = document.createElement('li');
      heading.className = 'page-heading';
      heading.textContent = `Page ${page}`;
      items.push(heading);
    }
    const li = document.createElement('li');
    li.dataset.id = p.id;
    li.innerHTML = `<i class="dot ${p.status}"></i>`;
    li.append(p.name);
    li.title = STATUS_TEXT[p.status];
    items.push(li);
  }
  list.replaceChildren(...items);
  markSelected();
}

function fillCounts() {
  for (const status of ['used', 'unused', 'orphan', 'inline'] as Status[]) {
    $(`count-${status}`).textContent = String(current?.places.filter((p) => p.status === status).length ?? 0);
  }
  const problems = $('problems');
  const missing = current?.missing ?? [];
  problems.hidden = !missing.length;
  problems.textContent = missing.length ? `Named in form.ts but missing from layout.json: ${missing.join(', ')}` : '';
}

// ---- Forms ----

function fillFormList() {
  const filter = $<HTMLInputElement>('form-filter').value.trim().toLowerCase();
  const id = location.hash.slice(1);
  const links = [...catalog].sort((a, b) => a.id.localeCompare(b.id))
    .filter((e) => !filter || e.id.includes(filter) || e.title.toLowerCase().includes(filter))
    .map((e) => {
      const a = document.createElement('a');
      a.href = `#${e.id}`;
      a.textContent = e.id;
      const small = document.createElement('small');
      small.textContent = e.title;
      a.append(small);
      if (e.id === id) a.setAttribute('aria-current', 'page');
      return a;
    });
  $('form-list').replaceChildren(...links);
}

function message(text: string) {
  const p = document.createElement('p');
  p.className = 'message';
  p.textContent = text;
  pagesEl.replaceChildren(p);
}

async function openForm() {
  const id = location.hash.slice(1);
  fillFormList();
  const entry = catalog.find((e) => e.id === id);
  select(undefined);
  if (!entry) {
    current = undefined;
    $('title').textContent = 'Pick a form';
    message('Pick a form on the left.');
    fillCounts();
    fillPlaceList();
    return;
  }
  $('title').textContent = entry.title;
  document.title = `${id} · Form inspector`;
  message('Loading…');
  try {
    current = await load(id);
  } catch (error) {
    current = undefined;
    message(`Could not load ${id}: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  fillCounts();
  fillPlaceList();
  await render();
}

// Editing layout.json or form.ts reloads the page (Vite): come back to the same spot.
const SCROLL_KEY = 'inspector:scroll';
addEventListener('beforeunload', () => {
  try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ hash: location.hash, top: pagesEl.scrollTop, left: pagesEl.scrollLeft })); } catch { /* ignore */ }
});
function restoreScroll() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? 'null');
    sessionStorage.removeItem(SCROLL_KEY);
    if (saved?.hash === location.hash) pagesEl.scrollTo(saved.left, saved.top);
  } catch { /* ignore */ }
}

// ---- Events ----

pagesEl.addEventListener('mouseover', (e) => {
  const place = placeById((e.target as Element).closest<SVGGElement>('.place')?.dataset.id);
  tooltip.hidden = !place;
  if (place) tooltip.innerHTML = describe(place);
});
pagesEl.addEventListener('mousemove', (e) => {
  if (tooltip.hidden) return;
  const x = Math.min(e.clientX + 14, innerWidth - tooltip.offsetWidth - 8);
  const y = e.clientY + 16 + tooltip.offsetHeight > innerHeight ? e.clientY - tooltip.offsetHeight - 10 : e.clientY + 16;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
});
pagesEl.addEventListener('mouseleave', () => { tooltip.hidden = true; });
pagesEl.addEventListener('click', (e) => select((e.target as Element).closest<SVGGElement>('.place')?.dataset.id));
$('place-list').addEventListener('click', (e) => {
  const id = (e.target as Element).closest<HTMLElement>('li[data-id]')?.dataset.id;
  if (id) select(id, true);
});
$('place-filter').addEventListener('input', fillPlaceList);
$('form-filter').addEventListener('input', fillFormList);
addEventListener('hashchange', openForm);
addEventListener('keydown', (e) => { if (e.key === 'Escape') select(undefined); });

const zoom = $<HTMLSelectElement>('zoom');
zoom.value = String(settings.zoom);
if (!zoom.value) zoom.value = '0';
zoom.addEventListener('change', () => { settings.zoom = Number(zoom.value); store.set('zoom', zoom.value); render(); });

for (const key of ['boxes', 'names', 'sample'] as const) {
  const box = $<HTMLInputElement>(`show-${key}`);
  const apply = () => pagesEl.classList.toggle(`no-${key}`, !box.checked);
  box.checked = settings[key];
  apply();
  box.addEventListener('change', () => {
    settings[key] = box.checked;
    store.set(key, box.checked ? '1' : '0');
    apply();
    if (key === 'sample') render();
  });
}

let resizeTimer = 0;
addEventListener('resize', () => {
  if (settings.zoom) return;
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => { if (pagesEl.clientWidth !== renderedWidth) render(); }, 200);
});

openForm();
