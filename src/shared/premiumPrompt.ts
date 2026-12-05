// The "unlock Premium" dialog shown whenever a free account runs into
// something Premium unlocks (another job profile, saving past the free
// limit). Built with the DOM like syncPrompt.ts so the dashboard, the popup
// and Settings can all use it (styles: .sync-dialog and .premium-dialog in
// dashboard-shared.css). Checkout opens in a new tab; the pages re-check paid
// status when they get focus back.
import { crownIcon } from "./crown.ts";
import { FREE_JOB_LIMIT, startCheckout } from "./entitlements.ts";

const PERKS = [
  "Unlimited saved applications",
  "Unlimited job profiles",
  "One-time payment, no subscription",
];

let open = false;

export function showPremiumPrompt(reason: string): void {
  if (open) return;
  open = true;

  const dialog = document.createElement("dialog");
  dialog.className = "sync-dialog premium-dialog";
  dialog.setAttribute("aria-labelledby", "premium-dialog-title");
  dialog.setAttribute("aria-describedby", "premium-dialog-reason");

  const badge = document.createElement("span");
  badge.className = "premium-dialog__badge";
  badge.append(crownIcon(), "Premium");

  const title = document.createElement("h2");
  title.id = "premium-dialog-title";
  title.textContent = "Unlock Liber Premium";

  const text = document.createElement("p");
  text.id = "premium-dialog-reason";
  text.textContent = reason;

  const perks = document.createElement("ul");
  perks.className = "premium-dialog__perks";
  for (const perk of PERKS) {
    const item = document.createElement("li");
    item.textContent = perk;
    perks.appendChild(item);
  }

  const error = document.createElement("p");
  error.className = "premium-dialog__error";
  error.setAttribute("role", "alert");

  const actions = document.createElement("div");
  actions.className = "sync-dialog__actions";

  const close = () => {
    dialog.close();
    dialog.remove();
    open = false;
  };

  const unlock = document.createElement("button");
  unlock.type = "button";
  unlock.className = "sync-dialog__primary";
  unlock.append(crownIcon(), "Unlock Premium");
  unlock.addEventListener("click", async () => {
    unlock.disabled = true;
    error.textContent = "";
    try {
      const url = await startCheckout();
      await browser.tabs.create({ url });
      close();
    } catch {
      error.textContent = "Couldn't open checkout. Try again.";
      unlock.disabled = false;
    }
  });

  const later = document.createElement("button");
  later.type = "button";
  later.className = "sync-dialog__cancel";
  later.textContent = "Not now";
  later.addEventListener("click", close);

  actions.append(unlock, later);
  dialog.append(badge, title, text, perks, error, actions);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  // Backdrop click closes, like the other dialogs.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });

  document.body.appendChild(dialog);
  dialog.showModal();
}

// The wording each blocked feature uses, so it reads the same everywhere.
export const PREMIUM_REASONS = {
  jobLimit: `You've used all ${FREE_JOB_LIMIT} free saves. Unlock Premium to keep adding applications.`,
  jobProfiles: "The free plan includes 1 job profile. Unlock Premium to add more.",
};
