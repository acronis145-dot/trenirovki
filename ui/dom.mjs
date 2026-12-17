// Общие помощники экранов: разметка, числа и даты по-русски, переходы.
// Тексты вставляются через textContent — никакой разметки из данных.

import { EXERCISES } from '../data/program.mjs';
import { weightText, estimateMinutes } from '../logic/plan.mjs';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  return fill(el, attrs, children);
}

// То же для графиков (SVG живёт в своём пространстве имён).
export function svg(tag, attrs = {}, ...children) {
  return fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, children);
}

function fill(el, attrs, children) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const num = (x) => String(x).replace('.', ',');
export const fmtKg = (kg) => `${num(kg)} кг`;
export const fmtWeight = (ex, kg) => (kg === null ? '—' : weightText(ex, kg));
export const fmtSet = (s) => `${fmtWeight(EXERCISES[s.exercise], s.weightKg)} × ${s.reps ?? '—'}`;
export const minutesText = (plan) => `≈ ${Math.round(estimateMinutes(plan) / 5) * 5} мин`;
export const ltName = (ex) => ex.lt ?? ex.ltNew;

// Английское название под русским (Р-54): упражнение · надписи тренажёра
// через «/» (+ насадка). Если одна из надписей совпадает с упражнением —
// без повтора: «Lat Pulldown / Lat Machine / Vertical Traction». lang —
// чтобы iPhone читал его по-английски.
export function enText(ex) {
  const gear = ex.gear.join(' / ') + (ex.attach ? ` + ${ex.attach}` : '');
  if (ex.attach || !ex.gear.includes(ex.en)) return `${ex.en} · ${gear}`;
  return [ex.en, ...ex.gear.filter((g) => g !== ex.en)].join(' / ');
}
export const enLine = (ex, cls = 'en') => h('span', { class: cls, lang: 'en' }, enText(ex));
export const go = (hash) => { location.hash = hash; };

const DAY = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'long' });
const SHORT = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' });
const local = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const fmtDate = (date) => DAY.format(local(date));
export const fmtShortDate = (date) => SHORT.format(local(date));

// Ввод числа с телефона: запятая или точка; пусто или мусор — null.
export function parseNum(text) {
  const t = String(text).trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// back — адрес экрана или функция (из карточки — «туда, откуда пришли»).
export function topbar(title, back, extra = null) {
  const onclick = typeof back === 'function' ? back : () => go(back);
  return h('header', { class: 'topbar' },
    back ? h('button', { class: 'back', type: 'button', onclick, 'aria-label': 'Назад' }, '‹ Назад') : null,
    title ? h('h2', {}, title) : null,
    extra ? h('span', { class: 'topbar-extra' }, extra) : null);
}

export const list = (items) => h('ul', {}, items.map((t) => h('li', {}, t)));

// Число крупно с «−»/«+» и вводом с клавиатуры. onchange(значение, перерисовать):
// кнопки перерисовывают экран, ввод с клавиатуры — нет (иначе сбивался бы ввод).
export function stepper(label, unit, value, { step, min, decimal, onchange }) {
  const input = h('input', {
    class: 'big-value', type: 'text', inputmode: decimal ? 'decimal' : 'numeric',
    value: value === null ? '' : num(value), 'aria-label': label, autocomplete: 'off', placeholder: '—',
    oninput: (ev) => onchange(parseNum(ev.target.value), false),
  });
  const shift = (d) => {
    const base = value ?? (d > 0 ? 0 : min);
    onchange(Math.max(min, Math.round((base + d) * 100) / 100), true);
  };
  return h('div', { class: decimal ? 'stepper' : 'stepper reps' },
    h('button', { class: 'step', type: 'button', 'aria-label': `${label}: меньше`, onclick: () => shift(-step) }, '−'),
    h('label', { class: 'stepper-mid' }, input, h('span', { class: 'unit' }, unit)),
    h('button', { class: 'step', type: 'button', 'aria-label': `${label}: больше`, onclick: () => shift(step) }, '+'));
}
