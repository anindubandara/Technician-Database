# Technician Database

A private web app for keeping track of the piano technicians in your regions, who to call, what they can do and how their training is going. Only you and the colleagues you add can log in. Everything is stored in one Google Sheet that you own.

```
technician-database/
├── index.html, app.js, styles.css, pta1.js   ← the app (don't need to touch)
├── config.js                                 ← the ONLY file you edit (paste your script URL)
├── report.js, certfill.js                    ← training report (PowerPoint) and official certificate
├── assets/                                   ← background and logo for the training report
├── vendor/                                   ← PDF maker (pdf-lib), PowerPoint maker (PptxGenJS), QR reader (jsQR)
├── sw.js, manifest.webmanifest, icons/       ← installable + works offline
└── apps-script/Code.gs                       ← paste into Google Apps Script (the "server")
```

**Your data is NOT in these files.** The technicians, photos and trainings live only in the Google Sheet (`Technician Database.xlsx`, sent separately). The GitHub repository holds only the app, so it is safe for it to be public. Never upload the spreadsheet to GitHub.

**Try it first:** with `config.js` untouched, the app runs in **demo mode** with made-up technicians. Username `demo`, password `demo`.

---

## Setup (about 15 minutes, one time)

### Step 1: Put the database into Google Sheets

1. Upload **Technician Database.xlsx** to Google Drive, using the same Google account that owns the Piano Service Reports sheet.
2. Open it, then **File → Save as Google Sheets**. Work in the new Google Sheet from now on. You can delete the uploaded .xlsx.
3. Open **Extensions → Apps Script**, delete everything in `Code.gs`, paste in the whole of `apps-script/Code.gs`, and click **Save**.
4. In the function dropdown choose **setup**, then click **Run**. Allow the permissions (Advanced → Go to … → Allow), just as you did for the service reports app.

`setup` adds a **Users** tab with your login (username `anindu` plus a random password, shown when setup finishes and in the Password column). It also adds dropdowns for Status, the skill levels and Result.

### Step 2: Deploy the script

1. **Deploy → New deployment →** ⚙️ **Web app**.
2. **Execute as:** Me. **Who has access:** Anyone. (The script still checks the username and password on every request.)
3. Copy the **Web app URL** (ends in `/exec`).

### Step 3: Publish the app on GitHub Pages

1. Paste the URL into `config.js` → `API_URL: '…/exec'`.
2. Create a new GitHub repository (e.g. `Technician-Database`), upload all the files and folders, then **Settings → Pages → Deploy from a branch → main / (root)**.
3. After a minute it's live at `https://anindubandara.github.io/Technician-Database/`. Install it like your other apps (Share → Add to Home Screen on iPhone/iPad, the install icon in Chrome or Edge).

### Adding colleagues

Add a row on the **Users** tab: username, password, name, role, and tick **Active**.

- **Owner**: everything, including service reports logins and PINs.
- **Editor**: can add and edit technicians and trainings.
- **Viewer**: can look but not change anything.

Untick **Active** to lock someone out straight away.

---

## Connecting the Piano Service Reports app

This lets the database create logins in the service reports app, keeps names and companies in step, and shows each technician's report activity.

1. Open the **Piano Service Reports** Google Sheet and copy its ID: the long code in the address bar between `/d/` and `/edit`.
2. In the database's Apps Script, paste it into `REPAIR_SHEET_ID: '…'` at the top and click **Save**.
3. Run **setup** once more. It confirms the connection, and Google asks for permission to open the other sheet.
4. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (keeps the same URL).

What it does:

- **Create a service reports login** (button on a profile): makes a new ID like `UZ-004` and a 4-digit PIN, adds the row to the service reports **Technicians** tab, and gives you a ready-made message to copy or send on WhatsApp. Add the person's **Service Center Name** and **Distributor Code** in the service reports sheet if you use the work-system download.
- **Link existing logins**: menu ☰ → **Service reports link** lists the service reports logins that aren't linked to anyone in the database yet. Link each one to the right person (it suggests a match), or add the person as new.
- **Keeping names in step**: when you save a linked technician, their name, country, company and active/inactive status are copied to the service reports Technicians tab. The database is the master list, so make these changes here, not there.
- **Activity on each profile**: number of reports, last report, reports per month, work done, most serviced models, re-repairs and the latest comments.
- **Technicians keep their own contact details up to date**: in the service reports app they now have **My details** (menu, or a reminder on their home screen until they fill it in) for phone, WhatsApp, email and city. When you open the database, any newer changes are copied in automatically and you see a note such as "Sudhimon updated their contact details". It works the other way too: when you change a linked technician's contact details here, the service reports sheet is updated, so they see the right details. The most recent change wins.

For **My details** to work, the service reports app needs its updated files (sent separately): replace `Code.gs` in that sheet's Apps Script, run **setup** once (it adds Phone, WhatsApp, Email, City and Details Updated columns to its Technicians tab), deploy a new version, and upload the new `app.js`, `index.html` and `sw.js` to its GitHub repository.

Both sheets must belong to the same Google account, or that account must be able to edit the service reports sheet.

---

## Using it

