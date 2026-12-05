// Settings page: display name, job profiles, cloud sync, CSV export, sign-in
// details, log out and account deletion. Layout/copy follow the Settings
// screen in the v2 mockup, extended with job profiles and credential
// updates (not in the mockup).
import {
  createJobProfile,
  deleteAccount,
  getActiveJobProfileId,
  getAllJobProfiles,
  getAllJobs,
  getProfile,
  flushPendingUpdates,
  importJobs,
  setActiveJobProfile,
  setProfile,
  STATUS_META,
} from "../shared/storage.ts";
import {
  ensureSession,
  getSupabaseClient,
  isPermanentUser,
} from "../shared/supabaseClient.ts";
import { isSyncEnabled, setSyncEnabled } from "../shared/sync.ts";
import { turnOnSync, withSwitchBusy } from "../shared/syncEnable.ts";
import { requireSetup, welcomeUrl } from "../shared/requireSetup.ts";
import {
  FREE_JOB_LIMIT,
  isPaid,
  MAX_EXTRA_ACCOUNTS_PER_KEY,
  redeemRestoreCode,
  startCheckout,
} from "../shared/entitlements.ts";
import { parseJobsCsv } from "../shared/csvImport.ts";
import { cardField, createFormFeedback, reveal, shake } from "../shared/formFeedback.ts";
import { PREMIUM_REASONS, showPremiumPrompt } from "../shared/premiumPrompt.ts";
import { initPlanBadge } from "../shared/planBadge.ts";
import { crownIcon } from "../shared/crown.ts";
import { toggleProfilePopover } from "../shared/profilePopover.ts";
import type { Job, JobProfile, Profile } from "../shared/types.ts";

LiberTheme.initToggle(document.getElementById("theme-toggle"));

const SIDEBAR_COLLAPSED_KEY = "liber_sidebar_collapsed";
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALL_PROFILES = "all";

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const dashboardEl = document.querySelector(".dashboard") as HTMLElement;
const loginLink = el("login-link");
const accountAvatar = el("account-avatar");

const nameForm = el<HTMLFormElement>("name-form");
const nameInput = el<HTMLInputElement>("display-name");
const nameAvatar = el("name-avatar");
const nameSave = el<HTMLButtonElement>("name-save");

const profileList = el("profile-list");
const profileForm = el<HTMLFormElement>("profile-form");
const newProfileInput = el<HTMLInputElement>("new-profile");
const profileAddBtn = el<HTMLButtonElement>("profile-add");

const syncSwitch = el<HTMLButtonElement>("sync-switch");
const syncLoginLink = el("sync-login-link");
const syncDesc = el("sync-desc");

const exportDesc = el("export-desc");
const exportSelect = el<HTMLSelectElement>("export-profile");
const exportBtn = el<HTMLButtonElement>("export-btn");

const importDesc = el("import-desc");
const importSelect = el<HTMLSelectElement>("import-profile");
const importFile = el<HTMLInputElement>("import-file");
const importBtn = el<HTMLButtonElement>("import-btn");
const importError = el("import-error");

const planBadge = el("plan-badge");
const planDesc = el("plan-desc");
const planFreeNote = el("plan-free-note");
const planPremium = el("plan-premium");
const planPremiumTag = el("plan-premium-tag");
const planUpgrade = el<HTMLButtonElement>("plan-upgrade");
const planError = el("plan-error");
const restoreForm = el<HTMLFormElement>("restore-form");
const restoreInput = el<HTMLInputElement>("restore-code");
const restoreBtn = el<HTMLButtonElement>("restore-btn");

const accountSignedOut = el("account-signed-out");
const accountSignedIn = el("account-signed-in");
const accountSignedInEnd = el("account-signed-in-end");
const emailForm = el<HTMLFormElement>("email-form");
const emailInput = el<HTMLInputElement>("account-email");
const emailSave = el<HTMLButtonElement>("email-save");
const passwordForm = el<HTMLFormElement>("password-form");
const passwordInput = el<HTMLInputElement>("account-password");
const passwordSave = el<HTMLButtonElement>("password-save");
const signedInAs = el("signed-in-as");
const logoutBtn = el<HTMLButtonElement>("logout-btn");

