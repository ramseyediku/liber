// Reads the signed-in user's paid status. entitlements.paid is written only
// by the Stripe webhook Edge Function (service_role) — never from the
// client, so this is read-only on purpose.
import { ensureSession, getSupabaseClient } from "./supabaseClient.ts";
import { accountStorage } from "./accountStore.ts";

// Extra job profiles a free account may add on top of the default one every
// account starts with ("General", or the role picked at setup). 0 = free
// accounts can't add any; paid accounts are unlimited. Mirrors the
// server's enforce_profile_limit trigger so the UI can say no up front.
export const FREE_EXTRA_JOB_PROFILES = 0;

// Free accounts may save this many jobs, ever (the server's own lifetime
// count, enforce_job_limit/consume_quota). Applied locally too, since with
// Cloud Sync off nothing reaches the server to enforce it.
export const FREE_JOB_LIMIT = 10;

const PAID_CACHE_KEY = "liber_paid_cache";

// Paid status is read from Supabase, and the last answer is kept so a paid
// user who is offline isn't treated as free (local saves check it).
export async function isPaid(): Promise<boolean> {
  const cached = async () =>
    !!((await accountStorage.get(PAID_CACHE_KEY)) as Record<string, boolean>)[PAID_CACHE_KEY];
  try {
    await ensureSession();
    const supabase = getSupabaseClient();

    const { data: userData } = await supabase.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return await cached();

    const { data, error } = await supabase
      .from("entitlements")
      .select("paid")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return await cached();
    const paid = !!data?.paid;
    await accountStorage.set({ [PAID_CACHE_KEY]: paid });
    return paid;
  } catch {
    return await cached();
  }
}

const RESTORE_CODE_KEY = "liber_restore_code";

// Starts the one-time-unlock Checkout. The restore code (shown to the user
// as their "license key") comes back before payment completes and is held
// locally only so that a code from an earlier, unfinished checkout is sent
// back and reused: every checkout tab then lands on a thanks page showing
// the same key. The thanks page is the only place the key is shown.
export async function startCheckout(): Promise<string> {
  await ensureSession();
  const pending = await getRestoreCode();
  const { data, error } = await getSupabaseClient().functions.invoke<{
    checkoutUrl?: string;
    restoreCode?: string;
  }>("create-checkout-session", { body: pending ? { restoreCode: pending } : {} });
  if (error) throw error;
  if (!data?.checkoutUrl) throw new Error("create-checkout-session returned no url");
  if (data.restoreCode) await accountStorage.set({ [RESTORE_CODE_KEY]: data.restoreCode });
  return data.checkoutUrl;
}

async function getRestoreCode(): Promise<string | null> {
  const result = (await accountStorage.get(RESTORE_CODE_KEY)) as Record<string, string>;
  return result[RESTORE_CODE_KEY] || null;
}

// Most accounts one license key can unlock: the buyer's plus this many others
// (the server's enforce_purchase_device_cap).
export const MAX_EXTRA_ACCOUNTS_PER_KEY = 5;

export type RestoreResult = "restored" | "not_found" | "device_limit";

// Re-unlocks this account from the code of an earlier purchase.
export async function redeemRestoreCode(code: string): Promise<RestoreResult> {
  await ensureSession();
  const { data, error } = await getSupabaseClient().functions.invoke<{ status: string }>(
    "redeem-restore-code",
    { body: { code } },
  );
  if (error) throw error;
  const status = data?.status;
  if (status === "restored") {
    await accountStorage.set({ [PAID_CACHE_KEY]: true });
    return "restored";
  }
  return status === "device_limit" ? "device_limit" : "not_found";
}

// Logging in from a guest that bought Premium: the account being logged in to
// is a different user, so Premium is carried over to it (claim-guest-premium).
// Call before signing in; returns the guest's token only when there is
// something to carry over.
export async function paidGuestToken(): Promise<string | null> {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session?.user?.is_anonymous) return null;
    return (await isPaid()) ? session.access_token : null;
  } catch {
    return null;
  }
}

// Call after signing in, with the token from paidGuestToken.
export async function claimGuestPremium(guestToken: string): Promise<void> {
  const { data, error } = await getSupabaseClient().functions.invoke<{ status: string }>(
    "claim-guest-premium",
    { body: { guestToken } },
  );
  if (error) throw error;
  if (data?.status === "claimed") await accountStorage.set({ [PAID_CACHE_KEY]: true });
}
