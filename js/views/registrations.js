// Audit registrations: the list people created on the website. Visible only to Admin and people the Admin authorised.
import { pb, can, isAdmin } from "../api.js";
import { AUDIT_KINDS, REG_STATUS } from "../categories.js";
import { esc, fmtDate, dbDate, toast, errMsg, confirmBox, busy } from "../util.js";
import { exportTablePDF, exportCSV } from "../pdf.js";

export async function mount(root) {
  if (!can.registrations()) { root.innerHTML = `<div class="form-error">You do not have access to registrations. Please ask the Admin.</div>`; return; }
  const st = { audit: "", status: "", q: "", audits: [], regs: [] };
  const auditOf = (id) => st.audits.find((a) => a.id === id);

  async function load() {
    st.audits = await pb.collection("ajas_audits").getFullList({ sort: "-audit_date" });
    st.regs = await pb.collection("ajas_registrations").getFullList({ sort: "-created" });
  }
  const rows = () => st.regs.filter((r) => (!st.audit || r.audit === st.audit) && (!st.status || (r.status || "new") === st.status) &&
    (!st.q || [r.full_name, r.email, r.phone, r.company].join(" ").toLowerCase().includes(st.q.toLowerCase())));

  function tableData() {
    const list = rows();
    return list.map((r, i) => { const a = auditOf(r.audit); return [i + 1, a?.title || "(deleted audit)", fmtDate(a?.audit_date), r.full_name, r.email, r.phone, r.company || "", REG_STATUS[r.status || "new"], fmtDate((r.created || "").slice(0, 10))]; });
  }
  const HEAD = ["#", "Audit", "Audit date", "Full name", "Email", "Phone", "Company", "Status", "Registered on"];

  function draw() {
    const list = rows();
    root.innerHTML = `
      <div class="page-title"><h1>Audit registrations</h1>
        <div class="toolbar no-print" style="margin:0"><button class="btn btn-primary btn-sm" data-pdf>⬇ Download PDF</button><button class="btn btn-ghost btn-sm" data-csv>Download CSV (Excel)</button><button class="btn btn-ghost btn-sm" data-print>Print</button></div></div>
      <div class="stat-row"><div class="stat"><b>${st.regs.length}</b><span>Total registrations</span></div><div class="stat"><b>${st.regs.filter((r) => (r.status || "new") === "new").length}</b><span>New (not yet contacted)</span></div><div class="stat"><b>${list.length}</b><span>Shown below</span></div></div>
      <div class="toolbar no-print">
        <select id="fAudit" aria-label="Audit"><option value="">All audits</option>${st.audits.map((a) => `<option value="${a.id}" ${a.id === st.audit ? "selected" : ""}>${esc(a.title)} — ${fmtDate(a.audit_date)}</option>`).join("")}</select>
        <select id="fStatus" aria-label="Status"><option value="">Any status</option>${Object.entries(REG_STATUS).map(([k, v]) => `<option value="${k}" ${k === st.status ? "selected" : ""}>${v}</option>`).join("")}</select>
        <input id="fQ" type="search" placeholder="Search name, email, phone…" value="${esc(st.q)}" aria-label="Search">
      </div>
      <div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Audit</th><th>Full name</th><th>Email</th><th>Phone</th><th>Company</th><th>Registered</th><th>Status</th>${isAdmin() || can.registrations() ? `<th class="no-print"></th>` : ""}</tr></thead>
      <tbody>${list.length ? list.map((r, i) => { const a = auditOf(r.audit); return `<tr><td>${i + 1}</td><td><b>${esc(a?.title || "(deleted)")}</b><br><small style="color:var(--muted)">${fmtDate(a?.audit_date)}</small></td><td>${esc(r.full_name)}</td><td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a></td><td>${esc(r.company || "")}</td><td>${fmtDate((r.created || "").slice(0, 10))}</td>
        <td><select data-status="${r.id}" aria-label="Status">${Object.entries(REG_STATUS).map(([k, v]) => `<option value="${k}" ${k === (r.status || "new") ? "selected" : ""}>${v}</option>`).join("")}</select></td>
        <td class="no-print"><button class="btn btn-danger btn-sm" data-del="${r.id}" aria-label="Delete registration">Delete</button></td></tr>`; }).join("") : `<tr><td colspan="9" class="empty">No registrations match.</td></tr>`}</tbody></table></div>`;
  }

  function fileTitle() { const a = auditOf(st.audit); return a ? `Registrations — ${a.title} (${fmtDate(a.audit_date)})` : "Audit registrations — all audits"; }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pdf !== undefined) busy(b, async () => {
      const a = auditOf(st.audit);
      try { await exportTablePDF({ title: fileTitle(), lines: [a ? `${AUDIT_KINDS[a.kind] || "Audit"} on ${fmtDate(a.audit_date)}${a.start_time ? ", " + a.start_time : ""}${a.location ? " — " + a.location : ""}` : "All audits", st.status ? `Status filter: ${REG_STATUS[st.status]}` : "", st.q ? `Search: ${st.q}` : ""].filter(Boolean), head: HEAD, body: tableData(), filename: `AJAS-registrations-${new Date().toISOString().slice(0, 10)}.pdf`, columnStyles: { 0: { cellWidth: 9 } } }); }
      catch (ex) { toast(errMsg(ex), "err"); }
    });
    else if (b.dataset.csv !== undefined) exportCSV(`AJAS-registrations-${new Date().toISOString().slice(0, 10)}.csv`, HEAD, tableData());
    else if (b.dataset.print !== undefined) print();
    else if (b.dataset.del) confirmBox("Delete this registration? This cannot be undone.", { okText: "Delete", danger: true }).then(async (ok) => {
      if (!ok) return; try { await pb.collection("ajas_registrations").delete(b.dataset.del); st.regs = st.regs.filter((r) => r.id !== b.dataset.del); draw(); toast("Deleted.", "ok"); } catch (ex) { toast(errMsg(ex), "err"); }
    });
  });
  root.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.id === "fAudit") { st.audit = t.value; draw(); } else if (t.id === "fStatus") { st.status = t.value; draw(); }
    else if (t.dataset.status) { try { await pb.collection("ajas_registrations").update(t.dataset.status, { status: t.value }); st.regs.find((r) => r.id === t.dataset.status).status = t.value; toast("Status updated.", "ok"); } catch (ex) { toast(errMsg(ex), "err"); } }
  });
  root.addEventListener("input", (e) => { if (e.target.id === "fQ") { st.q = e.target.value; const pos = e.target.selectionStart; draw(); const q = root.querySelector("#fQ"); q.focus(); q.setSelectionRange(pos, pos); } });

  await load(); draw();
  let timer; pb.collection("ajas_registrations").subscribe("*", () => { clearTimeout(timer); timer = setTimeout(async () => { try { st.regs = await pb.collection("ajas_registrations").getFullList({ sort: "-created" }); draw(); } catch { /* */ } }, 500); }).catch(() => {});
  return () => { clearTimeout(timer); pb.collection("ajas_registrations").unsubscribe("*").catch(() => {}); };
}
