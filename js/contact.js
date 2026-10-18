import { COMPANY } from "./config.js";
import { esc } from "./util.js";
import "./home.js";
document.getElementById("contactDl").innerHTML = `
  <dt>Address</dt><dd>${COMPANY.address.map(esc).join("<br>")}</dd>
  <dt>Contact person</dt><dd>${esc(COMPANY.person)}</dd>
  <dt>Mobile</dt><dd><a href="tel:${esc(COMPANY.mobile)}">${esc(COMPANY.mobile)}</a></dd>
  <dt>Email</dt><dd><a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a></dd>`;
