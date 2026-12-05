// Sign in with an existing email/password account.
import { getProfile, markOnboarded, seedActiveJobProfile } from "../shared/storage.ts";
import { claimGuestPremium, paidGuestToken } from "../shared/entitlements.ts";
import { cardField, createFormFeedback, reveal } from "../shared/formFeedback.ts";
import { getSupabaseClient } from "../shared/supabaseClient.ts";
import { emailRule } from "./authField.ts";

LiberTheme.initToggle(document.getElementById("theme-toggle"));

const form = document.getElementById("login-form") as HTMLFormElement;
const emailInput = form.elements.namedItem("email") as HTMLInputElement;
const passwordInput = form.elements.namedItem("password") as HTMLInputElement;
const authError = document.getElementById("auth-error")!;
const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;
const toggleBtn = document.getElementById("toggle-password") as HTMLButtonElement;

const feedback = createFormFeedback({
  submit: submitBtn,
  fields: [
    cardField(emailInput, emailRule),
    cardField(passwordInput, (value) => (value ? "" : "Please enter your password.")),
  ],
  // A sign-in error only lasts until the next edit.
  onInput: () => reveal(authError, null),
});

toggleBtn.addEventListener("click", () => {
  const show = passwordInput.type === "password";
  passwordInput.type = show ? "text" : "password";
  toggleBtn.setAttribute("aria-label", show ? "Hide password" : "Show password");
  toggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="../shared/icons.svg#${show ? "icon-eye-off" : "icon-eye"}"></use></svg>`;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  reveal(authError, null);
  if (!feedback.attempt()) return;

  submitBtn.disabled = true;
  try {
    // Read while the guest session is still the current one.
    const guestToken = await paidGuestToken();
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value,
    });
    if (error) {
      // Wrong credentials belong to both fields, so both go red and shake.
      if (error.code === "invalid_credentials") {
        reveal(authError, "Incorrect email or password.");
        feedback.flag();
      } else {
        reveal(authError, error.message);
      }
      return;
    }
    if (guestToken) {
      await claimGuestPremium(guestToken).catch((err) =>
        console.warn("Liber: couldn't carry Premium over from the guest", err),
      );
    }
    const profile = await getProfile().catch(() => null);
    if (profile?.profession) await seedActiveJobProfile(profile.profession);
    await markOnboarded();
    window.location.href = "../dashboard/dashboard-full.html";
  } finally {
    submitBtn.disabled = false;
  }
});
