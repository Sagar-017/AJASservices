import { pb, can } from "../api.js";
import { esc, fmtDate, toast, errMsg, confirmBox, busy } from "../util.js";
import { exportTablePDF, exportCSV } from "../pdf.js";

export async function mount(root) {
  if (!can.registrations()) { root.innerHTML = `<div class="form-error">You do not have access to enquiries. Please ask the Admin.</div>`; return; }
  let list = await pb.collection("ajas_enquiries").getFullList({ sort: "-created" });
  const HEAD = ["#", "Received", "Name", "Phone", "Email", "Company", "Business", "Service wanted", "Message"];
  const data = () => list.map((r, i) => [i + 1, fmtDate((r.created || "").slice(0, 10)), r.name, r.phone, r.email, r.company || "", r.nature || "", r.service || "", r.message || ""]);
  function draw() {
    root.innerHTML = `<div class="page-title"><h1>Website enquiries</h1><div class="toolbar no-print" style="margin:0"><button class="btn btn-primary btn-sm" data-pdf>⬇ Download PDF</button><button class="btn btn-ghost btn-sm" data-csv>Download CSV (Excel)</button></div></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Received</th><th>Name</th><th>Phone</th><th>Email</th><th>Company</th><th>Business</th><th>Service wanted</th><th>Message</th><th></th></tr></thead><tbody>
      ${list.length ? list.map((r) => `<tr><td>${fmtDate((r.created || "").slice(0, 10))}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.phone)}</td><td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td>${esc(r.company || "")}</td><td>${esc(r.nature || "")}</td><td>${esc(r.service || "")}</td><td style="min-width:220px">${esc(r.message || "")}</td><td><button class="btn btn-danger btn-sm" data-del="${r.id}">Delete</button></td></tr>`).join("") : `<tr><td colspan="9" class="empty">No enquiries yet.</td></tr>`}</tbody></table></div>`;
  }
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pdf !== undefined) busy(b, () => exportTablePDF({ title: "Website enquiries", head: HEAD, body: data(), filename: `AJAS-enquiries-${new Date().toISOString().slice(0, 10)}.pdf`, columnStyles: { 0: { cellWidth: 9 }, 8: { cellWidth: 60 } } }).catch((ex) => toast(errMsg(ex), "err")));
    else if (b.dataset.csv !== undefined) exportCSV(`AJAS-enquiries-${new Date().toISOString().slice(0, 10)}.csv`, HEAD, data());
    else if (b.dataset.del && (await confirmBox("Delete this enquiry?", { okText: "Delete", danger: true }))) {
      try { await pb.collection("ajas_enquiries").delete(b.dataset.del); list = list.filter((r) => r.id !== b.dataset.del); draw(); } catch (ex) { toast(errMsg(ex), "err"); }
    }
  });
  draw();
}
