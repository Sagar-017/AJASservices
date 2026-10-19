// "Import from Excel" wizard (Admin / people with planner access).
import { pb, me } from "./api.js";
import { CATEGORIES, catOf } from "./categories.js";
import { esc, modal, loadScript, errMsg, toast, busy, pool, iso, toDb, MONTHS, randomPassword } from "./util.js";
import { parsePlanWorkbook, buildTasks, DEFAULT_COLOR_MAP, normalizeName } from "./excel-parse.js";

export async function openImporter({ year, users, onDone }) {
  const m = modal({ title: "Import a yearly plan from Excel", wide: true, body: `<div class="spinner"></div>`, foot: "" });
  const body = m.$(".modal-body"), foot = m.$(".modal-foot") || (() => { const f = document.createElement("div"); f.className = "modal-foot"; m.el.appendChild(f); return f; })();
  const steps = (n) => `<div class="wiz-steps">${["1 Choose file", "2 Check", "3 Import"].map((s, i) => `<span class="${i + 1 === n ? "on" : ""}">${s}</span>`).join("")}</div>`;

  try { await loadScript("../vendor/exceljs.min.js"); } catch (e) { body.innerHTML = `<div class="form-error">${esc(errMsg(e))}</div>`; return; }

  // ---- step 1: choose file
  function stepFile() {
    body.innerHTML = `${steps(1)}<p>Choose the Excel file (.xlsx) for the year — one sheet per month, people across the top, one row per day, coloured cells. Nothing is saved until you press <b>Import</b> on the next screen.</p>
      <label class="dropzone" id="drop" for="xfile"><b>Click to choose a file</b><br>or drop it here<br><small id="fname"></small></label><input type="file" id="xfile" accept=".xlsx,.xlsm" hidden><div id="xerr" class="form-error" hidden style="margin-top:1rem"></div>`;
    foot.innerHTML = `<button class="btn btn-ghost" data-c>Cancel</button>`;
    foot.querySelector("[data-c]").onclick = m.close;
    const input = body.querySelector("#xfile"), drop = body.querySelector("#drop");
    input.onchange = () => input.files[0] && read(input.files[0]);
    ["dragover", "dragenter"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => e.dataTransfer.files[0] && read(e.dataTransfer.files[0]));
  }
  async function read(file) {
    body.querySelector("#fname").textContent = "Reading " + file.name + " …";
    try {
      const parsed = await parsePlanWorkbook(window.ExcelJS, await file.arrayBuffer());
      if (!parsed.sheets.length) throw new Error("No month sheets were found. Each sheet needs a month in its name (e.g. “Jan - 2025”) and a row starting with “Day”.");
      stepReview(file.name, parsed);
    } catch (e) { const er = body.querySelector("#xerr"); er.textContent = e.message || "This file could not be read."; er.hidden = false; body.querySelector("#fname").textContent = ""; }
  }

  // ---- step 2: review
  async function stepReview(fileName, parsed) {
    const detectedYear = parsed.sheets.map((s) => s.year).filter(Boolean).sort((a, b) => b - a)[0] || year;
    const colorMap = { ...DEFAULT_COLOR_MAP };
    const names = [...new Set(parsed.sheets.flatMap((s) => s.people))];
    const norm = (s) => normalizeName(s), first = (s) => norm(s).split(" ")[0];
    const matchUser = (n) => users.find((u) => norm(u.name) === norm(n)) || (() => { const c = users.filter((u) => first(u.name || "") === first(n)); return c.length === 1 ? c[0] : null; })();
    const target = { year: detectedYear };
    const personRows = names.map((n) => { const u = matchUser(n); return { n, action: u ? "user:" + u.id : "new", email: "", display: n }; });

    const draw = async () => {
      const tasks = buildTasks(parsed.sheets, target.year);
      const counts = {}; tasks.forEach((t) => { counts[t.category] = (counts[t.category] || 0) + 1; });
      let existing = 0;
      try { existing = (await pb.collection("ajas_tasks").getList(1, 1, { filter: `start_date >= "${target.year}-01-01 00:00:00.000Z" && start_date <= "${target.year}-12-31 23:59:59.999Z"` })).totalItems; } catch { /* */ }
      const used = new Set(parsed.sheets.flatMap((s) => s.cells.map((c) => c.person)));
      body.innerHTML = `${steps(2)}
        <div class="form-ok" style="margin-bottom:1rem"><b>${esc(fileName)}</b>: ${parsed.sheets.length} month sheets (${parsed.sheets.map((s) => MONTHS[s.month].slice(0, 3)).join(", ")}), ${names.length} people, <b>${tasks.length}</b> plan entries.</div>
        ${parsed.problems.length ? `<div class="form-error">${parsed.problems.map(esc).join("<br>")}</div>` : ""}
        <div class="row"><div class="field"><label for="iyear">Put this into the plan for year</label><input id="iyear" type="number" min="2000" max="2200" value="${target.year}"><div class="hint">Change it to reuse an old sheet as a starting point for another year.</div></div>
        <div class="field"><label>If ${target.year} already has work</label><label class="check"><input type="radio" name="mode" value="add" ${existing ? "" : "checked"}> Add to it</label><label class="check"><input type="radio" name="mode" value="replace" ${existing ? "checked" : ""}> Replace everything in ${target.year} <span class="badge ${existing ? "warn" : ""}">${existing} existing</span></label></div></div>
        <h4>Who is who?</h4><p style="font-size:.9rem;color:var(--muted)">Each name in the sheet must belong to a person with a login, so they can see their own tasks. Names are matched automatically — check them.</p>
        <table class="mini-table"><thead><tr><th>Name in Excel</th><th>Is this person</th><th>Email (only for new people)</th></tr></thead><tbody>
        ${personRows.filter((p) => used.has(p.n)).map((p, i) => `<tr><td><b>${esc(p.n)}</b></td><td><select data-pi="${i}">${users.map((u) => `<option value="user:${u.id}" ${p.action === "user:" + u.id ? "selected" : ""}>${esc(u.name || u.email)}</option>`).join("")}<option value="new" ${p.action === "new" ? "selected" : ""}>➕ Create a new person</option><option value="skip" ${p.action === "skip" ? "selected" : ""}>⏭ Skip (do not import)</option></select></td>
        <td><input type="email" data-pe="${i}" value="${esc(p.email)}" placeholder="name@company.com" ${p.action === "new" ? "" : "disabled"}></td></tr>`).join("")}</tbody></table>
        <h4>Colour meaning</h4><p style="font-size:.9rem;color:var(--muted)">Words like “Leave” or “Diwali Holiday” are recognised automatically. For everything else the colour decides the type.</p>
        <table class="mini-table"><thead><tr><th>Colour in Excel</th><th>Examples</th><th>Cells</th><th>Becomes</th></tr></thead><tbody>
        ${Object.entries(parsed.colors).sort((a, b) => b[1].count - a[1].count).map(([hex, info]) => `<tr><td><span class="swatch" style="background:${/^[0-9A-F]{6}$/.test(hex) ? "#" + hex : hex === "THEME4" ? "#4a86e8" : "#fff"}"></span>${hex === "NONE" ? "no colour" : hex.startsWith("THEME") ? "theme colour" : "#" + hex}</td><td>${[...info.samples].map(esc).join(", ")}</td><td>${info.count}</td>
        <td><select data-color="${hex}">${CATEGORIES.map((c) => `<option value="${c.id}" ${(colorMap[hex] || "client_work") === c.id ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table>
        <p style="font-size:.9rem">Result: ${Object.entries(counts).map(([k, v]) => `<span class="badge" style="background:${catOf(k).bg};color:${catOf(k).fg}">${esc(catOf(k).label)} ${v}</span>`).join(" ")}</p>
        <div id="ierr" class="form-error" hidden></div>`;
      foot.innerHTML = `<button class="btn btn-ghost spacer" data-skipall>Skip all unmatched</button><button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-go>Import ${tasks.length} entries</button>`;
      foot.querySelector("[data-c]").onclick = m.close;
      foot.querySelector("[data-skipall]").onclick = () => { personRows.forEach((p) => { if (p.action === "new") p.action = "skip"; }); draw(); };
      body.querySelector("#iyear").onchange = (e) => { target.year = +e.target.value || target.year; draw(); };
      const shown = personRows.filter((p) => used.has(p.n));
      body.querySelectorAll("[data-pi]").forEach((s) => s.onchange = () => { shown[+s.dataset.pi].action = s.value; body.querySelector(`[data-pe="${s.dataset.pi}"]`).disabled = s.value !== "new"; });
      body.querySelectorAll("[data-pe]").forEach((s) => s.oninput = () => { shown[+s.dataset.pe].email = s.value.trim(); });
      body.querySelectorAll("[data-color]").forEach((s) => s.onchange = async () => {
        colorMap[s.dataset.color] = s.value;
        // re-classify every cell of this colour with the new type (text rules still win)
        const { classify } = await import("./excel-parse.js");
        parsed.sheets.forEach((sh) => sh.cells = sh.all.map((c) => ({ ...c, category: classify(c.text, c.color, colorMap) })).filter((c) => c.category));
        draw();
      });
      foot.querySelector("[data-go]").onclick = (ev) => busy(ev.currentTarget, () => run(tasks, shown, body.querySelector("input[name=mode]:checked").value, target.year));
    };
    await draw();
  }

  // ---- step 3: run
  async function run(tasks, people, mode, y) {
    const err = body.querySelector("#ierr"); err.hidden = true;
    const wanted = new Set(tasks.map((t) => t.person));
    const bad = people.filter((p) => wanted.has(p.n) && p.action === "new" && !/^\S+@\S+\.\S+$/.test(p.email));
    if (bad.length) { err.innerHTML = "Please type an email for: <b>" + bad.map((p) => esc(p.n)).join(", ") + "</b> — or choose “Skip” for them."; err.hidden = false; return; }
    const skipped = new Set(people.filter((p) => p.action === "skip").map((p) => p.n));
    const todo = tasks.filter((t) => !skipped.has(t.person));
    body.innerHTML = `${steps(3)}<p id="stat">Preparing…</p><div class="progress"><i id="bar"></i></div>`;
    foot.innerHTML = "";
    const stat = (t) => (body.querySelector("#stat").textContent = t), bar = (f) => (body.querySelector("#bar").style.width = Math.round(f * 100) + "%");
    try {
      // year record
      try { await pb.collection("ajas_plan_years").getFirstListItem(`year = ${y}`); } catch { await pb.collection("ajas_plan_years").create({ year: y }); }
      // people
      const idOf = {}, created = [];
      for (const p of people) {
        if (!wanted.has(p.n) || p.action === "skip") continue;
        if (p.action.startsWith("user:")) idOf[p.n] = p.action.slice(5);
        else {
          stat(`Creating login for ${p.n}…`);
          const password = randomPassword();
          const u = await pb.collection("ajas_staff").create({ name: p.n, email: p.email, emailVisibility: true, password, passwordConfirm: password, role: "employee" });
          idOf[p.n] = u.id; created.push({ name: p.n, email: p.email, password });
        }
      }
      if (mode === "replace") {
        stat(`Clearing the old ${y} plan…`);
        const old = await pb.collection("ajas_tasks").getFullList({ filter: `start_date >= "${y}-01-01 00:00:00.000Z" && start_date <= "${y}-12-31 23:59:59.999Z"`, fields: "id" });
        await pool(old, 8, (r) => pb.collection("ajas_tasks").delete(r.id), (d, n) => bar(d / n * 0.3));
      }
      const mine = me().id;
      await pool(todo, 8, (t) => pb.collection("ajas_tasks").create({ assignee: idOf[t.person], title: t.title, category: t.category, start_date: toDb(iso(y, t.month, t.startDay)), end_date: toDb(iso(y, t.month, t.endDay)), created_by: mine }),
        (d, n) => { stat(`Saving plan… ${d} of ${n}`); bar(0.3 + d / n * 0.7); });
      bar(1);
      body.innerHTML = `${steps(3)}<div class="form-ok"><b>Done!</b> ${todo.length} entries were added to the ${y} plan${skipped.size ? ` (${skipped.size} skipped ${skipped.size === 1 ? "person" : "people"})` : ""}. Everyone can now see their own tasks when they sign in.</div>
        ${created.length ? `<h4 style="margin-top:1rem">New logins — please note them down</h4><p style="font-size:.9rem">Give each person their email and temporary password. They can change it after signing in. <b>This is the only time these passwords are shown.</b></p><table class="mini-table"><thead><tr><th>Name</th><th>Email</th><th>Temporary password</th></tr></thead><tbody>${created.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.email)}</td><td><code>${esc(x.password)}</code></td></tr>`).join("")}</tbody></table>` : ""}`;
      foot.innerHTML = `<button class="btn btn-primary" data-open>Open the ${y} plan</button>`;
      foot.querySelector("[data-open]").onclick = () => { m.close(); onDone(y); };
    } catch (e) {
      body.innerHTML = `${steps(3)}<div class="form-error"><b>The import stopped:</b> ${esc(errMsg(e))}<br>Part of the plan may already be saved. You can run the import again with “Replace everything” to start clean.</div>`;
      foot.innerHTML = `<button class="btn btn-ghost" data-c>Close</button>`; foot.querySelector("[data-c]").onclick = () => { m.close(); onDone(y); };
    }
  }

  stepFile();
}
