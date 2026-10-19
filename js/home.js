import { pb } from "./api.js";
import { loadUpcomingAudits, auditItemHTML, openRegister } from "./public-audits.js";
import { errMsg, busy } from "./util.js";

// Upcoming audits box (home + contact pages)
const host = document.getElementById("homeAudits");
if (host) loadUpcomingAudits(4).then((list) => {
  host.innerHTML = list.length ? list.map((a) => auditItemHTML(a)).join("") : `<div class="audit-empty">No upcoming audits right now. Please check back soon.</div>`;
  host.addEventListener("click", (e) => { const b = e.target.closest("[data-register]"); if (b) openRegister(list.find((a) => a.id === b.dataset.register)); });
}).catch(() => { host.innerHTML = `<div class="audit-empty">Upcoming audits could not be loaded right now.</div>`; });

// Enquiry form
const form = document.getElementById("enqForm");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  busy(form.querySelector("button[type=submit]"), async () => {
    const err = document.getElementById("enqErr"); err.hidden = true;
    const v = Object.fromEntries(new FormData(form));
    if (v.website) return;
    if (!v.name.trim() || !v.phone.trim() || !/^\S+@\S+\.\S+$/.test(v.email)) { err.textContent = "Please enter your name, phone and a valid email."; err.hidden = false; return; }
    try {
      delete v.website; await pb.collection("ajas_enquiries").create(v);
      document.getElementById("enqFields").hidden = true; document.getElementById("enqOk").hidden = false;
    } catch (ex) { err.textContent = errMsg(ex); err.hidden = false; }
  });
});
