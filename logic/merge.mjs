// Объединение двух версий записей Евы — неприкосновенная зона (конституция
// 3.2). Одно правило на всё: восстановление из файла копии (restore.mjs) и
// приём записей в Google-таблице (инструменты/облако — скрипт таблицы
// собирается вместе с этим файлом, поэтому здесь нет import и всё пишется
// так, чтобы работало и в Google).
//
// К записям current добавляется то, чего в них нет; из current ничего не
// пропадает:
// - тренировка, которой нет, — добавляется;
// - та же тренировка (тот же id): если одна версия — начало другой (те же
//   подходы, у другой — ещё), берётся более полная; если различаются иначе —
//   остаётся версия current, а расхождение сообщается;
// - взвешивание добавляется, если нет такого же (дата и вес);
// - запись дорожки добавляется, если нет такой же (все поля).
// Повторное объединение с тем же ничего не меняет.
//
// → { store, added: { workouts, sets, bodyWeights, treadmill }, conflicts: [id] }
export function mergeStores(current, incoming) {
  const sameSet = (a, b) => a.exercise === b.exercise && a.weightKg === b.weightKg && a.reps === b.reps && a.at === b.at;
  const isPrefix = (short, long) => short.length <= long.length && short.every((s, i) => sameSet(s, long[i]));
  const sameTreadmill = (a, b) => a.date === b.date && a.at === b.at && a.seconds === b.seconds && a.km === b.km && a.runMinutes === b.runMinutes;

  const workouts = current.workouts.slice();
  const index = new Map(workouts.map((w, i) => [w.id, i]));
  const added = { workouts: 0, sets: 0, bodyWeights: 0, treadmill: 0 };
  const conflicts = [];

  for (const w of incoming.workouts) {
    const i = index.get(w.id);
    if (i === undefined) {
      index.set(w.id, workouts.length);
      workouts.push(w);
      added.workouts += 1;
      added.sets += w.sets.length;
      continue;
    }
    const mine = workouts[i];
    if (isPrefix(w.sets, mine.sets)) {
      if (w.finished && !mine.finished) workouts[i] = { ...mine, finished: true };
    } else if (isPrefix(mine.sets, w.sets)) {
      added.sets += w.sets.length - mine.sets.length;
      workouts[i] = { ...w, finished: w.finished || mine.finished };
    } else {
      conflicts.push(w.id);
    }
  }

  const bodyWeights = current.bodyWeights.slice();
  for (const b of incoming.bodyWeights) {
    if (!bodyWeights.some((x) => x.date === b.date && x.kg === b.kg)) {
      bodyWeights.push(b);
      added.bodyWeights += 1;
    }
  }

  const treadmill = current.treadmill.slice();
  for (const t of incoming.treadmill) {
    if (!treadmill.some((x) => sameTreadmill(x, t))) {
      treadmill.push(t);
      added.treadmill += 1;
    }
  }

  return { store: { ...current, workouts, bodyWeights, treadmill }, added, conflicts };
}
