// First-run page: your name (becomes the display name, changeable later in
// Settings) and the role they're applying for, no account needed. The role becomes the
// first job profile (storage.ts's renameActiveJobProfile). People who already
// have an account can log in from here instead.
import {
  getProfile,
  markOnboarded,
  renameActiveJobProfile,
  setProfile,
} from "../shared/storage.ts";
import { cardField, createFormFeedback, lengthRule } from "../shared/formFeedback.ts";
import { ensureSession } from "../shared/supabaseClient.ts";
import { roleRule, toTitleCase } from "./authField.ts";

LiberTheme.initToggle(document.getElementById("theme-toggle"));

const form = document.getElementById("onboarding-form") as HTMLFormElement;
const nameInput = form.elements.namedItem("name") as HTMLInputElement;
const professionInput = form.elements.namedItem("profession") as HTMLInputElement;
const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;

const feedback = createFormFeedback({
  submit: submitBtn,
  fields: [
    cardField(
      nameInput,
      lengthRule(3, 30, "Please enter your name.", "Name must be 3 to 30 characters."),
    ),
    cardField(professionInput, roleRule),
  ],
});

async function prefillIfOnboarded(): Promise<void> {
  const profile = await getProfile();
  if (profile?.name) nameInput.value = profile.name;
  if (profile?.profession) professionInput.value = profile.profession;
  feedback.render();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!feedback.attempt()) return;

  const name = nameInput.value.trim();
  const profession = toTitleCase(professionInput.value.trim());

  submitBtn.disabled = true;
  try {
    await setProfile({ name, profession });
    await renameActiveJobProfile(profession);
    await markOnboarded();
    // ?tour=1 tells the dashboard to run the first-run tour once — see
    // dashboard-full.ts.
    window.location.href = "../dashboard/dashboard-full.html?tour=1";
  } finally {
    submitBtn.disabled = false;
  }
});

ensureSession().then(prefillIfOnboarded);
