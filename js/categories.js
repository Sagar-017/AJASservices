// The colour code of the planner - the same colours the Excel sheets use.
export const CATEGORIES = [
  { id: "audit",          label: "Audit",                 bg: "#4a86e8", fg: "#ffffff", hint: "Certification / third-party audit (blue in Excel)" },
  { id: "internal_audit", label: "Internal audit",        bg: "#ffd966", fg: "#3d2f00", hint: "Internal audits (gold in Excel)" },
  { id: "client_work",    label: "Client work / visit",   bg: "#fff04d", fg: "#3d3700", hint: "Planned client work (yellow in Excel)" },
  { id: "visit",          label: "Customer visit / audit", bg: "#d3e3fd", fg: "#12315c", hint: "Customer visit / audit (light blue in Excel)" },
  { id: "training",       label: "Training",              bg: "#e6b8af", fg: "#4a1d12", hint: "Trainings (pink in Excel)" },
  { id: "tbc",            label: "Visit to be confirmed", bg: "#ffffff", fg: "#4b5968", hint: "Not confirmed yet (white in Excel)", dashed: true },
  { id: "marked",         label: "Marked (green)",        bg: "#7ee26b", fg: "#10360a", hint: "Green cells in Excel - meaning not given in the legend" },
  { id: "office",         label: "Office / WFH",          bg: "#f4b6b6", fg: "#5a1111", hint: "Office or work from home (red in Excel)" },
  { id: "leave",          label: "Leave",                 bg: "#999999", fg: "#ffffff", hint: "Leave / sick leave (dark grey in Excel)" },
  { id: "holiday",        label: "Off / Holiday",         bg: "#c9ced4", fg: "#2b3138", hint: "Off, holiday, Diwali (light grey in Excel)" },
  { id: "other",          label: "Other (exam, etc.)",    bg: "#e8eaed", fg: "#2b3138", hint: "Anything else" },
];
export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const catOf = (id) => CAT[id] || CAT.other;

export const AUDIT_KINDS = { audit: "Audit", internal_audit: "Internal audit", training: "Training", seminar: "Seminar", workshop: "Workshop" };
export const AUDIT_STATUS = { open: "Open for registration", closed: "Registration closed", cancelled: "Cancelled", completed: "Completed" };
export const REG_STATUS = { new: "New", confirmed: "Confirmed", attended: "Attended", cancelled: "Cancelled" };
