import './style.css';
import { errorFor, isVisible, stepErrors } from './core/model';
import type { Data, Field, Layout, Option, Step } from './core/types';
import form from './forms/indemnizatie-crestere-copil/form';
import layoutJson from './forms/indemnizatie-crestere-copil/layout.json';
import templateUrl from './forms/indemnizatie-crestere-copil/template.pdf?url';
import fontUrl from './fonts/FormulareSans-Bold.ttf?url';

type Child = Node | string | false | null | undefined;

/** Small DOM helper. Text always goes in as text nodes, never as HTML. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => Boolean(c)));
  return el;
}

// ---- State: only in this tab (sessionStorage), gone when the tab closes.

const STORE = `formular:${form.id}`;
const load = (): { data: Data; step: number; seen: number[] } => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? '');
    if (saved?.data && form.steps[saved.step]) return saved;
  } catch { /* nothing saved, or storage is blocked */ }
  return { data: form.defaults(), step: 0, seen: [] };
};
let { data, step: current, seen } = load();
const visited = new Set<number>(seen);
const save = () => {
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ data, step: current, seen: [...visited] }));
  } catch { /* the form still works, it just won't survive a refresh */ }
};

// ---- Fields

/** Re-evaluates visibility and shown errors for the step on screen. */
let refreshers: (() => void)[] = [];
const refresh = () => refreshers.forEach((f) => f());
const touched = new Set<string>();

function setValue(field: Field, value: unknown) {
  data[field.key] = value;
  save();
  refresh();
}

function optionInputs(field: Field, name: string, describedBy: string) {
  const multi = field.type === 'multi';
  const short = field.options!.every((o) => o.label.length < 14 && !o.hint);
  return h('div', { class: short && !multi ? 'options inline' : 'options' }, ...field.options!.map((o) => {
    const input = h('input', { type: multi ? 'checkbox' : 'radio', name, value: o.value, 'aria-describedby': describedBy });
    input.checked = multi ? (data[field.key] ?? []).includes(o.value) : data[field.key] === o.value;
    input.addEventListener('change', () => {
      if (!multi) return setValue(field, o.value);
      const rest = (data[field.key] ?? []).filter((v: string) => v !== o.value);
      setValue(field, input.checked ? [...rest, o.value] : rest);
    });
    return h('label', { class: 'option' }, input, h('span', {}, o.label, o.hint && h('small', {}, o.hint)));
  }));
}

function control(field: Field, id: string, describedBy: string) {
  const touch = () => { touched.add(field.key); refresh(); };
  if (field.type === 'select') {
    const toOption = (o: Option) => h('option', { value: o.value }, o.label);
    const select = h('select', { id, 'aria-describedby': describedBy }, h('option', { value: '' }, 'Alegeți…'),
      ...field.groups!.map(([label, options]) => h('optgroup', { label }, ...options.map(toOption))));
    select.value = data[field.key] ?? '';
    select.addEventListener('change', () => setValue(field, select.value));
    select.addEventListener('blur', touch);
    return [select];
  }
  const input = h('input', {
    id,
    type: field.type === 'date' ? 'date' : field.check === 'email' ? 'email' : field.tel ? 'tel' : 'text',
    inputmode: field.numeric && 'numeric',
    // Only the applicant's own details should be offered by browser autofill.
    autocomplete: (/^a/.test(field.key) && field.auto) || 'off',
    list: field.suggest && `${id}-list`,
    min: field.type === 'date' && '1900-01-01',
    max: field.type === 'date' && '2099-12-31',
    'aria-describedby': describedBy,
  });
  input.value = data[field.key] ?? '';
  input.addEventListener('input', () => setValue(field, input.value));
  input.addEventListener('blur', touch);
  return [input, field.suggest && h('datalist', { id: `${id}-list` }, ...field.suggest.map((s) => h('option', { value: s })))];
}

