import { test as base, expect } from "@playwright/test";
import { EditorPage } from "./editor-page";

// Shared fixture for every e2e spec (spec §3.2), also meant to be reused by
// the accessibility checks of #646. Specs import `test` and `expect` from here,
// not from @playwright/test.

// Console errors that mean the WASM validator did not start. `loadWasm` in
// src/app/validator.ts catches its own failure and logs "Go main returned";
// "Failed to load Wasm" is the outer handler.
const WASM_FAILURE = /Failed to load Wasm|Go main returned/;

type Fixtures = {
  /**
   * Aborts every request that is neither aimed at the preview server nor
   * mocked by the test, and fails the test if any was attempted. Mocks
   * registered with `page.route` take precedence over this `context.route`,
   * so a mocked request never reaches it.
   */
  networkGuard: void;
  /** Fails the test if the WASM validator logged a load failure. */
  wasmGuard: void;
  /** The editor, already opened with `?lang=en` and the validator ready. */
  editorPage: EditorPage;
};

export const test = base.extend<Fixtures>({
  networkGuard: [
    async ({ context, baseURL }, use) => {
      if (!baseURL) throw new Error("networkGuard needs a baseURL");
      const allowedOrigin = new URL(baseURL).origin;
      const blocked: string[] = [];

      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin === allowedOrigin) return route.fallback();
        // bootstrap-italia's CSS @imports Google Fonts on every page load.
        // Serve an empty stylesheet: system fonts are fine for the tests.
        if (url.hostname === "fonts.googleapis.com") {
          return route.fulfill({ contentType: "text/css", body: "" });
        }
        blocked.push(`${route.request().method()} ${url.href}`);
        return route.abort("blockedbyclient");
      });

      await use();

      expect(blocked, "unmocked external requests").toEqual([]);
    },
    { auto: true },
  ],

  wasmGuard: [
    async ({ page }, use) => {
      const failures: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" && WASM_FAILURE.test(msg.text())) {
          failures.push(msg.text());
        }
      });

      await use();

      expect(failures, "WASM validator failed to load").toEqual([]);
    },
    { auto: true },
  ],

  editorPage: async ({ page }, use) => {
    const editorPage = new EditorPage(page);
    await editorPage.goto();
    await use(editorPage);
  },
});

export { expect };
