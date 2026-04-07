import { describe, expect, test, beforeEach } from "@jest/globals";
import {
  STORAGE_KEY,
  addTodo,
  removeTodo,
  toggleTodo,
  clearDone,
  countStats,
  filterItems,
  parseStoredItems,
  serializeItems,
  loadFromStorage,
  saveToStorage,
  normalizeDueDate,
  normalizeDueTime,
  deadlineToLocalDate,
  isDeadlineInPast,
} from "./todoLogic.js";

const id = () => "id-fixed";
const now = () => 1_700_000_000_000;

/** @returns {{ id: string, text: string, done: boolean, createdAt: number, dueDate: string|null, dueTime: string|null }} */
function item(overrides = {}) {
  return { id: "a", text: "hello", done: false, createdAt: 100, dueDate: null, dueTime: null, ...overrides };
}

describe("addTodo", () => {
  test("добавляет задачу в начало массива", () => {
    const existing = [item({ id: "old" })];
    const next = addTodo(existing, "  New task  ", { id: "new-id", createdAt: 200 });
    expect(next).toHaveLength(2);
    expect(next[0]).toEqual({
      id: "new-id",
      text: "New task",
      done: false,
      createdAt: 200,
      dueDate: null,
      dueTime: null,
    });
    expect(next[1]).toEqual(existing[0]);
  });

  test("пустой или пробельный ввод не меняет массив", () => {
    const existing = [item()];
    expect(addTodo(existing, "", { id: "x", createdAt: 1 })).toBe(existing);
    expect(addTodo(existing, "   ", { id: "x", createdAt: 1 })).toBe(existing);
  });

  test("сохраняет срок dueDate при добавлении", () => {
    const existing = [item({ id: "old" })];
    const next = addTodo(existing, "Task", {
      id: "n",
      createdAt: 1,
      dueDate: "2026-04-15",
    });
    expect(next[0].dueDate).toBe("2026-04-15");
    expect(next[0].dueTime).toBe(null);
  });

  test("сохраняет дату и время", () => {
    const next = addTodo([], "T", {
      id: "1",
      createdAt: 1,
      dueDate: "2026-06-01",
      dueTime: "9:5",
    });
    expect(next[0].dueDate).toBe("2026-06-01");
    expect(next[0].dueTime).toBe("09:05");
  });

  test("время без даты не сохраняется", () => {
    const next = addTodo([], "T", {
      id: "1",
      createdAt: 1,
      dueDate: null,
      dueTime: "14:00",
    });
    expect(next[0].dueTime).toBe(null);
  });
});

describe("normalizeDueTime", () => {
  test("некорректные значения — null", () => {
    expect(normalizeDueTime("")).toBe(null);
    expect(normalizeDueTime("25:00")).toBe(null);
    expect(normalizeDueTime("12:61")).toBe(null);
    expect(normalizeDueTime("12-30")).toBe(null);
  });

  test("валидное время — HH:MM", () => {
    expect(normalizeDueTime("14:30")).toBe("14:30");
    expect(normalizeDueTime("9:05")).toBe("09:05");
    expect(normalizeDueTime("00:00")).toBe("00:00");
    expect(normalizeDueTime("23:59")).toBe("23:59");
  });

  test("секунды отбрасываются в нормализованный вид", () => {
    expect(normalizeDueTime("14:30:00")).toBe("14:30");
  });
});

describe("deadlineToLocalDate / isDeadlineInPast", () => {
  test("без времени — конец календарного дня", () => {
    const d = deadlineToLocalDate("2030-06-10", null);
    expect(d).not.toBeNull();
    expect(d?.getFullYear()).toBe(2030);
    expect(d?.getMonth()).toBe(5);
    expect(d?.getDate()).toBe(10);
    expect(d?.getHours()).toBe(23);
    expect(d?.getMinutes()).toBe(59);
  });

  test("isDeadlineInPast учитывает время", () => {
    const real = Date.now;
    const fixed = new Date("2030-05-01T14:30:00").getTime();
    Date.now = () => fixed;
    try {
      expect(isDeadlineInPast("2030-05-01", "14:29")).toBe(true);
      expect(isDeadlineInPast("2030-05-01", "14:30")).toBe(false);
      expect(isDeadlineInPast("2030-05-01", "14:31")).toBe(false);
    } finally {
      Date.now = real;
    }
  });
});

describe("normalizeDueDate", () => {
  test("некорректные значения — null", () => {
    expect(normalizeDueDate("")).toBe(null);
    expect(normalizeDueDate("2026-13-01")).toBe(null);
    expect(normalizeDueDate("2026-04-31")).toBe(null);
    expect(normalizeDueDate("01-04-2026")).toBe(null);
  });

  test("валидная дата — YYYY-MM-DD", () => {
    expect(normalizeDueDate("2026-04-07")).toBe("2026-04-07");
  });
});

describe("removeTodo", () => {
  test("удаляет задачу по id", () => {
    const items = [item({ id: "1" }), item({ id: "2", text: "b" })];
    expect(removeTodo(items, "1")).toEqual([items[1]]);
  });

  test("неизвестный id — массив без изменений по длине", () => {
    const items = [item({ id: "1" })];
    expect(removeTodo(items, "missing")).toEqual(items);
  });
});

