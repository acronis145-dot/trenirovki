// Экран «Дорожка» (Р-41): итог с экрана дорожки — время, расстояние и
// сколько минут из них бежала. Средняя скорость считается сама. Запись
// сохраняется сразу; последнюю запись сегодняшнего дня можно отменить.

import { recordTreadmill, undoLastTreadmill, treadmillProblem, treadmillSpeed } from '../logic/records.mjs';
import { todayLocal } from '../logic/week.mjs';
import { state, commit, refresh } from './state.mjs';
import { h, topbar, num, parseNum, stepper } from './dom.mjs';

// Черновик: живёт, пока Ева не нажала «Записать».
const blank = () => ({ min: null, sec: null, km: null, run: 0 });
let draft = blank();

const whole = (x) => (Number.isInteger(x) && x >= 0 ? x : null);

// Черновик → запись; null, если время или расстояние ещё не вписаны.
function entry(d) {
  const min = whole(d.min);
  const sec = d.sec === null ? 0 : whole(d.sec);
  if (min === null || sec === null || sec > 59 || d.km === null) return null;
  return { seconds: min * 60 + sec, km: d.km, runMinutes: d.run ?? -1 };
}

// Одна цифра после запятой — как на экране дорожки («5,0»).
const speedText = (t) => `${num(treadmillSpeed(t).toFixed(1))} км/ч`;

const durationText = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m} мин ${s} с` : `${m} мин`;
};

const treadmillText =(t) => `${durationText(t.seconds)} · ${num(t.km)} км${t.runMinutes ? ` · бег ${t.runMinutes} мин` : ''}`;

// Что видно под полями: средняя скорость или что исправить.
function check(d) {
  const t = entry(d);
  if (!t) return { ok: false, text: 'Средняя скорость появится, когда впишешь время и расстояние.' };
  const problem = treadmillProblem(t);
  return problem ? { ok: false, text: problem, warn: true } : { ok: true, text: `Средняя скорость: ${speedText(t)}` };
}

function timeField(label, unit, key) {
  return h('label', { class: 'stepper-mid' },
    h('input', {
      class: 'big-value', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '—',
      value: draft[key] === null ? '' : String(draft[key]), 'aria-label': label,
      oninput: (ev) => { draft[key] = parseNum(ev.target.value); update(); },
    }),
    h('span', { class: 'unit' }, unit));
}

// Поля ввода не перерисовываются при наборе — обновляются только подсказка и
// кнопка (иначе сбивался бы ввод).
let update = () => {};

function todayList(today) {
  const mine = state.store.treadmill.filter((t) => t.date === today);
  if (!mine.length) return null;
  const last = state.store.treadmill.at(-1);
  return h('div', { class: 'card' },
    h('div', { class: 'eyebrow' }, 'Сегодня записано'),
    h('ul', { class: 'pairs' }, mine.map((t) => h('li', {}, h('span', {}, treadmillText(t)), h('span', { class: 'muted' }, speedText(t))))),
    last.date === today ? h('button', {
      class: 'link-button', type: 'button',
      onclick: () => { if (commit(undoLastTreadmill(state.store, today))) refresh(); },
    }, 'Отменить последнюю запись') : null);
}

export function treadmillScreen(sessionId) {
  const today = todayLocal();
  const status = h('p', { class: 'muted small center', role: 'status' });
  const save = h('button', {
    class: 'primary', type: 'button',
    onclick: () => {
      const t = entry(draft);
      if (!t || treadmillProblem(t)) return;
      if (!commit(recordTreadmill(state.store, { date: today, at: new Date().toISOString(), ...t }))) return;
      draft = blank();
      refresh();
    },
  }, 'Записать');
  update = () => {
    const c = check(draft);
    status.textContent = c.text;
    status.classList.toggle('warn', Boolean(c.warn));
    save.disabled = !c.ok;
  };
  update();

  return [
    topbar('Дорожка', sessionId ? `#/w/${sessionId}` : '#/'),
    todayList(today),
    h('p', { class: 'muted' }, 'Перепиши итог с экрана дорожки — до того, как нажать «стоп»: после остановки экран может обнулиться.'),
    h('div', { class: 'card steppers' },
      h('span', { class: 'eyebrow' }, 'Время'),
      h('div', { class: 'time-row' }, timeField('Время, минуты', 'минут', 'min'), h('span', { class: 'time-sep' }, ':'), timeField('Время, секунды', 'секунд', 'sec')),
      h('span', { class: 'eyebrow' }, 'Расстояние'),
      h('label', { class: 'stepper-mid' },
        h('input', {
          class: 'big-value', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '—',
          value: draft.km === null ? '' : num(draft.km), 'aria-label': 'Расстояние, км',
          oninput: (ev) => { draft.km = parseNum(ev.target.value); update(); },
        }),
        h('span', { class: 'unit' }, 'км')),
      status),
    h('div', { class: 'card steppers' },
      h('span', { class: 'eyebrow' }, 'Из них бегом'),
      stepper('Бег, минут', 'минут бегом · 0 — только ходьба', draft.run, {
        step: 1, min: 0, decimal: false,
        onchange: (v, rerender) => { draft.run = v; if (rerender) refresh(); else update(); },
      })),
    h('div', { class: 'action-bar' }, save),
  ];
}
