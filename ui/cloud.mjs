// Копия в Google-таблицу на экранах: отправка в фоне, когда появились новые
// устоявшиеся записи и есть интернет, и раздел на экране «Копия записей» —
// подключить, увидеть, что ушло, отправить сейчас, отключить. Записи телефона
// здесь только читаются.

import { needsSend, readCloud, sendCopy, validAddress, writeCloud } from '../logic/cloud.mjs';
import { markBackup } from '../logic/storage.mjs';
import { todayLocal } from '../logic/week.mjs';
import { state, keeper, phone, refresh } from './state.mjs';
import { h } from './dom.mjs';

let busy = false;
let problem = null; // текст последнего сбоя — виден, пока следующая отправка не удастся
let retryAt = 0; // после сбоя отправка сама ждёт минуту, чтобы не стучаться без связи

const onBackupScreen = () => location.hash.startsWith('#/backup');

// Отправить записи; удалось — запомнить, что ушло, и считать это копией
// (напоминание о копии на главном экране). → true, если удалось.
async function send(url) {
  busy = true;
  const today = todayLocal();
  try {
    const r = await sendCopy(url, state.store, today, (u, init) => fetch(u, init));
    try {
      writeCloud(phone, {
        url, sent: r.sent, at: new Date().toISOString(),
        table: { workouts: r.workouts, sets: r.sets, conflicts: r.conflicts?.length ?? 0 },
      });
    } catch {
      throw new Error('Записи ушли в таблицу, но телефон не смог запомнить отправку. Отправь ещё раз позже.');
    }
    markBackup(phone, today);
    problem = null;
    return true;
  } catch (e) {
    problem = e.message;
    retryAt = Date.now() + 60_000;
    return false;
  } finally {
    busy = false;
    // Перерисовка другого экрана сбила бы ввод (вес, повторы).
    if (onBackupScreen()) refresh();
  }
}

// Отправить, если таблица подключена и есть что отправить. now — появилась
// связь: не ждать минуту после прошлого сбоя.
export function syncIfNeeded(now = false) {
  if (now) retryAt = 0;
  if (!keeper.ok || busy || Date.now() < retryAt) return;
  const cloud = readCloud(phone);
  if (needsSend(cloud, state.store, todayLocal())) send(cloud.url);
}

const WHEN = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

let address = '';
function connectForm() {
  return [
    h('p', { class: 'muted small' }, 'Записи будут сами уходить в Google-таблицу после каждой тренировки, когда есть интернет. Вставь адрес, который прислал Владислав.'),
    h('input', {
      class: 'text-input', type: 'url', value: address, placeholder: 'https://script.google.com/macros/s/…/exec',
      autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Адрес таблицы',
      oninput: (ev) => { address = ev.target.value; },
    }),
    problem ? h('p', { class: 'banner error' }, problem) : null,
    h('button', {
      class: 'secondary', type: 'button', disabled: busy,
      onclick: async () => {
        const url = address.trim();
        if (!validAddress(url)) {
          problem = 'Это не тот адрес: он начинается с https://script.google.com/macros/s/ и кончается на /exec.';
          refresh();
          return;
        }
        problem = null;
        const sending = send(url); // сразу «занято» — кнопка не нажмётся дважды
        refresh();
        if (await sending) address = '';
      },
    }, busy ? 'Подключаю…' : 'Подключить'),
  ];
}

let offArmed = false;
function connectedView(cloud) {
  const pending = needsSend(cloud, state.store, todayLocal());
  const off = h('button', {
    class: 'link-button', type: 'button',
    onclick: () => {
      if (!offArmed) { offArmed = true; off.textContent = 'Точно отключить? Нажми ещё раз'; return; }
      offArmed = false;
      try { writeCloud(phone, null); } catch { /* не запомнилось — таблица осталась подключённой */ }
      problem = null;
      refresh();
    },
  }, 'Отключить таблицу');
  offArmed = false;
  return [
    h('p', { class: 'small' }, `Последняя отправка: ${WHEN.format(new Date(cloud.at))}. В таблице тренировок ${cloud.table?.workouts ?? '—'}, подходов ${cloud.table?.sets ?? '—'}.`),
    cloud.table?.conflicts ? h('p', { class: 'banner' }, `Тренировок, которые в таблице записаны иначе, чем в телефоне: ${cloud.table.conflicts}. В таблице оставлены как были — скажи Владиславу.`) : null,
    pending && !problem ? h('p', { class: 'muted small' }, 'Новые записи ещё не в таблице — уйдут, когда будет интернет.') : null,
    problem ? h('p', { class: 'banner error' }, problem) : null,
    h('button', { class: 'secondary', type: 'button', disabled: busy, onclick: () => { send(cloud.url); refresh(); } }, busy ? 'Отправляю…' : 'Отправить сейчас'),
    off,
  ];
}

export function cloudSection() {
  const cloud = readCloud(phone);
  return h('section', { class: 'card cloud' },
    h('span', { class: 'eyebrow' }, 'Копия в Google-таблицу'),
    cloud ? connectedView(cloud) : connectForm());
}
