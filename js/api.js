// PocketBase connection + sign-in helpers. Every page imports `pb` from here.
import PocketBase, { BaseAuthStore } from "../vendor/pocketbase.es.mjs";
import { PB_URL } from "./config.js";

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

// Sign-in uses the existing "users" collection. "ajas_staff" holds each person's AJAS role/access, matched by email.
// Anyone with a valid login is a "member" and can open the Tools screen. Staff screens need an ajas_staff record.
let staff = null;
const memberStub = () => { const r = pb.authStore.record || {}; return { role: "member", email: r.email, name: r.name || r.email }; };
export const me = () => (pb.authStore.isValid ? staff || memberStub() : null);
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

export async function login(email, password, remember) {
  store.remember = remember;
  const r = await pb.collection("users").authWithPassword(email.trim(), password);
  await loadStaff(); // no AJAS access record is fine: the person is a member and sees the Tools screen
  return r;
}
export function logout() { staff = null; pb.authStore.clear(); }

// Used by the staff portal: send people who are not signed in to the login page,
// and refresh their name / access from the server every time the portal opens.
export async function requireLogin() {
  if (!pb.authStore.isValid) { location.replace("../login.html?next=app"); return null; }
  try { await pb.collection("users").authRefresh(); await loadStaff(); }
  catch (e) { if (e.status === 401 || e.status === 403 || e.status === 404) { logout(); location.replace("../login.html?next=app"); return null; } throw e; }
  return me();
}
