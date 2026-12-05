// The plan pill at the bottom of the sidebar (dashboard and Settings). Free
// accounts see how many of their free saves are left; pressing it opens the
// Premium prompt (worded for "all used up" once they are). Premium accounts
// see a crowned "Premium" item on light yellow that opens Settings → Plan (onPremium).
import { isAccountKey } from "./accountStore.ts";
import { FREE_JOB_LIMIT, isPaid } from "./entitlements.ts";
import { crownIcon } from "./crown.ts";
import { PREMIUM_REASONS, showPremiumPrompt } from "./premiumPrompt.ts";
import { getFreeSavesUsed } from "./storage.ts";

// Local keys whose change can move the count or the plan.
const WATCHED = ["liber_local_saves", "liber_jobs", "liber_paid_cache", "liber_cloud_sync_enabled"];

export function initPlanBadge(onPremium: () => void): void {
  const badge = document.getElementById("sidebar-plan") as HTMLButtonElement | null;
  const count = document.getElementById("sidebar-plan-count");
  const text = document.getElementById("sidebar-plan-text");
  if (!badge || !count || !text) return;

  let paid = false;
  let left = FREE_JOB_LIMIT;

  async function render(): Promise<void> {
    paid = await isPaid().catch(() => false);
    if (!paid) left = Math.max(0, FREE_JOB_LIMIT - (await getFreeSavesUsed().catch(() => 0)));
    badge!.classList.toggle("dashboard__plan-badge--premium", paid);
    badge!.classList.toggle("dashboard__plan-badge--empty", !paid && left === 0);
    if (paid) {
      count!.replaceChildren(crownIcon());
      text!.textContent = "Premium";
      badge!.setAttribute("aria-label", "Premium plan. Open plan settings");
    } else {
      count!.textContent = String(left);
      text!.textContent = `free save${left === 1 ? "" : "s"} left`;
      badge!.setAttribute(
        "aria-label",
        left === 0
          ? "No free saves left. Unlock Premium"
          : `${left} of ${FREE_JOB_LIMIT} free saves left. Unlock Premium`,
      );
    }
    badge!.classList.remove("hidden");
  }

  badge.addEventListener("click", () => {
    if (paid) {
      onPremium();
      return;
    }
    showPremiumPrompt(
      left === 0
        ? PREMIUM_REASONS.jobLimit
        : `You have ${left} of ${FREE_JOB_LIMIT} free saves left. Unlock Premium to save as many applications as you like.`,
    );
  });

  browser.storage.onChanged.addListener(
    (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area !== "local") return;
      if (Object.keys(changes).some((key) => WATCHED.some((base) => isAccountKey(key, base)))) {
        void render();
      }
    },
  );
  // Checkout happens in another tab; pick up the new plan on return.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void render();
  });
  void render();
}
