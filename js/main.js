/* =====================================================
   MedCore HMS - main.js
   1. Config   2. API   3. Helpers   4. Layout
   5. Data (tables, lists, details, selects)
   6. Charts, calendar, effects   7. Events   8. Start
   (the Demo data section sits right before Start and can be deleted later)
   Pages are plain HTML. Data comes from the backend through data-* attributes:
     table[data-endpoint]  list of rows        ul[data-endpoint]  list items
     [data-detail]         one record -> [data-bind] fields
     select[data-options]  dropdown options    form[data-endpoint] create / edit
   ===================================================== */

/* ---------- 1. Config: the only part to edit when connecting the backend ---------- */
const CONFIG = {
  apiBase: "https://localhost:7000/api", // ASP.NET Core API base URL
  useMock: true,                         // demo data from js/mock.js. Set to false when the real API is ready
  lowStock: 50,                          // stock at or below this shows "Low stock" (not stored in the ERD)
};

// Sidebar menu
const NAV = [
  { key: "dashboard",     label: "Dashboard",       href: "index.html",       icon: "M3 11l9-8 9 8v10H3z" },
  { key: "patients",      label: "Patients",        href: "page-2-patients.html",        icon: "M16 21v-2a4 4 0 00-8 0v2M12 11a4 4 0 100-8 4 4 0 000 8z" },
  { key: "doctors",       label: "Doctors",         href: "page-4-doctors.html",         icon: "M3 8h18v12H3zM9 8V5h6v3" },
  { key: "nurses",        label: "Nurses",          href: "page-10-nurses.html",         icon: "M12 5v14M5 12h14" },
  { key: "appointments",  label: "Appointments",    href: "page-5-appointments.html",    icon: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" },
  { key: "records",       label: "Medical Records", href: "page-6-medical-records.html", icon: "M6 3h9l4 4v14H6zM9 12h7M9 16h7" },
  { key: "prescriptions", label: "Prescriptions",   href: "page-7-prescriptions.html",   icon: "M10 14l4-4M5 19a4 4 0 010-6l6-6a4 4 0 016 6l-6 6a4 4 0 01-6 0z" },
  { key: "pharmacy",      label: "Pharmacy",        href: "page-8-pharmacy.html",        icon: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" },
  { key: "portal",        label: "Patient Portal",  href: "page-9-patient-portal.html",  icon: "M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z" },
];

// Status text -> badge color
const BADGES = {
  Active: "b-green", Inactive: "b-red", Available: "b-green", Unavailable: "b-red",
  Scheduled: "b-blue", Completed: "b-green", Cancelled: "b-red",
  Pending: "b-amber", Dispensed: "b-green",
  "In stock": "b-green", "Low stock": "b-amber", "Out of stock": "b-red",
};

/* ---------- 2. API ---------- */
const PAGE_ID = new URLSearchParams(location.search).get("id");
const url = path => path.replace("{id}", encodeURIComponent(PAGE_ID ?? "1")); // pages that need a record default to #1

// Every request goes through here.
// Errors from the server should look like { "message": "..." }.
async function api(path, { method = "GET", body } = {}) {
  if (CONFIG.useMock && window.MOCK) {
    try {
      return await MOCK.handle(method, path, body);
    } catch (err) {
      throw err;
    }
  }
  let res;
  try {
    res = await fetch(CONFIG.apiBase + path, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || "Something went wrong. Please try again.");
  }
  return data;
}

/* ---------- 3. Helpers ---------- */
const motionOK = !matchMedia("(prefers-reduced-motion: reduce)").matches;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = name => (name || "").split(" ").filter(Boolean).map(w => w[0]).slice(0, 2).join("").toUpperCase();

const FORMAT = {
  date: v => (v ? String(v).slice(0, 10) : ""),
  time: v => (v ? String(v).slice(0, 5) : ""),
  datetime: v => (v ? new Date(v).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : ""),
  money: v => "$" + Number(v ?? 0).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  number: v => Number(v ?? 0).toLocaleString("en"),
};

// "{fullName} - {createdAt|date}" -> filled from an object (values are escaped unless escape=false)
function fill(template, item, escape = true) {
  return template.replace(/\{(\w+)(?:\|(\w+))?\}/g, (_, key, filter) => {
    const value = filter ? FORMAT[filter](item[key]) : (item[key] ?? "");
    return escape ? esc(value) : value;
  });
}

function showToast(message, isError = false) {
  const toast = document.createElement("div");
  toast.className = "toast" + (isError ? " error" : "");
  toast.textContent = message;
  document.body.append(toast);
  setTimeout(() => toast.remove(), 3200);
}

// true only on the first page of a browser session (sidebar intro plays once)
function firstVisit() {
  try {
    if (sessionStorage.getItem("seen")) return false;
    sessionStorage.setItem("seen", "1");
  } catch {}
  return true;
}

/* ---------- 4. Layout: wraps <main> with sidebar + topbar ---------- */
function icon(path) {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

function buildLayout() {
  const main = document.querySelector("main");
  const page = document.body.dataset.page;
  if (!main || !page) return;

  const links = NAV.map((n, i) =>
    `<a style="--i:${i}" href="${n.href}" class="${n.key === page ? "active" : ""}">${icon(n.icon)}${n.label}</a>`
  ).join("");

  const shell = document.createElement("div");
  shell.className = "app" + (firstVisit() ? " intro" : "");
  shell.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="index.html">${icon("M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z")}<div>Med<span>Core</span><small>HMS</small></div></a>
      <nav id="nav">${links}</nav>
    </aside>
    <div class="shell">
      <header class="topbar">
        <button class="menu-btn" aria-label="Open menu">&#9776;</button>
        <input class="search" type="search" placeholder="Search anything..." aria-label="Search">
        <span class="bell" title="Notifications">${icon("M6 8a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4")}</span>
      </header>
    </div>`;
  document.body.prepend(shell);
  shell.querySelector(".shell").append(main);
}

/* ---------- 5. Data ---------- */
const rowData = new WeakMap();   // <tr> -> the object it was built from
const filterFns = new WeakMap(); // <table> -> function that re-applies the search/filters

// <table data-endpoint="/patients" data-id="patientId" data-dialog="patientDialog" data-view="page.html?id={patientId}">
// Each <th data-field="..."> picks a field; data-type = date | time | datetime | money | number | timerange | status | stock | actions
async function loadTable(table) {
  const body = table.tBodies[0];
  const cols = [...table.querySelectorAll("thead th")];
  const empty = table.closest(".card")?.querySelector(".empty");
  const showState = html => (body.innerHTML = `<tr class="state"><td colspan="${cols.length}">${html}</td></tr>`);

  showState("Loading...");
  if (empty) empty.hidden = true;
  try {
    const items = await api(url(table.dataset.endpoint));
    body.innerHTML = "";
    items.forEach((item, i) => body.append(buildRow(table, cols, item, i)));
    if (empty) empty.hidden = items.length > 0;
    filterFns.get(table)?.();
    setTimeout(() => body.querySelectorAll("tr").forEach(tr => (tr.style.animation = "none")), 1500);
  } catch (err) {
    showState(`${esc(err.message)} <button class="btn btn-ghost btn-sm" data-action="retry">Retry</button>`);
  }
}

function badge(label) {
  const span = document.createElement("span");
  span.className = "badge " + (BADGES[label] || "b-blue");
  span.textContent = label ?? "";
  return span;
}

const ACTION_LABELS = { edit: "Edit", delete: "Delete", schedule: "Schedule" };

function buildRow(table, cols, item, index) {
  const tr = document.createElement("tr");
  tr.style.setProperty("--r", Math.min(index, 12));
  rowData.set(tr, item);

  cols.forEach(th => {
    const td = tr.insertCell();
    const type = th.dataset.type || "text";

    if (type === "actions") {
      td.className = "row-actions";
      td.innerHTML = th.dataset.actions.split(" ").map(action => {
        if (action === "view") return `<a href="${esc(fill(table.dataset.view, item, false))}">View</a>`;
        if (action === "dispense") return `<button class="btn btn-primary btn-sm" data-action="dispense">Dispense</button>`;
        return `<button class="${action === "delete" ? "danger" : ""}" data-action="${action}">${ACTION_LABELS[action]}</button>`;
      }).join("");
      return;
    }

    const [value, second] = th.dataset.field.split(",").map(f => item[f.trim()]);
    if (type === "status") {
      const label = typeof value === "boolean" ? (value ? th.dataset.true || "Active" : th.dataset.false || "Inactive") : value;
      td.append(badge(label));
    } else if (type === "stock") {
      const qty = Number(value);
      const label = qty <= 0 ? "Out of stock" : qty <= CONFIG.lowStock ? "Low stock" : "In stock";
      if (label !== "In stock") tr.classList.add("low");
      td.append(badge(label));
    } else if (type === "timerange") {
      td.textContent = `${FORMAT.time(value)} - ${FORMAT.time(second)}`;
    } else {
      td.textContent = FORMAT[type] ? FORMAT[type](value) : (value ?? "");
    }
  });
  return tr;
}

// <ul data-endpoint="/dashboard/activity" data-item='{message} <span>{time|datetime}</span>' data-empty="Nothing yet.">
async function loadList(list) {
  try {
    const items = await api(url(list.dataset.endpoint));
    list.innerHTML = items.length
      ? items.map(item => `<li>${fill(list.dataset.item, item)}</li>`).join("")
      : `<li class="muted">${esc(list.dataset.empty || "Nothing to show yet.")}</li>`;
  } catch (err) {
    list.innerHTML = `<li class="muted">${esc(err.message)}</li>`;
  }
}

// <main data-detail="/patients/{id}"> ... <span data-bind="fullName" data-type="date">
async function loadDetail(el) {
  try {
    const data = await api(url(el.dataset.detail));
    data.initials = initials(data.fullName);
    el.querySelectorAll("[data-bind]").forEach(node => {
      const value = data[node.dataset.bind];
      const format = FORMAT[node.dataset.type];
      node.textContent = format ? format(value) : (value ?? "");
    });
    el.querySelectorAll("[data-show-if]").forEach(node => (node.hidden = !data[node.dataset.showIf]));
    countUp(el);
  } catch (err) {
    showToast(err.message, true);
  }
}

// <select data-options="/doctors" data-label="{fullName} - {specialization}" data-value="doctorId">
async function loadOptions(select) {
  try {
    const items = await api(select.dataset.options);
    select.length = 1; // keep the "Select..." placeholder
    items.forEach(item => select.append(new Option(fill(select.dataset.label, item, false), item[select.dataset.value])));
  } catch {}
}

// Search box + select filters for any <table id="...">
// Controls point at the table with data-table="id"; a select matches one column via data-col="index".
function initTableFilters() {
  document.querySelectorAll("table[id]").forEach(table => {
    const controls = [...document.querySelectorAll(`[data-table="${table.id}"]`)];
    if (!controls.length) return;
    const apply = () => {
      const rows = [...table.querySelectorAll("tbody tr:not(.state)")];
      rows.forEach(row => {
        row.hidden = !controls.every(c => {
          const wanted = c.value.trim().toLowerCase();
          if (!wanted) return true;
          if (c.dataset.col) return row.cells[c.dataset.col].textContent.trim().toLowerCase() === wanted;
          return row.textContent.toLowerCase().includes(wanted);
        });
      });
      const empty = table.closest(".card")?.querySelector(".empty");
      if (empty && rows.length) empty.hidden = rows.some(r => !r.hidden);
    };
    controls.forEach(c => c.addEventListener("input", apply));
    filterFns.set(table, apply);
  });
}

function refreshData() {
  document.querySelectorAll("table[data-endpoint]").forEach(loadTable);
  document.querySelectorAll("ul[data-endpoint]").forEach(loadList);
  document.querySelectorAll("[data-detail]").forEach(loadDetail);
  document.querySelectorAll("select[data-options]").forEach(loadOptions);
  drawCalendar();
}

/* ---------- Forms: create (POST) and edit (PUT) ---------- */
function formToObject(form) {
  const data = {};
  [...form.elements].forEach(el => {
    if (!el.name || el.disabled || el.hasAttribute("data-local")) return;
    if (el.type === "checkbox") data[el.name] = el.checked;
    else if (el.type === "number") data[el.name] = el.value === "" ? null : Number(el.value);
    else if (el.type === "password") data[el.name] = el.value; // passwords are never trimmed
    else {
      const v = el.value.trim();
      data[el.name] = v === "" ? null : (el.name.endsWith("Id") && /^\d+$/.test(v) ? Number(v) : v);
    }
  });
  return data;
}

function fillForm(form, item) {
  [...form.elements].forEach(el => {
    if (!el.name || !(el.name in item)) return;
    const v = item[el.name] ?? "";
    if (el.type === "checkbox") el.checked = !!v;
    else if (el.type === "date") el.value = FORMAT.date(v);
    else if (el.type === "time") el.value = FORMAT.time(v);
    else el.value = v;
  });
}

function resetForm(form) {
  if (!form) return;
  form.reset();
  delete form.dataset.id;
  delete form.dataset.parent;
  form.querySelectorAll("[data-new-only]").forEach(input => { input.disabled = false; input.closest("label").hidden = false; });
  const title = form.querySelector("h2[data-add]");
  if (title) title.textContent = title.dataset.add;
}

function openEdit(table, item) {
  const dialog = document.getElementById(table.dataset.dialog);
  const form = dialog.querySelector("form");
  fillForm(form, item);
  form.dataset.id = item[table.dataset.id];
  form.querySelectorAll("[data-new-only]").forEach(input => { input.disabled = true; input.closest("label").hidden = true; });
  const title = form.querySelector("h2[data-edit]");
  if (title) title.textContent = title.dataset.edit;
  dialog.showModal();
}

async function run(task, message) {
  try {
    await task();
    showToast(message);
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---------- 6. Charts, calendar, effects ---------- */

// Line chart. Data: [{ label: "Mon", value: 12 }, ...] from #chart[data-endpoint].
// The line draws itself and each point pops in, one after another, with its value.
async function drawChart() {
  const el = document.getElementById("chart");
  if (!el) return;
  let data;
  try {
    data = await api(url(el.dataset.endpoint));
  } catch (err) {
    el.innerHTML = `<p class="muted">${esc(err.message)}</p>`;
    return;
  }
  if (!data.length) {
    el.innerHTML = `<p class="muted">No data for this period yet.</p>`;
    return;
  }
  const values = data.map(d => d.value), labels = data.map(d => d.label);
  const W = 420, H = 180, pad = 28, max = Math.max(...values, 1) * 1.15;
  const steps = Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => [pad + i * (W - 2 * pad) / steps, H - pad - (v / max) * (H - 2 * pad)]);
  const path = "M" + pts.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L");
  const area = `${path}L${pts[pts.length - 1][0].toFixed(1)} ${H - pad}L${pad} ${H - pad}Z`;

  el.innerHTML = `<svg class="${motionOK ? "animate" : ""}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(el.dataset.title)}">
    <defs><clipPath id="chartClip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>
    <path class="area" d="${area}" clip-path="url(#chartClip)"/>
    <path class="line" d="${path}" pathLength="1"/>
    ${pts.map((p, k) => `<g class="pt" style="--k:${k}"><circle cx="${p[0]}" cy="${p[1]}" r="4"/><text class="val" x="${p[0]}" y="${p[1] - 11}" text-anchor="middle">${esc(values[k])}</text></g>`).join("")}
    ${labels.map((l, i) => `<text x="${pts[i][0]}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`).join("")}
  </svg>`;
}

// Month calendar for #calendar. #calendar[data-endpoint] returns the dates that have appointments.
async function drawCalendar() {
  const el = document.getElementById("calendar");
  if (!el) return;
  const now = new Date(), year = now.getFullYear(), month = now.getMonth();
  const offset = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();

  let cells = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<b>${d}</b>`).join("");
  cells += "<span></span>".repeat(offset);
  for (let d = 1; d <= days; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells += `<button type="button" class="${d === now.getDate() ? "today" : ""}" data-date="${iso}">${d}</button>`;
  }
  el.innerHTML = `<h2>${now.toLocaleString("en", { month: "long" })} ${year}</h2><div class="cal-grid">${cells}</div>`;

  try {
    const dates = await api(`${el.dataset.endpoint}?year=${year}&month=${month + 1}`);
    dates.forEach(date => el.querySelector(`[data-date="${String(date).slice(0, 10)}"]`)?.classList.add("booked"));
  } catch {}
}

// Numbers in .stat cards count up from zero ("$42,850", "1,248", "98%" all work)
function countUp(root = document) {
  if (!motionOK) return;
  root.querySelectorAll(".stat strong").forEach(el => {
    const m = el.textContent.match(/^(\D*)([\d,.]+)(\D*)$/);
    if (!m) return;
    const target = parseFloat(m[2].replace(/,/g, ""));
    const decimals = (m[2].split(".")[1] || "").length;
    const start = performance.now(), duration = 1400;
    const tick = now => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = m[1] + (target * eased).toLocaleString("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[3];
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// Page entrance: every block in <main> rises in one after another
function initReveal() {
  const main = document.querySelector("main");
  if (!motionOK || !main || !document.body.dataset.page) return;
  const items = [];
  [...main.children].forEach(child => {
    if (child.matches(".stats, .grid-2, .action-cards")) items.push(...child.children);
    else items.push(child);
  });
  items.forEach((el, i) => { el.classList.add("reveal"); el.style.setProperty("--i", i); });
}

/* ---------- 7. Events ---------- */
document.addEventListener("click", async e => {
  const t = e.target;

  // dialogs
  const opener = t.closest("[data-open]");
  if (opener) document.getElementById(opener.dataset.open).showModal();
  if (t.closest("[data-close]")) t.closest("dialog").close();

  // mobile menu
  if (t.closest(".menu-btn")) document.body.classList.toggle("nav-open");


  // calendar day -> open booking dialog with that date
  const day = t.closest(".cal-grid button");
  const bookDialog = document.getElementById("appointmentDialog");
  if (day && bookDialog) {
    bookDialog.querySelector('[name="appointmentDate"]').value = day.dataset.date;
    bookDialog.showModal();
  }

  // tabs
  const tab = t.closest(".tab");
  if (tab) {
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === tab));
    document.querySelectorAll(".panel").forEach(p => (p.hidden = p.id !== tab.dataset.tab));
  }

  // row / page actions
  const button = t.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;

  if (action === "retry") return loadTable(button.closest("table"));

  const tr = button.closest("tr");
  const table = tr?.closest("table");
  const item = tr && rowData.get(tr);
  if (!item) return;
  const id = item[table.dataset.id];

  if (action === "edit") openEdit(table, item);
  if (action === "schedule") {
    const dialog = document.getElementById("scheduleDialog");
    dialog.querySelector("form").dataset.parent = id;
    dialog.showModal();
  }
  if (action === "delete" && confirm("Delete this record?")) {
    run(() => api(`${table.dataset.endpoint}/${id}`, { method: "DELETE" }), "Record deleted");
  }
  if (action === "dispense") {
    run(() => api(table.dataset.dispense.replace("{rowId}", id), { method: "PUT" }), "Prescription dispensed");
  }
});

// Any form with data-endpoint: POST, or PUT when editing.
document.addEventListener("submit", async e => {
  const form = e.target;
  if (!form.dataset.endpoint) return;
  e.preventDefault();

  const submit = form.querySelector("button:not([type=button])");
  const path = form.dataset.endpoint.replace("{parent}", form.dataset.parent || "");
  const editing = form.dataset.id;
  submit.disabled = true;
  try {
    await api(editing ? `${path}/${editing}` : path, { method: editing ? "PUT" : "POST", body: formToObject(form) });
    showToast(form.dataset.toast || "Saved");
    form.closest("dialog")?.close();
    refreshData();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    submit.disabled = false;
  }
});

// soft fade-out when moving to another page
document.addEventListener("click", e => {
  const link = e.target.closest("a[href*='.html']");
  if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !motionOK) return;
  e.preventDefault();
  document.body.classList.add("leaving");
  setTimeout(() => (location.href = link.href), 180);
});
window.addEventListener("pageshow", () => document.body.classList.remove("leaving"));

/* ---------- Demo data (front-end only) ----------
   Answers api() while CONFIG.useMock is true, so the pages work before the backend exists.
   Everything is computed from ONE small "database" kept in localStorage ("mockDb"),
   so the dashboard numbers, chart, tables and calendar always agree.
   When the real API is ready: set CONFIG.useMock = false and delete this whole section. */
(() => {
  const DB_KEY = "mockDb";
  const SEED_VERSION = 3; // bump when the demo data changes so browsers rebuild it

  /* ---------- helpers ---------- */
  const pad = n => String(n).padStart(2, "0");
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayOffset = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const dateOf = date => new Date(date + "T00:00:00");
  const hhmm = t => String(t).slice(0, 5);
  const addMinutes = (t, m) => { const [h, min] = hhmm(t).split(":").map(Number); const total = h * 60 + min + m; return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`; };
  const nextId = (list, key) => list.reduce((max, x) => Math.max(max, x[key]), 0) + 1;
  const lowStock = () => (typeof CONFIG !== "undefined" ? CONFIG.lowStock : 50);
  const sameEmail = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

  class Fail extends Error {
    constructor(message, status = 400) { super(message); this.status = status; }
  }
  const find = (list, key, id) => {
    const row = list.find(x => x[key] === id);
    if (!row) throw new Fail("Record not found.", 404);
    return row;
  };

  /* ---------- the database: create rows (same tables as the ERD) ---------- */
  function addUser(db, fullName, email, role) {
    const u = { userId: nextId(db.users, "userId"), fullName, email, role, isActive: true };
    db.users.push(u);
    return u;
  }
  function addPatient(db, b) {
    const u = addUser(db, b.fullName, b.email, "Patient");
    const p = { patientId: nextId(db.patients, "patientId"), userId: u.userId, gender: b.gender, dateOfBirth: b.dateOfBirth, bloodType: b.bloodType, allergies: b.allergies };
    db.patients.push(p);
    return p;
  }
  function addDoctor(db, b) {
    const u = addUser(db, b.fullName, b.email, "Doctor");
    const d = { doctorId: nextId(db.doctors, "doctorId"), userId: u.userId, specialization: b.specialization, licenseNumber: b.licenseNumber, price: b.price };
    db.doctors.push(d);
    return d;
  }
  function addNurse(db, b) {
    const u = addUser(db, b.fullName, b.email, "Nurse");
    const n = { nurseId: nextId(db.nurses, "nurseId"), userId: u.userId, shift: b.shift, department: b.department, licenseNumber: b.licenseNumber };
    db.nurses.push(n);
    return n;
  }

  /* ---------- seed data (dates are relative to today) ---------- */
  function seed() {
    const db = { version: SEED_VERSION, users: [], patients: [], doctors: [], schedules: [], nurses: [], appointments: [], records: [], prescriptions: [], items: [], medications: [], seededOn: today() };
    const slug = s => s.toLowerCase().replace(/[^a-z]+/g, ".");

    // 40 patients: even index = male, odd = female
    const male = ["Mohamed", "Ahmed", "Omar", "Youssef", "Karim", "Tarek", "Khaled", "Mahmoud", "Ali", "Hassan", "Mostafa", "Ibrahim", "Adel", "Samir", "Hany", "Walid", "Amr", "Ramy", "Sherif", "Hossam"];
    const female = ["Sara", "Fatma", "Nour", "Mona", "Hana", "Dina", "Laila", "Salma", "Yasmin", "Rania", "Aya", "Heba", "Menna", "Reem", "Nada", "Dalia", "Amira", "Eman", "Shaimaa", "Doaa"];
    const family = ["Khalil", "Ahmed", "Hassan", "Ali", "Mahmoud", "Ibrahim", "Adel", "Saeed", "Fathy", "Mostafa", "Samir", "Nabil", "Gamal", "Hamed", "Reda", "Fouad", "Nasser", "Salah", "Zaki", "Farouk"];
    const blood = ["O+", "A+", "B+", "AB-", "O-", "A-", "B-", "AB+"];
    for (let i = 0; i < 40; i++) {
      const fullName = `${i % 2 === 0 ? male[i / 2] : female[(i - 1) / 2]} ${family[i % 20]}`;
      addPatient(db, {
        fullName, email: `${slug(fullName)}@medcore.test`, gender: i % 2 === 0 ? "Male" : "Female",
        dateOfBirth: `${1950 + (i * 7) % 55}-${pad(1 + (i * 5) % 12)}-${pad(1 + (i * 11) % 28)}`,
        bloodType: blood[i % 8], allergies: i % 4 === 1 ? "Penicillin" : i % 5 === 3 ? "Peanuts" : i % 9 === 4 ? "Latex" : null,
      });
    }

    // 10 doctors, 3 working days each (two of them are marked unavailable)
    const weekDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Saturday"];
    const specialties = ["Cardiology", "Pediatrics", "Neurology", "Dermatology", "Orthopedics", "Gynecology", "Internal Medicine", "Ophthalmology", "ENT", "Psychiatry"];
    ["Ahmed Mohamed", "Sarah Youssef", "Omar Ali", "Fatma Hassan", "Khaled Nasser", "Mona Fouad", "Tamer Salah", "Heba Zaki", "Walid Farouk", "Rania Gamal"].forEach((name, i) => {
      const d = addDoctor(db, { fullName: `Dr. ${name}`, email: `dr.${slug(name)}@medcore.test`, specialization: specialties[i], licenseNumber: `LIC-${20400 + i * 137}`, price: 30 + i * 5 });
      [0, 1, 2].forEach(j => db.schedules.push({ scheduleId: db.schedules.length + 1, doctorId: d.doctorId, dayOfWeek: weekDays[(i + j * 2) % 6], startTime: "09:00", endTime: "15:00", isAvailable: i !== 2 && i !== 7 }));
    });

    // 8 nurses
    const wards = ["Emergency", "Pediatrics", "Cardiology", "Surgery", "ICU", "Outpatient", "Maternity", "Radiology"];
    ["Laila Hamed", "Salma Reda", "Mostafa Gamal", "Aya Ibrahim", "Nada Samir", "Hossam Adel", "Reem Fathy", "Sherif Nabil"].forEach((name, i) => {
      addNurse(db, { fullName: name, email: `${slug(name)}.nurse@medcore.test`, shift: ["Morning", "Evening", "Night"][i % 3], department: wards[i], licenseNumber: `NUR-${5100 + i * 61}` });
    });

    // 20 medicines: name, days until expiry, unit price, stock (a few low / empty / expiring on purpose)
    [["Paracetamol 500mg", 400, 0.4, 1200], ["Amoxicillin 500mg", 20, 1.2, 35], ["Omeprazole 20mg", 300, 0.9, 0], ["Vitamin D3", 500, 0.6, 800],
     ["Ibuprofen 400mg", 360, 0.5, 600], ["Metformin 850mg", 450, 0.7, 40], ["Cetirizine 10mg", 40, 0.3, 300], ["Aspirin 81mg", 380, 0.2, 950],
     ["Atorvastatin 20mg", 420, 1.5, 260], ["Amlodipine 5mg", 390, 0.8, 340], ["Losartan 50mg", 330, 1.1, 45], ["Azithromycin 500mg", 25, 2.4, 120],
     ["Ciprofloxacin 500mg", 280, 1.3, 0], ["Salbutamol Inhaler", 200, 3.5, 85], ["Insulin Glargine", 90, 12, 30], ["Diclofenac 50mg", 310, 0.45, 700],
     ["Loratadine 10mg", 470, 0.35, 520], ["Domperidone 10mg", 350, 0.4, 410], ["Folic Acid 5mg", 600, 0.15, 1500], ["Vitamin C 1000mg", 55, 0.25, 250]]
      .forEach(([name, inDays, unitPrice, stockQuantity], i) => db.medications.push({ medicationId: i + 1, name, expiryDate: dayOffset(inDays), unitPrice, stockQuantity }));

    // appointments: 2 weeks back to 10 days ahead, 6 to 17 a day, never the same doctor twice at one time
    const notes = ["General checkup", "Follow-up", "Consultation", "Lab review", "Vaccination", "Blood pressure check"];
    for (let idx = 0; idx < 25; idx++) {
      const offset = idx - 14;
      let count = 6 + (idx * 7) % 9 + (offset === 0 ? 3 : 0);
      if (offset > 0) count = Math.max(3, count - offset);
      for (let k = 0; k < count; k++) {
        const mins = 8 * 60 + k * 30, start = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
        const status = offset < 0 ? ((idx + k) % 11 === 0 ? "Cancelled" : "Completed")
          : offset === 0 ? (k < count / 2 ? "Completed" : "Scheduled")
          : ((idx + k) % 13 === 0 ? "Cancelled" : "Scheduled");
        db.appointments.push({ appointmentId: db.appointments.length + 1, patientId: (idx * 7 + k) % 40 + 1, doctorId: (idx + k) % 10 + 1, appointmentDate: dayOffset(offset), startTime: start, endTime: addMinutes(start, 30), status, notes: notes[(idx + k) % 6] });
      }
    }

    // every completed visit gets a medical record; most get a prescription (medicines that are well stocked)
    const dx = [["Fever and cough", "Flu", "Rest and fluids"], ["Chest pain", "Hypertension", "Monitor blood pressure"], ["Skin rash", "Allergic dermatitis", "Topical cream"],
      ["Headache", "Migraine", "Pain relief, avoid triggers"], ["Joint pain", "Arthritis", "Physiotherapy"], ["Stomach pain", "Gastritis", "Diet change and antacids"],
      ["Shortness of breath", "Asthma", "Inhaler, avoid allergens"], ["Fatigue and thirst", "Type 2 diabetes", "Diet and exercise"], ["Sore throat", "Tonsillitis", "Antibiotics and rest"], ["Back pain", "Muscle strain", "Rest and stretching"]];
    const rxMeds = [1, 4, 5, 7, 8, 9, 10, 12, 14, 16, 17, 18, 19, 20];
    db.appointments.filter(a => a.status === "Completed").forEach((a, i) => {
      const [symptoms, diagnosis, treatmentPlan] = dx[i % 10];
      db.records.push({ medicalRecordId: i + 1, appointmentId: a.appointmentId, symptoms, diagnosis, treatmentPlan, createdAt: a.appointmentDate });
      if (i % 2 === 0 || a.appointmentDate >= today()) {
        const id = db.prescriptions.length + 1;
        db.prescriptions.push({ prescriptionId: id, medicalRecordId: i + 1, patientId: a.patientId, doctorId: a.doctorId, status: a.appointmentDate < today() && i % 7 !== 0 ? "Dispensed" : "Pending", issuedDate: a.appointmentDate, instructions: ["Take after meals", "Take before sleep", "Once in the morning"][i % 3] });
        db.items.push({ prescriptionItemId: id, prescriptionId: id, medicationId: rxMeds[i % rxMeds.length], quantity: 10 + (i % 3) * 10, frequency: ["2 times a day", "3 times a day", "Once daily"][i % 3], duration: ["5 days", "7 days", "10 days"][i % 3] });
      }
    });
    return db;
  }

  function load() {
    let db;
    try { db = JSON.parse(localStorage.getItem(DB_KEY)); } catch {}
    // rebuilt when the demo data changes and once a day so the dates stay current
    if (!db || db.version !== SEED_VERSION || db.seededOn !== today()) db = seed();
    return db;
  }
  const save = db => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {} };

  /* ---------- joins ---------- */
  const U = (db, id) => db.users.find(u => u.userId === id);
  const patientName = (db, id) => U(db, find(db.patients, "patientId", id).userId).fullName;
  const doctorName = (db, id) => U(db, find(db.doctors, "doctorId", id).userId).fullName;
  const medName = (db, id) => find(db.medications, "medicationId", id).name;

  const patientView = (db, p) => { const u = U(db, p.userId); return { patientId: p.patientId, fullName: u.fullName, email: u.email, gender: p.gender, dateOfBirth: p.dateOfBirth, bloodType: p.bloodType, allergies: p.allergies, isActive: u.isActive }; };
  const doctorView = (db, d) => {
    const u = U(db, d.userId), mine = db.schedules.filter(s => s.doctorId === d.doctorId);
    return { doctorId: d.doctorId, fullName: u.fullName, email: u.email, specialization: d.specialization, licenseNumber: d.licenseNumber, price: d.price, workingDays: [...new Set(mine.map(s => s.dayOfWeek.slice(0, 3)))].join(", "), isAvailable: u.isActive && mine.some(s => s.isAvailable) };
  };
  const nurseView = (db, n) => { const u = U(db, n.userId); return { nurseId: n.nurseId, fullName: u.fullName, email: u.email, shift: n.shift, department: n.department, licenseNumber: n.licenseNumber, isActive: u.isActive }; };
  const apptView = (db, a) => ({ appointmentId: a.appointmentId, appointmentDate: a.appointmentDate, startTime: a.startTime, endTime: a.endTime, patientName: patientName(db, a.patientId), doctorName: doctorName(db, a.doctorId), status: a.status, notes: a.notes });
  const rxView = (db, rx) => ({ prescriptionId: rx.prescriptionId, patientName: patientName(db, rx.patientId), doctorName: doctorName(db, rx.doctorId), issuedDate: rx.issuedDate, status: rx.status, instructions: rx.instructions, medications: db.items.filter(i => i.prescriptionId === rx.prescriptionId).map(i => `${medName(db, i.medicationId)} x${i.quantity}`).join(", ") });
  const newest = (a, b) => (b.appointmentDate || b.issuedDate || b.createdAt).localeCompare(a.appointmentDate || a.issuedDate || a.createdAt);
  const editUser = (db, row, b) => { const u = U(db, row.userId); if (b.fullName) u.fullName = b.fullName; if (b.email) u.email = b.email; };
  const pick = (row, b, fields) => fields.forEach(f => { if (f in b) row[f] = b[f]; });

  /* ---------- routes ---------- */
  const routes = [];
  const route = (method, pattern, fn) => routes.push([method, new RegExp("^" + pattern + "$"), fn]);

  // Dashboard
  route("GET", "/dashboard/stats", ({ db }) => {
    const t = today();
    const fee = a => find(db.doctors, "doctorId", a.doctorId).price;
    return {
      totalPatients: db.patients.length,
      todaysAppointments: db.appointments.filter(a => a.appointmentDate === t && a.status !== "Cancelled").length,
      activeDoctors: db.doctors.filter(d => U(db, d.userId).isActive).length,
      revenueThisMonth: db.appointments.filter(a => a.status === "Completed" && a.appointmentDate.startsWith(t.slice(0, 7))).reduce((sum, a) => sum + fee(a), 0),
    };
  });
  route("GET", "/dashboard/patients-by-day", ({ db }) => Array.from({ length: 7 }, (_, i) => {
    const date = dayOffset(i - 6);
    const seen = new Set(db.appointments.filter(a => a.appointmentDate === date && a.status !== "Cancelled").map(a => a.patientId));
    return { label: dateOf(date).toLocaleDateString("en", { weekday: "short" }), value: seen.size };
  }));
  route("GET", "/dashboard/activity", ({ db }) => {
    const ago = m => new Date(Date.now() - m * 60000).toISOString();
    return [
      ...db.appointments.slice(-3).reverse().map((a, i) => ({ message: `New appointment booked: ${patientName(db, a.patientId)} with ${doctorName(db, a.doctorId)}`, time: ago(2 + i * 9) })),
      ...db.prescriptions.slice(-2).reverse().map((r, i) => ({ message: `Prescription added for ${patientName(db, r.patientId)}`, time: ago(5 + i * 11) })),
      ...db.patients.slice(-2).reverse().map((p, i) => ({ message: `Patient registered: ${patientName(db, p.patientId)}`, time: ago(10 + i * 14) })),
    ].sort((a, b) => b.time.localeCompare(a.time));
  });

  // Patients, doctors, nurses and medications share the same CRUD shape
  function crud(path, key, table, { add, view, edit, guard }) {
    route("GET", `/${path}`, ({ db }) => db[table].map(r => view(db, r)));
    route("GET", `/${path}/(\\d+)`, ({ db, id }) => view(db, find(db[table], key, id)));
    route("POST", `/${path}`, ({ db, body }) => {
      if (body.email && db.users.some(u => sameEmail(u.email, body.email))) throw new Fail("That email is already in use.", 409);
      add(db, body);
      return null;
    });
    route("PUT", `/${path}/(\\d+)`, ({ db, body, id }) => { edit(db, find(db[table], key, id), body); return null; });
    route("DELETE", `/${path}/(\\d+)`, ({ db, id }) => {
      const row = find(db[table], key, id);
      guard?.(db, row);
      db[table] = db[table].filter(r => r !== row);
      if (row.userId) db.users = db.users.filter(u => u.userId !== row.userId);
      return null;
    });
  }
  crud("patients", "patientId", "patients", {
    add: addPatient, view: patientView,
    edit: (db, p, b) => { editUser(db, p, b); pick(p, b, ["gender", "dateOfBirth", "bloodType", "allergies"]); },
    guard: (db, p) => { if (db.appointments.some(a => a.patientId === p.patientId)) throw new Fail("This patient has appointments and can't be deleted.", 409); },
  });
  crud("doctors", "doctorId", "doctors", {
    add: addDoctor, view: doctorView,
    edit: (db, d, b) => { editUser(db, d, b); pick(d, b, ["specialization", "licenseNumber", "price"]); },
    guard: (db, d) => { if (db.appointments.some(a => a.doctorId === d.doctorId)) throw new Fail("This doctor has appointments and can't be deleted.", 409); },
  });
  crud("nurses", "nurseId", "nurses", {
    add: addNurse, view: nurseView,
    edit: (db, n, b) => { editUser(db, n, b); pick(n, b, ["shift", "department", "licenseNumber"]); },
  });
  crud("medications", "medicationId", "medications", {
    add: (db, b) => db.medications.push({ medicationId: nextId(db.medications, "medicationId"), name: b.name, expiryDate: b.expiryDate, unitPrice: b.unitPrice, stockQuantity: b.stockQuantity }),
    view: (db, m) => ({ ...m }),
    edit: (db, m, b) => pick(m, b, ["name", "expiryDate", "unitPrice", "stockQuantity"]),
    guard: (db, m) => { if (db.items.some(i => i.medicationId === m.medicationId)) throw new Fail("This medicine is used in prescriptions and can't be deleted.", 409); },
  });

  route("POST", "/doctors/(\\d+)/schedules", ({ db, body, id }) => {
    find(db.doctors, "doctorId", id);
    db.schedules.push({ scheduleId: nextId(db.schedules, "scheduleId"), doctorId: id, dayOfWeek: body.dayOfWeek, startTime: body.startTime, endTime: body.endTime, isAvailable: !!body.isAvailable });
    return null;
  });

  // One patient's history
  route("GET", "/patients/(\\d+)/appointments", ({ db, id }) => db.appointments.filter(a => a.patientId === id).sort(newest).map(a => apptView(db, a)));
  route("GET", "/patients/(\\d+)/medical-records", ({ db, id }) => db.records
    .filter(r => find(db.appointments, "appointmentId", r.appointmentId).patientId === id).sort(newest)
    .map(r => ({ diagnosis: r.diagnosis, createdAt: r.createdAt, doctorName: doctorName(db, find(db.appointments, "appointmentId", r.appointmentId).doctorId) })));
  route("GET", "/patients/(\\d+)/prescriptions", ({ db, id }) => db.prescriptions.filter(r => r.patientId === id).sort(newest).map(r => rxView(db, r)));

  // Appointments
  route("GET", "/appointments", ({ db, q }) => {
    let list = db.appointments;
    if (q.get("withoutRecord")) list = list.filter(a => a.status !== "Cancelled" && !db.records.some(r => r.appointmentId === a.appointmentId));
    return [...list].sort((a, b) => b.appointmentDate.localeCompare(a.appointmentDate) || a.startTime.localeCompare(b.startTime)).map(a => apptView(db, a));
  });
  route("GET", "/appointments/booked-days", ({ db, q }) => {
    const prefix = `${q.get("year")}-${pad(q.get("month"))}`;
    return [...new Set(db.appointments.filter(a => a.status !== "Cancelled" && a.appointmentDate.startsWith(prefix)).map(a => a.appointmentDate))];
  });
  route("POST", "/appointments", ({ db, body }) => {
    if (!body.patientId) throw new Fail("Choose a patient.");
    find(db.patients, "patientId", body.patientId);
    const doctor = find(db.doctors, "doctorId", body.doctorId);
    const start = hhmm(body.startTime), end = body.endTime ? hhmm(body.endTime) : addMinutes(start, 30);
    if (end <= start) throw new Fail("End time must be after the start time.");
    const days = db.schedules.filter(s => s.doctorId === doctor.doctorId && s.isAvailable).map(s => s.dayOfWeek);
    const day = dateOf(body.appointmentDate).toLocaleDateString("en", { weekday: "long" });
    if (!days.includes(day)) throw new Fail(`${doctorName(db, doctor.doctorId)} doesn't work on ${day}. Available days: ${days.join(", ") || "none"}.`, 409);
    if (db.appointments.some(a => a.doctorId === doctor.doctorId && a.appointmentDate === body.appointmentDate && a.status !== "Cancelled" && hhmm(a.startTime) < end && start < hhmm(a.endTime))) {
      throw new Fail("That doctor is already booked at this time. Pick another slot.", 409);
    }
    db.appointments.push({ appointmentId: nextId(db.appointments, "appointmentId"), patientId: body.patientId, doctorId: doctor.doctorId, appointmentDate: body.appointmentDate, startTime: start, endTime: end, status: "Scheduled", notes: body.notes });
    return null;
  });

  // Medical records
  route("GET", "/medical-records", ({ db }) => db.records.map(r => ({ r, a: find(db.appointments, "appointmentId", r.appointmentId) }))
    .sort((x, y) => newest(x.r, y.r))
    .map(({ r, a }) => ({ medicalRecordId: r.medicalRecordId, createdAt: r.createdAt, patientName: patientName(db, a.patientId), doctorName: doctorName(db, a.doctorId), diagnosis: r.diagnosis })));
  route("POST", "/medical-records", ({ db, body }) => {
    const a = find(db.appointments, "appointmentId", body.appointmentId);
    if (db.records.some(r => r.appointmentId === a.appointmentId)) throw new Fail("This appointment already has a record.", 409);
    db.records.push({ medicalRecordId: nextId(db.records, "medicalRecordId"), appointmentId: a.appointmentId, symptoms: body.symptoms, diagnosis: body.diagnosis, treatmentPlan: body.treatmentPlan, createdAt: today() });
    a.status = "Completed";
    return null;
  });

  // Prescriptions
  route("GET", "/prescriptions", ({ db, q }) => {
    const status = q.get("status");
    return db.prescriptions.filter(r => !status || r.status === status).sort(newest).map(r => rxView(db, r));
  });
  route("POST", "/prescriptions", ({ db, body }) => {
    find(db.patients, "patientId", body.patientId);
    find(db.doctors, "doctorId", body.doctorId);
    find(db.medications, "medicationId", body.medicationId);
    const id = nextId(db.prescriptions, "prescriptionId");
    db.prescriptions.push({ prescriptionId: id, medicalRecordId: null, patientId: body.patientId, doctorId: body.doctorId, status: "Pending", issuedDate: today(), instructions: body.instructions });
    db.items.push({ prescriptionItemId: nextId(db.items, "prescriptionItemId"), prescriptionId: id, medicationId: body.medicationId, quantity: body.quantity, frequency: body.frequency, duration: body.duration });
    return null;
  });
  route("PUT", "/prescriptions/(\\d+)/dispense", ({ db, id }) => {
    const rx = find(db.prescriptions, "prescriptionId", id);
    if (rx.status === "Dispensed") throw new Fail("This prescription was already dispensed.", 409);
    const items = db.items.filter(i => i.prescriptionId === id);
    items.forEach(i => { if (find(db.medications, "medicationId", i.medicationId).stockQuantity < i.quantity) throw new Fail(`Not enough stock for ${medName(db, i.medicationId)}. Restock it first.`, 409); });
    items.forEach(i => { find(db.medications, "medicationId", i.medicationId).stockQuantity -= i.quantity; });
    rx.status = "Dispensed";
    return null;
  });
  route("DELETE", "/prescriptions/(\\d+)", ({ db, id }) => {
    const rx = find(db.prescriptions, "prescriptionId", id);
    db.prescriptions = db.prescriptions.filter(r => r !== rx);
    db.items = db.items.filter(i => i.prescriptionId !== id);
    return null;
  });

  // Pharmacy + patient portal (the portal shows the patient given in ?patientId=)
  route("GET", "/pharmacy/stats", ({ db }) => {
    const soon = dayOffset(60);
    return { totalMedicines: db.medications.length, lowStock: db.medications.filter(m => m.stockQuantity <= lowStock()).length, expiringSoon: db.medications.filter(m => m.expiryDate <= soon).length };
  });
  const portalId = (db, q) => { const id = Number(q.get("patientId")); find(db.patients, "patientId", id); return id; };
  route("GET", "/portal/summary", ({ db, q }) => {
    const id = portalId(db, q);
    return { fullName: patientName(db, id), upcomingAppointments: db.appointments.filter(a => a.patientId === id && a.status === "Scheduled" && a.appointmentDate >= today()).length, activePrescriptions: db.prescriptions.filter(r => r.patientId === id && r.status === "Pending").length };
  });
  route("GET", "/portal/appointments", ({ db, q }) => {
    const id = portalId(db, q);
    return db.appointments.filter(a => a.patientId === id && a.status === "Scheduled" && a.appointmentDate >= today())
      .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate) || a.startTime.localeCompare(b.startTime))
      .map(a => ({ doctorName: doctorName(db, a.doctorId), specialization: find(db.doctors, "doctorId", a.doctorId).specialization, appointmentDate: a.appointmentDate, startTime: a.startTime }));
  });
  route("GET", "/portal/prescriptions", ({ db, q }) => {
    const id = portalId(db, q);
    return db.prescriptions.filter(r => r.patientId === id).sort(newest).map(r => ({ medications: rxView(db, r).medications, status: r.status }));
  });

  /* ---------- entry point used by api() ---------- */
  async function handle(method, path, body) {
    await new Promise(resolve => setTimeout(resolve, 250)); // small delay so loading states are visible
    const [pathname, query] = path.split("?");
    const db = load();
    for (const [m, pattern, fn] of routes) {
      const hit = m === method && pathname.match(pattern);
      if (!hit) continue;
      const result = fn({ db, body: body || {}, q: new URLSearchParams(query || ""), id: hit[1] ? Number(hit[1]) : null });
      save(db);
      return result;
    }
    throw new Fail("Not found.", 404);
  }
  window.MOCK = { handle };

  // small "Demo data" tag in the topbar so nobody mistakes it for real data
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof CONFIG === "undefined" || !CONFIG.useMock) return;
    document.querySelector(".topbar .bell")?.insertAdjacentHTML("afterend", '<span class="badge b-amber" style="margin-left:12px">Demo data</span>');
  });
})();

/* ---------- 8. Start ---------- */
buildLayout();
initReveal();
initTableFilters();
// hidden inputs that carry the patient chosen with ?id= (patient portal)
document.querySelectorAll("[data-fill-id]").forEach(i => { i.defaultValue = PAGE_ID ?? "1"; i.value = i.defaultValue; });
document.querySelectorAll("dialog").forEach(d => d.addEventListener("close", () => resetForm(d.querySelector("form"))));
refreshData();
drawChart();
