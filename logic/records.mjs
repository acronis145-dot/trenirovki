// Формат записей Евы — неприкосновенная зона (конституция 3.2, CLAUDE.md).
//
// Хранилище версии 2:
// {
//   schemaVersion: 2,
//   workouts: [{
//     id: строка,                 // уникальна
//     date: 'ГГГГ-ММ-ДД',         // день тренировки
//     session: 'W' (тренировка недели, Р-51) или прежние 'A'|'B'|'C'|'I'|'II'|'ONE',
//     plan: [{ exercise, sets: целое ≥ 1, reps: целое ≥ 1 }],   // только у 'W':
//           // план дня, записанный с первым подходом; по нему решается
//           // рост веса (Р-47) — сделаны ли все подходы плана
//     sets: [{ exercise: id упражнения, weightKg: число|null, reps: целое|null,
//              at: время записи ISO }],
//     finished: да/нет,
//   }],
//   bodyWeights: [{ date: 'ГГГГ-ММ-ДД', kg: число }],
//   treadmill: [{ date: 'ГГГГ-ММ-ДД', at: время записи ISO,
//                 seconds: целое > 0, km: число > 0,
//                 runMinutes: целое ≥ 0 }],   // итог с экрана дорожки (Р-41)
// }
// Версия 1 — то же без treadmill; читается и переводится в 2 без изменения
// записанного. План дня (plan) добавлен к версии 2 без смены номера: прежние
// записи его не имеют и остаются верными; скрипт Google-таблицы переносит
// тренировку целиком, не разбирая её поля.
//
// Все функции чистые: возвращают новое хранилище и никогда не удаляют и не
// меняют уже записанное — только добавляют. Исключения — исправление
// ошибочного нажатия, а не история: последний подход ещё не законченной
// тренировки (Р-28) и последняя запись дорожки в тот же день (Р-41).
// Законченные тренировки и прошлые дни неприкосновенны; любое другое
// удаление — отдельное решение Владислава.

import { SESSIONS, EXERCISES } from '../data/program.mjs';
import { weekStart } from './week.mjs';

export const SCHEMA_VERSION = 2;

export const emptyStore = () => ({ schemaVersion: SCHEMA_VERSION, workouts: [], bodyWeights: [], treadmill: [] });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isCount = (x) => Number.isInteger(x) && x >= 1;

// План дня: у тренировки недели обязателен, у прежних тренировок его нет.
function planProblems(w, at) {
  if (!SESSIONS[w.session].week) return w.plan === undefined ? [] : [`${at}: план дня у тренировки ${w.session}`];
  if (!Array.isArray(w.plan) || w.plan.length === 0) return [`${at}: нет плана дня`];
  const ids = w.plan.map((x) => x?.exercise);
  if (new Set(ids).size !== ids.length) return [`${at}: в плане дня повтор упражнения`];
  return w.plan.flatMap((x, j) => (EXERCISES[x?.exercise] && isCount(x.sets) && isCount(x.reps) ? [] : [`${at}, план, место ${j + 1}: ${JSON.stringify(x)}`]));
}

