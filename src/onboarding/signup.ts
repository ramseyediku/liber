// Create an email/password account. The display name and the role being
// applied for are collected here (both prefilled from the Welcome page when
// given there; changeable later in Settings). On a device already running as a guest
// (anonymous session) the guest is upgraded in place with updateUser() —
// same user id, so its applications and job profiles carry over and no
// orphaned guest account is left behind. signUp() (a brand-new user) is only
// the fallback when there is no guest session.
import {
  getActiveJobProfileId,
  getAllJobProfiles,
  getProfile,
  markOnboarded,
  renameActiveJobProfile,
  setProfile,
} from "../shared/storage.ts";
import { cardField, createFormFeedback, lengthRule, reveal } from "../shared/formFeedback.ts";
import { ensureSession, getSupabaseClient } from "../shared/supabaseClient.ts";
import { emailRule, roleRule, toTitleCase } from "./authField.ts";

LiberTheme.initToggle(document.getElementById("theme-toggle"));

const form = document.getElementById("signup-form") as HTMLFormElement;
const emailInput = form.elements.namedItem("email") as HTMLInputElement;
const passwordInput = form.elements.namedItem("password") as HTMLInputElement;
const nameInput = form.elements.namedItem("name") as HTMLInputElement;
const professionInput = form.elements.namedItem("profession") as HTMLInputElement;
const authError = document.getElementById("auth-error")!;
const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;
const toggleBtn = document.getElementById("toggle-password") as HTMLButtonElement;

const feedback = createFormFeedback({
  submit: submitBtn,
  fields: [
    cardField(
      nameInput,
      lengthRule(3, 30, "Please enter your name.", "Name must be 3 to 30 characters."),
    ),
    cardField(professionInput, roleRule),
    cardField(emailInput, emailRule),
    cardField(passwordInput, (value) => {
      if (!value) return "Please enter a password.";
      return value.length < 8 ? "Password must be at least 8 characters." : "";
    }),
  ],
  onInput: () => reveal(authError, null),
});

// A name and role already given on the Welcome page are prefilled (still
// editable); render() then shows them as already checked.
getProfile()
  .then((existing) => {
    if (existing?.name && !nameInput.value) nameInput.value = existing.name;
    if (existing?.profession && !professionInput.value) {
      professionInput.value = existing.profession;
    }
    feedback.render();
  })
  .catch(() => {});

// The role names the account's job profile (as on the Welcome page): the
// active profile takes it while it is still the untouched default
// ("General") or still carries the previous role's name. A profile the user
// has since renamed or switched to is left alone.
async function saveRole(previous: string, role: string): Promise<void> {
  const [activeId, profiles] = await Promise.all([getActiveJobProfileId(), getAllJobProfiles()]);
  const name = profiles.find((p) => p.id === activeId)?.name.trim().toLowerCase() ?? "";
  if (name === role.toLowerCase()) return;
  if (!name || name === "general" || name === previous.toLowerCase()) {
    await renameActiveJobProfile(role);
  }
}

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
    const existingProfile = await getProfile();
    const role = toTitleCase(professionInput.value.trim());

    await ensureSession();
    const supabase = getSupabaseClient();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    const { data: current } = await supabase.auth.getUser();
    if (current?.user?.is_anonymous) {
      const { data, error } = await supabase.auth.updateUser({ email, password });
      if (error) {
        reveal(authError, error.message);
        return;
      }
      // With email confirmation on, the guest only becomes a full account
      // once the emailed link is opened — don't pretend it's done yet.
      if (data.user?.is_anonymous) {
        await setProfile({
          name: nameInput.value.trim(),
          profession: role,
        });
        await saveRole(existingProfile?.profession ?? "", role);
        reveal(authError, "Check your email and open the link to finish creating your account.");
        return;
      }
    } else {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) {
        reveal(authError, error.message);
        return;
      }
    }

    await setProfile({
      name: nameInput.value.trim(),
      profession: role,
    });
    await saveRole(existingProfile?.profession ?? "", role);
    await markOnboarded();
    window.location.href = "../dashboard/dashboard-full.html";
  } finally {
    submitBtn.disabled = false;
  }
});
