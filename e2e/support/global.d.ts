// Globals the app exposes on `window`, as seen from page.evaluate /
// page.waitForFunction callbacks.
declare global {
  interface Window {
    // Registered by the Go WASM module (src/wasm/main.go) once it is running.
    IsPublicCodeYmlValid?: unknown;
  }
}

export {};
