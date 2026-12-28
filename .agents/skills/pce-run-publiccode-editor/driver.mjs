#!/usr/bin/env node
// Headless driver for publiccode-editor. Reads one command per line from stdin
// (pipe a heredoc, or run under tmux for interactive use) and drives a
// Playwright Chromium against a running dev/preview server.
//
//   node .agents/skills/pce-run-publiccode-editor/driver.mjs [baseURL] <<'EOF'
//   open
//   fill name My Software
//   generate
//   shot after-generate
//   EOF
//
// baseURL defaults to $BASE_URL or http://localhost:3000.
// Screenshots go to $SHOTS_DIR or /tmp/publiccode-editor-shots.
// `@playwright/test` resolves from the repo's node_modules (this file lives
// inside the repo), so run `npm ci` first.

import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";

const BASE = process.argv[2] || process.env.BASE_URL || "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR || "/tmp/publiccode-editor-shots";
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
});
// bootstrap-italia @imports Google Fonts; stub it so offline containers don't
// stall on it (same trick as e2e/support/test.ts).
await context.route("https://fonts.googleapis.com/**", (r) =>
  r.fulfill({ contentType: "text/css", body: "" }),
);
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
page.on("dialog", (d) => d.accept());

let shotN = 0;
// Notifications stack and never auto-close; close them so `generate` only
// reports the fresh result. The close button's label is Italian
// ("Chiudi notifica") regardless of ?lang - it comes from design-react-kit.
async function dismissNotifications() {
  // Stacked notifications overlap, so a Playwright click on the lower one
  // times out (intercepted). DOM .click() still fires React's onClick.
  await page.evaluate(() =>
    document
      .querySelectorAll('[role="alert"] > .notification button')
      .forEach((b) => b.click()),
  );
  await page.waitForTimeout(200);
}
const field = (name) => page.locator(`[id="${name}"]`);
const notifications = () =>
  page.getByRole("alert").locator("> .notification").allInnerTexts();

const help = `commands:
  open [query]            goto /?lang=en&<query>, wait for WASM validator (e.g. open countrySpecific=italy)
  fill <fieldId> <text>   fill input whose id is the field name (e.g. description.en.shortDescription)
  select <fieldId> <val>  selectOption on a <select> by id
  click <selector>        Playwright selector (text=..., css, testid=foo -> getByTestId)
  press <key>             keyboard press
  import-file <path>      upload a local publiccode.yml via the Upload panel
  generate                click Generate/Validate (toolbar-submit), wait, print notifications
  reset                   click Reset (no confirm dialog)
  yaml                    print the YAML preview
  warnings                print WarningBox items
  field-errors            list every field with a visible validation error
  errors <fieldId>        print the inline field error text
  validate-yaml <path> [baseURL]  call window.IsPublicCodeYmlValid on a file (bypasses the form), print JSON
  shot [name]             viewport screenshot -> $SHOTS_DIR
  eval <js>               page.evaluate, print result
  console                 print console errors collected so far
  wait <ms>               sleep
  quit`;

