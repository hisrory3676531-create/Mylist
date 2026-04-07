/**
 * @typedef {{ id: string, text: string, done: boolean, createdAt: number, dueDate: string|null, dueTime: string|null }} TodoItem
 * @typedef {"all"|"active"|"done"} TodoFilter
 */

export const STORAGE_KEY = "todo-app.items.v1";

/**
 * @param {unknown} value
 * @returns {string|null}
 */
export function normalizeDueDate(value) {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const y = Number(s.slice(0, 4));
  const mo = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return s;
}

/**
 * @param {unknown} value
 * @returns {string|null} HH:MM (24h) или null
 */
/**
 * Момент дедлайна в локальной зоне. Без времени — конец календарного дня (23:59:59.999).
 * @param {string|null|undefined} dueDate
 * @param {string|null|undefined} dueTime
 * @returns {Date|null}
 */
export function deadlineToLocalDate(dueDate, dueTime) {
  const dNorm = normalizeDueDate(dueDate);
  if (!dNorm) return null;
  const [y, m, d] = dNorm.split("-").map(Number);
  const tNorm = dueTime ? normalizeDueTime(dueTime) : null;
  if (tNorm) {
    const [hh, mm] = tNorm.split(":").map(Number);
    return new Date(y, m - 1, d, hh, mm, 0, 0);
  }
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

/**
 * Срок уже прошёл (раньше текущего момента).
 * @param {string|null|undefined} dueDate
 * @param {string|null|undefined} dueTime
 */
export function isDeadlineInPast(dueDate, dueTime) {
  const t = deadlineToLocalDate(dueDate, dueTime);
  if (!t) return false;
  return t.getTime() < Date.now();
}

export function normalizeDueTime(value) {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function createUid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * @param {string|null|undefined} raw
 * @param {{ uid?: () => string, now?: () => number }} [deps]
 * @returns {TodoItem[]}
 */
export function parseStoredItems(raw, deps = {}) {
  const uid = deps.uid ?? createUid;
  const now = deps.now ?? (() => Date.now());
  try {
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === "object")
      .map((x) => {
        const dueDate = normalizeDueDate(x.dueDate);
        let dueTime = normalizeDueTime(x.dueTime);
        if (!dueDate) dueTime = null;
        return {
          id: String(x.id ?? uid()),
          text: String(x.text ?? "").trim(),
          done: Boolean(x.done),
          createdAt: Number.isFinite(Number(x.createdAt)) ? Number(x.createdAt) : now(),
          dueDate,
          dueTime,
        };
      })
      .filter((x) => x.text.length > 0);
  } catch {
    return [];
  }
}

/**
 * @param {TodoItem[]} items
 * @returns {string}
 */
export function serializeItems(items) {
  return JSON.stringify(items);
}

/**
 * @param {TodoItem[]} items
 * @param {string} text
 * @param {{ id: string, createdAt: number, dueDate?: string|null, dueTime?: string|null }} meta
 * @returns {TodoItem[]}
 */
export function addTodo(items, text, meta) {
  const clean = text.trim();
  if (!clean) return items;
  const dueDate = normalizeDueDate(meta.dueDate);
  const dueTime = dueDate ? normalizeDueTime(meta.dueTime) : null;
  const next = { id: meta.id, text: clean, done: false, createdAt: meta.createdAt, dueDate, dueTime };
  return [next, ...items];
}

/**
 * @param {TodoItem[]} items
 * @param {string} id
 * @returns {TodoItem[]}
 */
export function removeTodo(items, id) {
  return items.filter((x) => x.id !== id);
}

/**
 * @param {TodoItem[]} items
 * @param {string} id
 * @returns {TodoItem[]}
 */
export function toggleTodo(items, id) {
  return items.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
}

/**
 * @param {TodoItem[]} items
 * @returns {TodoItem[]}
 */
export function clearDone(items) {
  return items.filter((x) => !x.done);
}

/**
 * @param {TodoItem[]} items
 * @returns {{ total: number, active: number, done: number }}
 */
export function countStats(items) {
  const total = items.length;
  const done = items.reduce((acc, x) => acc + (x.done ? 1 : 0), 0);
  return { total, active: total - done, done };
}

/**
 * @param {TodoItem[]} items
 * @param {TodoFilter} filter
 * @returns {TodoItem[]}
 */
export function filterItems(items, filter) {
  if (filter === "active") return items.filter((x) => !x.done);
  if (filter === "done") return items.filter((x) => x.done);
  return items;
}

/**
 * @param {(key: string) => string | null} getItem
 * @param {string} key
 * @param {{ uid?: () => string, now?: () => number }} [deps]
 * @returns {TodoItem[]}
 */
export function loadFromStorage(getItem, key, deps) {
  return parseStoredItems(getItem(key), deps);
}

/**
 * @param {(key: string, value: string) => void} setItem
 * @param {string} key
 * @param {TodoItem[]} items
 */
export function saveToStorage(setItem, key, items) {
  setItem(key, serializeItems(items));
}
