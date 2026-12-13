// PocketBase connection + sign-in helpers. Every page imports `pb` from here.
import PocketBase, { BaseAuthStore } from "../vendor/pocketbase.es.mjs";
import { PB_URL, ATTENDM_API } from "./config.js";

const KEY = "ajas_auth";
// Keeps the sign-in in localStorage ("Remember me") or sessionStorage (until the tab closes).
class AjasStore extends BaseAuthStore {
  constructor() {
    super();
    try {
      const raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
      if (raw) { const { token, record } = JSON.parse(raw); super.save(token, record); }
    } catch { /* ignore broken storage */ }
  }
  save(token, record) {
    super.save(token, record);
    try {
      const inSession = sessionStorage.getItem(KEY) && !localStorage.getItem(KEY);
      const target = inSession ? sessionStorage : localStorage;
      if (this.remember === false) { target.removeItem(KEY); sessionStorage.setItem(KEY, JSON.stringify({ token, record })); }
      else target.setItem(KEY, JSON.stringify({ token, record }));
    } catch { /* storage blocked */ }
  }
  clear() { super.clear(); try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* */ } }
}

export const store = new AjasStore();
export const pb = new PocketBase(PB_URL, store);
pb.autoCancellation(false);

// Two ways to sign in:
// 1. AJAS website login (PocketBase "users"). With an "ajas_staff" record you get the staff screens;
//    without one you are a "member" and see the Tools screen.
// 2. AttendM login (AttendM's own server). These people are members and see the Tools screen.
let staff = null;
const MKEY = "ajas_member";
const readMember = () => {
  try {
    const raw = localStorage.getItem(MKEY) || sessionStorage.getItem(MKEY);
    const m = raw ? JSON.parse(raw) : null;
    return m && m.exp > Date.now() ? m : null;
  } catch { return null; }
};
const saveMember = (m, remember) => { try { (remember === false ? sessionStorage : localStorage).setItem(MKEY, JSON.stringify(m)); } catch { /* storage blocked */ } };
const clearMember = () => { try { localStorage.removeItem(MKEY); sessionStorage.removeItem(MKEY); } catch { /* */ } };

const pbMember = () => { const r = pb.authStore.record || {}; return { role: "member", source: "ajas", email: r.email, name: r.name || r.email }; };
export const me = () => {
  if (pb.authStore.isValid) return staff || pbMember();
  const m = readMember();
  return m ? { role: "member", source: "attendm", email: m.email, name: m.name || m.email || m.emp_id } : null;
};
export const isStaff = (u = me()) => !!u && u.role !== "member";
async function loadStaff() {
  const email = (pb.authStore.record?.email || "").trim();
  try { staff = await pb.collection("ajas_staff").getFirstListItem(pb.filter("email = {:e} && disabled != true", { e: email })); }
  catch (e) { if (e.status === 404 || e.status === 403) staff = null; else throw e; }
  return staff;
}
export const isAdmin = (u = me()) => u?.role === "admin";
export const can = {
  plan: (u = me()) => isAdmin(u) || u?.can_plan === true,
  audits: (u = me()) => isAdmin(u) || u?.can_audits === true,
  registrations: (u = me()) => isAdmin(u) || u?.can_registrations === true,
  team: (u = me()) => isAdmin(u),
};
export const ROLE_LABEL = { admin: "Admin", hr: "HR", employee: "Employee", member: "Member" };

const withTimeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const badLogin = () => Object.assign(new Error("Wrong email or password. Please try again."), { status: 400 });
const noServer = () => Object.assign(new Error("Cannot reach the sign-in server right now. Please try again later."), { status: 0 });

// Sign in on AttendM's server: email + password, or employee ID + password (same as the AttendM app).
async function attendmLogin(id, password) {
  const byEmail = id.includes("@");
  const body = new FormData();
  body.append(byEmail ? "username" : "emp_id", id);
  body.append("password", password);
  let res;
  try { res = await fetch(`${ATTENDM_API}/auth/jwt/${byEmail ? "login" : "empid-login"}`, { method: "POST", body, signal: withTimeout(12000) }); }
  catch { throw noServer(); }
  if (res.status >= 500) throw noServer();
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw badLogin(); // AttendM answers 400 (or an empty reply) for a wrong login
  let user = {};
  try {
    const r2 = await fetch(`${ATTENDM_API}/users/me`, { headers: { Authorization: `Bearer ${data.access_token}` }, signal: withTimeout(12000) });
    if (r2.ok) user = await r2.json();
  } catch { /* name is optional */ }
  if (user.is_active === false) throw badLogin();
  return { token: data.access_token, email: user.email || (byEmail ? id : ""), name: user.name || "", emp_id: user.employee_id || data.emp_id || (byEmail ? "" : id), exp: Date.now() + 47 * 3600e3 };
}

export async function login(id, password, remember) {
  id = id.trim(); store.remember = remember;
  logout();
  let pbErr = null;
  if (id.includes("@")) {
    try {
      const r = await pb.collection("users").authWithPassword(id, password);
      await loadStaff(); // no AJAS access record is fine: the person is a member and sees the Tools screen
      return r;
    } catch (e) { pbErr = e; pb.authStore.clear(); staff = null; }
  }
  // Not an AJAS website login (or that server is down): try the AttendM login.
  try { const m = await attendmLogin(id, password); saveMember(m, remember); return m; }
  catch (e) {
    if (e.status === 0 && pbErr && pbErr.status === 400) throw badLogin(); // website said "wrong password", AttendM unreachable
    if (e.status === 0 && pbErr && pbErr.status !== 0) throw pbErr;
    throw e;
  }
}
export function logout() { staff = null; pb.authStore.clear(); clearMember(); }

// Used by the staff portal: send people who are not signed in to the login page,
// and refresh their name / access from the server every time the portal opens.
export async function requireLogin() {
  const out = () => { logout(); location.replace("../login.html?next=app"); return null; };
  if (pb.authStore.isValid) {
    try { await pb.collection("users").authRefresh(); await loadStaff(); }
    catch (e) { if (e.status === 401 || e.status === 403 || e.status === 404) return out(); throw e; }
    return me();
  }
  const m = readMember();
  if (!m) return out();
  try { // check the AttendM sign-in is still valid; if AttendM's server is down, keep the person signed in
    const r = await fetch(`${ATTENDM_API}/users/me`, { headers: { Authorization: `Bearer ${m.token}` }, signal: withTimeout(8000) });
    if (r.status === 401 || r.status === 403) return out();
  } catch { /* offline: Tools screen still works */ }
  return me();
}
