// Unpacked (developer-loaded) extensions have no update_url in their manifest;
// store-installed ones always do. Gates dev-only aids like the capture log.
export function isDevInstall(): boolean {
  return !("update_url" in browser.runtime.getManifest());
}
