// Копия записей в Google-таблицу — неприкосновенная зона (конституция 3.2:
// копия вне телефона обязательна). Телефон остаётся главным хранилищем:
// отсюда записи только отправляются, в телефоне ничего не меняется.
// Приёмник — скрипт таблицы (инструменты/облако): он объединяет присланное
// со своей копией по правилам merge.mjs и ничего из неё не убирает.
//
// Отправляются только устоявшиеся записи — те, что приложение уже не
// поправит: законченные тренировки и тренировки прошлых дней (в идущей
// последний подход ещё можно отменить), все взвешивания, дорожка прошлых
// дней (сегодняшнюю последнюю запись ещё можно отменить).
//
// Адрес скрипта хранится только в телефоне (CLOUD_KEY), в опубликованное
// приложение не попадает: кто знает адрес, тот может дописать в таблицу, но
// прочитать записи по нему нельзя.

import { EXERCISES, SESSIONS } from '../data/program.mjs';
import { STORAGE_KEY } from './storage.mjs';

export const CLOUD_KEY = `${STORAGE_KEY}.cloud`;
export const KIND = 'eva-trenirovki';

// Адрес опубликованного скрипта Google: https://script.google.com/macros/s/…/exec.
const ADDRESS = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export const validAddress = (url) => ADDRESS.test(String(url).trim());

export const settled = (store, today) => ({
  ...store,
  workouts: store.workouts.filter((w) => w.finished || w.date < today),
  treadmill: store.treadmill.filter((t) => t.date < today),
});

export const counts = (store) => ({
  workouts: store.workouts.length,
  sets: store.workouts.reduce((n, w) => n + w.sets.length, 0),
  bodyWeights: store.bodyWeights.length,
  treadmill: store.treadmill.length,
});

const sameCounts = (a, b) => ['workouts', 'sets', 'bodyWeights', 'treadmill'].every((k) => a?.[k] === b[k]);

// Что уходит в таблицу: записи в формате файла копии и русские названия для
// листов, которые читает человек.
export const payload = (store, today) => JSON.stringify({
  kind: KIND,
  store: settled(store, today),
  labels: {
    exercises: Object.fromEntries(Object.entries(EXERCISES).map(([id, e]) => [id, e.ru])),
    sessions: Object.fromEntries(Object.entries(SESSIONS).map(([id, s]) => [id, s.title])),
    perSide: Object.keys(EXERCISES).filter((id) => EXERCISES[id].perSide),
  },
});

// Что отправлено в последний раз: { url, sent, at, table } или null —
// таблица не подключена. Это настройка, не записи: сбой чтения — просто «не
// подключена».
export function readCloud(backend) {
  try {
    const v = JSON.parse(backend.getItem(CLOUD_KEY));
    return v && validAddress(v.url) ? v : null;
  } catch {
    return null;
  }
}

export function writeCloud(backend, value) {
  backend.setItem(CLOUD_KEY, JSON.stringify(value));
}

// Есть ли устоявшиеся записи, которых таблица ещё не получала.
export const needsSend = (cloud, store, today) => Boolean(cloud) && !sameCounts(cloud.sent, counts(settled(store, today)));

// Отправить записи в таблицу. → ответ таблицы { ok, workouts, sets,
// bodyWeights, treadmill, added, conflicts } и sent — что отправлено; не
// вышло — ошибка с понятным текстом. Тело — простой текст без своих
// заголовков: такой запрос браузер отправляет в Google без предварительного
// согласования.
export async function sendCopy(url, store, today, fetchFn) {
  const body = payload(store, today);
  let res;
  try {
    res = await fetchFn(url, { method: 'POST', body });
  } catch {
    throw new Error('Нет связи с таблицей — записи уйдут, когда появится интернет.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // ниже — общий ответ про неверный адрес
  }
  if (!res.ok || data?.ok !== true) {
    throw new Error(data?.problem
      ? `Таблица не приняла записи: ${data.problem}`
      : 'Таблица ответила не так, как ждали. Проверь адрес скрипта.');
  }
  return { ...data, sent: counts(settled(store, today)) };
}
