import './style.css';
import { answer, errorFor, isVisible, optionsFor, stepErrors } from './core/model';
import type { Data, Field, Form, Layout, Option, Step, Value } from './core/types';
import { catalog, loadForm, type Entry } from './forms';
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

let entry: Entry;
let form: Form;
let layout: Layout;
let templateUrl: string;
const store = () => `formular:${entry.id}:2`;
interface State { data: Data; step: number; seen: number[] }
/** `step` -1 is the start page. */
const load = (): State => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(store()) ?? '');
    if (saved?.data && (saved.step === -1 || form.steps[saved.step])) return saved;
  } catch { /* nothing saved, or storage is blocked */ }
  return { data: form.defaults(), step: -1, seen: [] };
};
let data: Data = {};
let current = -1;
const visited = new Set<number>();
const save = () => {
  try {
    sessionStorage.setItem(store(), JSON.stringify({ data, step: current, seen: [...visited] }));
  } catch { /* the form still works, it just won't survive a refresh */ }
};
/** Indexes of the steps that apply to this user. */
const path = () => form.steps.flatMap((s, i) => (!s.show || s.show(data) ? [i] : []));

// ---- Fields

/** Re-evaluates visibility and shown errors for the step on screen. */
let refreshers: (() => void)[] = [];
const refresh = () => refreshers.forEach((f) => f());
const touched = new Set<string>();

function setValue(field: Field, value: unknown) {
  data = answer(field, value as Value, data);
  save();
  refresh();
}

function optionInputs(field: Field, name: string, describedBy: string) {
  const multi = field.type === 'multi';
  const short = field.options!.every((o) => o.label.length < 12 && !o.hint);
  return h('div', { class: short && !multi ? 'options inline' : 'options' }, ...field.options!.map((o) => {
    const input = h('input', { type: multi ? 'checkbox' : 'radio', name, value: o.value, 'aria-describedby': describedBy });
    input.addEventListener('change', () => {
      if (!multi) return setValue(field, o.value);
      const alone = field.options!.filter((x) => x.exclusive).map((x) => x.value);
      const rest = (data[field.key] ?? []).filter((v: string) => v !== o.value && !o.exclusive && !alone.includes(v));
      setValue(field, input.checked ? [...rest, o.value] : rest);
    });
    const label = h('label', { class: 'option' }, input, h('span', {}, o.label, o.hint && h('small', {}, o.hint)));
    refreshers.push(() => {
      input.checked = multi ? (data[field.key] ?? []).includes(o.value) : data[field.key] === o.value;
      label.hidden = !optionsFor(field, data).includes(o);
    });
    return label;
  }));
}

