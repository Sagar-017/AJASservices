# AJAS Services – website + staff portal

Plain HTML, CSS and JavaScript (no build step, no framework). PocketBase is the database/login server.

```
index / about / objective / services / contact .html   public website
login.html                                              staff login
app/index.html                                          staff portal (planner, audits, registrations, team)
css/  js/  vendor/                                      styles, code, libraries (already included)
backend/pb_migrations/1760000000_ajas_setup.js          creates every table + access rule in PocketBase
```

## 1. Set up the database (one time)
1. Use PocketBase **v0.23 or newer** (tested on v0.36).
2. Copy `backend/pb_migrations/1760000000_ajas_setup.js` into the `pb_migrations` folder that sits next to the `pocketbase` program, then restart PocketBase. It adds the fields to `users` and creates `plan_years`, `planner_tasks`, `audits`, `registrations`, `enquiries` with all access rules. (Old `domain_forms` data is left untouched.)
3. Open the PocketBase dashboard (`/_/`) → **users** → **New record**: create the first account with email, password, name, and **role = admin**. Tick `emailVisibility`.
4. In `js/config.js` set `PB_URL` to your PocketBase address (already points to `https://paperfree.bigbeetle.net` when not on localhost).
5. Recommended in the dashboard: *Settings → Application → Rate limiting* ON (protects the public forms) and *Settings → Mail* (so “Forgot password” emails work).

## 2. Publish
Upload the folder to Netlify (drag & drop or connect the GitHub repo). Nothing to build.
To try it on your computer: `python3 -m http.server 8080` inside the folder, open http://localhost:8080 (uses PocketBase on http://127.0.0.1:8090).

## 3. Who can do what
| | Admin | HR / Employee with a tick | Everyone else |
|---|---|---|---|
| See own tasks (My Calendar) | ✔ | ✔ | ✔ |
| Full team planner, add / change / delete / import | ✔ | **Planner** tick | – |
| Add / edit audits shown on the website | ✔ | **Manage audits** tick | – |
| See registrations + enquiries, PDF / CSV export | ✔ | **See registrations** tick | – |
| Add people, set ticks, reset passwords | ✔ | – | – |

Admin sets the ticks under **Team & access**. Rules are enforced by PocketBase itself, not only by the screens.

## 4. Planner & Excel import
* The portal opens on the **current year**; chips at the top switch to past years (locked until “Unlock editing”) or the next year.
* **+ New year plan** makes a blank year. **Import from Excel** reads a workbook laid out like `Plan for 2025.xlsx` (one sheet per month, people across, one row per day, coloured cells) and shows a check screen first: which Excel name is which login, and what each colour means. Choose “Replace everything in <year>” to re-import cleanly.
* Colours: blue = Audit, gold = Internal audit, yellow = client work, light blue = customer visit/audit, pink = training, white = to be confirmed, red = office/WFH, dark grey = leave, light grey = off/holiday. Words such as “Leave”, “Diwali Holiday”, “WFH …” are recognised even without colour. **Green** is not explained in the Excel legend – it is imported as “Marked (green)”.
* Consecutive days with the same client are joined into one entry (e.g. 6–8 Jan Harshiv). Click any box to change it; tick several people to give them the same work.

## 5. Audits & registrations
Audits marked “Show on the website” scroll on the Services page (and appear on Home/Contact) until their date passes. Visitors register with name, email, phone; the same email cannot register twice for one audit, and registration closes automatically after the “last day to register”. Registrations appear instantly for authorised staff, who can filter, change status and **Download PDF** (table) or CSV.

## 6. Good to know
* New logins get a random temporary password shown once to the Admin. Staff change it from the top-right menu.
* Libraries live in `vendor/` (PocketBase SDK, ExcelJS for import, jsPDF + AutoTable for PDF), so no CDN is needed.
* The old `sw.js` / PWA files were dropped on purpose (cached stale pages and caused confusion after updates).
