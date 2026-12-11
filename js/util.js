// Small helpers shared by every page.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pad = (n) => String(n).padStart(2, "0");
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Dates are handled as plain "YYYY-MM-DD" text everywhere, so time zones can never shift a day.
export const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`; // m = 0..11
export const todayISO = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
export const dbDate = (s) => (s ? String(s).slice(0, 10) : "");
export const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const fromDate = (d) => iso(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return fromDate(d); };
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
export const weekday = (s) => parseISO(s).getDay();
export const isWeekend = (s) => [0, 6].includes(weekday(s));
export const fmtDate = (s) => { if (!s) return ""; const [y, m, d] = s.slice(0, 10).split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
export const fmtLong = (s) => { if (!s) return ""; const d = parseISO(s.slice(0, 10)); return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const toDb = (s) => (s ? `${s} 00:00:00.000Z` : "");
export const toDbEndOfDay = (s) => (s ? `${s} 23:59:59.000Z` : "");
export const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";

// Turn a PocketBase / network error into one friendly sentence.
export function errMsg(e) {
  if (!e) return "Something went wrong.";
  const data = e.response?.data;
  if (data && Object.keys(data).length) {
    return Object.entries(data).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v.message || v}`).join(" · ");
  }
  if (e.status === 0) return "Cannot reach the server. Please check your internet connection and try again.";
  if (e.status === 403) return "You do not have permission to do this.";
  if (e.status === 404) return "Not found, or you do not have access to it.";
  return e.response?.message || e.message || "Something went wrong.";
}

export function toast(msg, kind = "") {
  let box = document.getElementById("toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("role", "status"); document.body.appendChild(box); }
  const t = document.createElement("div");
  t.className = `toast ${kind}`; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), kind === "err" ? 7000 : 3500);
}

// Open a dialog. Returns { el, close, $ } - el is the <dialog>, $ is a querySelector shortcut.
export function modal({ title, body, foot = "", wide = false, onClose } = {}) {
  const el = document.createElement("dialog");
  el.className = "modal" + (wide ? " wide" : "");
  el.innerHTML = `<div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="modal-x" aria-label="Close">&times;</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ""}`;
  document.body.appendChild(el);
  const close = () => { if (el.open) el.close(); };
  el.querySelector(".modal-x").addEventListener("click", close);
  el.addEventListener("click", (e) => { if (e.target === el) close(); });
  el.addEventListener("close", () => { el.remove(); onClose?.(); });
  el.showModal();
  return { el, close, $: (s) => el.querySelector(s), $$: (s) => [...el.querySelectorAll(s)] };
}

export function confirmBox(message, { okText = "Yes, continue", danger = false, title = "Please confirm" } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const m = modal({ title, body: `<p style="margin:0">${esc(message)}</p>`,
      foot: `<button class="btn btn-ghost" data-no>Cancel</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-yes>${esc(okText)}</button>`,
      onClose: () => resolve(answer) });
    m.$("[data-no]").onclick = m.close;
    m.$("[data-yes]").onclick = () => { answer = true; m.close(); };
  });
}

// Disable a button while an async job runs.
export async function busy(btn, job) {
  const label = btn?.textContent;
  if (btn) { btn.setAttribute("aria-busy", "true"); btn.disabled = true; }
  try { return await job(); } finally { if (btn) { btn.removeAttribute("aria-busy"); btn.disabled = false; btn.textContent = label; } }
}

// Run async jobs a few at a time.
export async function pool(items, size, worker, onProgress) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const idx = i++; await worker(items[idx], idx); onProgress?.(++done, items.length); }
  }));
}

export const randomPassword = () => {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = new Uint32Array(10); crypto.getRandomValues(a);
  return [...a].map((n) => chars[n % chars.length]).join("");
};

export function loadScript(src) {
  return new Promise((res, rej) => {
    const href = new URL(src, import.meta.url).href;
    if ([...document.scripts].some((s) => s.src === href)) return res();
    const s = document.createElement("script"); s.src = href; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src));
    document.head.appendChild(s);
  });
}