const deleteDialog = el<HTMLDialogElement>("delete-dialog");
const deleteForm = el<HTMLFormElement>("delete-form");
const deleteConfirmInput = el<HTMLInputElement>("delete-confirm");
const deleteConfirmBtn = el<HTMLButtonElement>("delete-confirm-btn");

const toast = el("toast");
const toastText = el("toast-text");

let profile: Profile | null = null;
let savedName = "";
let currentEmail = "";
let jobProfiles: JobProfile[] = [];
let activeProfileId = "";
let toastTimer: ReturnType<typeof setTimeout> | undefined;

// --- Small helpers ----------------------------------------------------------

function showToast(message: string): void {
  toastText.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}

// For errors that aren't about one field (checkout, import); field errors
// go through each form's createFormFeedback. null/"" slides the pill shut.
function setError(pill: HTMLElement, message: string | null): void {
  reveal(pill, message || null);
}

function initialOf(name: string): string {
  return (name.trim().charAt(0) || "?").toUpperCase();
}

function errorMessage(err: unknown): string {
  return err instanceof Error && err.message
    ? err.message
    : "Something went wrong. Try again.";
}

// --- Sidebar (same persisted state as the dashboard's) -------------------

function initSidebarToggle(): void {
  const toggle = el("sidebar-toggle");
  const syncLabel = () =>
    toggle.setAttribute(
      "aria-label",
      dashboardEl.classList.contains("is-sidebar-collapsed")
        ? "Expand sidebar"
        : "Collapse sidebar",
    );

  let collapsed = false;
  try {
    collapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    // Storage unavailable — default open.
  }
  dashboardEl.classList.add("dashboard--no-transition");
  dashboardEl.classList.toggle("is-sidebar-collapsed", collapsed);
  syncLabel();
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      dashboardEl.classList.remove("dashboard--no-transition"),
    ),
  );

  toggle.addEventListener("click", () => {
    dashboardEl.classList.toggle("is-sidebar-collapsed");
    syncLabel();
    try {
      localStorage.setItem(
        SIDEBAR_COLLAPSED_KEY,
        String(dashboardEl.classList.contains("is-sidebar-collapsed")),
      );
    } catch {
      // Nothing to persist to.
    }
  });
}

// --- Profile (display name) -------------------------------------------------

// Save stays disabled while the name is unchanged; an invalid change leaves
// it clickable so pressing it shakes and explains.
function syncNameForm(): void {
  nameAvatar.textContent = initialOf(nameInput.value);
  nameSave.disabled = nameInput.value.trim() === savedName;
}

const nameFeedback = createFormFeedback({
  submit: nameSave,
  fields: [
    cardField(
      nameInput,
      (value) => (value.trim() ? "" : "Enter a display name"),
    ),
  ],
  onInput: syncNameForm,
});

nameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!nameFeedback.attempt()) return;
  const draft = nameInput.value.trim();
  if (draft === savedName) return;

  nameSave.disabled = true;
  try {
    // Name and profession share one user_metadata write (see storage.ts),
    // so carry the existing profession through unchanged.
    await setProfile({ name: draft, profession: profile?.profession ?? "" });
    profile = { name: draft, profession: profile?.profession ?? "" };
    savedName = draft;
    accountAvatar.textContent = initialOf(draft);
    showToast("Display name saved");
  } catch (err) {
    nameFeedback.fail(0, errorMessage(err));
  } finally {
    syncNameForm();
  }
});

// --- Job profiles -----------------------------------------------------------

function renderJobProfiles(): void {
  profileList.replaceChildren();
  for (const p of jobProfiles) {
    const item = document.createElement("li");
    item.className = "settings__profile";

    const name = document.createElement("span");
    name.className = "settings__profile-name";
    name.textContent = p.name;
    item.appendChild(name);

    if (p.id === activeProfileId) {
      const badge = document.createElement("span");
      badge.className = "settings__badge";
      badge.textContent = "Active";
      item.appendChild(badge);
    } else {
      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "settings__btn settings__btn--ghost";
      useBtn.textContent = "Switch";
      useBtn.addEventListener("click", async () => {
        await setActiveJobProfile(p);
        activeProfileId = p.id;
        renderJobProfiles();
        showToast(`New applications will be saved to "${p.name}"`);
      });
      item.appendChild(useBtn);
    }
    profileList.appendChild(item);
  }
}