describe("toggleTodo", () => {
  test("переключает done у нужной задачи", () => {
    const items = [item({ id: "1", done: false }), item({ id: "2", done: true })];
    const next = toggleTodo(items, "1");
    expect(next[0].done).toBe(true);
    expect(next[1].done).toBe(true);
  });

  test("повторный вызов возвращает в false", () => {
    const items = [item({ id: "1", done: true })];
    expect(toggleTodo(items, "1")[0].done).toBe(false);
  });
});

describe("countStats", () => {
  test("считает total, active, done", () => {
    expect(countStats([])).toEqual({ total: 0, active: 0, done: 0 });
    expect(
      countStats([
        item({ done: false }),
        item({ id: "b", done: true }),
        item({ id: "c", done: false }),
      ]),
    ).toEqual({ total: 3, active: 2, done: 1 });
  });
});

describe("filterItems", () => {
  const items = [
    item({ id: "1", done: false }),
    item({ id: "2", done: true }),
    item({ id: "3", done: false }),
  ];

  test("all — все элементы", () => {
    expect(filterItems(items, "all")).toEqual(items);
  });

  test("active — только не выполненные", () => {
    expect(filterItems(items, "active").map((x) => x.id)).toEqual(["1", "3"]);
  });

  test("done — только выполненные", () => {
    expect(filterItems(items, "done").map((x) => x.id)).toEqual(["2"]);
  });
});

describe("clearDone", () => {
  test("удаляет выполненные", () => {
    const items = [item({ id: "1", done: true }), item({ id: "2", done: false })];
    expect(clearDone(items)).toEqual([items[1]]);
  });
});

describe("parseStoredItems", () => {
  test("null и невалидный JSON — пустой массив", () => {
    expect(parseStoredItems(null, { uid: id, now })).toEqual([]);
    expect(parseStoredItems(undefined, { uid: id, now })).toEqual([]);
    expect(parseStoredItems("not json", { uid: id, now })).toEqual([]);
  });

  test("не массив — пустой массив", () => {
    expect(parseStoredItems(JSON.stringify({ a: 1 }), { uid: id, now })).toEqual([]);
  });

  test("нормализует элементы и отбрасывает пустой text", () => {
    const raw = JSON.stringify([
      { id: "x", text: "  hi  ", done: 1, createdAt: 10 },
      { text: "   ", done: false },
    ]);
    expect(parseStoredItems(raw, { uid: id, now })).toEqual([
      item({ id: "x", text: "hi", done: true, createdAt: 10 }),
    ]);
  });

  test("читает и проверяет dueDate", () => {
    const raw = JSON.stringify([
      { id: "1", text: "a", done: false, createdAt: 1, dueDate: "2026-05-01" },
      { id: "2", text: "b", done: false, createdAt: 1, dueDate: "bad" },
    ]);
    expect(parseStoredItems(raw, { uid: id, now })).toEqual([
      item({ id: "1", text: "a", createdAt: 1, dueDate: "2026-05-01" }),
      item({ id: "2", text: "b", createdAt: 1, dueDate: null }),
    ]);
  });

  test("читает dueTime и сбрасывает время если нет даты", () => {
    const raw = JSON.stringify([
      { id: "1", text: "a", done: false, createdAt: 1, dueDate: "2026-05-01", dueTime: "14:30" },
      { id: "2", text: "b", done: false, createdAt: 1, dueDate: null, dueTime: "10:00" },
    ]);
    expect(parseStoredItems(raw, { uid: id, now })).toEqual([
      item({ id: "1", text: "a", createdAt: 1, dueDate: "2026-05-01", dueTime: "14:30" }),
      item({ id: "2", text: "b", createdAt: 1, dueTime: null }),
    ]);
  });
});

describe("serializeItems / roundtrip", () => {
  test("JSON совпадает после сериализации и парсинга", () => {
    const items = [item({ id: "1" }), item({ id: "2", text: "b", done: true })];
    const back = parseStoredItems(serializeItems(items), { uid: id, now });
    expect(back).toEqual(items);
  });
});

describe("loadFromStorage / saveToStorage", () => {
  /** @type {Record<string, string>} */
  let store;

  beforeEach(() => {
    store = {};
  });

  function getItem(k) {
    return store[k] ?? null;
  }

  function setItem(k, v) {
    store[k] = v;
  }

  test("saveToStorage записывает JSON по ключу", () => {
    const items = [item()];
    saveToStorage(setItem, STORAGE_KEY, items);
    expect(store[STORAGE_KEY]).toBe(serializeItems(items));
  });

  test("loadFromStorage читает то же, что сохранили", () => {
    const items = [item({ id: "1" }), item({ id: "2", done: true })];
    saveToStorage(setItem, STORAGE_KEY, items);
    const loaded = loadFromStorage(getItem, STORAGE_KEY, { uid: id, now });
    expect(loaded).toEqual(items);
  });

  test("отсутствующий ключ — пустой массив", () => {
    expect(loadFromStorage(getItem, STORAGE_KEY, { uid: id, now })).toEqual([]);
  });
});