function renderField(field: Field): HTMLElement {
  const id = `f-${field.key}`;
  const show = (el: HTMLElement) => {
    refreshers.push(() => { el.hidden = !isVisible(field, data); });
    return el;
  };
  if (field.type === 'heading') return show(h('h3', { class: 'w6' }, field.label));
  if (field.type === 'note') return show(h('p', { class: 'note w6' }, field.label));

  const errorEl = h('p', { class: 'error', id: `${id}-e` });
  const hint = field.hint && h('p', { class: 'hint' }, field.hint);
  let el: HTMLElement;
  if (field.type === 'check') {
    const input = h('input', { type: 'checkbox', id });
    input.checked = Boolean(data[field.key]);
    input.addEventListener('change', () => setValue(field, input.checked));
    el = h('div', { class: 'field w6' }, h('label', { class: 'option single' }, input, h('span', {}, field.label, field.hint && h('small', {}, field.hint))));
  } else {
    const optional = !field.req && !field.options && h('span', { class: 'optional' }, ' (opțional)');
    const cls = `field w${field.w ?? 6}`;
    el = field.options
      ? h('fieldset', { class: cls, id }, h('legend', {}, field.label), hint, optionInputs(field, id, `${id}-e`), errorEl)
      : h('div', { class: cls }, h('label', { for: id }, field.label, optional), ...control(field, id, `${id}-e`), hint, errorEl);
  }
  refreshers.push(() => {
    const error = touched.has(field.key) ? errorFor(field, data) : '';
    errorEl.textContent = error;
    el.classList.toggle('invalid', Boolean(error));
    el.querySelectorAll('input, select').forEach((i) => i.setAttribute('aria-invalid', String(Boolean(error))));
  });
  return show(el);
}

// ---- Steps

function go(step: number, focusKey?: string) {
  visited.add(current);
  current = step;
  save();
  render();
  const target = focusKey && document.getElementById(`f-${focusKey}`);
  if (target) {
    target.scrollIntoView({ block: 'center' });
    (target.matches('input, select') ? target : target.querySelector('input'))?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }
}

const touchStep = (step: Step) => step.sections.forEach((s) => s.fields.forEach((f) => touched.add(f.key)));

function next(step: Step, banner: HTMLElement) {
  touchStep(step);
  refresh();
  const errors = stepErrors(step, data);
  if (!errors.length) return go(current + 1);
  banner.replaceChildren(
    h('span', {}, errors.length === 1 ? 'Un câmp trebuie verificat.' : `${errors.length} câmpuri trebuie verificate.`),
    h('button', { type: 'button', class: 'link', onclick: () => go(current, errors[0].field.key) }, 'Arată primul'),
    h('button', { type: 'button', class: 'link', onclick: () => go(current + 1) }, 'Continuă oricum'),
  );
  banner.hidden = false;
}

function progress() {
  return h('nav', { class: 'steps', 'aria-label': 'Pașii formularului' }, h('ol', {}, ...form.steps.map((s, i) => {
    const seenIt = visited.has(i) && i !== current && !s.final;
    const count = seenIt ? stepErrors(s, data).length : 0;
    const state = i === current ? 'current' : seenIt ? (count ? 'todo' : 'done') : '';
    return h('li', { class: state }, h('button', { type: 'button', 'aria-current': i === current && 'step', onclick: () => go(i) },
      h('span', { class: 'dot', 'aria-hidden': 'true' }, state === 'done' ? '✓' : String(i + 1)),
      h('span', { class: 'name' }, s.title, count > 0 && h('small', {}, count === 1 ? 'un câmp de verificat' : `${count} câmpuri de verificat`))));
  })));
}

// ---- PDF

const bytes = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
};
const fileName = () => `${form.fileName(data).normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').toLowerCase()}.pdf`;