function renderExportOptions(): void {
  const previous = exportSelect.value || ALL_PROFILES;
  exportSelect.replaceChildren(new Option("All job profiles", ALL_PROFILES));
  for (const p of jobProfiles) exportSelect.add(new Option(p.name, p.id));
  exportSelect.value = jobProfiles.some((p) => p.id === previous)
    ? previous
    : ALL_PROFILES;
}

async function loadJobProfiles(): Promise<void> {
  jobProfiles = await getAllJobProfiles();
  activeProfileId = await getActiveJobProfileId();
  renderJobProfiles();
  renderExportOptions();
  renderImportOptions();
}

// Empty is fine while just passing through the field; it only counts as an
// error when Add is pressed.
const profileFeedback = createFormFeedback({
  fields: [
    cardField(
      newProfileInput,
      (value) => {
        const name = value.trim().toLowerCase();
        return name && jobProfiles.some((p) => p.name.trim().toLowerCase() === name)
          ? "You already have a job profile with that name"
          : "";
      },
    ),
  ],
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!profileFeedback.attempt()) {
    shake(profileAddBtn);
    return;
  }
  const name = newProfileInput.value.trim();
  if (!name) {
    profileFeedback.fail(0, "Enter a name for the job profile");
    shake(profileAddBtn);
    return;
  }

  profileAddBtn.disabled = true;
  try {
    const result = await createJobProfile(name);
    if (result.status === "limit") {
      showPremiumPrompt(PREMIUM_REASONS.jobProfiles);
      return;
    }
    newProfileInput.value = "";
    profileFeedback.reset();
    await loadJobProfiles();
    showToast(`Job profile "${result.profile.name}" added`);
  } catch (err) {
    profileFeedback.fail(0, errorMessage(err));
  } finally {
    profileAddBtn.disabled = false;
  }
});

// --- Cloud sync -------------------------------------------------------------

async function renderSyncRow(permanent: boolean): Promise<void> {
  syncSwitch.classList.toggle("hidden", !permanent);
  syncLoginLink.classList.toggle("hidden", permanent);

  if (!permanent) {
    syncDesc.textContent =
      "Off · log in to back up your applications and see them on any device.";
    return;
  }
  const enabled = await isSyncEnabled();
  syncSwitch.setAttribute("aria-checked", enabled ? "true" : "false");
  syncSwitch.classList.toggle("dashboard__switch--on", enabled);
  syncDesc.textContent = enabled
    ? "On · your applications are synced to the cloud."
    : "Off · your applications are saved on this device only.";
}

syncSwitch.addEventListener("click", async () => {
  const enable = syncSwitch.getAttribute("aria-checked") !== "true";
  const done = await withSwitchBusy(syncSwitch, async () => {
    if (enable) {
      // Asks which version wins if this device and the cloud differ, then
      // uploads what was saved while sync was off (see syncEnable.ts).
      if (!(await turnOnSync())) return false; // cancelled or not logged in
    } else {
      await setSyncEnabled(false);
    }
    return true;
  });
  await renderSyncRow(true);
  if (!done) return;
  await renderExportSummary();
  showToast(enable ? "Cloud sync turned on" : "Cloud sync turned off");
});

// --- CSV export -------------------------------------------------------------

const CSV_COLUMNS = [
  "Job profile",
  "Company",
  "Job title",
  "Location",
  "Status",
  "Date applied",
  "URL",
  "Notes",
];

