// Validation rules shared by the auth pages (welcome, login, sign-up).
import { lengthRule } from "../shared/formFeedback.ts";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailRule(value: string): string {
  const email = value.trim();
  if (!email) return "Please enter your email.";
  return EMAIL_RE.test(email) ? "" : "Enter a valid email address.";
}

// The role the user is applying for (welcome and sign-up); it names their
// first job profile.
export const roleRule = lengthRule(
  2,
  60,
  "Please enter the role you are applying for.",
  "Role must be 2 to 60 characters.",
);

export function toTitleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}
