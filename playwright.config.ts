import { defineConfig, devices } from "@playwright/test";

// See specs/add-e2e/spec.md §3.2.
//
// `default` runs against `dist/`, which `npm run build` must have produced
// beforehand. `country-italy` needs a build with a different
// VITE_DEFAULT_COUNTRY_SECTIONS (read at build time), so its webServer builds
// `dist-italy` itself. `public/main.wasm` and `public/wasm_exec.js` already
// exist after `npm run build`, so a plain `vite build` is enough there.

const isCI = !!process.env.CI;

const DEFAULT_PORT = 4173;
const ITALY_PORT = 4174;

const COUNTRY_ITALY_SPECS = /country-italy.*\.spec\.ts$/;

export default defineConfig({
  testDir: "e2e/specs",
  forbidOnly: isCI,
  // A test that only passes on retry still fails the build.
  retries: 1,
  failOnFlakyTests: true,
  reporter: isCI
    ? [["github"], ["list"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "default",
      testIgnore: COUNTRY_ITALY_SPECS,
      use: { baseURL: `http://localhost:${DEFAULT_PORT}` },
    },
    {
      name: "country-italy",
      testMatch: COUNTRY_ITALY_SPECS,
      use: { baseURL: `http://localhost:${ITALY_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npx vite preview --port ${DEFAULT_PORT} --strictPort`,
      url: `http://localhost:${DEFAULT_PORT}`,
      reuseExistingServer: !isCI,
    },
    {
      command:
        `npx vite build --outDir dist-italy --emptyOutDir && ` +
        // Vite allows one preview per project unless --bypass-lock: this one
        // serves a different outDir on a different port, alongside `default`.
        `npx vite preview --outDir dist-italy --port ${ITALY_PORT} --strictPort --bypass-lock`,
      env: { VITE_DEFAULT_COUNTRY_SECTIONS: "italy" },
      url: `http://localhost:${ITALY_PORT}`,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