// Job fields are scraped from arbitrary pages and notes are free text, so a
// cell starting with = + - @ would run as a formula when opened in Excel or
// Sheets. Prefixing a quote makes it inert text.
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function buildCsv(jobs: Job[], profileNames: Map<string, string>): string {
  const rows = jobs.map((job) => [
    profileNames.get(job.profileId) ?? "",
    job.company,
    job.jobTitle,
    job.location,
    STATUS_META[job.status]?.label ?? job.status,
    job.dateAdded,
    job.url,
    job.notes,
  ]);
  return [CSV_COLUMNS, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

function download(filename: string, content: string): void {
  // BOM so Excel reads the file as UTF-8.
  const url = URL.createObjectURL(
    new Blob(["﻿", content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "profile"
  );
}

async function exportCsv(profileId: string): Promise<void> {
  const [jobs, profiles] = await Promise.all([
    getAllJobs(),
    getAllJobProfiles(),
  ]);
  const selected =
    profileId === ALL_PROFILES
      ? jobs
      : jobs.filter((j) => j.profileId === profileId);
  if (selected.length === 0) {
    showToast("No applications to export");
    return;
  }

  const names = new Map(profiles.map((p) => [p.id, p.name]));
  const filename =
    profileId === ALL_PROFILES
      ? "liber-applications.csv"
      : `liber-applications-${slug(names.get(profileId) ?? "")}.csv`;
  download(filename, buildCsv(selected, names));
  showToast(`${filename} downloaded`);
}

async function renderExportSummary(): Promise<void> {
  const count = (await getAllJobs()).length;
  exportDesc.textContent = `Download all ${count} application${count === 1 ? "" : "s"} as a CSV file you can open in Excel or Google Sheets.`;
}

exportBtn.addEventListener("click", () => exportCsv(exportSelect.value));

// --- CSV import -------------------------------------------------------------
// Reads Liber's own export and most job-tracking spreadsheets (csvImport.ts).
// The free limit never refuses an import — imported rows count towards the
// free saves, so it's the next save after going over that's stopped
// (storage.ts, importJobs).

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function renderImportOptions(): void {
  const previous = importSelect.value || activeProfileId;
  importSelect.replaceChildren();
  for (const p of jobProfiles) importSelect.add(new Option(p.name, p.id));
  importSelect.value = jobProfiles.some((p) => p.id === previous)
    ? previous
    : activeProfileId;
  // Nothing to choose between with a single profile.
  el("import-profile-card").classList.toggle("hidden", jobProfiles.length < 2);
}

async function renderImportDesc(): Promise<void> {
  const base =
    "Add applications from a CSV file, such as a Liber export or your own spreadsheet with a Company or Job title column.";
  importDesc.textContent = (await isPaid())
    ? base
    : `${base} Imported applications count towards your ${FREE_JOB_LIMIT} free saves.`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

async function importCsv(file: File): Promise<void> {
  setError(importError, null);
  if (file.size > MAX_IMPORT_BYTES) {
    setError(importError, "That file is too large. Import a CSV under 5 MB.");
    return;
  }
  const parsed = parseJobsCsv(
    await file.text(),
    new Date().toLocaleDateString("sv"),
  );
  if (parsed.missingColumns) {
    setError(
      importError,
      "Couldn't find a Company or Job title column in that file.",
    );
    return;
  }
  if (!parsed.jobs.length) {
    setError(importError, "That file has no applications to import.");
    return;
  }

  const { imported, duplicates } = await importJobs(
    parsed.jobs,
    importSelect.value || activeProfileId,
  );
  void flushPendingUpdates().catch(() => {}); // uploads them now if Cloud Sync is on
  await renderExportSummary();

  const extras = [
    duplicates ? `${plural(duplicates, "duplicate")} skipped` : "",
    parsed.skipped ? `${plural(parsed.skipped, "empty row")} skipped` : "",
  ].filter(Boolean);
  const summary = imported
    ? `Imported ${plural(imported, "application")}`
    : "No new applications to import";
  showToast(extras.length ? `${summary} (${extras.join(", ")})` : summary);
}

importBtn.addEventListener("click", () => importFile.click());
importFile.addEventListener("change", async () => {
  const file = importFile.files?.[0];
  importFile.value = ""; // picking the same file again still fires change
  if (!file) return;
  importBtn.disabled = true;
  try {
    await importCsv(file);
  } catch (err) {
    setError(importError, errorMessage(err));
  } finally {
    importBtn.disabled = false;
  }
});

// --- Sign-in details --------------------------------------------------------

// Like the name form: Update is disabled until something changed, and an
// invalid change leaves it clickable so pressing it shakes and explains.
function syncEmailForm(): void {
  emailSave.disabled = emailInput.value.trim() === currentEmail;
}

function syncPasswordForm(): void {
  passwordSave.disabled = passwordInput.value.length === 0;
}

const emailFeedback = createFormFeedback({
  submit: emailSave,
  fields: [
    cardField(
      emailInput,
      (value) => {
        const email = value.trim();
        if (!email) return "Enter your email address";
        return EMAIL_RE.test(email) ? "" : "Enter a valid email address";
      },
    ),
  ],
  onInput: syncEmailForm,
});

// Left empty is fine (nothing to change); a short one isn't.
const passwordFeedback = createFormFeedback({
  submit: passwordSave,
  fields: [
    cardField(
      passwordInput,
      (value) =>
        value && value.length < MIN_PASSWORD_LENGTH
          ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
          : "",
    ),
  ],
  onInput: syncPasswordForm,
});

emailForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!emailFeedback.attempt() || emailSave.disabled) return;

  emailSave.disabled = true;
  try {
    const { error } = await getSupabaseClient().auth.updateUser({
      email: emailInput.value.trim(),
    });
    if (error) {
      emailFeedback.fail(0, error.message);
      return;
    }
    // The address only changes once the confirmation link is clicked.
    showToast("Check your new email to confirm the change");
  } finally {
    syncEmailForm();
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!passwordFeedback.attempt() || passwordSave.disabled) return;

  passwordSave.disabled = true;
  try {
    const { error } = await getSupabaseClient().auth.updateUser({
      password: passwordInput.value,
    });
    if (error) {
      passwordFeedback.fail(0, error.message);
      return;
    }
    passwordInput.value = "";
    passwordFeedback.reset();
    showToast("Password updated");
  } finally {
    syncPasswordForm();
  }
});

// --- Log out / delete account ----------------------------------------------

logoutBtn.addEventListener("click", async () => {
  logoutBtn.disabled = true;
  await getSupabaseClient().auth.signOut();
  window.location.href = welcomeUrl(); // start over, as a new guest
});

// Empty is fine while passing through (e.g. straight to Cancel); anything
// else typed has to be DELETE.
const deleteFeedback = createFormFeedback({
  submit: deleteConfirmBtn,
  fields: [
    cardField(
      deleteConfirmInput,
      (value) =>
        value.trim() && value.trim() !== "DELETE" ? "Type DELETE in capitals to confirm" : "",
    ),
  ],
});

el("delete-open").addEventListener("click", () => {
  deleteConfirmInput.value = "";
  deleteConfirmBtn.disabled = true;
  deleteFeedback.reset();
  deleteDialog.showModal();
});

el("delete-cancel").addEventListener("click", () => deleteDialog.close());
el("delete-export").addEventListener("click", () => exportCsv(ALL_PROFILES));

deleteConfirmInput.addEventListener("input", () => {
  deleteConfirmBtn.disabled = deleteConfirmInput.value.trim() !== "DELETE";
});

deleteForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!deleteFeedback.attempt() || deleteConfirmInput.value.trim() !== "DELETE") return;

  deleteConfirmBtn.disabled = true;
  try {
    await deleteAccount();
    window.location.href = "../onboarding/onboarding.html";
  } catch {
    // Deliberately generic: the real cause (network, server, permissions)
    // isn't actionable for the user and shouldn't be shown raw.
    deleteFeedback.fail(0, "Something went wrong. Please try again.");
    deleteConfirmBtn.disabled = false;
  }
});

