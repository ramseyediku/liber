// Light/dark toggle for the public pages. Loaded in <head> so a saved choice
// applies before first paint; without one, the OS setting decides.
(function () {
  const KEY = "liber-theme";
  const root = document.documentElement;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") root.dataset.theme = saved;
  } catch {
    // Storage blocked: follow the OS setting.
  }

  const isDark = () =>
    root.dataset.theme
      ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;
    const sync = () =>
      toggle.setAttribute("aria-label", isDark() ? "Switch to light mode" : "Switch to dark mode");
    sync();
    toggle.addEventListener("click", () => {
      root.dataset.theme = isDark() ? "light" : "dark";
      try {
        localStorage.setItem(KEY, root.dataset.theme);
      } catch {
        // Applies for this page only.
      }
      sync();
    });
  });
})();
