import { login, logout, pb, me } from "./api.js";
import { errMsg, busy } from "./util.js";

const $ = (id) => document.getElementById(id);
const form = $("loginForm"), err = $("loginErr");
const next = new URLSearchParams(location.search).get("next");

function showSignedIn() {
  const u = me();
  form.hidden = !!u; $("loggedIn").hidden = !u;
  if (u) $("who").textContent = u.name || u.email;
}
showSignedIn();
$("switchUser").onclick = () => { logout(); showSignedIn(); };

$("showPw").onclick = () => { const p = $("password"); const show = p.type === "password"; p.type = show ? "text" : "password"; $("showPw").textContent = show ? "Hide" : "Show"; };

form.addEventListener("submit", (e) => {
  e.preventDefault(); err.hidden = true;
  busy(form.querySelector("button[type=submit]"), async () => {
    try {
      await login($("email").value, $("password").value, $("remember").checked);
      location.href = "app/index.html";
    } catch (ex) {
      err.textContent = ex.status === 400 ? "Wrong email, employee ID or password. Please try again." : (ex.status === 0 ? ex.message : errMsg(ex));
      err.hidden = false;
    }
  });
});

$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = "Type your email address above first, then click 'Forgot password?'. AttendM users can also reset their password in the AttendM app."; err.hidden = false; return; }
  err.hidden = true;
  try { await pb.collection("users").requestPasswordReset(email); } catch { /* do not reveal whether the email exists */ }
  const ok = $("loginOk"); ok.textContent = "If this email belongs to a staff account, a password reset link has been sent. If nothing arrives, ask the Admin to set a new password for you."; ok.hidden = false;
};
