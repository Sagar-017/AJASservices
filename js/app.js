// Staff portal shell: checks sign-in, draws the menu, and opens the right screen.
import { requireLogin, me, can, isStaff, logout, pb, ROLE_LABEL, store } from "./api.js";
import { esc, modal, toast, errMsg, busy } from "./util.js";

let user = null;
try { user = await requireLogin(); }
catch (e) { // server unreachable or another error: say so instead of spinning forever
  console.error(e);
  document.getElementById("view").innerHTML = `<div class="form-error" role="alert">${esc(errMsg(e))}
    <p style="margin:.6rem 0 0"><button class="btn btn-ghost" type="button" onclick="location.reload()">Try again</button>
    <a class="btn btn-ghost" href="../login.html">Back to sign in</a></p></div>`;
}
if (user) start();

function routes() {
  const u = me(), r = [];
  r.push({ id: "tools", label: "Tools", load: () => import("./views/tools.js") });
  if (!isStaff(u)) return r; // members (no AJAS staff access) only see Tools
  r.push({ id: "planner", label: can.plan(u) ? "Planner" : "My Calendar", load: () => import("./views/planner.js") });
  if (can.audits(u)) r.push({ id: "audits", label: "Audits", load: () => import("./views/audits.js") });
  if (can.registrations(u)) {
    r.push({ id: "registrations", label: "Registrations", load: () => import("./views/registrations.js") });
    r.push({ id: "enquiries", label: "Enquiries", load: () => import("./views/enquiries.js") });
  }
  if (can.team(u)) r.push({ id: "team", label: "Team & access", load: () => import("./views/team.js") });
  return r;
}

function start() {
  const u = me(), list = routes();
  const view = document.getElementById("view"), nav = document.getElementById("nav");
  const userBtn = document.getElementById("userBtn"), pop = document.getElementById("userPop");
  userBtn.innerHTML = `${esc(u.name || u.email)} · ${esc(ROLE_LABEL[u.role] || "Employee")}`;
  userBtn.onclick = () => { pop.hidden = !pop.hidden; userBtn.setAttribute("aria-expanded", !pop.hidden); };
  document.addEventListener("click", (e) => { if (!e.target.closest(".usermenu")) pop.hidden = true; });
  document.getElementById("outBtn").onclick = () => { logout(); location.replace("../login.html"); };
  const pwBtn = document.getElementById("pwBtn");
  if (u.source === "attendm") pwBtn.hidden = true; // AttendM passwords are changed inside AttendM
  else pwBtn.onclick = () => { pop.hidden = true; changePassword(); };

  let cleanup = null, token = 0;
  async function route() {
    const id = location.hash.replace(/^#\/?/, "") || (isStaff() ? "planner" : "tools");
    const r = list.find((x) => x.id === id) || list[0];
    nav.innerHTML = list.map((x) => `<a href="#/${x.id}" ${x.id === r.id ? 'aria-current="page"' : ""}>${esc(x.label)}</a>`).join("");
    cleanup?.(); cleanup = null; view.innerHTML = `<div class="spinner"></div>`;
    const mine = ++token;
    try {
      const mod = await r.load();
      if (mine !== token) return;
      const host = document.createElement("div"); // fresh container per screen, so old click handlers never linger
      view.replaceChildren(host);
      cleanup = (await mod.mount(host)) || null;
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="form-error">This screen could not be opened: ${esc(errMsg(e))}</div>`;
    }
  }
  addEventListener("hashchange", route);
  route();
}

function changePassword() {
  const m = modal({ title: "Change my password",
    body: `<div id="pwErr" class="form-error" hidden></div>
      <div class="field"><label>Current password</label><input id="p0" type="password" autocomplete="current-password"></div>
      <div class="field"><label>New password (at least 8 characters)</label><input id="p1" type="password" autocomplete="new-password"></div>
      <div class="field"><label>Repeat new password</label><input id="p2" type="password" autocomplete="new-password"></div>`,
    foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-s>Save password</button>` });
  m.$("[data-c]").onclick = m.close;
  m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
    const err = m.$("#pwErr"); err.hidden = true;
    const [a, b, c] = ["#p0", "#p1", "#p2"].map((s) => m.$(s).value);
    if (b.length < 8) { err.textContent = "The new password must have at least 8 characters."; err.hidden = false; return; }
    if (b !== c) { err.textContent = "The two new passwords do not match."; err.hidden = false; return; }
    try {
      const au = pb.authStore.record;
      await pb.collection("users").update(au.id, { oldPassword: a, password: b, passwordConfirm: c });
      await pb.collection("users").authWithPassword(au.email, b);
      m.close(); toast("Password changed.", "ok");
    } catch (e) { err.textContent = e.response?.data?.oldPassword ? "Your current password is not correct." : errMsg(e); err.hidden = false; }
  });
}
