// The only file you normally need to edit.
// PB_URL = address of your PocketBase server (the database).
const onThisComputer = ["localhost", "127.0.0.1"].includes(location.hostname);
export const PB_URL = onThisComputer ? "http://127.0.0.1:8090" : "https://paperfree.bigbeetle.net";

export const COMPANY = {
  name: "AJAS Services",
  tagline: "Professional Consulting & Certification",
  address: ["C-201, Kalpvrux Sec-9,", "Khanda Colony, New Panvel (W)", "Panvel - 410206"],
  person: "Anil Zapate",
  mobile: "09987464642",
  email: "anilzapate@ajasservices.com",
};