// Список проблем; пустой — хранилище в порядке.
export function validateStore(s) {
  const p = [];
  if (!s || typeof s !== 'object') return ['хранилище — не объект'];
  if (s.schemaVersion !== SCHEMA_VERSION) p.push(`версия ${s.schemaVersion}, ожидалась ${SCHEMA_VERSION}`);
  if (!Array.isArray(s.workouts)) p.push('нет списка тренировок');
  if (!Array.isArray(s.bodyWeights)) p.push('нет списка взвешиваний');
  if (!Array.isArray(s.treadmill)) p.push('нет списка дорожки');
  if (p.length) return p;
  const ids = new Set();
  s.workouts.forEach((w, i) => {
    const at = `тренировка ${i + 1}`;
    if (typeof w.id !== 'string' || !w.id) p.push(`${at}: нет id`);
    else if (ids.has(w.id)) p.push(`${at}: повтор id ${w.id}`);
    ids.add(w.id);
    if (!DATE.test(w.date ?? '')) p.push(`${at}: дата ${w.date}`);
    if (!SESSIONS[w.session]) p.push(`${at}: неизвестная тренировка ${w.session}`);
    else p.push(...planProblems(w, at));
    if (typeof w.finished !== 'boolean') p.push(`${at}: нет отметки «закончена»`);
    if (!Array.isArray(w.sets)) { p.push(`${at}: нет подходов`); return; }
    w.sets.forEach((x, j) => {
      const sat = `${at}, подход ${j + 1}`;
      if (!EXERCISES[x.exercise]) p.push(`${sat}: неизвестное упражнение ${x.exercise}`);
      if (x.weightKg !== null && !(isNum(x.weightKg) && x.weightKg >= 0)) p.push(`${sat}: вес ${x.weightKg}`);
      if (x.reps !== null && !(Number.isInteger(x.reps) && x.reps >= 0)) p.push(`${sat}: повторы ${x.reps}`);
      if (typeof x.at !== 'string') p.push(`${sat}: нет времени записи`);
    });
  });
  s.bodyWeights.forEach((b, i) => {
    if (!DATE.test(b.date ?? '')) p.push(`взвешивание ${i + 1}: дата ${b.date}`);
    if (!(isNum(b.kg) && b.kg > 0)) p.push(`взвешивание ${i + 1}: вес ${b.kg}`);
  });
  s.treadmill.forEach((t, i) => {
    const at = `дорожка ${i + 1}`;
    if (!DATE.test(t.date ?? '')) p.push(`${at}: дата ${t.date}`);
    if (typeof t.at !== 'string') p.push(`${at}: нет времени записи`);
    if (!(Number.isInteger(t.seconds) && t.seconds > 0)) p.push(`${at}: время ${t.seconds}`);
    if (!(isNum(t.km) && t.km > 0)) p.push(`${at}: расстояние ${t.km}`);
    if (!(Number.isInteger(t.runMinutes) && t.runMinutes >= 0 && t.runMinutes * 60 <= t.seconds)) p.push(`${at}: бег ${t.runMinutes} мин`);
  });
  return p;
}

// Приводит прочитанное с телефона к текущей версии. Версия 1 переводится в 2
// добавлением пустого списка дорожки — записанное не меняется. Неизвестная
// (более новая) версия — ошибка, а не молчаливая потеря: такие данные не
// трогаем.
export function migrate(raw) {
  if (raw === null || raw === undefined) return emptyStore();
  if (raw.schemaVersion > SCHEMA_VERSION) {
    throw new Error(`Данные новее приложения (версия ${raw.schemaVersion}) — нужно обновить приложение, данные не тронуты`);
  }
  const current = raw.schemaVersion === 1 && !('treadmill' in raw)
    ? { ...raw, schemaVersion: SCHEMA_VERSION, treadmill: [] }
    : raw;
  const problems = validateStore(current);
  if (problems.length) throw new Error(`Данные повреждены, не тронуты: ${problems.join('; ')}`);
  return current;
}

// plan — план дня тренировки недели (см. формат выше); у прежних — нет.
export function startWorkout(store, { id, date, session, plan }) {
  if (!SESSIONS[session]) throw new Error(`Неизвестная тренировка ${session}`);
  if (store.workouts.some((w) => w.id === id)) throw new Error(`Тренировка ${id} уже есть`);
  const w = plan === undefined ? { id, date, session, sets: [], finished: false } : { id, date, session, plan, sets: [], finished: false };
  const problems = planProblems(w, `тренировка ${id}`);
  if (problems.length) throw new Error(`Тренировка не начата: ${problems.join('; ')}`);
  return { ...store, workouts: [...store.workouts, w] };
}

const updateWorkout = (store, id, fn) => {
  if (!store.workouts.some((w) => w.id === id)) throw new Error(`Нет тренировки ${id}`);
  return { ...store, workouts: store.workouts.map((w) => (w.id === id ? fn(w) : w)) };
};

// Подход записывается сразу, как сделан (конституция 3.2).
export function recordSet(store, workoutId, { exercise, weightKg, reps, at }) {
  if (!EXERCISES[exercise]) throw new Error(`Неизвестное упражнение ${exercise}`);
  return updateWorkout(store, workoutId, (w) => ({ ...w, sets: [...w.sets, { exercise, weightKg, reps, at }] }));
}

