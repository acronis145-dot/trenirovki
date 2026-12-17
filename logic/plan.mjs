// План конкретной тренировки на сегодня: какие упражнения, сколько подходов
// и какой вес предложить. Неприкосновенная зона: состав, подходы и веса —
// безопасность Евы (конституция 2.1–2.9).
//
// - Состав дня (Р-51): все группы мышц в каждой тренировке; подходов — остаток
//   недельной цели (WEEK), делённый на ответ «сколько ещё раз успеешь»;
//   считается по записанным подходам недели, поэтому пропущенное и брошенное
//   переходит на следующие тренировки (dayPlan). План дня записывается в
//   тренировку с первым подходом и дальше не меняется.
// - Вводный период — первые INTRO_DAYS дней с первой записанной тренировки:
//   не больше 2 подходов на упражнение, вес не растёт сам (только если Ева
//   поменяет его).
// - Потом: вес растёт на шаг упражнения, только когда две последние
//   тренировки с этим упражнением сделаны с одним весом, все подходы их плана
//   сделаны и в каждом — целевое число повторов (правило 2.8, Р-45, Р-47).
//   Повторы подставляются сами, и одно нажатие «Сделано» не глядя иначе
//   поднимало бы вес каждый раз. Иначе — тот же вес.
// - Приложение само вес никогда не снижает: в неделю с одной тренировкой
//   тяжесть сохраняется (поддержка формы держится на ней).

import { SESSIONS, EXERCISES, BACKUPS, WEEK } from '../data/program.mjs';
import { daysBetween, weekStart } from './week.mjs';

export const INTRO_DAYS = 14;

// Больше подходов одного упражнения за тренировку не даём: остаток недели
// после пропуска доберётся за несколько тренировок, а не одной длинной.
export const MAX_SETS = 3;
const INTRO_MAX_SETS = 2;

// Оценка длительности плана (planSession), минут: подход с отдыхом ≈ 2
// минуты, в паре ≈ 1,7 (отдых один на двоих), переход к упражнению и
// настройка тренажёра ≈ 3,5 минуты на упражнение, разминка 10 и растяжка 8.
// Переход — по записям Евы (25.11, 01.12, 03.12: на упражнение из двух
// подходов уходило 7–8,5 минуты); уточнять по её новым записям.
const PER_EXERCISE = 3.5;
export const estimateMinutes = (plan) => 18 + plan.items.reduce((m, it) => m
  + it.exercises.reduce((n, e) => n + PER_EXERCISE + (it.pair ? 1.7 : 2) * e.sets, 0), 0);

const fmtKg = (kg) => `${String(kg).replace('.', ',')} кг`;

// Как показать вес упражнения: у тренажёров с дисками — с одной стороны
// (perSide), иначе Ева запишет то сумму, то сторону.
export function weightText(ex, kg) {
  if (!ex.perSide) return fmtKg(kg);
  return kg === 0 ? 'без дисков' : `по ${fmtKg(kg)}`;
}

export const startText = (ex) => (ex.startKg === null ? 'подбор: самый лёгкий вес' : weightText(ex, ex.startKg));

export function inIntro(store, date) {
  const dates = store.workouts.filter((w) => w.sets.length > 0).map((w) => w.date).sort();
  return dates.length === 0 || daysBetween(dates[0], date) < INTRO_DAYS;
}

const idsOf = (session) => session.items.flatMap((it) => (it.pair ?? [it]).map((e) => e.id));

// Запасные упражнения для места exerciseId в этой тренировке (Р-40). Каждое
// запасное в тренировке может занять только одно место — иначе по записям
// не понять, вместо чего оно сделано. Поэтому: то, что в тренировке и так
// стоит, не предлагается; запасное, нужное двум местам, достаётся тому, у
// кого оно выше в списке, при равенстве — тому, что раньше в тренировке.
export function backupsFor(sessionId, exerciseId) {
  const ids = idsOf(SESSIONS[sessionId]);
  const rank = (main, b) => (BACKUPS[main] ?? []).indexOf(b);
  const mine = (b, other) => {
    const r = rank(other, b);
    return r < 0 || rank(exerciseId, b) < r || (rank(exerciseId, b) === r && ids.indexOf(exerciseId) < ids.indexOf(other));
  };
  return (BACKUPS[exerciseId] ?? []).filter((b) => !ids.includes(b) && ids.every((o) => o === exerciseId || mine(b, o)));
}

// --- Состав дня (Р-51) -------------------------------------------------------

// Чьё место в неделе занимает упражнение: своё (оно в WEEK) или того, чьим
// запасным оно служит; null — не считается (например, упражнение прежней
// программы без пары в WEEK).
const WEEK_IDS = new Set(WEEK.map((e) => e.id));
const OWNER = new Map(WEEK.flatMap((e) => backupsFor('W', e.id).map((b) => [b, e.id])));
const ownerOf = (exerciseId) => (WEEK_IDS.has(exerciseId) ? exerciseId : OWNER.get(exerciseId) ?? null);