async function run(line) {
  const [cmd, ...rest] = line.trim().split(/\s+/);
  const arg = line.trim().slice(cmd.length).trim();
  switch (cmd) {
    case "open": {
      const q = new URLSearchParams(`lang=en${arg ? "&" + arg : ""}`);
      await page.goto(`${BASE}/?${q}`);
      await page.waitForFunction(
        () => typeof window.IsPublicCodeYmlValid === "function",
        null,
        { timeout: 30000 },
      );
      return "ok: validator ready";
    }
    case "fill": {
      const [id, ...t] = rest;
      await field(id).fill(t.join(" "));
      return "ok";
    }
    case "select": {
      const [id, ...t] = rest;
      await field(id).selectOption(t.join(" "));
      return "ok";
    }
    case "click": {
      const loc = arg.startsWith("testid=")
        ? page.getByTestId(arg.slice(7))
        : page.locator(arg);
      await loc.first().click();
      return "ok";
    }
    case "press":
      await page.keyboard.press(arg);
      return "ok";
    case "import-file": {
      await dismissNotifications();
      await page.getByTestId("preview-upload").click();
      await page.locator('input[type="file"]').setInputFiles(resolve(arg));
      await page.getByTestId("upload-file-submit").click();
      // A non-empty form asks to confirm overwriting it.
      const confirm = page.getByTestId("reset-confirm-submit");
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      await page.waitForTimeout(1500);
      return (await notifications()).join("\n---\n") || "ok (no notification)";
    }
    case "generate": {
      await dismissNotifications();
      await page.getByTestId("toolbar-submit").click();
      // A dismissed notification can linger in the DOM, so only report the
      // validation result ("Validation errors" / "...completed with success").
      const result = page
        .getByRole("alert")
        .locator("> .notification")
        .filter({ hasText: /validation/i });
      await result.first().waitFor({ timeout: 15000 });
      return (await result.allInnerTexts()).join("\n---\n");
    }
    case "reset":
      // Resets immediately - no confirm dialog (that modal is only for
      // importing over a non-empty form).
      await page.getByTestId("toolbar-reset").click();
      await page.waitForTimeout(300);
      return "ok";
    case "yaml":
      return await page.getByTestId("yaml-preview").innerText();
    case "warnings": {
      const items = await page.getByTestId("warning-item").allInnerTexts();
      return items.length ? items.join("\n") : "(no warnings)";
    }
    case "field-errors": {
      const errs = await page.locator('[data-testid^="field-error-"]').evaluateAll((els) =>
        els
          .map((e) => [e.dataset.testid.slice(12), e.querySelector(".form-feedback, .invalid-feedback, small, span.text-danger")?.innerText || ""])
          .filter(([, t]) => t.trim()),
      );
      return errs.length ? errs.map(([k, t]) => `${k}: ${t}`).join("\n") : "(no field errors)";
    }
    case "errors":
      return (await page.getByTestId(`field-error-${arg}`).innerText()) || "(none)";
    case "validate-yaml": {
      const { readFileSync } = await import("node:fs");
      const [file, baseURL] = rest;
      const yaml = readFileSync(resolve(file), "utf8");
      // Same as src/app/validator.ts: baseURL is the publiccode `url`. Empty
      // baseURL => "no baseURL set ... getwd: not implemented on js" error.
      const base = baseURL || yaml.match(/^url:\s*["']?([^\s"']+)/m)?.[1] || "";
      const out = await page.evaluate(
        ([y, b]) => window.IsPublicCodeYmlValid(y, "main", b),
        [yaml, base],
      );
      return typeof out === "string" ? out : JSON.stringify(out, null, 2);
    }
    case "shot": {
      const name = arg || `shot-${++shotN}`;
      const p = `${SHOTS}/${name}.png`;
      await page.screenshot({ path: p, fullPage: false });
      return `saved ${p}`;
    }
    case "eval":
      return JSON.stringify(await page.evaluate(arg), null, 2);
    case "console": {
      // React dev-mode warnings (defaultProps, refs) are pre-existing noise.
      const real = consoleErrors.filter((e) => !e.startsWith("Warning:"));
      return real.length ? real.map((e) => e.split("\n")[0]).join("\n") : "(no console errors)";
    }
    case "wait":
      await page.waitForTimeout(Number(arg));
      return "ok";
    case "help":
      return help;
    default:
      return `unknown command: ${cmd}\n${help}`;
  }
}

const rl = createInterface({ input: process.stdin });
process.stdout.write("driver> ");
for await (const line of rl) {
  if (!line.trim() || line.trim().startsWith("#")) continue;
  if (line.trim() === "quit") break;
  console.log(`> ${line}`);
  try {
    console.log(await run(line));
  } catch (e) {
    console.log(`ERROR: ${e.message.split("\n")[0]}`);
  }
  process.stdout.write("driver> ");
}
writeFileSync(`${SHOTS}/console-errors.txt`, consoleErrors.join("\n"));
await browser.close();