// Отмена ошибочного «Сделано» (Р-28): только самый последний подход и только
// пока тренировка не закончена.
export function undoLastSet(store, workoutId) {
  return updateWorkout(store, workoutId, (w) => {
    if (w.finished) throw new Error(`Тренировка ${workoutId} закончена — её подходы не меняются`);
    if (w.sets.length === 0) throw new Error(`В тренировке ${workoutId} нечего отменять`);
    return { ...w, sets: w.sets.slice(0, -1) };
  });
}

export const finishWorkout = (store, workoutId) => updateWorkout(store, workoutId, (w) => ({ ...w, finished: true }));

// Идущая тренировка: последняя не законченная за этот день (и этой
// тренировки, если она указана). Нет такой — null.
export const activeWorkout = (store, date, session = null) => store.workouts
  .findLast((w) => !w.finished && w.date === date && (session === null || w.session === session)) ?? null;

export function recordBodyWeight(store, { date, kg }) {
  if (!DATE.test(date ?? '') || !(isNum(kg) && kg > 0)) throw new Error(`Взвешивание не записано: ${date}, ${kg}`);
  return { ...store, bodyWeights: [...store.bodyWeights, { date, kg }] };
}

// --- Дорожка (Р-41): итог с экрана дорожки ----------------------------------
// Средняя скорость, км/ч.
export const treadmillSpeed = (t) => t.km / (t.seconds / 3600);

// Средняя скорость вне этих пределов — почти наверняка опечатка (1,97 км
// вместо 19,7 или минуты вместо секунд).
const SPEED_KMH = { min: 1, max: 20 };

// Что не так в записи дорожки — текст для Евы, или null, если всё в порядке.
export function treadmillProblem({ seconds, km, runMinutes }) {
  if (!(Number.isInteger(seconds) && seconds > 0)) return 'Впиши время с экрана дорожки.';
  if (!(isNum(km) && km > 0)) return 'Впиши расстояние с экрана дорожки.';
  if (!(Number.isInteger(runMinutes) && runMinutes >= 0)) return 'Сколько минут бежала — целое число, 0, если не бежала.';
  if (runMinutes * 60 > seconds) return 'Бег не может быть дольше всего времени на дорожке.';
  const v = treadmillSpeed({ seconds, km });
  if (v < SPEED_KMH.min || v > SPEED_KMH.max) {
    return `Получается ${String(Math.round(v * 10) / 10).replace('.', ',')} км/ч — проверь время и расстояние.`;
  }
  return null;
}

export function recordTreadmill(store, { date, at, seconds, km, runMinutes }) {
  const problem = treadmillProblem({ seconds, km, runMinutes });
  if (!DATE.test(date ?? '') || typeof at !== 'string' || problem) {
    throw new Error(`Дорожка не записана: ${problem ?? `${date}, ${at}`}`);
  }
  return { ...store, treadmill: [...store.treadmill, { date, at, seconds, km, runMinutes }] };
}

// Отмена ошибочной записи дорожки: только самая последняя и только в тот же
// день — прошлые дни уже история.
export function undoLastTreadmill(store, date) {
  const last = store.treadmill.at(-1);
  if (!last || last.date !== date) throw new Error(`Нет записи дорожки за ${date}, которую можно отменить`);
  return { ...store, treadmill: store.treadmill.slice(0, -1) };
}

// Средний вес тела по неделям: [{ week: понедельник, kg, count }], по порядку.
export function weeklyBodyWeight(store) {
  const by = new Map();
  for (const b of store.bodyWeights) {
    const k = weekStart(b.date);
    const e = by.get(k) ?? { sum: 0, count: 0 };
    by.set(k, { sum: e.sum + b.kg, count: e.count + 1 });
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([week, e]) => ({ week, kg: Math.round((e.sum / e.count) * 10) / 10, count: e.count }));
}

// Тренировки этой недели, в которых записан хотя бы один подход.
export const doneThisWeek = (store, date) => store.workouts
  .filter((w) => w.sets.length > 0 && weekStart(w.date) === weekStart(date))
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((w) => w.session);
