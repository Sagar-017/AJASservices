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

// Tools shown on the Tools screen. Set the address where the AttendM web app is published.
// (To test another address, run in the browser console:  localStorage.ajas_attendm_url = "https://...")
let attendm = "";
try { attendm = localStorage.getItem("ajas_attendm_url") || ""; } catch { /* ignore */ }
export const ATTENDM_URL = attendm || "https://ajas-attendm.netlify.app";

// AttendM's own server (the one the AttendM app signs in to). People with an AttendM login
// can sign in to this website with it and open the Tools screen.
// (To test another server, run in the browser console:  localStorage.ajas_attendm_api = "https://...")
let attendmApi = "";
try { attendmApi = localStorage.getItem("ajas_attendm_api") || ""; } catch { /* ignore */ }
export const ATTENDM_API = (attendmApi || "https://test-env.bigbeetle.net").replace(/\/+$/, "");
