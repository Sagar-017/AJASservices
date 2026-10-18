// The planner. People with planner access see the whole team (Excel-style grid + month calendar) and can edit.
// Everyone else sees a read-only calendar with only the tasks assigned to them.
import { pb, me, can, isAdmin } from "../api.js";
import { CATEGORIES, catOf } from "../categories.js";
import { esc, MONTHS, DAYS, iso, pad, todayISO, dbDate, toDb, fmtDate, fmtLong, parseISO, fromDate, addDays, daysInMonth, isWeekend, weekday, firstName, modal, confirmBox, toast, errMsg, busy } from "../util.js";

const PREF = "ajas_planner_view";
const getPref = () => { try { return localStorage.getItem(PREF); } catch { return null; } };
const setPref = (v) => { try { localStorage.setItem(PREF, v); } catch { /* ignore */ } };

export async function mount(root) {
  const user = me(), full = can.plan(user);
  const today = todayISO(), curYear = +today.slice(0, 4);
  const st = {
    year: curYear, month: +today.slice(5, 7) - 1,
    view: full ? (getPref() || "grid") : "calendar",
    person: full ? "" : user.id, onlyBusy: false, unlocked: false,
    years: [], users: [], tasks: [], upcoming: [],
  };
  const userById = (id) => st.users.find((u) => u.id === id);
  const nameOf = (id) => userById(id)?.name || userById(id)?.email || "Unknown";

  // ---------------------------------------------------------------- data
  async function loadStatic() {
    st.users = await pb.collection("users").getFullList({ sort: "name", fields: "id,name,email,role,disabled" });
    if (full) st.years = (await pb.collection("plan_years").getFullList({ sort: "year" })).map((y) => ({ id: y.id, year: y.year, note: y.note }));
  }
  async function loadTasks() {
    const first = addDays(iso(st.year, st.month, 1), -7), last = addDays(iso(st.year, st.month, daysInMonth(st.year, st.month)), 7);
    let filter = `start_date <= "${last} 23:59:59.999Z" && end_date >= "${first} 00:00:00.000Z"`;
    if (st.person) filter += ` && assignee = "${st.person}"`;
    st.tasks = (await pb.collection("planner_tasks").getFullList({ filter, sort: "start_date,title" })).map(norm);
    if (!full) {
      const ahead = addDays(today, 14);
      st.upcoming = (await pb.collection("planner_tasks").getFullList({ filter: `assignee = "${user.id}" && end_date >= "${today} 00:00:00.000Z" && start_date <= "${ahead} 23:59:59.999Z"`, sort: "start_date" })).map(norm);
    }
  }
  const norm = (r) => ({ id: r.id, assignee: r.assignee, title: r.title, category: r.category, start: dbDate(r.start_date), end: dbDate(r.end_date), note: r.note || "" });
  async function reload() { await loadTasks(); draw(); }

  // tasks per day / per person-day
  function index() {
    const byDay = {}, byCell = {};
    for (const t of st.tasks) {
      for (let d = t.start, n = 0; d <= t.end && n < 400; d = addDays(d, 1), n++) {
        (byDay[d] ||= []).push(t); (byCell[t.assignee + "|" + d] ||= []).push(t);
      }
    }
    return { byDay, byCell };
  }

  const yearInfo = () => st.years.find((y) => y.year === st.year);
  const locked = () => !full || (st.year < curYear && !st.unlocked);
  const yearKind = () => (st.year === curYear ? "current" : st.year < curYear ? "past" : "future");

  async function ensureYear(year) {
    if (!full || st.years.some((y) => y.year === year)) return;
    const r = await pb.collection("plan_years").create({ year });
    st.years.push({ id: r.id, year, note: "" }); st.years.sort((a, b) => a.year - b.year);
  }

  // ---------------------------------------------------------------- drawing
  function legendHTML() {
    return `<div class="legend" aria-label="Colour code">${CATEGORIES.map((c) => `<span title="${esc(c.hint)}"><i style="background:${c.bg};${c.dashed ? "border-style:dashed;" : ""}"></i>${esc(c.label)}</span>`).join("")}<span><i style="background:#e5e8ec"></i>Weekend</span></div>`;
  }
  function yearBarHTML() {
    const years = [...new Set([...st.years.map((y) => y.year), curYear])].sort((a, b) => a - b);
    const tag = (y) => (y === curYear ? "Current plan" : y < curYear ? "Past plan" : "Next plan");
    return `<div class="yearbar" role="group" aria-label="Choose plan year">${years.map((y) => `<button class="ychip ${y === curYear ? "current" : ""}" data-year="${y}" aria-pressed="${y === st.year}"><b>${y}</b><small>${tag(y)}</small></button>`).join("")}
      <button class="ychip add" data-newyear>+ New year plan</button></div>`;
  }
  function bannerHTML() {
    const k = yearKind(), exists = !!yearInfo();
    if (!exists) return `<div class="banner none"><span><b>No plan has been created for ${st.year} yet.</b> Start with a blank plan, or import an Excel sheet.</span><button class="btn btn-primary btn-sm" data-createyear>Create blank ${st.year} plan</button></div>`;
    if (k === "current") return `<div class="banner current"><span>✔ <b>${st.year} — the plan that is running now.</b> Click an empty box to add work, or click a coloured box to change it.</span></div>`;
    if (k === "past") return `<div class="banner past"><span>📁 <b>${st.year} is a past plan.</b> ${st.unlocked ? "Editing is unlocked — be careful, this is history." : "It is locked so nothing changes by accident."}</span><button class="btn btn-ghost btn-sm" data-unlock>${st.unlocked ? "Lock again" : "Unlock editing"}</button></div>`;
    return `<div class="banner future"><span>📝 <b>${st.year} is the upcoming plan (draft).</b> Add work by hand or import it from Excel.</span></div>`;
  }

  function draw() {
    const title = full ? "Planner" : "My Calendar";
    const personOpts = full ? `<select id="personSel" aria-label="Show person"><option value="">Everyone</option><option value="${user.id}" ${st.person === user.id ? "selected" : ""}>Only me</option>${st.users.filter((u) => u.id !== user.id).map((u) => `<option value="${u.id}" ${st.person === u.id ? "selected" : ""}>${esc(u.name || u.email)}</option>`).join("")}</select>` : "";
    root.innerHTML = `
      <div class="page-title"><h1>${title} <span style="color:var(--muted);font-weight:600">· ${MONTHS[st.month]} ${st.year}</span></h1>
        <div class="toolbar no-print" style="margin:0">
          ${full && can.plan() ? `<button class="btn btn-primary btn-sm" data-import>⬆ Import from Excel</button>` : ""}
          ${full ? `<details class="more"><summary class="btn btn-ghost btn-sm">More ▾</summary><div class="pop">
              <button data-pdf>Download this month as PDF</button><button data-print>Print this month</button>
              ${isAdmin() ? `<button data-delyear style="color:var(--bad)">Delete the ${st.year} plan…</button>` : ""}</div></details>` : `<button class="btn btn-ghost btn-sm" data-print>Print</button>`}
        </div></div>
      ${full ? yearBarHTML() + bannerHTML() : `<div class="banner current" style="background:#eef3f8;border-color:var(--line);color:var(--navy)"><span>Showing the work planned for <b>you</b>. If anything looks wrong, please speak to HR or the Admin.</span></div>`}
      ${!full ? upcomingHTML() : ""}
      <div class="toolbar no-print">
        <button class="btn btn-ghost btn-sm" data-prev aria-label="Previous month">◀</button>
        <select id="monthSel" aria-label="Month">${MONTHS.map((m, i) => `<option value="${i}" ${i === st.month ? "selected" : ""}>${m}</option>`).join("")}</select>
        <select id="yearSel" aria-label="Year">${yearList().map((y) => `<option ${y === st.year ? "selected" : ""}>${y}</option>`).join("")}</select>
        <button class="btn btn-ghost btn-sm" data-next aria-label="Next month">▶</button>
        <button class="btn btn-ghost btn-sm" data-today>Today</button>
        ${full ? `<span class="seg" role="group" aria-label="View"><button data-view="grid" aria-pressed="${st.view === "grid"}">Team grid</button><button data-view="calendar" aria-pressed="${st.view === "calendar"}">Calendar</button></span>` : ""}
        ${personOpts}
        ${full && st.view === "grid" && !st.person ? `<label class="check"><input type="checkbox" id="onlyBusy" ${st.onlyBusy ? "checked" : ""}> Only people with work this month</label>` : ""}
      </div>
      ${st.view === "grid" ? gridHTML() : calendarHTML()}
      ${legendHTML()}`;
  }
  const yearList = () => { const a = new Set([curYear - 1, curYear, curYear + 1, st.year, ...st.years.map((y) => y.year)]); return [...a].sort(); };

  function upcomingHTML() {
    const rows = st.upcoming.map((t) => { const c = catOf(t.category); return `<div class="task-line"><span class="sw" style="background:${c.bg}"></span><div class="grow"><b>${esc(t.title)}</b><small>${fmtDate(t.start)}${t.end !== t.start ? " → " + fmtDate(t.end) : ""} · ${esc(c.label)}</small></div></div>`; }).join("");
    return `<section class="my-upcoming"><h2>Your next 14 days</h2>${rows || `<p style="margin:0;color:var(--muted)">Nothing is planned for you in the next two weeks.</p>`}</section>`;
  }

  function visibleUsers(byCell) {
    let list = st.users.filter((u) => !u.disabled || Object.keys(byCell).some((k) => k.startsWith(u.id + "|")));
    if (st.person) list = list.filter((u) => u.id === st.person);
    else if (st.onlyBusy) list = list.filter((u) => Object.keys(byCell).some((k) => k.startsWith(u.id + "|" + st.year + "-" + pad(st.month + 1))));
    return list;
  }

  function taskBtn(t, showWho) {
    const c = catOf(t.category);
    return `<button class="t ${c.dashed ? "dashed" : ""}" data-task="${t.id}" style="background:${c.bg};color:${c.fg}" title="${esc(t.title)}${showWho ? " — " + esc(nameOf(t.assignee)) : ""}\n${fmtDate(t.start)}${t.end !== t.start ? " → " + fmtDate(t.end) : ""}${t.note ? "\n" + esc(t.note) : ""}">${showWho ? `<b>${esc(firstName(nameOf(t.assignee)))}:</b> ` : ""}${esc(t.title)}</button>`;
  }

  function gridHTML() {
    const { byCell } = index(), people = visibleUsers(byCell), n = daysInMonth(st.year, st.month), lk = locked();
    if (!people.length) return `<div class="empty card">No people to show. Add staff under “Team &amp; access” first.</div>`;
    let rows = "";
    for (let d = 1; d <= n; d++) {
      const date = iso(st.year, st.month, d), we = isWeekend(date);
      rows += `<tr class="${we ? "weekend" : ""} ${date === today ? "today" : ""}"><th scope="row" class="daycol">${d}<small>${DAYS[weekday(date)]}</small></th>${people.map((p) => {
        const list = byCell[p.id + "|" + date] || [];
        return `<td class="cell ${lk ? "" : "can-add"}" ${lk ? "" : `data-add="${p.id}" data-date="${date}"`}>${list.map((t) => taskBtn(t, false)).join("")}</td>`;
      }).join("")}</tr>`;
    }
    return `<div class="gridwrap"><table class="plan" aria-label="Team plan for ${MONTHS[st.month]} ${st.year}"><thead><tr><th class="daycol">${MONTHS[st.month].slice(0, 3)}</th>${people.map((p) => `<th>${esc(p.name || p.email)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function calendarHTML() {
    const { byDay } = index(), lk = locked();
    const first = new Date(st.year, st.month, 1), lead = (first.getDay() + 6) % 7; // Monday first
    const start = addDays(iso(st.year, st.month, 1), -lead), total = Math.ceil((lead + daysInMonth(st.year, st.month)) / 7) * 7;
    let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("");
    for (let i = 0; i < total; i++) {
      const date = addDays(start, i), dt = parseISO(date), list = byDay[date] || [], other = dt.getMonth() !== st.month;
      const showWho = full && !st.person;
      cells += `<div class="day ${other ? "other" : ""} ${isWeekend(date) ? "we" : ""} ${date === today ? "today" : ""}" data-day="${date}" tabindex="0" role="button" aria-label="${fmtLong(date)}, ${list.length} tasks">
        <span class="num">${dt.getDate()}</span>${list.slice(0, 3).map((t) => taskBtn(t, showWho)).join("")}${list.length > 3 ? `<span class="more-link">+${list.length - 3} more</span>` : ""}</div>`;
    }
    return `<div class="cal" aria-label="Calendar for ${MONTHS[st.month]} ${st.year}">${cells}</div>`;
  }

  // ---------------------------------------------------------------- dialogs
  function dayDialog(date) {
    const { byDay } = index(), list = byDay[date] || [], lk = locked();
    const m = modal({ title: fmtLong(date),
      body: list.length ? list.map((t) => { const c = catOf(t.category); return `<div class="task-line"><span class="sw" style="background:${c.bg}"></span><div class="grow"><b>${esc(t.title)}</b><small>${full ? esc(nameOf(t.assignee)) + " · " : ""}${esc(c.label)}${t.end !== t.start ? " · " + fmtDate(t.start) + " → " + fmtDate(t.end) : ""}${t.note ? " · " + esc(t.note) : ""}</small></div>${full ? `<button class="btn btn-ghost btn-sm" data-open="${t.id}">${lk ? "Details" : "Edit"}</button>` : ""}</div>`; }).join("") : `<p class="empty" style="padding:1rem">Nothing planned for this day.</p>`,
      foot: lk ? "" : `<button class="btn btn-primary" data-new>+ Add work on this day</button>` });
    m.$$("[data-open]").forEach((b) => b.onclick = () => { m.close(); taskEditor({ task: st.tasks.find((t) => t.id === b.dataset.open) }); });
    m.$("[data-new]")?.addEventListener("click", () => { m.close(); taskEditor({ date, userId: st.person || "" }); });
  }

  function taskEditor({ task, date, userId }) {
    const editing = !!task, ro = locked();
    const t = task || { title: "", category: "client_work", start: date || today, end: date || today, assignee: userId, note: "" };
    const known = [...new Set(st.tasks.map((x) => x.title))].slice(0, 80);
    const activeUsers = st.users.filter((u) => !u.disabled || u.id === t.assignee);
    const who = editing || !full
      ? `<select id="tPerson" ${ro ? "disabled" : ""}>${activeUsers.map((u) => `<option value="${u.id}" ${u.id === t.assignee ? "selected" : ""}>${esc(u.name || u.email)}</option>`).join("")}</select>`
      : `<div class="people-pick" id="tPeople">${activeUsers.map((u) => `<label><input type="checkbox" value="${u.id}" ${u.id === t.assignee ? "checked" : ""}> ${esc(u.name || u.email)}</label>`).join("")}</div><div class="hint">Tick more than one person if they work on the same thing.</div>`;
    const m = modal({ title: editing ? (ro ? "Task details" : "Change work") : "Add work", wide: false,
      body: `<div id="tErr" class="form-error" hidden></div>
        <div class="field"><label for="tTitle">What / which client? *</label><input id="tTitle" type="text" list="tKnown" value="${esc(t.title)}" ${ro ? "disabled" : ""} placeholder="e.g. SFP Foods, Training, Leave" autocomplete="off"><datalist id="tKnown">${known.map((k) => `<option value="${esc(k)}">`).join("")}</datalist></div>
        <div class="field"><label>Who? *</label>${who}</div>
        <div class="field"><span class="label">Type (colour)</span><div class="cat-grid">${CATEGORIES.map((c) => `<label><input type="radio" name="cat" value="${c.id}" ${c.id === t.category ? "checked" : ""} ${ro ? "disabled" : ""}><span style="background:${c.bg};color:${c.fg};${c.dashed ? "outline:1px dashed #8a97a6;outline-offset:-4px" : ""}">${esc(c.label)}</span></label>`).join("")}</div></div>
        <div class="row"><div class="field"><label for="tStart">From *</label><input id="tStart" type="date" value="${t.start}" ${ro ? "disabled" : ""}></div><div class="field"><label for="tEnd">Until (same day if one day) *</label><input id="tEnd" type="date" value="${t.end}" ${ro ? "disabled" : ""}></div></div>
        <div class="field"><label for="tNote">Note (optional)</label><input id="tNote" type="text" value="${esc(t.note)}" ${ro ? "disabled" : ""}></div>`,
      foot: ro ? `<button class="btn btn-ghost" data-c>Close</button>` : `${editing ? `<button class="btn btn-danger spacer" data-del>Delete</button>` : ""}<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-save>${editing ? "Save changes" : "Add to plan"}</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("#tStart")?.addEventListener("change", () => { if (m.$("#tEnd").value < m.$("#tStart").value) m.$("#tEnd").value = m.$("#tStart").value; });
    m.$("[data-del]")?.addEventListener("click", async () => {
      if (!(await confirmBox(`Delete “${t.title}” for ${nameOf(t.assignee)}?`, { okText: "Delete", danger: true }))) return;
      try { await pb.collection("planner_tasks").delete(t.id); m.close(); toast("Deleted.", "ok"); reload(); } catch (e) { toast(errMsg(e), "err"); }
    });
    m.$("[data-save]")?.addEventListener("click", (ev) => busy(ev.currentTarget, async () => {
      const err = m.$("#tErr"); err.hidden = true;
      const data = { title: m.$("#tTitle").value.trim(), category: m.$("input[name=cat]:checked")?.value, start_date: toDb(m.$("#tStart").value), end_date: toDb(m.$("#tEnd").value), note: m.$("#tNote").value.trim() };
      const people = editing || !full ? [m.$("#tPerson").value] : m.$$("#tPeople input:checked").map((i) => i.value);
      const problem = !data.title ? "Please type what the work is." : !people.length ? "Please choose at least one person." : !data.start_date || !data.end_date ? "Please choose the dates." : data.end_date < data.start_date ? "“Until” cannot be before “From”." : "";
      if (problem) { err.textContent = problem; err.hidden = false; return; }
      try {
        await ensureYear(+m.$("#tStart").value.slice(0, 4));
        if (editing) await pb.collection("planner_tasks").update(t.id, { ...data, assignee: people[0] });
        else for (const p of people) await pb.collection("planner_tasks").create({ ...data, assignee: p, created_by: user.id });
        m.close(); toast("Saved.", "ok"); reload();
      } catch (e) { err.textContent = errMsg(e); err.hidden = false; }
    }));
    if (!ro) setTimeout(() => m.$("#tTitle").focus(), 50);
  }

  function newYearDialog() {
    const next = Math.max(curYear, ...st.years.map((y) => y.year)) + 1;
    const m = modal({ title: "Create a new year plan",
      body: `<p>This makes a clean, empty plan. You can then add work by hand, or import it from an Excel sheet.</p><div id="nyErr" class="form-error" hidden></div>
        <div class="field"><label for="nyYear">Year</label><input id="nyYear" type="number" min="2000" max="2200" value="${next}"></div>`,
      foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-s>Create blank plan</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
      const y = +m.$("#nyYear").value;
      if (!(y >= 2000 && y <= 2200)) { m.$("#nyErr").textContent = "Please enter a valid year."; m.$("#nyErr").hidden = false; return; }
      if (st.years.some((x) => x.year === y)) { m.$("#nyErr").textContent = `A plan for ${y} already exists.`; m.$("#nyErr").hidden = false; return; }
      try { await ensureYear(y); st.year = y; st.month = 0; st.unlocked = false; m.close(); toast(`${y} plan created.`, "ok"); await reload(); } catch (e) { m.$("#nyErr").textContent = errMsg(e); m.$("#nyErr").hidden = false; }
    });
  }

  async function deleteYear() {
    const m = modal({ title: `Delete the ${st.year} plan`,
      body: `<div class="form-error">This permanently deletes <b>every task</b> in the ${st.year} plan for all staff. It cannot be undone.</div><div class="field"><label for="dyc">Type <b>${st.year}</b> to confirm</label><input id="dyc" type="text" autocomplete="off"></div>`,
      foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-danger" data-s>Delete the whole plan</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
      if (m.$("#dyc").value.trim() !== String(st.year)) { toast("The year you typed does not match.", "err"); return; }
      try {
        const { pool } = await import("../util.js");
        const all = await pb.collection("planner_tasks").getFullList({ filter: `start_date >= "${st.year}-01-01 00:00:00.000Z" && start_date <= "${st.year}-12-31 23:59:59.999Z"`, fields: "id" });
        await pool(all, 8, (r) => pb.collection("planner_tasks").delete(r.id));
        const y = yearInfo(); if (y) await pb.collection("plan_years").delete(y.id);
        st.years = st.years.filter((x) => x.year !== st.year); m.close(); toast(`${st.year} plan deleted.`, "ok"); await reload();
      } catch (e) { toast(errMsg(e), "err"); }
    });
  }

  async function exportPdf() {
    try {
      const { exportPlannerPDF } = await import("../pdf.js");
      const { byCell } = index(); await exportPlannerPDF({ year: st.year, month: st.month, people: visibleUsers(byCell), byCell });
    } catch (e) { toast(errMsg(e), "err"); }
  }

  // ---------------------------------------------------------------- events
  root.addEventListener("click", async (e) => {
    const q = (s) => e.target.closest(s);
    let b;
    if ((b = q("[data-task]"))) { e.stopPropagation(); return taskEditor({ task: st.tasks.find((t) => t.id === b.dataset.task) }); }
    if ((b = q("[data-add]"))) return taskEditor({ date: b.dataset.date, userId: b.dataset.add });
    if ((b = q("[data-day]"))) return dayDialog(b.dataset.day);
    if ((b = q("[data-year]"))) { st.year = +b.dataset.year; st.unlocked = false; st.month = st.year === curYear ? +today.slice(5, 7) - 1 : 0; return reload(); }
    if ((b = q("[data-view]"))) { st.view = b.dataset.view; setPref(st.view); return draw(); }
    if (q("[data-prev]")) return shift(-1);
    if (q("[data-next]")) return shift(1);
    if (q("[data-today]")) { st.year = curYear; st.month = +today.slice(5, 7) - 1; return reload(); }
    if (q("[data-newyear]")) return newYearDialog();
    if (q("[data-createyear]")) { try { await ensureYear(st.year); toast(`${st.year} plan created.`, "ok"); draw(); } catch (ex) { toast(errMsg(ex), "err"); } return; }
    if (q("[data-unlock]")) { st.unlocked = !st.unlocked; return draw(); }
    if (q("[data-print]")) return print();
    if (q("[data-pdf]")) return exportPdf();
    if (q("[data-delyear]")) return deleteYear();
    if (q("[data-import]")) {
      try { const { openImporter } = await import("../importer.js"); openImporter({ year: st.year, users: st.users, onDone: async (y) => { await loadStatic(); st.year = y; st.month = 0; await reload(); } }); }
      catch (ex) { toast(errMsg(ex), "err"); }
    }
  });
  root.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-day]")) { e.preventDefault(); dayDialog(e.target.dataset.day); } });
  root.addEventListener("change", (e) => {
    if (e.target.id === "monthSel") { st.month = +e.target.value; reload(); }
    else if (e.target.id === "yearSel") { st.year = +e.target.value; st.unlocked = false; reload(); }
    else if (e.target.id === "personSel") { st.person = e.target.value; reload(); }
    else if (e.target.id === "onlyBusy") { st.onlyBusy = e.target.checked; draw(); }
  });
  function shift(n) { st.month += n; if (st.month < 0) { st.month = 11; st.year--; st.unlocked = false; } if (st.month > 11) { st.month = 0; st.year++; st.unlocked = false; } reload(); }

  // live updates: when somebody changes the plan, everyone's screen refreshes
  let timer; const live = () => { clearTimeout(timer); timer = setTimeout(() => loadTasks().then(draw).catch(() => {}), 400); };
  pb.collection("planner_tasks").subscribe("*", live).catch(() => {});

  root.innerHTML = `<div class="spinner"></div>`;
  await loadStatic(); await loadTasks(); draw();
  return () => { clearTimeout(timer); pb.collection("planner_tasks").unsubscribe("*").catch(() => {}); };
}