/** Typed dates: 5032024 or 05.03.2024 -> shown as zz.ll.aaaa, stored as ISO once complete. */
const showDate = (v = '') => (/^\d{4}-\d\d-\d\d$/.test(v) ? v.split('-').reverse().join('.') : v);
function typeDate(raw: string): { shown: string; value: string } {
  const parts = raw.split(/[.\/\-\s]+/);
  const digits = parts.length === 3 && parts[2].length === 4
    ? parts[0].padStart(2, '0') + parts[1].padStart(2, '0') + parts[2]
    : raw.replace(/\D/g, '').slice(0, 8);
  // Someone typing separators themselves ("5.3.") is left alone until the year is complete.
  if (digits.length < 8) {
    const plain = /^\d*$/.test(raw.replace(/^(\d\d)\.(\d)/, '$1$2').replace(/^(\d{4})\.(\d)/, '$1$2'));
    const shown = plain ? [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.') : raw;
    return { shown, value: shown };
  }
  const [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  return { shown: `${d}.${m}.${y}`, value: `${y}-${m}-${d}` };
}

function control(field: Field, id: string, describedBy: string) {
  const touch = () => { touched.add(field.key); refresh(); };
  if (field.type === 'select') {
    const toOption = (o: Option) => h('option', { value: o.value }, o.label);
    const select = h('select', { id, 'aria-describedby': describedBy }, h('option', { value: '' }, 'Alegeți…'),
      ...(field.options?.map(toOption) ?? field.groups!.map(([label, options]) => h('optgroup', { label }, ...options.map(toOption)))));
    select.addEventListener('change', () => setValue(field, select.value));
    select.addEventListener('blur', touch);
    refreshers.push(() => { select.value = data[field.key] ?? ''; });
    return [select];
  }
  const isDate = field.type === 'date';
  const input = h('input', {
    id,
    type: field.check === 'email' ? 'email' : field.tel ? 'tel' : 'text',
    inputmode: (field.numeric || isDate) && 'numeric',
    placeholder: isDate && 'zz.ll.aaaa',
    // Only the applicant's own details should be offered by browser autofill.
    autocomplete: (/^a/.test(field.key) && field.auto) || 'off',
    list: field.suggest && `${id}-list`,
    'aria-describedby': describedBy,
  });
  input.addEventListener('input', () => {
    if (!isDate) return setValue(field, input.value);
    const atEnd = input.selectionStart === input.value.length;
    const { shown, value } = typeDate(input.value);
    if (atEnd) input.value = shown;
    setValue(field, value);
  });
  input.addEventListener('blur', () => { if (isDate) input.value = showDate(data[field.key]); touch(); });
  // Suggestions from other questions may change this value while the user is elsewhere.
  refreshers.push(() => { if (document.activeElement !== input) input.value = isDate ? showDate(data[field.key]) : data[field.key] ?? ''; });
  return [input, field.suggest && h('datalist', { id: `${id}-list` }, ...field.suggest.map((s) => h('option', { value: s })))];
}

function renderField(field: Field): HTMLElement {
  const id = `f-${field.key}`;
  const show = (el: HTMLElement) => {
    refreshers.push(() => { el.hidden = !isVisible(field, data); });
    return el;
  };
  if (field.type === 'heading') return show(h('h3', { class: 'w6' }, field.label));
  if (field.type === 'note') {
    const note = h('p', { class: 'note w6' }, field.label);
    if (field.text) refreshers.push(() => { if (isVisible(field, data)) note.textContent = field.text!(data); });
    return show(note);
  }

  if (field.type === 'quick') {
    const button = h('button', { type: 'button', class: 'quick', onclick: () => {
      data = { ...data, ...field.set!(data) };
      save();
      refresh();
    } }, field.label);
    refreshers.push(() => {
      const chosen = isVisible(field, data) && Object.entries(field.set!(data)).every(([k, v]) => data[k] === v);
      button.setAttribute('aria-pressed', String(chosen));
    });
    return show(h('div', { class: 'w6' }, button));
  }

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
    el = field.options && field.type !== 'select'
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
  if (current >= 0) visited.add(current);
  current = step;
  save();
  render();
  const target = focusKey && document.getElementById(`f-${focusKey}`);
  if (target) focusField(target);
  else {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }
}

function focusField(target: HTMLElement) {
  target.scrollIntoView({ block: 'center' });
  (target.matches('input, select') ? target : target.querySelector<HTMLElement>('input'))?.focus({ preventScroll: true });
}

const touchStep = (step: Step) => step.sections.forEach((s) => s.fields.forEach((f) => touched.add(f.key)));
const nextStep = () => path().find((i) => i > current) ?? current;
const previousStep = () => path().findLast((i) => i < current) ?? -1;

function next(step: Step, banner: HTMLElement) {
  touchStep(step);
  refresh();
  const errors = stepErrors(step, data);
  if (!errors.length) return go(nextStep());
  banner.replaceChildren(
    h('span', {}, errors.length === 1 ? 'Mai e un câmp de completat sau corectat.' : `Mai sunt ${errors.length} câmpuri de completat sau corectat.`),
    h('button', { type: 'button', class: 'link', onclick: () => go(nextStep()) }, 'Completez mai târziu'),
  );
  banner.hidden = false;
  focusField(document.getElementById(`f-${errors[0].field.key}`)!);
}

function progress() {
  const steps = path();
  const groups = [...new Set(steps.map((i) => form.steps[i].group))];
  const now = form.steps[current].group;
  const inGroup = steps.filter((i) => form.steps[i].group === now);
  return h('nav', { class: 'steps', 'aria-label': 'Etapele cererii' },
    h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Progres', 'aria-valuemin': '0', 'aria-valuemax': String(steps.length - 1), 'aria-valuenow': String(steps.indexOf(current)) },
      h('span', { style: `width:${(100 * steps.indexOf(current)) / (steps.length - 1)}%` })),
    h('p', { class: 'where' }, now, inGroup.length > 1 && ` · ${inGroup.indexOf(current) + 1} din ${inGroup.length}`),
    h('ol', {}, ...groups.map((group, n) => {
      const mine = steps.filter((i) => form.steps[i].group === group);
      const done = mine.every((i) => visited.has(i) && !form.steps[i].final);
      const missing = mine.filter((i) => visited.has(i)).reduce((sum, i) => sum + stepErrors(form.steps[i], data).length, 0);
      const state = group === now ? 'current' : missing ? 'todo' : done ? 'done' : '';
      return h('li', { class: state }, h('button', { type: 'button', 'aria-current': group === now && 'step', onclick: () => go(mine[0]) },
        h('span', { class: 'dot', 'aria-hidden': 'true' }, state === 'done' ? '✓' : String(n + 1)),
        h('span', {}, group, state === 'todo' && h('small', {}, 'de completat'))));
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
  const pdf = await fillPdf({ form, title: entry.title, data, layout, template, fontBytes });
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
  const problems = path().map((i) => ({ i, step: form.steps[i], errors: stepErrors(form.steps[i], data) })).filter((p) => !p.step.final && p.errors.length);
  const attachments = form.attachments(data);
  return [
    problems.length > 0 && h('section', { class: 'card' }, h('h2', {}, 'Mai lipsește ceva'),
      h('p', {}, 'Puteți descărca cererea și așa și completa restul de mână.'),
      h('ul', { class: 'plain' }, ...problems.map(({ i, step, errors }) => h('li', {},
        h('button', { type: 'button', class: 'link', onclick: () => { touchStep(step); go(i, errors[0].field.key); } }, step.title),
        ` ${errors.map((e) => e.field.label.toLocaleLowerCase('ro').replace(/^(cnp|iban)$/, (x) => x.toUpperCase())).join(', ')}`)))),
    h('section', { class: 'card' }, h('h2', {}, 'După descărcare'),
      h('ul', { class: 'plain' },
        ...form.after(data).map((t) => h('li', {}, t))),
      attachments.length > 0 && h('div', {}, h('h3', {}, 'De atașat, conform formularului'), h('ul', { class: 'plain' }, ...attachments.map((a) => h('li', {}, a))),
        h('p', { class: 'hint' }, 'Instituția poate cere și alte documente.'))),
  ];
}

function reset() {
  if (!confirm('Ștergeți toate datele introduse?')) return;
  data = form.defaults();
  touched.clear();
  visited.clear();
  current = -1;
  go(-1);
}

function startPage() {
  return h('main', { class: 'start' },
    h('h1', { tabindex: '-1' }, entry.title),
    h('p', { class: 'intro' }, 'Răspundeți la câteva întrebări, pe rând. La final primiți formularul oficial completat, gata de tipărit și semnat.'),
    h('section', { class: 'card' }, h('h2', {}, 'Să aveți la îndemână'), h('ul', { class: 'plain' }, ...form.prepare.map((p) => h('li', {}, p)))),
    h('button', { type: 'button', class: 'primary big', onclick: () => go(0) }, 'Începe'),
    h('p', { class: 'intro after' }, 'Datele rămân pe dispozitivul dvs. Nu le trimitem nicăieri și dispar când închideți pagina.'));
}

function stepPage(step: Step) {
  const banner = h('div', { class: 'banner', role: 'alert', hidden: true });
  const sections = step.sections.map((s) => {
    const card = h('section', { class: 'card' }, s.title && h('h2', {}, s.title), h('div', { class: 'grid' }, ...s.fields.map(renderField)));
    refreshers.push(() => { card.hidden = !s.fields.some((f) => isVisible(f, data)); });
    return card;
  });
  const submit = (e: Event) => { e.preventDefault(); if (!step.final) next(step, banner); };
  return h('main', {},
    h('h1', { tabindex: '-1' }, step.title),
    step.intro && h('p', { class: 'intro' }, step.intro),
    h('form', { novalidate: true, onsubmit: submit },
      ...(step.final ? review() : []), ...sections, step.final && downloadPanel(), banner,
      h('div', { class: 'nav' },
        h('button', { type: 'button', onclick: () => go(previousStep()) }, 'Înapoi'),
        !step.final && h('button', { type: 'submit', class: 'primary' }, 'Continuă'))));
}

function frame(footer: string, ...body: Child[]) {
  document.getElementById('app')!.replaceChildren(
    h('header', { class: 'top' }, h('a', { href: '#/' }, 'Formulare România'), current >= 0 && h('button', { type: 'button', class: 'quiet', onclick: reset }, 'Șterge datele')),
    ...body.filter((c): c is Node => c instanceof Node),
    h('footer', {}, footer));
}

function render() {
  refreshers = [];
  const started = current >= 0;
  frame(`Aplicație neoficială. Formular: ${entry.source}. Întrebați instituția dacă îl acceptă în continuare.`,
    h('div', { class: started ? 'shell' : 'shell single' }, started && progress(), started ? stepPage(form.steps[current]) : startPage()));
  refresh();
}

// ---- Home page and routing: #/ or #/<form id>

function home() {
  current = -1;
  document.title = 'Formulare România';
  frame('Aplicație neoficială, fără legătură cu instituțiile statului.', h('div', { class: 'shell single' }, h('main', { class: 'start' },
    h('h1', { tabindex: '-1' }, 'Ce formular aveți de completat?'),
    h('p', { class: 'intro' }, 'Răspundeți la întrebări simple și primiți formularul oficial completat, gata de tipărit. Datele rămân pe dispozitivul dvs.'),
    h('ul', { class: 'forms' }, ...catalog.map((f) => h('li', {}, h('a', { href: `#/${f.id}` },
      h('small', {}, f.institution), h('strong', {}, f.title), h('span', {}, f.description))))))));
}

async function route() {
  const found = catalog.find((f) => f.id === location.hash.slice(2));
  if (!found) return home();
  const loaded = await loadForm(found.id);
  entry = found;
  ({ form, layout, templateUrl } = loaded);
  const saved = load();
  ({ data, step: current } = saved);
  visited.clear();
  saved.seen.forEach((i) => visited.add(i));
  touched.clear();
  document.title = entry.title;
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
void route();
