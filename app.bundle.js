(() => {
  // todoLogic.js
  var STORAGE_KEY = "todo-app.items.v1";
  function normalizeDueDate(value) {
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
  function normalizeDueTime(value) {
    if (value == null || value === "") return null;
    const s = String(value).trim();
    const m = /^(\d{1,2}):(\d{1,2})(?::(\d{2}))?$/.exec(s);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  function createUid() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function parseStoredItems(raw, deps = {}) {
    const uid = deps.uid ?? createUid;
    const now = deps.now ?? (() => Date.now());
    try {
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((x) => x && typeof x === "object").map((x) => {
        const dueDate = normalizeDueDate(x.dueDate);
        let dueTime = normalizeDueTime(x.dueTime);
        if (!dueDate) dueTime = null;
        return {
          id: String(x.id ?? uid()),
          text: String(x.text ?? "").trim(),
          done: Boolean(x.done),
          createdAt: Number.isFinite(Number(x.createdAt)) ? Number(x.createdAt) : now(),
          dueDate,
          dueTime
        };
      }).filter((x) => x.text.length > 0);
    } catch {
      return [];
    }
  }
  function serializeItems(items2) {
    return JSON.stringify(items2);
  }
  function addTodo(items2, text, meta) {
    const clean = text.trim();
    if (!clean) return items2;
    const dueDate = normalizeDueDate(meta.dueDate);
    const dueTime = dueDate ? normalizeDueTime(meta.dueTime) : null;
    const next = { id: meta.id, text: clean, done: false, createdAt: meta.createdAt, dueDate, dueTime };
    return [next, ...items2];
  }
  function removeTodo(items2, id) {
    return items2.filter((x) => x.id !== id);
  }
  function clearDone(items2) {
    return items2.filter((x) => !x.done);
  }
  function countStats(items2) {
    const total = items2.length;
    const done = items2.reduce((acc, x) => acc + (x.done ? 1 : 0), 0);
    return { total, active: total - done, done };
  }
  function filterItems(items2, filter2) {
    if (filter2 === "active") return items2.filter((x) => !x.done);
    if (filter2 === "done") return items2.filter((x) => x.done);
    return items2;
  }
  function loadFromStorage(getItem, key, deps) {
    return parseStoredItems(getItem(key), deps);
  }
  function saveToStorage(setItem, key, items2) {
    setItem(key, serializeItems(items2));
  }

  // app.js
  var form = document.getElementById("todo-form");
  var input = document.getElementById("todo-input");
  var dueInput = document.getElementById("todo-due");
  var timeInput = document.getElementById("todo-time");
  var listEl = document.getElementById("list");
  var counterEl = document.getElementById("counter");
  var emptyEl = document.getElementById("empty");
  var clearDoneBtn = document.getElementById("clear-done");
  var filterButtons = Array.from(document.querySelectorAll("[data-filter]"));
  var filter = "all";
  var items = loadFromStorage((k) => localStorage.getItem(k), STORAGE_KEY);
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
    return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }
  function formatDueLabel(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "long" }).format(dt);
    const dateLine = new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(dt);
    return { weekday, dateLine };
  }
  function isPastDue(iso, dueTime, done) {
    if (!iso || done) return false;
    const [y, m, d] = iso.split("-").map(Number);
    if (dueTime) {
      const [hh, mm] = dueTime.split(":").map(Number);
      const due2 = new Date(y, m - 1, d, hh, mm, 0, 0);
      return due2.getTime() < Date.now();
    }
    const due = new Date(y, m - 1, d);
    const today = /* @__PURE__ */ new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return due < today;
  }
  function renderDueBadge(item) {
    const iso = item.dueDate;
    if (!iso) return "";
    const { weekday, dateLine } = formatDueLabel(iso);
    const past = isPastDue(iso, item.dueTime, item.done);
    const cls = past ? "due-badge due-badge--past" : "due-badge";
    const safeWeek = escapeHtml(weekday);
    const safeDate = escapeHtml(dateLine);
    const timeStr = item.dueTime ? escapeHtml(item.dueTime) : "";
    const timeBlock = item.dueTime ? `<span class="due-badge__time">${timeStr}</span>` : "";
    return `
        <button type="button" class="${cls}" data-action="due" aria-label="\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u0440\u043E\u043A \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u044F">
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
    counterEl.textContent = all === 0 ? "\u041F\u0443\u0441\u0442\u043E" : `\u0410\u043A\u0442\u0438\u0432\u043D\u044B\u0435: ${active} \u2022 \u0412\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0435: ${done} \u2022 \u0412\u0441\u0435\u0433\u043E: ${all}`;
    clearDoneBtn.disabled = done === 0;
    const visible = visibleItems();
    listEl.innerHTML = visible.map(renderItem).join("");
    emptyEl.hidden = all !== 0;
  }
  function renderItem(item) {
    const safe = escapeHtml(item.text);
    const safeId = escapeHtml(item.id);
    const dueBlock = renderDueBadge(item);
    return `
      <li class="item" data-id="${safeId}">
        <button class="check" type="button" data-action="toggle" data-done="${item.done ? "true" : "false"}" aria-label="\u041E\u0442\u043C\u0435\u0442\u0438\u0442\u044C \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u043E\u0439">
          ${item.done ? checkIcon() : ""}
        </button>
        <div class="item-main">
          <p class="text" data-action="toggle" data-done="${item.done ? "true" : "false"}" title="\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043C\u0435\u0442\u0438\u0442\u044C">${safe}</p>
          ${dueBlock}
        </div>
        <div class="actions" aria-label="\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F">
          <button class="icon-btn" type="button" data-action="edit" aria-label="\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C">
            ${pencilIcon()}
          </button>
          <button class="icon-btn danger" type="button" data-action="remove" aria-label="\u0423\u0434\u0430\u043B\u0438\u0442\u044C">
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
      dueTime: t
    });
    if (next === items) return;
    items = next;
    save();
    render();
  }
  function clearDone2() {
    const before = items.length;
    items = clearDone(items);
    if (items.length !== before) save();
    render();
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const value = input.value;
    const timeVal = timeInput instanceof HTMLInputElement ? timeInput.value : "";
    addItem(value, dueInput.value, timeVal);
    input.value = "";
    dueInput.value = "";
    if (timeInput instanceof HTMLInputElement) timeInput.value = "";
    input.focus();
  });
  for (const btn of filterButtons) {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
  }
  clearDoneBtn.addEventListener("click", clearDone2);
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
      const def = item.dueDate != null ? `${item.dueDate}${item.dueTime ? ` ${item.dueTime}` : ""}` : "";
      const raw = prompt(
        "\u0421\u0440\u043E\u043A: \u0413\u0413\u0413\u0413-\u041C\u041C-\u0414\u0414 \u0438\u043B\u0438 \u0413\u0413\u0413\u0413-\u041C\u041C-\u0414\u0414 \u0427\u0427:\u041C\u041C (24 \u0447). \u041F\u0443\u0441\u0442\u043E \u2014 \u0431\u0435\u0437 \u0441\u0440\u043E\u043A\u0430.",
        def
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
          parsed.error === "date" ? "\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0434\u0430\u0442\u0430. \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0413\u0413\u0413\u0413-\u041C\u041C-\u0414\u0414." : "\u041D\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F. \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0427\u0427:\u041C\u041C (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 14:30)."
        );
        return;
      }
      updateItem(id, { dueDate: parsed.dueDate, dueTime: parsed.dueTime });
      return;
    }
    if (action === "edit") {
      const item = items.find((x) => x.id === id);
      if (!item) return;
      const next = prompt("\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0437\u0430\u0434\u0430\u0447\u0443:", item.text);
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
  render();
  input.focus();
})();
