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

**Summary (132 characters max):**
```
Automatically capture and track job applications as you apply across the web.
```

**Category:** Workflow & Planning (under Productivity). **Language:** English.

**Description:**
```
Job hunting means applying to dozens of roles across dozens of sites, and losing track of them fast. Which companies have you applied to? When? Who replied, and who's gone quiet? Liber answers all of that, automatically.

HOW IT WORKS
When you click Apply on a job posting, Liber asks if you'd like to save it. Say yes and it records the job title, company and location for you, from any job site. No copying, no pasting, no spreadsheet to maintain. Every application lands in one dashboard where you can follow it from the first click to the offer.

WHY INSTALL IT
• Never lose track: every role you've applied for, in one place, searchable in seconds
• Know where you stand: mark each one Applied, Interviewing, Offer, Rejected or Withdrawn
• Follow up at the right time: Liber shows how long you've been waiting to hear back
• Be ready for every call: keep notes on interview dates, contacts and next steps
• Stay organised across different searches with a job profile for each kind of role
• Your data stays yours: export everything to CSV, or bring in an existing spreadsheet

PRIVATE BY DEFAULT
Your applications stay in your browser. Turn on Cloud Sync with a free account only if you want a backup and access on other devices. Liber reads a job page only when you choose to save that job, and never sells your data or uses it for advertising.

FREE TO START
Track up to 10 applications for free. Liber Premium removes every limit with a one-time payment of £3.99. No subscription.
```

**Images** (in `~/Pictures/Liber/store/`, not in the repo): store icon
`store-icon-128.png` (96px artwork, transparent padding), promo tile
`promo-tile-440x280.png`, screenshots at 1280×800 with no alpha.

**Privacy policy URL:** https://ramseyediku.github.io/liber/privacy.html

## Privacy practices tab

**Single purpose description:**
```
Liber tracks the job applications a user makes. When the user clicks Apply on a job posting, Liber offers to save that job and records its title, company and location, then keeps every saved application in a dashboard where the user can update its status (Applied, Interviewing, Offer, Rejected, Withdrawn), edit its details, add notes, search and export them.
```

**storage justification:**
```
Liber is local-first: the user's saved job applications, job profiles and settings (such as theme and Cloud Sync on/off) are stored in chrome.storage.local so they stay on the user's own device and work offline. chrome.storage.session holds short-lived state for a capture in progress, such as a job the user has been asked about but not yet confirmed. Nothing in storage is used for tracking or advertising.
```

**notifications justification:**
```
After the user chooses to save a job from a job posting, Liber shows a single notification with the result: that the application was saved, that it was already saved before (a duplicate), or that the free plan's limit was reached. Notifications are only shown in response to the user's own save action, never for marketing.
```

**Host permission justification:**
```
Job postings live on thousands of different websites: company career pages, job boards and applicant tracking systems, with no fixed list. To do its single purpose, Liber's content script must run on whichever site the user applies on, so it can notice when the user clicks an Apply button and, only after the user confirms they want to save that job, read that one job's title, company and location from the page. Nothing on a page is read or sent anywhere unless the user confirms saving that job. The host permission also lets the extension reach its own backend (Supabase) to save applications when the user has turned on Cloud Sync.
```

**Remote code:** No. All code is in the package; the extension only calls its
own backend (Supabase) over HTTPS for data, never to load code.

**Data usage disclosures** (as submitted; when unsure, declare it):
- Personally identifiable information: name, and email address for accounts.
- Financial and payment information: the purchase record (status, Stripe
  session reference) and paid status. Card data stays with Stripe.
- Authentication information: account passwords, passed to Supabase Auth
  (Liber never stores them itself).
- Web history: each saved application keeps its job page's address, and site
  structures record the job pages they were learned from.
- Website content: the text of a job page the user chose to save, sent to the
  backend (and Anthropic's API) only to read the job's title, company and
  location.
- Not collected: health, personal communications, location (the stored
  location is the job's, not the user's), user activity (an Apply click is
  noticed to offer a save, but clicks/keystrokes are never logged or sent).
- Certified: not sold to third parties; not used or transferred for purposes
  unrelated to the single purpose; not used for creditworthiness or lending.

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
