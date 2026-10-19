// Manage the audits that appear on the public Services page.
import { pb, me, can } from "../api.js";
import { AUDIT_KINDS, AUDIT_STATUS } from "../categories.js";
import { esc, fmtDate, dbDate, toDb, toDbEndOfDay, todayISO, modal, confirmBox, toast, errMsg, busy } from "../util.js";

export async function mount(root) {
  if (!can.audits()) { root.innerHTML = `<div class="form-error">You do not have access to manage audits. Please ask the Admin.</div>`; return; }
  let audits = [], counts = {};
  async function load() {
    audits = await pb.collection("ajas_audits").getFullList({ sort: "-audit_date" });
    counts = {};
    if (can.registrations()) { try { (await pb.collection("ajas_registrations").getFullList({ fields: "audit" })).forEach((r) => { counts[r.audit] = (counts[r.audit] || 0) + 1; }); } catch { counts = {}; } }
  }
  const showCounts = () => can.registrations();
  function draw() {
    const today = todayISO();
    root.innerHTML = `<div class="page-title"><h1>Audits &amp; lectures</h1><button class="btn btn-primary" data-new>+ Add audit</button></div>
      <p style="color:var(--muted);max-width:75ch">Audits marked <b>Show on website</b> appear in the scrolling list on the Services page, newest date first, until their date has passed. People register from there.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Title</th><th>Type</th><th>Registration</th><th>On website</th>${showCounts() ? "<th>Registered</th>" : ""}<th></th></tr></thead><tbody>
      ${audits.length ? audits.map((a) => { const d = dbDate(a.audit_date), past = d < today; return `<tr style="${past ? "opacity:.65" : ""}"><td style="white-space:nowrap"><b>${fmtDate(d)}</b><br><small style="color:var(--muted)">${esc(a.start_time || "")}</small></td><td><b>${esc(a.title)}</b><br><small style="color:var(--muted)">${esc(a.location || "")}</small></td><td>${esc(AUDIT_KINDS[a.kind] || "—")}</td>
        <td><span class="badge ${a.status === "open" ? "ok" : a.status === "cancelled" ? "bad" : ""}">${esc(AUDIT_STATUS[a.status])}</span>${a.last_registration ? `<br><small style="color:var(--muted)">till ${fmtDate(a.last_registration)}</small>` : ""}</td>
        <td>${a.published ? `<span class="badge gold">Shown</span>` : `<span class="badge">Hidden</span>`}${past ? ` <span class="badge">Past</span>` : ""}</td>${showCounts() ? `<td><b>${counts[a.id] || 0}</b>${a.capacity ? ` / ${a.capacity}` : ""}</td>` : ""}
        <td style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-edit="${a.id}">Edit</button> <button class="btn btn-danger btn-sm" data-del="${a.id}">Delete</button></td></tr>`; }).join("") : `<tr><td colspan="7" class="empty">No audits yet. Click “Add audit”.</td></tr>`}</tbody></table></div>`;
  }

  function editor(a) {
    const x = a || { title: "", kind: "audit", description: "", audit_date: "", start_time: "", location: "", last_registration: "", capacity: "", status: "open", published: true };
    const plain = String(x.description || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
    const m = modal({ title: a ? "Edit audit" : "Add audit",
      body: `<div id="aErr" class="form-error" hidden></div>
        <div class="field"><label for="aTitle">Title *</label><input id="aTitle" type="text" value="${esc(x.title)}" placeholder="e.g. BRCGS Issue 9 awareness seminar"></div>
        <div class="row"><div class="field"><label for="aKind">Type</label><select id="aKind">${Object.entries(AUDIT_KINDS).map(([k, v]) => `<option value="${k}" ${k === x.kind ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="field"><label for="aStatus">Registration</label><select id="aStatus">${Object.entries(AUDIT_STATUS).map(([k, v]) => `<option value="${k}" ${k === x.status ? "selected" : ""}>${v}</option>`).join("")}</select></div></div>
        <div class="row"><div class="field"><label for="aDate">Date *</label><input id="aDate" type="date" value="${dbDate(x.audit_date)}"></div><div class="field"><label for="aTime">Time</label><input id="aTime" type="text" value="${esc(x.start_time)}" placeholder="10:00 AM"></div></div>
        <div class="row"><div class="field"><label for="aLoc">Place</label><input id="aLoc" type="text" value="${esc(x.location)}" placeholder="Venue or Online"></div><div class="field"><label for="aLast">Last day to register</label><input id="aLast" type="date" value="${dbDate(x.last_registration)}"><div class="hint">Leave empty for no deadline.</div></div></div>
        <div class="field"><label for="aCap">Seats (optional)</label><input id="aCap" type="number" min="0" value="${x.capacity ?? ""}"></div>
        <div class="field"><label for="aDesc">Short description</label><textarea id="aDesc">${esc(plain)}</textarea></div>
        <label class="check"><input type="checkbox" id="aPub" ${x.published ? "checked" : ""}> Show on the website</label>`,
      foot: `<button class="btn btn-ghost" data-c>Cancel</button><button class="btn btn-primary" data-s>${a ? "Save changes" : "Add audit"}</button>` });
    m.$("[data-c]").onclick = m.close;
    m.$("[data-s]").onclick = (ev) => busy(ev.currentTarget, async () => {
      const err = m.$("#aErr"); err.hidden = true;
      const data = { title: m.$("#aTitle").value.trim(), kind: m.$("#aKind").value, status: m.$("#aStatus").value, audit_date: toDb(m.$("#aDate").value), start_time: m.$("#aTime").value.trim(),
        location: m.$("#aLoc").value.trim(), last_registration: toDbEndOfDay(m.$("#aLast").value), capacity: m.$("#aCap").value ? +m.$("#aCap").value : 0,
        description: m.$("#aDesc").value.trim().split("\n").map(esc).join("<br>"), published: m.$("#aPub").checked };
      if (!data.title || !data.audit_date) { err.textContent = "Please fill the title and the date."; err.hidden = false; return; }
      try {
        if (a) await pb.collection("ajas_audits").update(a.id, data); else await pb.collection("ajas_audits").create({ ...data, created_by: me().id });
        m.close(); toast("Saved.", "ok"); await load(); draw();
      } catch (e) { err.textContent = errMsg(e); err.hidden = false; }
    });
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.new !== undefined) editor();
    else if (b.dataset.edit) editor(audits.find((a) => a.id === b.dataset.edit));
    else if (b.dataset.del) {
      const n = counts[b.dataset.del] || 0;
      if (await confirmBox(`Delete this audit${n ? ` and its ${n} registration(s)` : ""}? This cannot be undone. (To just hide it, edit it and untick “Show on the website”.)`, { okText: "Delete", danger: true })) {
        try { await pb.collection("ajas_audits").delete(b.dataset.del); await load(); draw(); toast("Deleted.", "ok"); } catch (ex) { toast(errMsg(ex), "err"); }
      }
    }
  });
  await load(); draw();
}
