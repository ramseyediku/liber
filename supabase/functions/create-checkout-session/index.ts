// Starts a Stripe Checkout for the one-time unlock. client_reference_id is
// the caller's own auth.uid() (anonymous or permanent — Stripe Checkout
// doesn't care which), so the webhook can mark the right account paid with
// no sign-up required. Also generates a restore code here, before payment
// completes: its hash travels in the Checkout Session's metadata so the
// webhook can record it, and the plain code is returned now so the
// extension can store/display it immediately ("save this code") rather
// than needing a second round-trip after payment.
//
// Required secrets (supabase secrets set ...): STRIPE_API_KEY,
// STRIPE_PRICE_ID, STRIPE_SUCCESS_URL, STRIPE_CANCEL_URL.
import Stripe from "npm:stripe@^22";
import { getCallerUser } from "../_shared/client.ts";
import { handleCors, json } from "../_shared/cors.ts";
import { generateRestoreCode, isRestoreCode, sha256Hex } from "../_shared/hash.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_API_KEY") as string);

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const caller = await getCallerUser(req);
  if (!caller) return json({ error: "unauthorized" }, 401);

  // The client sends back the code from an earlier checkout it never finished,
  // so every checkout tab this account opens carries the same code.
  const body = await req.json().catch(() => ({}));
  const restoreCode = isRestoreCode(body?.restoreCode) ? body.restoreCode : generateRestoreCode();
  const restoreCodeHash = await sha256Hex(restoreCode);

  // The thanks page is static, so it gets the code in its URL to show with a
  // copy button (it strips it from the address bar on load). Appended by hand
  // rather than via URL so a {CHECKOUT_SESSION_ID} placeholder survives.
  const successBase = Deno.env.get("STRIPE_SUCCESS_URL")!;
  const successUrl = `${successBase}${successBase.includes("?") ? "&" : "?"}code=${restoreCode}`;

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: Deno.env.get("STRIPE_PRICE_ID"), quantity: 1 }],
      success_url: successUrl,
      cancel_url: Deno.env.get("STRIPE_CANCEL_URL")!,
      client_reference_id: caller.id,
      // Signed-in users get their receipt at their account email (Stripe locks
      // the field); anonymous users type whichever email they like.
      ...(caller.email ? { customer_email: caller.email } : {}),
      metadata: { restore_code_hash: restoreCodeHash },
    });
  } catch (err) {
    // Stripe's type/code say what was wrong (bad price, key permissions)
    // without exposing the key or the full message.
    console.error("create-checkout-session: stripe error", err);
    const e = err as { type?: string; code?: string };
    return json({ error: "stripe_error", type: e.type ?? null, code: e.code ?? null }, 502);
  }

  if (!session.url) return json({ error: "checkout session has no url" }, 500);

  return json({ checkoutUrl: session.url, restoreCode });
});
