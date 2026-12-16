// Восстановление из файла копии — неприкосновенная зона (конституция 3.2).
//
// Копия ДОБАВЛЯЕТСЯ к записям в телефоне, а не заменяет их: из телефона
// ничего не пропадает ни при каком файле. Правила объединения — merge.mjs
// (те же, что у приёма записей в Google-таблице). Копия старой версии 1
// читается той же проверкой и переводится в версию 2 (migrate).

import { migrate, validateStore } from './records.mjs';
import { mergeStores } from './merge.mjs';

// Текст файла → записи. Ошибка — если файл не копия или повреждён (та же
// проверка, что при открытии приложения).
export function readBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Это не файл копии записей: не читается как данные.');
  }
  if (raw === null || typeof raw !== 'object') throw new Error('Это не файл копии записей.');
  return migrate(raw);
}

// → { store, added: { workouts, sets, bodyWeights, treadmill }, conflicts: [id] }
export function mergeBackup(current, incoming) {
  const r = mergeStores(current, incoming);
  const problems = validateStore(r.store);
  if (problems.length) throw new Error(`Копия не добавлена — получилась запись с ошибкой: ${problems.join('; ')}`);
  return r;
}
