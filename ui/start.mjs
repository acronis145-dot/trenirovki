// Главный экран: «сколько ещё раз успеешь?» и тренировка на сегодня (Р-51).

import { SESSIONS } from '../data/program.mjs';
import { planSession, mainPart } from '../logic/plan.mjs';
import { doneThisWeek, activeWorkout } from '../logic/records.mjs';
import { todayLocal, daysBetween } from '../logic/week.mjs';
import { lastBackupDate } from '../logic/storage.mjs';
import { state, phone } from './state.mjs';
import { h, go, fmtDate, minutesText } from './dom.mjs';

// Safari стирает данные сайта, который не открывали 7 дней; приложение с
// экрана «Домой» это не касается.
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const installHint = () => (installed() ? null : h('p', { class: 'banner' },
  'Добавь приложение на экран «Домой»: Поделиться → «На экран „Домой“». Иначе Safari может стереть записи, если не открывать его 7 дней.'));

const BACKUP_EVERY_DAYS = 7;

function backupHint() {
  const { store } = state;
  if (store.workouts.length === 0 && store.bodyWeights.length === 0 && store.treadmill.length === 0) return null;
  const last = lastBackupDate(phone);
  if (last && daysBetween(last, todayLocal()) < BACKUP_EVERY_DAYS) return null;
  return h('a', { class: 'banner', href: '#/backup' },
    last ? `Копия записей не сохранялась с ${fmtDate(last)} — сохрани` : 'Копия записей ещё ни разу не сохранялась — сохрани');
}

// Ответ «сколько ещё раз успеешь» — до первого подхода состав дня считается
// по нему; с первым подходом план записывается в тренировку. Это подсказка
// на сегодня, не запись: сбой здесь ничего не ломает — приложение спросит ещё
// раз.
const ANSWER_KEY = 'eva-trainings.answer';
export function todayAnswer(date) {
  try {
    const v = JSON.parse(phone.getItem(ANSWER_KEY) ?? 'null');
    return v?.date === date && [1, 2, 3].includes(v.left) ? v.left : null;
  } catch { return null; }
}
function saveAnswer(date, left) {
  try { phone.setItem(ANSWER_KEY, JSON.stringify({ date, left })); } catch { /* спросит ещё раз */ }
}

const CHOICES = [
  [1, 'Только сегодня', 'одна тренировка на неделе'],
  [2, 'Сегодня и ещё раз', 'две тренировки на неделе'],
  [3, 'Сегодня и ещё два', 'три тренировки на неделе'],
];

const TILES = [
  ['#/run', 'Дорожка', 'записать ходьбу и бег', 'wide'],
  ['#/history', 'История', 'все тренировки'],
  ['#/progress', 'Прогресс', 'графики весов'],
  ['#/weight', 'Вес тела', 'средний за неделю'],
  ['#/backup', 'Копия', 'сохранить записи'],
];

// Сделанное на этой неделе — точками: одна точка — одна тренировка.
function weekLine(done) {
  return h('div', { class: 'week' },
    h('span', { class: 'eyebrow' }, 'Эта неделя'),
    h('span', { class: 'week-dots', 'aria-label': `Тренировок на этой неделе: ${done.length}` },
      [0, 1, 2].map((i) => h('i', { class: i < done.length ? 'on' : '' }))),
    h('span', { class: 'muted small' }, done.length ? `тренировок: ${done.length}` : 'пока ни одной'));
}

const exercisesText = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'упражнение' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'упражнения' : 'упражнений'}`;

// Тренировка на сегодня по ответу: состав, подходы, время; на неделе всё
// сделано — отдых.
function todayCard(plan) {
  const all = plan.items.flatMap((it) => it.exercises);
  const essential = mainPart(plan);
  if (all.length === 0) {
    return h('div', { class: 'card hero' },
      h('span', { class: 'hero-title' }, 'Сегодня — отдых'),
      h('span', { class: 'muted' }, 'Всё, что было на этой неделе, уже сделано.'));
  }
  return h('div', { class: 'card hero' },
    h('span', { class: 'eyebrow' }, 'Сегодня'),
    h('span', { class: 'hero-title' }, 'Тренировка на всё тело'),
    h('span', { class: 'muted' }, `${exercisesText(all.length)} · подходов ${all.reduce((n, e) => n + e.sets, 0)} · ${minutesText(plan)}`),
    essential.items.length < plan.items.length ? h('span', { class: 'muted small' }, `главное — ${minutesText(essential)}, остальное — по силам`) : null);
}

export function startScreen(selected) {
  const today = todayLocal();
  const going = activeWorkout(state.store, today);
  const resume = going && going.sets.length > 0 ? going : null;
  const done = doneThisWeek(state.store, today);
  // Идёт тренировка — её и продолжать: новый расчёт дня только сбил бы с толку.
  const plan = selected && !resume ? planSession(state.store, 'W', today, null, selected) : null;
  const canStart = plan && plan.items.length > 0;
  return [
    installHint(),
    backupHint(),
    weekLine(done),
    resume ? h('a', { class: 'card hero', href: `#/w/${resume.session}` },
      h('span', { class: 'eyebrow' }, 'Идёт тренировка'),
      h('span', { class: 'hero-title' }, SESSIONS[resume.session].title),
      h('span', { class: 'accent' }, `Продолжить · подходов: ${resume.sets.length}`)) : null,
    resume ? null : [
      h('h1', {}, 'Сколько ещё раз успеешь на этой неделе?'),
      h('p', { class: 'muted' }, 'Считая сегодня — тренировка подстроится.'),
      h('div', { class: 'choices', role: 'group', 'aria-label': 'Сколько раз' },
        CHOICES.map(([n, title, sub]) => h('button', {
          class: 'choice', type: 'button', 'aria-pressed': String(selected === n),
          onclick: () => go(`#/start/${n}`),
        }, h('span', { class: 'num' }, n), h('span', { class: 'label' }, h('b', {}, title), h('span', { class: 'muted small' }, sub))))),
      plan ? todayCard(plan) : null,
    ],
    h('nav', { class: 'tiles' }, TILES.map(([href, title, sub, wide]) => h('a', { class: wide ? `tile ${wide}` : 'tile', href },
      h('b', {}, title), h('span', { class: 'muted small' }, sub)))),
    canStart ? h('div', { class: 'action-bar' },
      h('button', { class: 'primary', type: 'button', onclick: () => { saveAnswer(today, selected); go('#/w/W'); } }, 'Начать')) : null,
  ];
}
