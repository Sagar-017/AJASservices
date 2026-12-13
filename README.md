# AJAS Services – website + staff portal

Plain HTML, CSS and JavaScript. No build step: open `index.html` or serve the folder
(VS Code "Live Server", or `npx serve .`).

## Website pages

| File | Page |
|---|---|
| `index.html` | Home: hero, upcoming audit lectures, services, industries, FAQ |
| `about.html` | About us and the team |
| `services.html` | All 13 services and the upcoming audit lectures |
| `contact.html` | Contact details and free consultation request form |
| `login.html` | Staff login (opens the portal in `app/`) |
| `404.html` | "Page not found" page (used automatically by Netlify) |

Shared files: `assets/css/common.css` (font, logo, mobile menu, form messages),
`assets/js/common.js` (mobile menu, contact form), `assets/js/lectures.js` (lecture cards + sign-up pop-up).
Logo: `assets/brand/ajas-logo.svg` (dark text) and `ajas-logo-white.svg` (for dark backgrounds).
Font: Figtree (free, included in `assets/fonts`).

## Tools screen and sign-in
`login.html` accepts two kinds of login:

1. **AJAS website login** (PocketBase `users`). With an `ajas_staff` record the person gets the staff screens plus a **Tools** tab; without one they only see **Tools**.
2. **AttendM login** (AttendM's own server, FastAPI + MongoDB). Email + password, or AttendM employee ID + password, exactly as in the AttendM app. These people only see **Tools**. They change their password in AttendM.

The website tries the AJAS login first, then AttendM. If the AJAS server is down, AttendM logins still work, and the other way round.

* **New employees** register inside AttendM, then sign in here with the same details. There is no sign-up on this website.
* **Settings** (`js/config.js`): `ATTENDM_API` = AttendM's server (now `https://test-env.bigbeetle.net`, the address in the AttendM app's `src/utils/urls.js`); `ATTENDM_URL` = where the AttendM web app is published: `https://ajas-attendm.netlify.app` (Netlify site name `ajas-attendm`). Empty = card shows "Not connected yet".
* **Add another tool:** one entry in `toolList()` in `js/views/tools.js`.

## Where form submissions go

- **Lecture sign-ups**: sessions added by Admin/HR in the portal (Audits) appear on the website automatically,
  and sign-ups for them are saved to the portal (Registrations). If the portal server can't be reached, the
  sessions written in the page are shown instead and sign-ups go to **Netlify Forms** (`lecture-registration`).
- **Consultation requests** (contact page): saved to the portal (Enquiries) when an email is given;
  otherwise, or if the server can't be reached, they go to **Netlify Forms** (`consultation`).
- In Netlify: *Site configuration → Forms → Enable form detection*, then redeploy. Add an email
  notification there so new submissions reach the office inbox.

## Editing content

- Contact details are written in the footer of each page and on `contact.html`.
- The fallback lecture cards are in `index.html` and `services.html` (`.lecture-card`). Cards hide
  themselves after their last registration date.

## Portal: 1. Set up the database (one time, add-only, safe for a shared server)
AJAS uses its **own** collections, all named `ajas_*` (`ajas_staff` = who has which AJAS access, matched by email to your existing `users` login, `ajas_plan_years`, `ajas_tasks`, `ajas_audits`, `ajas_registrations`, `ajas_enquiries`). Nothing else on your PocketBase is touched. Needs PocketBase v0.23 or newer.

> ⚠ **Do NOT use the dashboard's *Settings → Import collections* for AJAS.** That screen deletes every collection that is not in the file. Use the setup page below, which only ever *adds* missing `ajas_*` collections and skips anything that already exists.

1. Start the site (see step 2 below) and open `http://127.0.0.1:5500/backend/setup.html` (Live Server) .
2. Enter the PocketBase address and your PocketBase **superuser** email + password (the account for the `/_/` dashboard; used only in that tab, never saved).
3. Click **1. Check only** - it lists what exists (untouched) and what will be created. Then click **2. Create the missing AJAS collections**.
4. Type the admin's email (an existing `users` login, e.g. `admin@ajas.com`) in the setup page. Step 2 also gives that email Admin access. Then sign in on `login.html` with your normal login. Add other people later under **Team & access** (their login must already exist in `users` with the same email).
5. `js/config.js` points to `https://paperfree.bigbeetle.net`; change `DEFAULT_PB` if your server is elsewhere.
6. Recommended: *Settings → Application → Rate limiting* ON (protects the public forms) and *Settings → Mail* (for “Forgot password” emails).

`backend/ajas-collections.json` is the list of collections the setup page creates.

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
Audits marked “Show on the website” scroll on the Home and Services pages until their date passes. Visitors register with name, email, phone; the same email cannot register twice for one audit, and registration closes automatically after the “last day to register”. Registrations appear instantly for authorised staff, who can filter, change status and **Download PDF** (table) or CSV.

## 6. Good to know
* New logins get a random temporary password shown once to the Admin. Staff change it from the top-right menu.
* Libraries live in `vendor/` (PocketBase SDK, ExcelJS for import, jsPDF + AutoTable for PDF), so no CDN is needed.
* The old `sw.js` / PWA files were dropped on purpose (cached stale pages and caused confusion after updates).