- **Find**: search by name, company or city. Filter by country, skill and level ("who can do grand regulation in Uzbekistan?"). Tap the phone or WhatsApp buttons to get in touch.
- **Profile**: details, skills, notes, service reports activity, training history and PT-A1 graphs.
- **Recording a training**: **+ Training** on a profile, or **Trainings → Record a training**. Add several people at once for a webinar or group course. For a tuning exam, add the aural score and scan the PT-A1 QR code (take a photo of it) or paste the QR/CSV text. The graph score is worked out with the same rules as Piano Tuning Graph Maker, and the total is filled in for you.
- **Download database**: the **⤓ Download** button on Find (also in the ☰ menu) lets you pick region, countries, company/distributor, a skill and level, and status, and shows how many people match. **Excel** gives the raw data: a Technicians sheet with every field plus experience, age, last training, flags and service-report activity; a Trainings sheet; and an About sheet listing the filters used. **PDF** is a designed document for presentations: an overview page with totals and a skills-by-country grid, then a directory of technician cards grouped by country, with photos. Untick "Include phone & email" to leave contact details out of either file.
- **Age**: type the person's age as it is now. The app remembers which year that was and adds a year every January by itself. Ages already in the sheet count as 2026 ages.
- **Files on a training**: open a training's **Edit** and use **Files** to attach the **training report** and the **tuning graph** as PDF, JPG or PNG (up to 15 MB; phone photos are made smaller automatically). They're saved in a private Google Drive folder called *Technician Database Files*, and only people who can log in to the app can open them. They appear on the profile as **📄 Report file** and **📈 Graph file**. Choosing a new file replaces the old one.
- **Comparing graphs**: on a profile, tick two or more sessions to overlay them and see whether the person is improving.
- **Certificate**: on any training. Choose the **official certificate of achievement** (your Yamaha Music Gulf certificate, filled in with the name, course, dates and number, see "Official certificate" below) or a **simple certificate** (attendance for webinars and seminars). The certificate number is suggested from the last one used and saved with the training, so numbers don't repeat.
- **Training report**: on any training, **Training report** opens a form in the order of your report deck: cover and profile, day one, training process, final exam, progress and tips, follow-up. Fill in what you have; it's saved with the training. Add photos (day one, two process photos, follow-up/certificate handover); photos are not saved, only used for that PowerPoint. **Save & make PowerPoint** downloads an editable `.pptx` in the same style as your Nov 2026 Ayyappan report, with the tuning graph drawn from the PT-A1 readings and the scores filled in. Anything you left empty shows as [brackets] so you can finish it in PowerPoint. The titles use GT America; if PowerPoint shows another font, change `REPORT_TITLE_FONT` in `config.js`.
- **Skills map**: countries against skills. Red cells mean nobody at that level. The list underneath ranks countries by their gaps.
- **Trip plan**: choose a country to see everyone there, when they were last trained, their service reports activity, and what to cover. Use **Print / save PDF** for a one-page brief with space for notes.
- **Due**: never trained, due for training (no training in 24 months), failed last training, high re-repair rate, quiet in the service reports app, and details that need checking.

The suggested next training is the first skill below *Capable* in this order: tuning (machine or aural) → upright regulation → aural tuning → grand regulation → voicing → repair.

You can change `TRAINING_DUE_MONTHS` and `REPAIR_IDLE_DAYS` at the top of `Code.gs`. After any change to `Code.gs`, deploy a new version (Deploy → Manage deployments → ✏️ → New version).

### Official certificate

The official certificate is your fillable PDF (*Certificate of Achievement*). It stays in **your Google Drive**, not on GitHub, so nobody else can make Yamaha certificates from the public app files.

1. Upload the blank or any filled copy of the certificate PDF to Google Drive (same account as the database).
2. Open it in Drive, **Share → Copy link**, and copy the long ID between `/d/` and `/view`.
3. Paste it into `CERT_TEMPLATE_FILE_ID: '…'` at the top of the database's `Code.gs`, save, run **setup** once (Google asks for permission to read Drive files), and deploy a new version.

The app writes the name, course line ("YAMAHA … COURSE / from"), dates ("23rd to 27th November 2026") and number in the certificate's own GT America fonts, then removes the form fields so the PDF can't be edited afterwards.

### Daily brief (optional, for Alfred)

Set `BRIEF_KEY` in `Code.gs` to a long random word and deploy a new version. This link then returns a short "who is due for training" summary:

```
<your Web app URL>?brief=<BRIEF_KEY>             plain text
<your Web app URL>?brief=<BRIEF_KEY>&format=json  full list
```

---

## About the imported data

`Technician Database.xlsx` was made from *Technicians_Skill_map_database_new_format_current.xlsx*:

- **102 technicians**, with the 42 photos from the old file (cropped and kept small).
- **Country** comes from the city (e.g. Gauteng → South Africa). Where the old file had no location, it was taken from the people listed around them, and the notes say "Country guessed". Check those.
- **Status**: "No longer with…" entries are marked **Check**. Retired or "no longer a piano technician" entries are **Inactive**.
- **Skills** come from the old Tuning Technique and Other Techniques columns, mostly as *Capable*. They're a starting point, so adjust levels as you go.
- **74 trainings** come from "Last training course and date at YMGF". Where the old file gave only a month or a year, the date shows as e.g. "Aug 2021" or "2015".
- Phone, WhatsApp and email were not in the old file, so they're empty.
- **Experience**: the old file's "years of experience" numbers are kept but shown as an *old record*. When you edit someone, fill in **Service from** (the year they started) and the app works out their experience every year by itself.
- Trainings after 2022 (e.g. the Thomsun machine tuning course, Nov 2026) aren't in the old file. Add them in the app.
- "Keit Macfialane" and "Nofikov Sanjar" each appear twice, as they did in the old file. Merge or archive the duplicates.

Set a technician's status to **Archived** to hide them without deleting anything. To delete for good, delete the row in the sheet.

## Limits worth knowing

- The app loads the whole database in one go. That's fine for a few hundred technicians.
- Photos are stored inside the sheet as small images (about 15 KB each).
- Offline, the app shows the data from your last visit (without photos). Changes need a connection.
- Logins use a username and password from the Users tab, and stay signed in for 30 days per device. Use real passwords, because this holds people's contact details.
