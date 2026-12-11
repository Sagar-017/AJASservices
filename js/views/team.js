// Admin only: people, roles and who is allowed to see what.
import { pb, me, isAdmin, ROLE_LABEL } from "../api.js";
import { esc, modal, confirmBox, toast, errMsg, busy } from "../util.js";

export async function mount(root) {
  if (!isAdmin()) { root.innerHTML = `<div class="form-error">Only the Admin can manage the team.</div>`; return; }
  let users = [];
  const load = async () => { users = await pb.collection("ajas_staff").getFullList({ sort: "name" }); };

  function draw() {
    root.innerHTML = `<div class="page-title"><h1>Team &amp; access</h1><div class="toolbar" style="margin:0"><button class="btn btn-ghost" data-bulk>Add several people</button><button class="btn btn-primary" data-new>+ Add person</button></div></div>
      <p style="color:var(--muted);max-width:80ch"><b>Admin</b> can do everything. For HR and Employees, tick only what each person is allowed to do. Everybody can always sign in and see <b>their own</b> tasks in “My Calendar”.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Role</th><th title="Sees the whole team planner and can add, change and delete work">Planner<br><small>view + edit all</small></th><th title="Add and edit audits shown on the website">Manage audits</th><th title="See audit registrations and enquiries and export them">See registrations</th><th>Account</th><th></th></tr></thead><tbody>
      ${users.map((u) => { const adm = u.role === "admin", self = u.id === me().id; const box = (f) => `<input type="checkbox" data-flag="${f}" data-id="${u.id}" ${adm || u[f] ? "checked" : ""} ${adm ? "disabled" : ""} aria-label="${f}">`;
        return `<tr style="${u.disabled ? "opacity:.55" : ""}"><td><b>${esc(u.name || "(no name)")}</b>${self ? ' <span class="badge gold">you</span>' : ""}<br><small style="color:var(--muted)">${esc(u.email)}</small></td>
        <td><select data-role="${u.id}" ${self ? "disabled" : ""} aria-label="Role">${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}" ${k === (u.role || "employee") ? "selected" : ""}>${v}</option>`).join("")}</select></td>
        <td style="text-align:center">${box("can_plan")}</td><td style="text-align:center">${box("can_audits")}</td><td style="text-align:center">${box("can_registrations")}</td>
        <td>${u.disabled ? '<span class="badge bad">Switched off</span>' : '<span class="badge ok">Active</span>'}</td>
        <td style="white-space:nowrap">${self ? "" : `<button class="btn btn-ghost btn-sm" data-toggle="${u.id}">${u.disabled ? "Switch on" : "Switch off"}</button> <button class="btn btn-danger btn-sm" data-del="${u.id}">Delete</button>`}</td></tr>`; }).join("")}</tbody></table></div>`;
  }

  async function createUser({ name, email, role = "employee", flags = {} }) {
    email = email.trim().toLowerCase();
    await pb.collection("ajas_staff").create({ name, email, role, can_plan: !!flags.can_plan, can_audits: !!flags.can_audits, can_registrations: !!flags.can_registrations });
    return { name, email };
  }
  function newDialog() {
    const m = modal({ title: "Add a person",
      body: `<div id="nErr" class="form-error" hidden></div>
        <div class="field"><label for="nName">Full name *</label><input id="nName" type="text"></div><div class="field"><label for="nEmail">Email (same as their existing login) *</label><input id="nEmail" type="email"></div>
        <div class="field"><label for="nRole">Role</label><select id="nRole"><option value="employee">Employee</option><option value="hr">HR</option><option value="admin">Admin</option></select></div>
        <span class="label">Allowed to</span><label class="check"><input type="checkbox" id="f1"> Use the full planner (view + edit)</label><label class="check"><input type="checkbox" id="f2"> Manage audits on the website</label><label class="check"><input type="checkbox" id="f3"> See registrations &amp; enquiries</label>`,
      foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-s>Add person</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
      const err = m.$("#nErr"); err.hidden = true; const name = m.$("#nName").value.trim(), email = m.$("#nEmail").value.trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = "Please enter the name and a valid email."; err.hidden = false; return; }
      try { await createUser({ name, email, role: m.$("#nRole").value, flags: { can_plan: m.$("#f1").checked, can_audits: m.$("#f2").checked, can_registrations: m.$("#f3").checked } }); m.close(); await load(); draw(); toast("Person added.", "ok"); }
      catch (e) { err.textContent = errMsg(e); err.hidden = false; }
    });
  }
  function bulkDialog() {
    const m = modal({ title: "Add several people", body: `<p>One person per line: <b>Name, email</b></p><div id="bErr" class="form-error" hidden></div><textarea id="bText" placeholder="Pooja Patil, pooja@example.com&#10;Sakshi Shah, sakshi@example.com" style="min-height:180px"></textarea><p class="hint" style="font-size:.85rem;color:var(--muted)">They are added as Employees without extra access. Their login must already exist (same email). You can tick their access afterwards.</p>`,
      foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-s>Add people</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
      const lines = m.$("#bText").value.split("\n").map((l) => l.trim()).filter(Boolean), made = [], bad = [];
      for (const l of lines) {
        const [name, email] = l.split(/[,;\t]/).map((s) => s.trim());
        if (!name || !/^\S+@\S+\.\S+$/.test(email || "")) { bad.push(l + " (needs a name and a valid email)"); continue; }
        try { made.push(await createUser({ name, email })); } catch (e) { bad.push(`${l} (${errMsg(e)})`); }
      }
      if (bad.length) { m.$("#bErr").innerHTML = "Not created:<br>" + bad.map(esc).join("<br>"); m.$("#bErr").hidden = false; }
      if (made.length) { await load(); draw(); if (!bad.length) m.close(); toast(`${made.length} added.`, "ok"); }
    });
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const u = users.find((x) => x.id === (b.dataset.toggle || b.dataset.del));
    if (b.dataset.new !== undefined) newDialog();
    else if (b.dataset.bulk !== undefined) bulkDialog();
    else if (b.dataset.toggle) {
      try { await pb.collection("ajas_staff").update(u.id, { disabled: !u.disabled }); await load(); draw(); toast(u.disabled ? "Account switched off." : "Account switched on.", "ok"); } catch (ex) { toast(errMsg(ex), "err"); }
    } else if (b.dataset.del) {
      if (!(await confirmBox(`Delete ${u.name || u.email}? ALL of their planner tasks are deleted too. Consider “Switch off” instead.`, { okText: "Delete person", danger: true }))) return;
      try { await pb.collection("ajas_staff").delete(u.id); await load(); draw(); toast("Deleted.", "ok"); } catch (ex) { toast(errMsg(ex), "err"); }
    }
  });
  root.addEventListener("change", async (e) => {
    const t = e.target, id = t.dataset.id || t.dataset.role; if (!id) return;
    const body = t.dataset.role ? { role: t.value } : { [t.dataset.flag]: t.checked };
    try { const r = await pb.collection("ajas_staff").update(id, body); Object.assign(users.find((x) => x.id === id), r); toast("Saved.", "ok"); if (t.dataset.role) draw(); } catch (ex) { toast(errMsg(ex), "err"); await load(); draw(); }
  });
  await load(); draw();
}
