import { loadUpcomingAudits, mountScroller, openRegister } from "./public-audits.js";
const host = document.getElementById("scrollerHost");
const pauseBtn = document.getElementById("pauseBtn");
loadUpcomingAudits(40).then((list) => {
  const s = mountScroller(host, list, openRegister);
  if (!s) { pauseBtn.hidden = true; return; }
  pauseBtn.onclick = () => { s.toggle(); const p = pauseBtn.getAttribute("aria-pressed") !== "true"; pauseBtn.setAttribute("aria-pressed", p); pauseBtn.textContent = p ? "Play" : "Pause"; };
}).catch(() => { host.innerHTML = `<div class="audit-empty">Upcoming audits could not be loaded right now. Please try again later.</div>`; pauseBtn.hidden = true; });
