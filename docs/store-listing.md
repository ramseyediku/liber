# Chrome Web Store submission

What the Developer Dashboard asks for, drafted from what the extension does
today. Re-check it against the code whenever permissions, data flows or
pricing change.

## Package

`npm run package` → `release/liber-<version>.zip` (release build: minified, no
source maps; only the files the extension loads). Upload that zip. Bump
`version` in `manifest.json` for every upload after the first. Run
`npm run build` afterwards to get source maps back for development.

## Store listing

**Name:** Liber – Job Application Tracker (from `manifest.json`)

**Summary (132 characters max):** Automatically capture and track job
applications as you apply across the web.

**Category:** Productivity (alternatively Tools).

**Description:**

> Liber keeps track of every job you apply for, without spreadsheets.
>
> Click Apply on a job site and Liber offers to save the application: the job
> title, company and location are filled in for you. Your applications live in
> one dashboard where you can update their status (Applied, Interviewing,
> Offer, Rejected, Withdrawn), add notes, search, and edit any detail.
>
> - Works on any job site; no copying and pasting.
> - Group applications into job profiles, one per kind of role you're after.
> - Local-first: your applications stay in your browser unless you turn on
>   Cloud Sync with a free account.
> - Export everything to CSV, or import from a spreadsheet.
> - Light and dark mode.
>
> Free: 10 saved applications and 1 job profile. Liber Premium (one-time
> £3.99, no subscription) removes every limit.

**Assets to make (not in the repo):**
- Screenshots, 1280×800 or 640×400, up to 5: the dashboard, the save prompt
  on a job page, the application detail panel, Settings → Plan, dark mode.
- Small promo tile, 440×280 (required).
- Store icon: 128×128, `src/assets/icons/icon128.png`.

**Privacy policy URL:** https://ramseyediku.github.io/liber/privacy.html

## Privacy practices tab

**Single purpose:** Liber tracks the job applications the user makes: it
captures the details of a job when the user applies for it and keeps them in
a dashboard the user manages.

**Permission justifications:**
- `storage`: keeps the user's applications, job profiles and settings in the
  browser (Liber is local-first).
- `notifications`: tells the user whether a job they chose to save was saved,
  was a duplicate, or hit the free limit.
- Host permission `<all_urls>` and the content script on all sites: job
  postings live on thousands of different sites (company career pages, job
  boards, applicant tracking systems), so Liber must be able to notice an
  Apply click and read that one job's details on whichever site the user is
  on. Nothing is read until the user confirms saving that job.

**Remote code:** No. All code is in the package; the extension only calls its
own backend (Supabase) over HTTPS for data, never to load code.

**Data usage disclosures** (tick in the dashboard; check each against the
privacy policy before submitting):
- Personally identifiable information: name, and email address for accounts.
- Authentication information: password, for accounts (handled by Supabase
  Auth; Liber never stores it itself).
- Website content: the text of a job page the user chose to save, sent to the
  backend (and Anthropic's API) only to read the job's title, company and
  location.
- Not collected: health, financial/payment details (Stripe handles card data;
  Liber only stores whether the account is paid), location, personal
  communications, user activity tracking, web history beyond the jobs the user
  saves.
- Certify: not sold to third parties; not used or transferred for purposes
  unrelated to the single purpose; not used to determine creditworthiness or
  for lending.

## Still to do before submitting

- [x] Contact email (edikuworkemail@gmail.com) on `site/privacy.html` and
      `site/terms.html`; published with the site on push to `main`.
- [ ] Swap the Stripe sandbox secrets for live ones (live key, live price ID,
      new live webhook endpoint and its secret) and clean up the sandbox
      `entitlements` rows (see docs/architecture.md, "Backend").
- [x] Deploy `update-job` (it now accepts the applied date, edited from the
      detail panel). Deployed 2026-12-05.
- [ ] Make the screenshots and promo tile listed above.
- [ ] Load `release/liber-<version>.zip` unpacked in a clean Chrome profile and
      go through: welcome → save a job on a real job site → edit it → sign up →
      Cloud Sync on → buy Premium (test mode) → restore with the key.
