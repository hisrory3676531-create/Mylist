import {
  STORAGE_KEY,
  createUid,
  loadFromStorage,
  saveToStorage,
  addTodo,
  removeTodo,
  normalizeDueDate,
  normalizeDueTime,
  clearDone as clearDoneItems,
  filterItems,
  countStats,
  isDeadlineInPast,
} from "./todoLogic.js";

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const dueInput = document.getElementById("todo-due");
const timeInput = document.getElementById("todo-time");
const dueDateTrigger = document.getElementById("due-date-trigger");
const dueDatePop = document.getElementById("due-date-pop");
const dueTimeTrigger = document.getElementById("due-time-trigger");
const dueTimePop = document.getElementById("due-time-pop");
const listEl = document.getElementById("list");
const counterEl = document.getElementById("counter");
const emptyEl = document.getElementById("empty");
const clearDoneBtn = document.getElementById("clear-done");

const filterButtons = Array.from(document.querySelectorAll("[data-filter]"));

/** @type {"all"|"active"|"done"} */
let filter = "all";

/** @type {{id:string,text:string,done:boolean,createdAt:number,dueDate:string|null,dueTime:string|null}[]} */
let items = loadFromStorage((k) => localStorage.getItem(k), STORAGE_KEY);

const MSG_DEADLINE_PAST =
  "Этот срок уже в прошлом. Укажите будущую дату и время (сегодня — время позже текущего, или день без времени до конца сегодняшнего дня).";

