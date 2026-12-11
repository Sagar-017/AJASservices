// Reads the AJAS yearly planner workbook (one sheet per month) and turns it into tasks.
// Layout it understands (same as "Plan for 2025.xlsx"):
//   one sheet per month, named like "Jan - 2025"; row with "Day" in column A = the people names;
//   the next row says "Plan"; then one row per day (1..31); one column per person; cell colour = type of work.
// Pure code (no page access) so it can also be tested outside the browser.

const MONTH_RE = /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-_.]*(\d{4})?/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export const DEFAULT_COLOR_MAP = {
  "4A86E8": "audit", "0000FF": "audit", "THEME4": "audit",
  "FFD966": "internal_audit", "E6B8AF": "training", "D3E3FD": "visit", "CFE2F3": "visit",
  "00FF00": "marked", "FF0000": "office",
  "FFFF00": "client_work", "F6B26B": "client_work", "FF9900": "client_work",
  "FFFFFF": "tbc", "NONE": "tbc",
  "999999": "leave", "B7B7B7": "holiday", "CCCCCC": "holiday", "D9D9D9": "holiday",
};

export function cellText(v) {
  if (v == null) return "";
  if (v instanceof Date) return "";
  if (typeof v === "object") {
    if (v.richText) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result);
    if (v.error) return "";
    if (v.text != null) return String(v.text);
    return "";
  }
  return String(v);
}
export const clean = (s) => cellText(s).replace(/\s+/g, " ").trim();

function colorOf(cell) {
  const f = cell.fill;
  if (!f || f.type !== "pattern" || f.pattern !== "solid" || !f.fgColor) return "NONE";
  const c = f.fgColor;
  if (c.argb) return c.argb.slice(-6).toUpperCase();
  if (c.theme != null) return "THEME" + c.theme;
  return "NONE";
}

// text rules win over colour (e.g. the word "Leave" is always leave)
export function classify(text, color, colorMap) {
  const t = text.toLowerCase();
  if (/^no work plan$/.test(t)) return null;
  if (/\bsick\b|\bleave\b/.test(t)) return "leave";
  if (/holiday|diwali|^holi$|^off$|^festival/.test(t)) return "holiday";
  if (/^exam\b/.test(t)) return "other";
  if (/^(office|wfh|work from home)\b/.test(t)) return "office";
  const cat = colorMap[color] || "client_work";
  if (cat === "leave" || cat === "holiday") return "client_work"; // grey weekend cell that still has a client name
  return cat;
}

export function normalizeName(s) { return clean(s).toLowerCase(); }

export async function parsePlanWorkbook(ExcelJS, buffer, colorMap = DEFAULT_COLOR_MAP) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheets = [], colors = {}, problems = [];
  for (const ws of wb.worksheets) {
    // which month / year?
    let month = null, year = null;
    const nm = ws.name.match(MONTH_RE);
    if (nm) { month = MONTHS.indexOf(nm[1].toLowerCase()); if (nm[2]) year = +nm[2]; }
    const a1 = ws.getCell("A1").value;
    if (a1 instanceof Date) { if (month == null) month = a1.getUTCMonth(); if (year == null) year = a1.getUTCFullYear(); }
    // header row = the row with "Day" in column A
    let hdr = 0;
    for (let r = 1; r <= 8 && !hdr; r++) if (clean(ws.getCell(r, 1).value).toLowerCase() === "day") hdr = r;
    if (month == null || !hdr) { problems.push(`Sheet “${ws.name}” skipped (not a month sheet).`); continue; }
    // people columns
    let lastDay = 0, maxCol = Math.min(ws.columnCount, 40);
    for (let c = 2; c <= maxCol; c++) if (clean(ws.getCell(hdr, c).value).toLowerCase() === "day") lastDay = c;
    if (!lastDay) { for (let c = maxCol; c >= 2; c--) if (clean(ws.getCell(hdr, c).value)) { lastDay = c + 1; break; } }
    const people = [];
    for (let c = 2; c < lastDay; c++) {
      const name = clean(ws.getCell(hdr, c).value);
      if (name && !/^(day|date)$/i.test(name)) people.push({ col: c, name });
    }
    // first data row = the row whose column A is 1
    let first = hdr + 2;
    for (let r = hdr + 1; r <= hdr + 4; r++) if (clean(ws.getCell(r, 1).value) === "1") { first = r; break; }
    const dim = new Date(Date.UTC(year || 2000, month + 1, 0)).getUTCDate();
    const all = [];
    for (const p of people) {
      for (let d = 1; d <= dim; d++) {
        const cell = ws.getCell(first + d - 1, p.col), text = clean(cell.value);
        if (!text) continue;
        const color = colorOf(cell);
        const category = classify(text, color, colorMap);
        const key = color; colors[key] ||= { count: 0, samples: new Set() };
        colors[key].count++; if (colors[key].samples.size < 3) colors[key].samples.add(text);
        all.push({ person: p.name, day: d, text, color, category });
      }
    }
    sheets.push({ name: ws.name, month, year, people: people.map((p) => p.name), all, cells: all.filter((c) => c.category) });
  }
  return { sheets, colors, problems };
}

// Join consecutive days (same person, text and type) into one task.
export function buildTasks(sheets, year) {
  const tasks = [];
  for (const s of sheets) {
    const dim = new Date(Date.UTC(year, s.month + 1, 0)).getUTCDate();
    const byPerson = {};
    for (const c of s.cells) if (c.day <= dim) (byPerson[c.person] ||= []).push(c);
    for (const [person, list] of Object.entries(byPerson)) {
      list.sort((a, b) => a.day - b.day);
      let cur = null;
      for (const c of list) {
        if (cur && c.day === cur.endDay + 1 && c.text.toLowerCase() === cur.title.toLowerCase() && c.category === cur.category) cur.endDay = c.day;
        else { cur = { person, title: c.text, category: c.category, month: s.month, startDay: c.day, endDay: c.day }; tasks.push(cur); }
      }
    }
  }
  return tasks;
}
