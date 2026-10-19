# AJAS Services – website + staff portal

Plain HTML, CSS and JavaScript (no build step, no framework). PocketBase is the database/login server.

```
index / about / objective / services / contact .html   public website
login.html                                              staff login
app/index.html                                          staff portal (planner, audits, registrations, team)
css/  js/  vendor/                                      styles, code, libraries (already included)
backend/pb_migrations/1760000000_ajas_setup.js          creates every table + access rule in PocketBase
```

## 1. Set up the database (one time, add-only, safe for a shared server)
AJAS uses its **own** collections, all named `ajas_*` (`ajas_staff` = the AJAS logins, `ajas_plan_years`, `ajas_tasks`, `ajas_audits`, `ajas_registrations`, `ajas_enquiries`). Nothing else on your PocketBase is touched. Needs PocketBase v0.23 or newer.

> ⚠ **Do NOT use the dashboard's *Settings → Import collections* for AJAS.** That screen deletes every collection that is not in the file. Use the setup page below, which only ever *adds* missing `ajas_*` collections and skips anything that already exists.

1. Start the site (see step 2 below) and open `http://127.0.0.1:5500/backend/setup.html` (Live Server) .
2. Enter the PocketBase address and your PocketBase **superuser** email + password (the account for the `/_/` dashboard; used only in that tab, never saved).
3. Click **1. Check only** - it lists what exists (untouched) and what will be created. Then click **2. Create the missing AJAS collections**.
4. In the PocketBase dashboard open **ajas_staff → New record**: email (e.g. `admin@ajas.com`), password, name, **role = admin**, tick **emailVisibility** → Create. This is the website login.
5. `js/config.js` points to `https://paperfree.bigbeetle.net`; change `DEFAULT_PB` if your server is elsewhere.
6. Recommended: *Settings → Application → Rate limiting* ON (protects the public forms) and *Settings → Mail* (for “Forgot password” emails).

`backend/ajas-collections.json` is the list of collections the setup page creates. (Alternative if you control the server files: copy `backend/pb_migrations/1760000000_ajas_setup.js` into its `pb_migrations` folder and restart - it also only adds `ajas_*` collections.)

## 2. Run / publish
Open the folder in VS Code → right-click `index.html` → **Open with Live Server** (or `python -m http.server 8080` in the folder). Upload the folder to Netlify (or connect the GitHub repo) to publish; no build step.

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
