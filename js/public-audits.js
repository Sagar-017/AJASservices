// Upcoming audits on the public site: loading, the scroller, and the "Register" form.
import { pb } from "./api.js";
import { esc, todayISO, dbDate, fmtDate, MONTHS, parseISO, modal, errMsg, busy } from "./util.js";
import { AUDIT_KINDS } from "./categories.js";

export async function loadUpcomingAudits(limit = 30) {
  const res = await pb.collection("ajas_audits").getList(1, limit, {
    filter: `published = true && status != "cancelled" && audit_date >= "${todayISO()} 00:00:00.000Z"`,
    sort: "audit_date,start_time",
  });
  return res.items;
}

export const isOpen = (a) => a.status === "open" && (!a.last_registration || dbDate(a.last_registration) >= todayISO());
const isNew = (a) => a.created && Date.now() - new Date(a.created.replace(" ", "T")).getTime() < 14 * 864e5;

export function auditItemHTML(a, withButton = true) {
  const d = parseISO(dbDate(a.audit_date));
  const meta = [AUDIT_KINDS[a.kind], a.start_time, a.location].filter(Boolean).map(esc).join(" · ");
  const deadline = a.last_registration ? `Register by ${fmtDate(a.last_registration)}` : "";
  const desc = String(a.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return `<article class="audit-item ${isNew(a) ? "is-new" : ""}">
    <div class="date-tile" aria-label="${fmtDate(a.audit_date)}"><b>${d.getDate()}</b><span>${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}</span></div>
    <div><h4>${esc(a.title)}<span class="badge-new">NEW</span></h4>
      <div class="meta">${meta}${meta && deadline ? " · " : ""}${deadline}</div>
      ${desc ? `<p class="desc">${esc(desc.length > 140 ? desc.slice(0, 137) + "…" : desc)}</p>` : ""}
      ${withButton ? (isOpen(a) ? `<button class="btn btn-gold btn-sm" data-register="${a.id}">Register now</button>` : `<span class="badge bad">Registration closed</span>`) : ""}
    </div></article>`;
}

// Auto-scrolling list. Pauses on hover/focus, has a pause button, and is a normal scroll box for people who prefer reduced motion.
export function mountScroller(box, audits, onRegister) {
  if (!audits.length) { box.innerHTML = `<div class="audit-empty"><b>No upcoming audits right now.</b><br>Please check back soon, or contact us for the next schedule.</div>`; return; }
  const items = audits.map((a) => auditItemHTML(a)).join("");
  box.innerHTML = `<div class="scroller" tabindex="0" aria-label="Upcoming audits, scrollable list"><div class="scroller-track">${items}</div></div>`;
  const sc = box.querySelector(".scroller"), track = box.querySelector(".scroller-track");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || track.scrollHeight <= sc.clientHeight) sc.classList.add("manual");
  else { track.insertAdjacentHTML("beforeend", items); track.style.setProperty("--dur", `${Math.max(14, audits.length * 7)}s`); }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-register]"); if (!b) return;
    onRegister(audits.find((a) => a.id === b.dataset.register));
  });
  return { toggle: () => sc.classList.toggle("paused") };
}

export function openRegister(audit) {
  const when = [fmtDate(audit.audit_date), audit.start_time].filter(Boolean).join(", ");
  const m = modal({
    title: "Register for this audit",
    body: `<p style="margin-bottom:1rem"><b>${esc(audit.title)}</b><br><span style="color:var(--muted)">${esc(when)}${audit.location ? " · " + esc(audit.location) : ""}</span></p>
      <form id="regForm" novalidate>
        <div id="regErr" class="form-error" hidden></div>
        <div class="field"><label for="rn">Full name *</label><input id="rn" name="full_name" type="text" required autocomplete="name"></div>
        <div class="row"><div class="field"><label for="re">Email *</label><input id="re" name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="rp">Phone number *</label><input id="rp" name="phone" type="tel" required autocomplete="tel"></div></div>
        <div class="field"><label for="rc">Company (optional)</label><input id="rc" name="company" type="text" autocomplete="organization"></div>
        <input class="honey" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      </form>
      <div id="regOk" class="form-ok" hidden><b>Thank you!</b> You are registered. Our team has received your details and will contact you.</div>`,
    foot: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-send>Submit registration</button>`,
  });
  m.$("[data-close]").onclick = m.close;
  m.$("[data-send]").onclick = (ev) => busy(ev.currentTarget, async () => {
    const f = m.$("#regForm"), err = m.$("#regErr"); err.hidden = true;
    const v = Object.fromEntries(new FormData(f));
    if (v.website) return; // spam trap
    if (!v.full_name.trim() || !v.phone.trim() || !/^\S+@\S+\.\S+$/.test(v.email)) { err.textContent = "Please fill your name, a valid email and your phone number."; err.hidden = false; return; }
    try {
      await pb.collection("ajas_registrations").create({ audit: audit.id, full_name: v.full_name.trim(), email: v.email.trim(), phone: v.phone.trim(), company: v.company.trim() });
      f.hidden = true; m.$("#regOk").hidden = false; m.$("[data-send]").hidden = true; m.$("[data-close]").textContent = "Close";
    } catch (e) {
      const dup = JSON.stringify(e.response?.data || {}).includes("unique") || /already|unique/i.test(e.response?.message || "");
      err.textContent = dup ? "This email is already registered for this audit." : e.status === 400 ? "Registration is closed for this audit, or some details are not valid." : errMsg(e);
      err.hidden = false;
    }
  });
}
