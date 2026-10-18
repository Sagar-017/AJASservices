// Draws the header + footer on every public page (edit the menu here, once).
import { COMPANY } from "./config.js";
import { esc } from "./util.js";
import { me } from "./api.js";

const PAGES = [
  ["index.html", "Home", "home"], ["objective.html", "Objective", "objective"], ["about.html", "About", "about"],
  ["services.html", "Services", "services"], ["contact.html", "Contact Us", "contact"],
];
const page = document.body.dataset.page;
const user = me();

document.getElementById("site-header").innerHTML = `
<div class="cert-ribbon"><div class="wrap"><span>ISO 9001:2015</span><span>ISO 14001:2015</span><span>ISO 45001:2018</span><span>HACCP</span><span>FSSC 22000</span></div></div>
<header class="site-header"><div class="wrap nav">
  <a class="brand" href="index.html" aria-label="${esc(COMPANY.name)} home"><img src="favicon.svg" alt="" width="36" height="36"><span>${esc(COMPANY.name)}</span></a>
  <button class="nav-toggle" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
  <nav class="menu" id="menu">
    ${PAGES.map(([href, label, id]) => `<a href="${href}" ${page === id ? 'aria-current="page"' : ""}>${label}</a>`).join("")}
    <a class="login-link" href="${user ? "app/index.html" : "login.html"}" ${page === "login" ? 'aria-current="page"' : ""}>${user ? "Open portal" : "Staff login"}</a>
  </nav>
</div></header>`;

document.getElementById("site-footer").innerHTML = `
<footer class="site-footer"><div class="wrap foot-grid">
  <div><h4>${esc(COMPANY.name)}</h4><p>${esc(COMPANY.tagline)}</p><p class="small">Quality, food safety, environment and occupational health &amp; safety management systems.</p></div>
  <div><h4>Contact</h4><p>${COMPANY.address.map(esc).join("<br>")}</p>
    <p>${esc(COMPANY.person)}<br><a href="tel:${esc(COMPANY.mobile)}">${esc(COMPANY.mobile)}</a><br><a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></p></div>
  <div><h4>Useful websites</h4><p class="links">
    <a href="https://www.nbqp.gov.in" target="_blank" rel="noopener">NBQP-QCI</a><a href="https://www.mpeda.gov.in" target="_blank" rel="noopener">MPEDA</a>
    <a href="https://www.fssai.gov.in" target="_blank" rel="noopener">FSSAI</a><a href="https://www.iso.org" target="_blank" rel="noopener">ISO</a>
    <a href="https://www.haccpalliance.org" target="_blank" rel="noopener">HACCP Alliance</a><a href="https://www.fssc.com" target="_blank" rel="noopener">FSSC 22000</a>
    <a href="https://www.bsigroup.com" target="_blank" rel="noopener">BSI Group</a><a href="https://www.dnv.com" target="_blank" rel="noopener">DNV</a></p></div>
</div><div class="wrap copy">&copy; ${new Date().getFullYear()} ${esc(COMPANY.name)}. All rights reserved.</div></footer>`;

const toggle = document.querySelector(".nav-toggle");
toggle.addEventListener("click", () => {
  const open = document.getElementById("menu").classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