// --- Init -------------------------------------------------------------------

async function init(): Promise<void> {
  await ensureSession();
  const permanent = await isPermanentUser();

  profile = await getProfile();
  savedName = profile?.name ?? "";
  nameInput.value = savedName;
  nameFeedback.render();
  syncNameForm();

  loginLink.classList.toggle("hidden", permanent);
  accountAvatar.classList.toggle("hidden", !permanent);
  accountAvatar.textContent = initialOf(savedName);

  accountSignedIn.classList.toggle("hidden", !permanent);
  accountSignedInEnd.classList.toggle("hidden", !permanent);
  accountSignedOut.classList.toggle("hidden", permanent);
  if (permanent) {
    const { data } = await getSupabaseClient().auth.getUser();
    currentEmail = data.user?.email ?? "";
    emailInput.value = currentEmail;
    signedInAs.textContent = `Signed in as ${currentEmail}`;
    emailFeedback.render();
    syncEmailForm();
  }

  await Promise.all([
    loadJobProfiles(),
    renderSyncRow(permanent),
    renderExportSummary(),
    renderImportDesc(),
  ]);
}

// --- Plan -------------------------------------------------------------------

// Empty only counts as an error when Restore is pressed.
const restoreFeedback = createFormFeedback({
  fields: [cardField(restoreInput)],
});

