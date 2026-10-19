// The only file you normally need to edit.
// PB_URL = address of your PocketBase server (the database).
// Always uses the shared AJAS PocketBase server, also when you open the site from VS Code.
// (To test against another server, run in the browser console:  localStorage.ajas_pb_url = "http://127.0.0.1:8090")
const DEFAULT_PB = "https://paperfree.bigbeetle.net";
let override = "";
try { override = localStorage.getItem("ajas_pb_url") || ""; } catch { /* ignore */ }
export const PB_URL = override || DEFAULT_PB;

export const COMPANY = {
  name: "AJAS Services",
  tagline: "Professional Consulting & Certification",
  address: ["C-201, Kalpvrux Sec-9,", "Khanda Colony, New Panvel (W)", "Panvel - 410206"],
  person: "Anil Zapate",
  mobile: "09987464642",
  email: "anilzapate@ajasservices.com",
};