const MONTHS_RU = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** @param {string} iso YYYY-MM-DD */
function formatDdMmYyyy(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${pad2(d)}.${pad2(m)}.${y}`;
}

function daysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}

function syncComposerTriggers() {
  const tText = dueDateTrigger?.querySelector(".pick-trigger__text");
  const tmText = dueTimeTrigger?.querySelector(".pick-trigger__text");
  if (tText instanceof HTMLElement) {
    const ph = tText.dataset.placeholder || "дд.мм.гггг";
    tText.textContent = dueInput.value ? formatDdMmYyyy(dueInput.value) : ph;
  }
  if (tmText instanceof HTMLElement) {
    const ph = tmText.dataset.placeholder || "—:—";
    tmText.textContent = timeInput.value || ph;
  }
}

function closeDatePop() {
  if (dueDatePop instanceof HTMLElement) dueDatePop.hidden = true;
  dueDateTrigger?.setAttribute("aria-expanded", "false");
}

function closeTimePop() {
  if (dueTimePop instanceof HTMLElement) dueTimePop.hidden = true;
  dueTimeTrigger?.setAttribute("aria-expanded", "false");
}

function fillYearOptions() {
  const sel = document.getElementById("pick-year");
  if (!(sel instanceof HTMLSelectElement)) return;
  const yNow = new Date().getFullYear();
  sel.innerHTML = "";
  for (let y = yNow; y <= yNow + 8; y++) {
    const o = document.createElement("option");
    o.value = String(y);
    o.textContent = String(y);
    sel.appendChild(o);
  }
}

function fillMonthOptions() {
  const sel = document.getElementById("pick-month");
  if (!(sel instanceof HTMLSelectElement)) return;
  sel.innerHTML = "";
  MONTHS_RU.forEach((label, i) => {
    const o = document.createElement("option");
    o.value = String(i + 1);
    o.textContent = label;
    sel.appendChild(o);
  });
}

function fillDayOptions(year, month1to12) {
  const sel = document.getElementById("pick-day");
  if (!(sel instanceof HTMLSelectElement)) return;
  const max = daysInMonth(year, month1to12);
  const prev = Number(sel.value) || 1;
  sel.innerHTML = "";
  for (let d = 1; d <= max; d++) {
    const o = document.createElement("option");
    o.value = String(d);
    o.textContent = pad2(d);
    sel.appendChild(o);
  }
  sel.value = String(Math.min(prev, max));
}

function openDatePop() {
  closeTimePop();
  let y;
  let m;
  let d;
  if (dueInput.value) {
    const p = dueInput.value.split("-").map(Number);
    y = p[0];
    m = p[1];
    d = p[2];
  } else {
    const n = new Date();
    y = n.getFullYear();
    m = n.getMonth() + 1;
    d = n.getDate();
  }
  fillYearOptions();
  fillMonthOptions();
  const ySel = document.getElementById("pick-year");
  const mSel = document.getElementById("pick-month");
  if (ySel instanceof HTMLSelectElement) ySel.value = String(y);
  if (mSel instanceof HTMLSelectElement) mSel.value = String(m);
  const yNum = Number(ySel instanceof HTMLSelectElement ? ySel.value : y);
  const mNum = Number(mSel instanceof HTMLSelectElement ? mSel.value : m);
  fillDayOptions(yNum, mNum);
  const dSel = document.getElementById("pick-day");
  if (dSel instanceof HTMLSelectElement) {
    const max = daysInMonth(yNum, mNum);
    dSel.value = String(Math.min(d, max));
  }
  if (dueDatePop instanceof HTMLElement) dueDatePop.hidden = false;
  dueDateTrigger?.setAttribute("aria-expanded", "true");
}

function refreshDayAfterYm() {
  const ySel = document.getElementById("pick-year");
  const mSel = document.getElementById("pick-month");
  if (!(ySel instanceof HTMLSelectElement) || !(mSel instanceof HTMLSelectElement)) return;
  const y = Number(ySel.value);
  const m = Number(mSel.value);
  fillDayOptions(y, m);
}

function openTimePop() {
  closeDatePop();
  if (!(dueInput instanceof HTMLInputElement) || dueInput.value === "") {
    window.alert("Сначала выберите дату.");
    return;
  }
  const hSel = document.getElementById("pick-hour");
  const mSel = document.getElementById("pick-minute");
  if (!(hSel instanceof HTMLSelectElement) || !(mSel instanceof HTMLSelectElement)) return;
  hSel.innerHTML = "";
  for (let h = 0; h < 24; h++) {
    const o = document.createElement("option");
    o.value = pad2(h);
    o.textContent = pad2(h);
    hSel.appendChild(o);
  }
  mSel.innerHTML = "";
  for (let mi = 0; mi < 60; mi++) {
    const o = document.createElement("option");
    o.value = pad2(mi);
    o.textContent = pad2(mi);
    mSel.appendChild(o);
  }
  let hh = "00";
  let mm = "00";
  if (timeInput.value) {
    const p = timeInput.value.split(":");
    hh = p[0] || "00";
    mm = (p[1] || "00").slice(0, 2);
  } else {
    const n = new Date();
    hh = pad2(n.getHours());
    mm = pad2(n.getMinutes());
  }
  hSel.value = hh.length === 1 ? pad2(Number(hh)) : hh;
  mSel.value = mm.length === 1 ? pad2(Number(mm)) : mm;
  if (dueTimePop instanceof HTMLElement) dueTimePop.hidden = false;
  dueTimeTrigger?.setAttribute("aria-expanded", "true");
}

function wireComposerPickers() {
  dueDateTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (dueDatePop instanceof HTMLElement && !dueDatePop.hidden) {
      closeDatePop();
      return;
    }
    openDatePop();
  });

  dueTimeTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (dueTimePop instanceof HTMLElement && !dueTimePop.hidden) {
      closeTimePop();
      return;
    }
    openTimePop();
  });

  document.getElementById("pick-year")?.addEventListener("change", refreshDayAfterYm);
  document.getElementById("pick-month")?.addEventListener("change", refreshDayAfterYm);

  document.getElementById("pick-date-apply")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const ySel = document.getElementById("pick-year");
    const mSel = document.getElementById("pick-month");
    const dSel = document.getElementById("pick-day");
    if (!(ySel instanceof HTMLSelectElement) || !(mSel instanceof HTMLSelectElement) || !(dSel instanceof HTMLSelectElement)) return;
    const y = Number(ySel.value);
    const mo = Number(mSel.value);
    const d = Number(dSel.value);
    const iso = `${y}-${pad2(mo)}-${pad2(d)}`;
    if (normalizeDueDate(iso) === null) {
      window.alert("Некорректная дата.");
      return;
    }
    const tProbe = timeInput.value || null;
    if (isDeadlineInPast(iso, tProbe)) {
      window.alert(MSG_DEADLINE_PAST);
      return;
    }
    if (dueInput instanceof HTMLInputElement) dueInput.value = iso;
    syncComposerTriggers();
    closeDatePop();
  });

  document.getElementById("pick-date-clear")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (dueInput instanceof HTMLInputElement) dueInput.value = "";
    if (timeInput instanceof HTMLInputElement) timeInput.value = "";
    syncComposerTriggers();
    closeDatePop();
  });

  document.getElementById("pick-time-apply")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const hSel = document.getElementById("pick-hour");
    const mSel = document.getElementById("pick-minute");
    if (!(hSel instanceof HTMLSelectElement) || !(mSel instanceof HTMLSelectElement)) return;
    const hhmm = `${hSel.value}:${mSel.value}`;
    const tNorm = normalizeDueTime(hhmm);
    if (tNorm === null) {
      window.alert("Некорректное время.");
      return;
    }
    const dIso = dueInput instanceof HTMLInputElement ? dueInput.value : "";
    if (isDeadlineInPast(dIso, tNorm)) {
      window.alert(MSG_DEADLINE_PAST);
      return;
    }
    if (timeInput instanceof HTMLInputElement) timeInput.value = tNorm;
    syncComposerTriggers();
    closeTimePop();
  });

  document.getElementById("pick-time-clear")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (timeInput instanceof HTMLInputElement) timeInput.value = "";
    syncComposerTriggers();
    closeTimePop();
  });

  document.addEventListener("mousedown", (ev) => {
    const el = ev.target instanceof Element ? ev.target : null;
    if (!el) return;
    if (
      el.closest("#due-date-pop") ||
      el.closest("#due-date-trigger") ||
      el.closest("#due-time-pop") ||
      el.closest("#due-time-trigger")
    ) {
      return;
    }
    closeDatePop();
    closeTimePop();
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      closeDatePop();
      closeTimePop();
    }
  });
}

/**
 * @param {string} raw
 * @returns {{ dueDate: string|null, dueTime: string|null } | { error: "date" | "time" }}
 */
function parseDueFromPrompt(raw) {
  const trimmed = raw.trim();
  if (trimmed === "") return { dueDate: null, dueTime: null };
  const parts = trimmed.split(/\s+/);
  const nextDate = normalizeDueDate(parts[0]);
  if (nextDate === null) return { error: "date" };
  if (parts.length === 1) return { dueDate: nextDate, dueTime: null };
  const timePart = parts.slice(1).join(" ");
  const nextTime = normalizeDueTime(timePart);
  if (nextTime === null) return { error: "time" };
  return { dueDate: nextDate, dueTime: nextTime };
}

function escapeHtml(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/**
 * @param {string} iso
 * @returns {{ weekday: string, dateLine: string }}
 */
function formatDueLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "long" }).format(dt);
  const dateLine = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
  return { weekday, dateLine };
}

/**
 * @param {string|null|undefined} iso
 * @param {string|null|undefined} dueTime
 * @param {boolean} done
 */
function isPastDue(iso, dueTime, done) {
  if (!iso || done) return false;
  const [y, m, d] = iso.split("-").map(Number);
  if (dueTime) {
    const [hh, mm] = dueTime.split(":").map(Number);
    const due = new Date(y, m - 1, d, hh, mm, 0, 0);
    return due.getTime() < Date.now();
  }
  const due = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  return due < today;
}

/**
 * @param {{ id: string, text: string, done: boolean, dueDate: string|null, dueTime: string|null }} item
 */
function renderDueBadge(item) {
  const iso = item.dueDate;
  if (!iso) return "";
  const { weekday, dateLine } = formatDueLabel(iso);
  const past = isPastDue(iso, item.dueTime, item.done);
  const cls = past ? "due-badge due-badge--past" : "due-badge";
  const safeWeek = escapeHtml(weekday);
  const safeDate = escapeHtml(dateLine);
  const timeStr = item.dueTime ? escapeHtml(item.dueTime) : "";
  const timeBlock = item.dueTime
    ? `<span class="due-badge__time">${timeStr}</span>`
    : "";
  return `
        <button type="button" class="${cls}" data-action="due" aria-label="Изменить срок выполнения">
          <span class="due-badge__weekday">${safeWeek}</span>
          <span class="due-badge__date">${safeDate}</span>
          ${timeBlock}
        </button>
      `.trim();
}

function setFilter(next) {
  filter = next;
  for (const btn of filterButtons) {
    const on = btn.dataset.filter === filter;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  render();
}

function visibleItems() {
  return filterItems(items, filter);
}

function render() {
  const { total: all, active, done } = countStats(items);

  counterEl.textContent = all === 0 ? "Пусто" : `Активные: ${active} • Выполненные: ${done} • Всего: ${all}`;
  clearDoneBtn.disabled = done === 0;

  const visible = visibleItems();
  listEl.innerHTML = visible.map(renderItem).join("");
  emptyEl.hidden = all !== 0;
}

/**
 * @param {{ id: string, text: string, done: boolean, dueDate: string|null, dueTime: string|null }} item
 */
function renderItem(item) {
  const safe = escapeHtml(item.text);
  const safeId = escapeHtml(item.id);
  const dueBlock = renderDueBadge(item);
  return `
      <li class="item" data-id="${safeId}">
        <button class="check" type="button" data-action="toggle" data-done="${item.done ? "true" : "false"}" aria-label="Отметить выполненной">
          ${item.done ? checkIcon() : ""}
        </button>
        <div class="item-main">
          <p class="text" data-action="toggle" data-done="${item.done ? "true" : "false"}" title="Нажмите, чтобы отметить">${safe}</p>
          ${dueBlock}
        </div>
        <div class="actions" aria-label="Действия">
          <button class="icon-btn" type="button" data-action="edit" aria-label="Редактировать">
            ${pencilIcon()}
          </button>
          <button class="icon-btn danger" type="button" data-action="remove" aria-label="Удалить">
            ${trashIcon()}
          </button>
        </div>
      </li>
    `.trim();
}

function save() {
  saveToStorage((k, v) => localStorage.setItem(k, v), STORAGE_KEY, items);
}

function updateItem(id, patch) {
  const idx = items.findIndex((x) => x.id === id);
  if (idx === -1) return;
  items[idx] = { ...items[idx], ...patch };
  save();
  render();
}

function removeItem(id) {
  items = removeTodo(items, id);
  save();
  render();
}

function addItem(text, dueDateVal, dueTimeVal) {
  const d = dueDateVal && String(dueDateVal).trim() !== "" ? dueDateVal : null;
  const t = dueTimeVal && String(dueTimeVal).trim() !== "" ? dueTimeVal : null;
  const next = addTodo(items, text, {
    id: createUid(),
    createdAt: Date.now(),
    dueDate: d,
    dueTime: t,
  });
  if (next === items) return;
  items = next;
  save();
  render();
}

function clearDone() {
  const before = items.length;
  items = clearDoneItems(items);
  if (items.length !== before) save();
  render();
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = input.value;
  if (dueInput instanceof HTMLInputElement && timeInput instanceof HTMLInputElement) {
    if (!dueInput.value && timeInput.value) timeInput.value = "";
    if (dueInput.value && isDeadlineInPast(dueInput.value, timeInput.value || null)) {
      window.alert(MSG_DEADLINE_PAST);
      return;
    }
  }
  const timeVal = timeInput instanceof HTMLInputElement ? timeInput.value : "";
  addItem(value, dueInput instanceof HTMLInputElement ? dueInput.value : "", timeVal);
  input.value = "";
  if (dueInput instanceof HTMLInputElement) dueInput.value = "";
  if (timeInput instanceof HTMLInputElement) timeInput.value = "";
  syncComposerTriggers();
  closeDatePop();
  closeTimePop();
  input.focus();
});

for (const btn of filterButtons) {
  btn.addEventListener("click", () => setFilter(btn.dataset.filter));
}

clearDoneBtn.addEventListener("click", clearDone);

listEl.addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  const li = target.closest("[data-id]");
  if (!li) return;
  const id = li.getAttribute("data-id");
  if (!id) return;

  const actionEl = target.closest("[data-action]");
  const action = actionEl?.getAttribute("data-action");
  if (!action) return;

  if (action === "toggle") {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    updateItem(id, { done: !item.done });
    return;
  }

  if (action === "remove") {
    removeItem(id);
    return;
  }

  if (action === "due") {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    const def =
      item.dueDate != null ? `${item.dueDate}${item.dueTime ? ` ${item.dueTime}` : ""}` : "";
    const raw = prompt(
      "Срок: ГГГГ-ММ-ДД или ГГГГ-ММ-ДД ЧЧ:ММ (24 ч). Пусто — без срока.",
      def,
    );
    if (raw === null) return;
    const trimmed = raw.trim();
    if (trimmed === "") {
      updateItem(id, { dueDate: null, dueTime: null });
      return;
    }
    const parsed = parseDueFromPrompt(trimmed);
    if ("error" in parsed) {
      window.alert(
        parsed.error === "date"
          ? "Неверная дата. Сначала укажите ГГГГ-ММ-ДД."
          : "Неверное время. Используйте ЧЧ:ММ (например 14:30).",
      );
      return;
    }
    if (isDeadlineInPast(parsed.dueDate, parsed.dueTime)) {
      window.alert(MSG_DEADLINE_PAST);
      return;
    }
    updateItem(id, { dueDate: parsed.dueDate, dueTime: parsed.dueTime });
    return;
  }

  if (action === "edit") {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    const next = prompt("Редактировать задачу:", item.text);
    if (next === null) return;
    const clean = next.trim();
    if (!clean) {
      removeItem(id);
      return;
    }
    updateItem(id, { text: clean });
  }
});

function checkIcon() {
  return `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M9.2 16.6 4.9 12.3l1.4-1.4 2.9 2.9 8.5-8.5 1.4 1.4z"></path>
      </svg>
    `.trim();
}

function pencilIcon() {
  return `
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M3 17.25V21h3.75L17.8 9.95l-3.75-3.75L3 17.25zm2.92 2.33H5v-.92l9.06-9.06.92.92L5.92 19.58zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"></path>
      </svg>
    `.trim();
}

function trashIcon() {
  return `
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M6 7h12l-1 14H7L6 7zm3-3h6l1 2H8l1-2z"></path>
      </svg>
    `.trim();
}

wireComposerPickers();
syncComposerTriggers();
render();
input.focus();
