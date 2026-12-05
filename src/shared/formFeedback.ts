// Inline validation shared by every form in the app. A field is checked when
// the user leaves it, not while they type: leaving it wrong shows its error
// (sliding open) and gives the field a short shake; focusing it again hides
// the error until they leave. Pressing submit on an unfinished form checks
// every field at once and shakes the wrong ones and the button. Styles live
// in _base.css (.shake-a/.shake-b, .reveal).

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface FieldSpec {
  input: Control;
  // A .reveal wrapper; the message is written into its first <span>.
  error: HTMLElement;
  // Green tick shown once the field is left valid (auth pages only).
  check?: HTMLElement | null;
  // Element that shakes; defaults to the input.
  shake?: HTMLElement;
  // "" when the value is fine, otherwise the message to show.
  validate?: (value: string) => string;
}

export interface FormFeedback {
  // Every field passes its own check.
  ready(): boolean;
  // Submit handler guard: clears earlier server errors, reveals every field's
  // state, shakes what's wrong (and the submit button), and returns whether
  // the form can be sent.
  attempt(): boolean;
  // Shows a server-side message on one field (e.g. "That key wasn't
  // recognised") until the user edits it.
  fail(index: number, message: string): void;
  // Marks every field wrong without a message of their own, for errors that
  // belong to the whole form ("Incorrect email or password."). Cleared on the
  // next edit.
  flag(): void;
  // Back to untouched, e.g. when a dialog is reopened with a reset form.
  reset(): void;
  // Re-render after a value changed from code. A value filled in that way
  // counts as already checked, like one the user typed and left.
  render(): void;
}

// A field built as a .field-card (see _base.css): its parts are named after
// the input, #<id>-error (a .reveal) and an optional #<id>-check tick, and
// the card is what shakes.
export function cardField(
  input: Control,
  validate?: (value: string) => string,
): FieldSpec {
  return {
    input,
    validate,
    error: document.getElementById(`${input.id}-error`)!,
    check: document.getElementById(`${input.id}-check`),
    shake: input.closest<HTMLElement>(".field-card") ?? undefined,
  };
}

// A `validate` for a required text field with a trimmed length range.
export function lengthRule(
  min: number,
  max: number,
  emptyMessage: string,
  lengthMessage: string,
): (value: string) => string {
  return (value) => {
    const length = value.trim().length;
    if (!length) return emptyMessage;
    return length < min || length > max ? lengthMessage : "";
  };
}

// Two identical keyframes under different names, so switching between them
// restarts the animation without forcing a reflow.
export function shake(el: HTMLElement): void {
  const next = el.classList.contains("shake-a") ? "shake-b" : "shake-a";
  el.classList.remove("shake-a", "shake-b");
  el.classList.add(next);
}

// Slides a .reveal open or shut. The text is left in place while it closes,
// so the message doesn't vanish mid-animation. An array allows inline
// elements such as a link.
export function reveal(el: HTMLElement, message: string | (string | Node)[] | null): void {
  const span = el.querySelector("span");
  const show = Array.isArray(message) ? message.length > 0 : !!message;
  if (span && message && show) span.replaceChildren(...[message].flat());
  el.classList.toggle("on", show);
  el.setAttribute("aria-hidden", String(!show));
}

export function createFormFeedback(opts: {
  fields: FieldSpec[];
  // Shakes along with the wrong fields when submit is pressed too early; it
  // stays fully clickable so the press can explain what's missing.
  submit?: HTMLElement | null;
  // Called after the user edits any field, e.g. to clear a form-level error
  // or update a save button that also depends on whether anything changed.
  onInput?: () => void;
}): FormFeedback {
  const { submit, onInput } = opts;
  const fields = opts.fields.map((spec) => ({ ...spec, touched: false, serverMessage: "" }));
  type Field = (typeof fields)[number];
  let flagged = false;

  const shakeTarget = (field: Field) => field.shake ?? field.input;
  const ownMessage = (field: Field) => field.validate?.(field.input.value) ?? "";
  const message = (field: Field) => field.serverMessage || ownMessage(field);
  const ready = () => fields.every((field) => !ownMessage(field));

  function render(): void {
    for (const field of fields) {
      const msg = message(field);
      const shown = field.touched || !!field.serverMessage;
      const bad = (shown && !!msg) || flagged;
      // An optional field left empty is neither right nor wrong.
      const good = field.touched && !msg && !flagged && !!field.input.value.trim();
      field.input.setAttribute("aria-invalid", String(bad));
      field.input.toggleAttribute("data-valid", good);
      field.check?.classList.toggle("hidden", !good);
      reveal(field.error, shown && msg ? msg : null);
    }
  }

  // Pre-filled values (from code, browser autofill or a restored page) are
  // checked straight away; the field being typed in waits until it's left.
  function markPrefilled(): void {
    for (const field of fields) {
      if (field.input.value.trim() && document.activeElement !== field.input) field.touched = true;
    }
  }

  for (const field of fields) {
    field.input.addEventListener("input", () => {
      // Autofill fires input without focusing the field.
      if (document.activeElement !== field.input) field.touched = true;
      field.serverMessage = "";
      flagged = false;
      render();
      onInput?.();
    });
    field.input.addEventListener("focus", () => {
      if (!field.touched) return;
      field.touched = false;
      render();
    });
    field.input.addEventListener("blur", () => {
      field.touched = true;
      if (ownMessage(field)) shake(shakeTarget(field));
      render();
    });
  }

  markPrefilled();
  render();

  return {
    ready,
    attempt() {
      // A retry replaces the last server error rather than being blocked by it.
      for (const field of fields) {
        field.touched = true;
        field.serverMessage = "";
      }
      flagged = false;
      render();
      const wrong = fields.filter((field) => ownMessage(field));
      if (wrong.length === 0) return true;
      for (const field of wrong) shake(shakeTarget(field));
      if (submit) shake(submit);
      return false;
    },
    fail(index, msg) {
      const field = fields[index];
      if (!field) return;
      field.serverMessage = msg;
      shake(shakeTarget(field));
      render();
    },
    flag() {
      flagged = true;
      for (const field of fields) shake(shakeTarget(field));
      render();
    },
    reset() {
      for (const field of fields) {
        field.touched = false;
        field.serverMessage = "";
      }
      flagged = false;
      render();
    },
    render() {
      markPrefilled();
      render();
    },
  };
}
