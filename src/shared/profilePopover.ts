// The account popover opened from the profile avatar (dashboard and
// Settings): name, plan, the Cloud sync switch and Log out. It only opens for
// a logged-in account (the avatar is hidden for a guest). Styles:
// .dashboard__popover / .dashboard__profile-popover in dashboard-shared.css.
import { crownIcon } from "./crown.ts";
import { isPaid } from "./entitlements.ts";
import { welcomeUrl } from "./requireSetup.ts";
import { getSupabaseClient } from "./supabaseClient.ts";
import { isSyncEnabled, setSyncEnabled } from "./sync.ts";
import { turnOnSync, withSwitchBusy } from "./syncEnable.ts";

let open: { popover: HTMLElement; anchor: HTMLElement } | null = null;

export function closeProfilePopover(): void {
  if (!open) return;
  const { popover, anchor } = open;
  open = null;
  anchor.setAttribute("aria-expanded", "false");
  document.removeEventListener("mousedown", onOutsideClick, true);
  document.removeEventListener("keydown", onKeydown, true);
  if (popover.contains(document.activeElement)) anchor.focus({ preventScroll: true });
  // Pop-out animation, then detach once it finishes.
  popover.classList.add("dashboard__popover--closing");
  popover.addEventListener("animationend", () => popover.remove(), { once: true });
}

function onOutsideClick(event: MouseEvent): void {
  const target = event.target as Node;
  if (!open || open.popover.contains(target)) return;
  // The avatar's own click toggles it closed; don't reopen right after.
  if (open.anchor.contains(target)) return;
  closeProfilePopover();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") closeProfilePopover();
}

export async function toggleProfilePopover(
  anchor: HTMLElement,
  opts: {
    name: string;
    // After Cloud sync was switched (the page reloads whatever depends on it).
    onSyncChange?: (on: boolean) => void | Promise<void>;
  },
): Promise<void> {
  if (open) {
    closeProfilePopover();
    return;
  }
  const [paid, syncOnAtOpen] = await Promise.all([
    isPaid().catch(() => false),
    isSyncEnabled(),
  ]);
  if (open) return; // a second click landed while we were checking
  let syncOn = syncOnAtOpen;

  const popover = document.createElement("div");
  popover.className = "dashboard__popover dashboard__profile-popover";

  const name = document.createElement("p");
  name.className = "dashboard__profile-popover-name";
  name.textContent = opts.name || "Your account";
  popover.appendChild(name);

  const plan = document.createElement("span");
  plan.className = `dashboard__plan-pill${paid ? " dashboard__plan-pill--premium" : ""}`;
  if (paid) plan.append(crownIcon(), "Premium");
  else plan.textContent = "Free plan";
  popover.appendChild(plan);

  const syncRow = document.createElement("div");
  syncRow.className = "dashboard__profile-popover-sync";
  syncRow.title = "Back up your applications to the cloud and see them on any device.";
  const syncLabel = document.createElement("span");
  syncLabel.id = "popover-sync-label";
  syncLabel.textContent = "Cloud sync";
  const syncSwitch = document.createElement("button");
  syncSwitch.type = "button";
  syncSwitch.setAttribute("role", "switch");
  syncSwitch.setAttribute("aria-labelledby", "popover-sync-label");
  syncSwitch.className = "dashboard__switch";
  syncSwitch.innerHTML = '<span class="dashboard__switch-knob"></span>';
  const paintSwitch = () => {
    syncSwitch.setAttribute("aria-checked", String(syncOn));
    syncSwitch.classList.toggle("dashboard__switch--on", syncOn);
  };
  paintSwitch();
  syncSwitch.addEventListener("click", async () => {
    const turningOn = !syncOn;
    const changed = await withSwitchBusy(syncSwitch, async () => {
      if (turningOn) {
        // Asks which version wins if this device and the cloud differ, then
        // uploads what was saved while sync was off (see syncEnable.ts).
        if (!(await turnOnSync())) return false; // cancelled: put it back
      } else {
        await setSyncEnabled(false);
      }
      syncOn = turningOn;
      return true;
    });
    paintSwitch();
    if (changed) await opts.onSyncChange?.(syncOn);
  });
  syncRow.append(syncLabel, syncSwitch);
  popover.appendChild(syncRow);

  const signOutBtn = document.createElement("button");
  signOutBtn.type = "button";
  signOutBtn.className = "dashboard__profile-popover-signout";
  signOutBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><use href="../shared/icons.svg#icon-log-out"></use></svg><span>Log out</span>';
  signOutBtn.addEventListener("click", async () => {
    await getSupabaseClient().auth.signOut();
    closeProfilePopover();
    window.location.href = welcomeUrl(); // start over, as a new guest
  });
  popover.appendChild(signOutBtn);

  document.body.appendChild(popover);

  // Right-aligned under the avatar; offsetWidth ignores the entrance
  // animation's scale(), unlike getBoundingClientRect(). Flips above when
  // there isn't room below.
  const rect = anchor.getBoundingClientRect();
  const left = Math.max(
    12,
    Math.min(rect.right - popover.offsetWidth, window.innerWidth - popover.offsetWidth - 12),
  );
  popover.style.left = `${left}px`;
  const openUp = rect.bottom + popover.offsetHeight + 10 > window.innerHeight;
  popover.style.top = openUp
    ? `${rect.top - popover.offsetHeight - 10}px`
    : `${rect.bottom + 10}px`;

  open = { popover, anchor };
  anchor.setAttribute("aria-expanded", "true");
  document.addEventListener("mousedown", onOutsideClick, true);
  document.addEventListener("keydown", onKeydown, true);
}
