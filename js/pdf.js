// PDF + CSV export (tables). Libraries are loaded only when someone clicks Export.
import { loadScript, esc, MONTHS, DAYS, iso, daysInMonth, isWeekend, weekday, fmtDate, dbDate } from "./util.js";
import { me } from "./api.js";
import { COMPANY } from "./config.js";
import { catOf } from "./categories.js";

async function pdfLibs() {
  await loadScript("../vendor/jspdf.umd.min.js");
  await loadScript("../vendor/jspdf.plugin.autotable.min.js");
  const { jsPDF } = window.jspdf;
  const table = (doc, o) => (window.autoTable ? window.autoTable(doc, o) : doc.autoTable(o));
  return { jsPDF, table };
}
const stamp = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// Generic "list as a neat table" PDF.
export async function exportTablePDF({ title, lines = [], head, body, filename, landscape = true, columnStyles = {} }) {
  const { jsPDF, table } = await pdfLibs();
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(29, 75, 115); doc.rect(0, 0, W, 20, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(COMPANY.name, 12, 9);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(232, 205, 110); doc.text(COMPANY.tagline, 12, 15);
  doc.setTextColor(15, 37, 55); doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.text(title, 12, 29);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90);
  const info = [...lines, `Generated ${stamp()} by ${me()?.name || me()?.email || ""}`, `Total rows: ${body.length}`];
  info.forEach((l, i) => doc.text(l, 12, 35 + i * 4.6));
  table(doc, { head: [head], body, startY: 36 + info.length * 4.6, theme: "grid", margin: { left: 12, right: 12, bottom: 14 },
    styles: { fontSize: 8.5, cellPadding: 2, lineColor: [210, 218, 226], lineWidth: 0.2, textColor: [30, 40, 50], overflow: "linebreak" },
    headStyles: { fillColor: [29, 75, 115], textColor: 255, fontStyle: "bold" }, alternateRowStyles: { fillColor: [245, 248, 251] }, columnStyles });
  const n = doc.getNumberOfPages(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`${COMPANY.name} — confidential`, 12, H - 6); doc.text(`Page ${i} of ${n}`, W - 12, H - 6, { align: "right" }); }
  doc.save(filename);
}

export function exportCSV(filename, head, body) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const text = "﻿" + [head, ...body].map((r) => r.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// One month of the planner, coloured like the Excel sheet.
export async function exportPlannerPDF({ year, month, people, byCell }) {
  const { jsPDF, table } = await pdfLibs();
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
  const W = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(29, 75, 115);
  doc.text(`${COMPANY.name} — Plan ${MONTHS[month]} ${year}`, 10, 12);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(110); doc.text(`Generated ${stamp()}`, W - 10, 12, { align: "right" });
  const n = daysInMonth(year, month), meta = [];
  const body = Array.from({ length: n }, (_, i) => {
    const date = iso(year, month, i + 1);
    meta.push({ we: isWeekend(date), cats: people.map((p) => (byCell[p.id + "|" + date] || [])[0]?.category) });
    return [`${i + 1} ${DAYS[weekday(date)]}`, ...people.map((p) => (byCell[p.id + "|" + date] || []).map((t) => t.title).join(" / "))];
  });
  table(doc, { head: [["Date", ...people.map((p) => p.name || p.email)]], body, startY: 17, theme: "grid", margin: { left: 8, right: 8, top: 8, bottom: 8 },
    styles: { fontSize: 6.5, cellPadding: 1, lineColor: [200, 208, 216], lineWidth: 0.15, overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: [29, 75, 115], textColor: 255, halign: "center" }, columnStyles: { 0: { fontStyle: "bold", cellWidth: 14 } },
    didParseCell(d) {
      if (d.section !== "body") return;
      const m = meta[d.row.index];
      if (m.we) d.cell.styles.fillColor = [229, 232, 236];
      if (d.column.index > 0 && m.cats[d.column.index - 1]) { const c = catOf(m.cats[d.column.index - 1]); d.cell.styles.fillColor = c.bg; d.cell.styles.textColor = c.fg; }
    } });
  // colour key
  const { CATEGORIES } = await import("./categories.js");
  const y = doc.lastAutoTable ? doc.lastAutoTable.finalY + 6 : 200; let x = 8;
  doc.setFontSize(7); CATEGORIES.forEach((c) => { doc.setFillColor(c.bg); doc.setDrawColor(150); doc.rect(x, y - 2.6, 4, 3, "FD"); doc.setTextColor(60); doc.text(c.label, x + 5.5, y); x += 8 + doc.getTextWidth(c.label); });
  doc.save(`AJAS-plan-${year}-${String(month + 1).padStart(2, "0")}.pdf`);
}