async function makePdf() {
  const [{ fillPdf }, template, fontBytes] = await Promise.all([import('./core/pdf'), bytes(templateUrl), bytes(fontUrl)]);
  const pdf = await fillPdf({ form, data, layout: layoutJson as unknown as Layout, template, fontBytes });
  return new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

function downloadPanel() {
  const status = h('p', { class: 'status', role: 'status' });
  const run = async (button: HTMLButtonElement) => {
    button.disabled = true;
    status.textContent = 'Se pregătește PDF-ul…';
    try {
      const url = URL.createObjectURL(await makePdf());
      h('a', { href: url, download: fileName() }).click();
      status.replaceChildren('PDF-ul a fost generat. ', h('a', { href: url, target: '_blank' }, 'Deschide-l într-o filă nouă'));
    } catch (e) {
      console.error(e);
      status.textContent = 'PDF-ul nu a putut fi generat. Verificați conexiunea la internet și încercați din nou.';
    }
    button.disabled = false;
  };
  const button = h('button', { type: 'button', class: 'primary big', onclick: () => run(button) }, 'Descarcă cererea completată');
  return h('div', { class: 'download' }, button, status);
}

function review() {
  const problems = form.steps.map((s, i) => ({ s, i, errors: s.final ? [] : stepErrors(s, data) })).filter((p) => p.errors.length);
  const attachments = form.attachments(data);
  return [
    h('section', { class: 'card' }, h('h2', {}, 'Verificare'),
      problems.length
        ? h('div', {}, h('p', {}, 'Puteți descărca cererea și așa, dar aceste câmpuri sunt goale sau par greșite:'),
          ...problems.map(({ s, i, errors }) => h('details', { open: problems.length === 1 }, h('summary', {}, `${s.title}: ${errors.length}`),
            h('ul', {}, ...errors.map(({ field, error }) => {
              const code = s.sections.find((x) => x.fields.includes(field))?.code;
              return h('li', {}, h('button', { type: 'button', class: 'link', onclick: () => { touchStep(s); go(i, field.key); } }, `${code ? `${code} · ` : ''}${field.label}`), ` ${error}`);
            })))))
        : h('p', { class: 'ok' }, 'Toate câmpurile obligatorii sunt completate.')),
    h('section', { class: 'card' }, h('h2', {}, 'După descărcare'),
      h('ul', { class: 'plain' },
        h('li', {}, 'Tipăriți cererea și semnați-o la pagina 4.'),
        data.altParinte === 'da' && h('li', {}, 'Celălalt părinte semnează declarația de la pagina 5.'),
        h('li', {}, 'Lăsați liberă caseta „Certificare primar” de pe prima pagină.')),
      attachments.length > 0 && h('div', {}, h('h3', {}, 'De atașat, conform formularului'), h('ul', { class: 'plain' }, ...attachments.map((a) => h('li', {}, a))),
        h('p', { class: 'hint' }, 'Instituția poate cere și alte documente.'))),
  ];
}

function render() {
  refreshers = [];
  const step = form.steps[current];
  const banner = h('div', { class: 'banner', role: 'alert', hidden: true });
  const sections = step.sections.map((s) => {
    const card = h('section', { class: 'card' },
      h('h2', {}, s.code && h('span', { class: 'code', title: `Secțiunea ${s.code} din formular` }, s.code), s.title),
      h('div', { class: 'grid' }, ...s.fields.map(renderField)));
    refreshers.push(() => { card.hidden = !s.fields.some((f) => isVisible(f, data)); });
    return card;
  });
  const reset = () => {
    if (!confirm('Ștergeți toate datele introduse?')) return;
    data = form.defaults();
    touched.clear();
    visited.clear();
    go(0);
    visited.clear();
    save();
    render();
  };
  document.getElementById('app')!.replaceChildren(
    h('header', { class: 'top' }, h('div', {}, h('strong', {}, form.title), h('span', {}, 'Datele rămân în browserul dvs. PDF-ul se creează pe acest dispozitiv.')),
      h('button', { type: 'button', class: 'quiet', onclick: reset }, 'Șterge datele')),
    h('div', { class: 'shell' }, progress(),
      h('main', {},
        h('p', { class: 'where' }, `Pasul ${current + 1} din ${form.steps.length}`),
        h('h1', { tabindex: '-1' }, step.title),
        h('p', { class: 'intro' }, step.intro),
        ...(step.final ? review() : []), ...sections, step.final && downloadPanel(), banner,
        h('div', { class: 'nav' },
          current > 0 && h('button', { type: 'button', onclick: () => go(current - 1) }, 'Înapoi'),
          !step.final && h('button', { type: 'button', class: 'primary', onclick: () => next(step, banner) }, 'Continuă')),
        h('footer', {}, 'Aplicație neoficială. Formularul folosit este modelul DAS Iași din 2021; întrebați instituția dacă îl acceptă în continuare.'))));
  refresh();
}

render();
