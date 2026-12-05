// A guest who bought Premium and then logs in to an existing account would
// otherwise leave Premium behind on the guest (a different user id). This
// copies the guest's entitlement to the account it just logged in to. The
// caller proves both identities: its own JWT is the account, and the guest's
// access token (captured by the app just before signing in) is in the body.
// Only the entitlement moves; the purchase itself stays linked to the guest.
import { getCallerUser, getServiceClient } from "../_shared/client.ts";
import { handleCors, json } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const caller = await getCallerUser(req);
  if (!caller) return json({ error: "unauthorized" }, 401);
  if (caller.isAnonymous) return json({ error: "log in first" }, 400);

  const body = await req.json().catch(() => ({}));
  const guestToken = body?.guestToken;
  if (typeof guestToken !== "string" || !guestToken) {
    return json({ error: "missing guestToken" }, 400);
  }

  // Same identity check as for the caller, against the guest's own token.
  const guest = await getCallerUser(
    new Request(req.url, { headers: { Authorization: `Bearer ${guestToken}` } }),
  );
  if (!guest || !guest.isAnonymous || guest.id === caller.id) {
    return json({ status: "nothing_to_claim" });
  }

  const supabase = getServiceClient();
  const { data: paid, error: readError } = await supabase
    .from("entitlements")
    .select("paid, paid_at, source")
    .eq("user_id", guest.id)
    .maybeSingle();
  if (readError) return json({ error: readError.message }, 500);
  if (!paid?.paid) return json({ status: "nothing_to_claim" });

  const { error: writeError } = await supabase.from("entitlements").upsert(
    {
      user_id: caller.id,
      paid: true,
      paid_at: paid.paid_at ?? new Date().toISOString(),
      source: paid.source ?? "stripe",
    },
    { onConflict: "user_id" },
  );
  if (writeError) return json({ error: writeError.message }, 500);

  return json({ status: "claimed" });
});