// Главное ли упражнение недели — своё место или место, которое заняло как
// запасное.
export const isMain = (exerciseId) => WEEK.find((e) => e.id === ownerOf(exerciseId))?.kind === 'main';

// Обязательная часть плана тренировки недели (planSession) — главные
// упражнения: с ними тело проработано (2.1), остальное можно не доделать.
export const mainPart = (plan) => ({ ...plan, items: plan.items.filter((it) => it.exercises.every((e) => isMain(e.replaces ?? e.id))) });

// Сколько подходов каждого места недели уже сделано на неделе даты — по
// записям других тренировок (currentId — сегодняшняя, её не считаем). Тренировки
// прежней программы на этой неделе тоже засчитываются — по тем же местам.
export function weekDone(store, date, currentId = null) {
  const week = weekStart(date);
  const done = {};
  for (const w of store.workouts) {
    if (w.id === currentId || weekStart(w.date) !== week) continue;
    for (const s of w.sets) {
      const owner = ownerOf(s.exercise);
      if (owner) done[owner] = (done[owner] ?? 0) + 1;
    }
  }
  return done;
}

// Правило состава дня без записей — его же печатает таблица:
// done — подходов по местам недели, left — «сколько ещё раз успеешь, считая
// сегодня» (1–3), only — это единственная тренировка недели (конституция
// 2.4: главные как обычно, второстепенные — по 1 подходу: первый подход
// упражнения даёт больше всего, а стоят они в конце, и уйти после главных —
// значит потерять только их), intro — вводный период.
// → [{ exercise, sets, reps }]: главные, затем корпус, затем второстепенные;
// внутри — сначала то, чего на неделе недобрано больше; при равенстве — по
// порядку WEEK. Корпус — последним из главных: уставший пресс хуже держит
// спину в остальных упражнениях.
// Всё на неделе сделано — пусто (отдых). Иначе в тренировке каждое главное
// упражнение хотя бы одним подходом, даже если его недельная цель уже
// набрана: каждая тренировка — на всё тело (2.1), а не добор одних ног.
const block = (e) => (e.kind === 'minor' ? 2 : EXERCISES[e.id].group === 'core' ? 1 : 0);

export function daySets(done, left, { only = false, intro = false } = {}) {
  const n = Math.max(1, Math.min(3, Math.trunc(left) || 1));
  const cap = intro ? INTRO_MAX_SETS : MAX_SETS;
  const limit = (e) => (only && e.kind === 'minor' ? 1 : cap);
  const rows = WEEK.map((e, order) => ({ e, order, rest: e.perWeek - (done[e.id] ?? 0) }));
  if (!rows.some((x) => x.rest > 0)) return [];
  return rows
    .filter((x) => x.rest > 0 || x.e.kind === 'main')
    .sort((a, b) => block(a.e) - block(b.e) || b.rest - a.rest || a.order - b.order)
    .map(({ e, rest }) => ({ exercise: e.id, sets: rest > 0 ? Math.min(limit(e), Math.ceil(rest / n)) : 1, reps: Number.parseInt(e.reps, 10) }));
}

// Состав тренировки на сегодня по записям. Пусто — на неделе всё сделано.
export function dayPlan(store, date, left, currentId = null) {
  const trained = store.workouts.some((w) => w.id !== currentId && w.sets.length > 0 && weekStart(w.date) === weekStart(date));
  return daySets(weekDone(store, date, currentId), left, { only: !trained && left === 1, intro: inIntro(store, date) });
}

// --- Вес ---------------------------------------------------------------------

// Сколько тренировок подряд с одним весом и всеми повторами нужно для шага.
export const GROW_AFTER = 2;

