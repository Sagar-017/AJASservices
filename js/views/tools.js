// Tools screen: one card per tool a signed-in person can open.
import { me, isAdmin } from "../api.js";
import { esc } from "../util.js";
import { ATTENDM_URL } from "../config.js";

const ICON_ATTENDM = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;

// Add a tool here and it appears on the screen. `url` empty = not connected yet.
function toolList() {
  return [
    {
      id: "attendm",
      name: "AttendM",
      text: "Daily attendance for the team: check in and out from your phone or laptop.",
      url: ATTENDM_URL,
      button: "Open AttendM",
      icon: ICON_ATTENDM,
      note: "New employee? Create your account inside AttendM first. Then sign in here with the same email and password.",
    },
  ];
}

export function mount(host) {
  const u = me(), admin = isAdmin(u);
  const cards = toolList().map((t) => {
    const action = t.url
      ? `<a class="btn btn-primary" href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.button)}</a>`
      : `<button class="btn btn-ghost" type="button" disabled>Not connected yet</button>
         <p class="tool-hint">${admin ? "Set the AttendM address in js/config.js (ATTENDM_URL)." : "Please ask the Admin to connect this tool."}</p>`;
    return `<article class="tool-card" aria-labelledby="t-${esc(t.id)}">
      <div class="tool-ic">${t.icon}</div>
      <h2 id="t-${esc(t.id)}">${esc(t.name)}</h2>
      <p>${esc(t.text)}</p>
      <div class="tool-act">${action}</div>
      <p class="tool-note">${esc(t.note)}</p>
    </article>`;
  }).join("");
  host.innerHTML = `<div class="page-title"><h1>Tools</h1></div>
    <p class="tool-lead">Hello ${esc((u.name || u.email || "").split(" ")[0])}. These are the tools you can open with your AJAS sign-in.</p>
    <div class="tool-grid">${cards}</div>`;
}
