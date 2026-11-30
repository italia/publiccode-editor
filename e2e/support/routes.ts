import type { Page } from "@playwright/test";

// Mocks for the external requests the app makes (spec §3.2: no test touches
// the real network). They are registered with `page.route`, which takes
// precedence over the network guard's `context.route` in ./test.ts.

/** Title of the video returned by the YouTube oEmbed mock. */
export const OEMBED_TITLE = "Mocked video";

// A 1×1 transparent PNG.
const PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/**
 * Mocks the YouTube oEmbed endpoint used by `EditorVideos` (see the YouTube
 * entry of src/generated/providers-oembed.json).
 *
 * The response `html` is a plain element with `data-testid="oembed-mock"`,
 * with no iframe, so the real player is never requested. `VideoOEmbedItem`
 * shows a placehold.co thumbnail until the oEmbed response arrives, so that
 * host is mocked too.
 */
export async function mockOEmbed(page: Page): Promise<void> {
  await page.route("https://www.youtube.com/oembed?**", (route) =>
    route.fulfill({
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      json: {
        version: "1.0",
        type: "video",
        title: OEMBED_TITLE,
        width: 480,
        height: 270,
        html: `<div data-testid="oembed-mock">${OEMBED_TITLE}</div>`,
      },
    }),
  );

  await page.route("https://placehold.co/**", (route) =>
    route.fulfill({ contentType: "image/png", body: PIXEL_PNG }),
  );
}