// Последние n тренировок до даты, где было это упражнение, — от последней к
// более ранним. currentId — идущая тренировка: её подходы не считаются
// «прошлым разом», иначе вес вырос бы посреди тренировки после первого же
// подхода.
function recentWorkouts(store, exerciseId, date, currentId, n) {
  return store.workouts
    .filter((w) => w.id !== currentId && w.date <= date && w.sets.some((s) => s.exercise === exerciseId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .slice(-n)
    .reverse();
}

const setsOf = (w, exerciseId) => w.sets.filter((s) => s.exercise === exerciseId);

export function lastSets(store, exerciseId, date, currentId = null) {
  const [w] = recentWorkouts(store, exerciseId, date, currentId, 1);
  return w ? setsOf(w, exerciseId) : [];
}

// Сколько подходов упражнения было в плане прошлой тренировки w — тем же
// расчётом мест, что и в её день (slots; у тренировки недели — записанный
// план). null — упражнения в её плане нет: например, его место посреди
// упражнения занял запасной.
function plannedSets(store, w, exerciseId) {
  const e = slots(store, w.session, w.date, w.id).items.flatMap((it) => it.exercises).find((x) => x.id === exerciseId);
  return e ? e.sets : null;
}

export function suggestWeight(store, exerciseId, targetReps, date, intro, currentId = null) {
  const ex = EXERCISES[exerciseId];
  const recent = recentWorkouts(store, exerciseId, date, currentId, GROW_AFTER)
    .map((w) => ({ planned: plannedSets(store, w, exerciseId), sets: setsOf(w, exerciseId).filter((s) => s.weightKg !== null) }));
  const last = recent[0]?.sets ?? [];
  if (last.length === 0) {
    return { weightKg: ex.startKg, reason: ex.startKg === null ? 'подбор: начни с самого лёгкого веса' : 'стартовый вес' };
  }
  const top = (sets) => Math.max(...sets.map((s) => s.weightKg));
  const base = top(last);
  // Тренировка засчитана для шага: тот же вес, сделаны все подходы её плана
  // и в каждом — целевое число повторов.
  const full = ({ planned, sets }) => planned !== null && sets.length >= planned && top(sets) === base
    && sets.every((s) => s.reps !== null && s.reps >= targetReps);
  if (!intro && recent.length === GROW_AFTER && recent.every(full)) {
    const next = Math.round((base + ex.step) * 100) / 100;
    return { weightKg: next, reason: `+${fmtKg(ex.step)}: две тренировки подряд все подходы по ${targetReps}` };
  }
  if (!intro && full(recent[0])) {
    return { weightKg: base, reason: `как в прошлый раз; ещё раз все по ${targetReps} — и вес вырастет` };
  }
  return { weightKg: base, reason: 'как в прошлый раз' };
}

// --- Места тренировки ----------------------------------------------------------

// Упражнения тренировки в виде программы ({ id, sets, reps } и пары). У
// тренировки недели — записанный в неё план, а пока он не записан — состав
// дня по ответу left; у прежней программы — её состав (в вводный период 3
// подхода → 2).
function itemsOf(store, sessionId, date, current, left) {
  const s = SESSIONS[sessionId];
  if (!s.week) {
    const intro = inIntro(store, date);
    const cut = (e) => (intro && e.sets === 3 ? { ...e, sets: 2 } : e);
    return s.items.map((it) => (it.pair ? { pair: it.pair.map(cut) } : cut(it)));
  }
  const plan = current?.plan ?? (left === null ? null : dayPlan(store, date, left, current?.id ?? null));
  if (!plan) throw new Error('Для тренировки недели нужен ответ «сколько ещё раз успеешь»');
  return plan.map((p) => ({ id: p.exercise, sets: p.sets, reps: String(p.reps) }));
}

// Места тренировки без весов: { intro, items: [{ pair: да/нет, exercises:
// [{ id, sets, reps, alternatives: [{ id, sets, reps }], replaces? }] }] }.
// currentId — id идущей тренировки (см. lastSets), если она уже начата.
// Замена: как только в идущей тренировке записан подход запасного, место
// занимает оно (replaces — чьё место) с оставшимися подходами. Отмена этого
// подхода возвращает основное — отдельной отметки о замене в записях нет.
// Весов здесь нет намеренно: этим же расчётом suggestWeight узнаёт план
// прошлых тренировок, и веса не считаются по кругу.
function slots(store, sessionId, date, currentId, left = null) {
  const intro = inIntro(store, date);
  const current = store.workouts.find((w) => w.id === currentId);
  const done = (id) => (current ? current.sets.filter((x) => x.exercise === id).length : 0);
  const one = (e) => {
    const reps = Number.parseInt(e.reps, 10);
    const remaining = Math.max(1, e.sets - done(e.id));
    const alternatives = backupsFor(sessionId, e.id).map((id) => ({ id, sets: remaining, reps }));
    const used = alternatives.find((a) => done(a.id) > 0);
    return used ? { ...used, replaces: e.id, alternatives: [] } : { id: e.id, sets: e.sets, reps, alternatives };
  };
  const items = itemsOf(store, sessionId, date, current, left);
  return { intro, items: items.map((it) => ({ pair: Boolean(it.pair), exercises: (it.pair ?? [it]).map(one) })) };
}

// План тренировки: места (slots) и вес каждого упражнения и запасного —
// у запасного свой, из его истории. left — ответ «сколько ещё раз успеешь»:
// нужен тренировке недели, пока в ней нет записанного плана.
export function planSession(store, sessionId, date, currentId = null, left = null) {
  const s = SESSIONS[sessionId];
  if (!s) throw new Error(`Неизвестная тренировка ${sessionId}`);
  const { intro, items } = slots(store, sessionId, date, currentId, left);
  const weigh = (e) => ({ ...e, ...suggestWeight(store, e.id, e.reps, date, intro, currentId) });
  return {
    sessionId, title: s.title, intro,
    items: items.map((it) => ({
      pair: it.pair,
      exercises: it.exercises.map((e) => ({ ...weigh(e), alternatives: e.alternatives.map(weigh) })),
    })),
  };
}

// План дня в виде для записи в тренировку (startWorkout): места без запасных.
export const planRecord = (plan) => plan.items.flatMap((it) => it.exercises)
  .map((e) => ({ exercise: e.replaces ?? e.id, sets: e.sets, reps: e.reps }));