async function renderPlan(): Promise<void> {
  const paid = await isPaid().catch(() => false);
  if (paid) planBadge.replaceChildren(crownIcon(), "Premium");
  else planBadge.textContent = "Free";
  planBadge.classList.toggle("settings__badge--premium", paid);
  planDesc.textContent = paid
    ? "You're on Premium. Thanks for supporting Liber."
    : "You're on the free plan. Unlock Liber once to remove every limit.";
  planFreeNote.textContent = paid ? "Included" : "Your current plan";
  planPremium.classList.toggle("settings__plan--current", paid);
  planPremiumTag.classList.toggle("hidden", !paid);
  planUpgrade.classList.toggle("hidden", paid);
  restoreForm.classList.toggle("hidden", paid);
  if (paid) restoreFeedback.reset();
}

planUpgrade.addEventListener("click", async () => {
  setError(planError, null);
  planUpgrade.disabled = true;
  try {
    const url = await startCheckout();
    await browser.tabs.create({ url });
  } catch (err) {
    setError(planError, errorMessage(err));
  } finally {
    planUpgrade.disabled = false;
  }
});

restoreForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  restoreFeedback.attempt();
  const code = restoreInput.value.trim();
  if (!code) {
    restoreFeedback.fail(0, "Enter your license key");
    shake(restoreBtn);
    return;
  }
  restoreBtn.disabled = true;
  try {
    const result = await redeemRestoreCode(code);
    if (result === "restored") {
      restoreInput.value = "";
      restoreFeedback.reset();
      await renderPlan();
      await renderImportDesc();
      showToast("Premium restored");
    } else if (result === "device_limit") {
      restoreFeedback.fail(
        0,
        `This key is already in use on ${MAX_EXTRA_ACCOUNTS_PER_KEY + 1} accounts, the most one key covers. Use it on one of those, or buy Premium for this account.`,
      );
    } else {
      restoreFeedback.fail(0, "That key wasn't recognised");
    }
  } catch {
    restoreFeedback.fail(0, "Couldn't check the key. Try again.");
  } finally {
    restoreBtn.disabled = false;
  }
});

// Checkout happens in another tab — re-check when the user comes back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void renderPlan();
});
void renderPlan();

// --- Account popover (profile avatar, same as the dashboard's) ---------------

accountAvatar.addEventListener("click", () =>
  toggleProfilePopover(accountAvatar, {
    name: savedName,
    onSyncChange: async () => {
      await renderSyncRow(true);
      await renderExportSummary();
    },
  }),
);

// --- About ------------------------------------------------------------------

el("about-version").textContent =
  `Job tracking made easy. Version ${browser.runtime.getManifest().version}.`;

// --- Section tabs -----------------------------------------------------------

const tabs = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".settings__tab"),
);

function selectTab(tab: HTMLButtonElement): void {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")!)!.hidden = !on;
  }
  try {
    history.replaceState(null, "", `#${tab.dataset.panel}`);
  } catch {
    // Non-critical: the section just won't survive a reload.
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const visible = tabs.filter((t) => !t.classList.contains("hidden"));
    const i = visible.indexOf(tab);
    let next = -1;
    if (event.key === "ArrowRight") next = (i + 1) % visible.length;
    else if (event.key === "ArrowLeft")
      next = (i - 1 + visible.length) % visible.length;
    if (next < 0) return;
    event.preventDefault();
    visible[next]!.focus();
    selectTab(visible[next]!);
  });
}

const hashTab = tabs.find(
  (t) =>
    t.dataset.panel === location.hash.slice(1) &&
    !t.classList.contains("hidden"),
);
if (hashTab) selectTab(hashTab);

initSidebarToggle();
initPlanBadge(() => {
  const planTab = tabs.find((t) => t.dataset.panel === "plan");
  if (planTab) selectTab(planTab);
});
requireSetup().then((ready) => {
  if (ready) init();
});
