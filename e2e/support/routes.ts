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

/** A publiccode.yml served as a raw file, imported with the "Other" source. */
export const RAW_URL =
  "https://raw.githubusercontent.com/example/sample-editor/main/publiccode.yml";

/**
 * A publiccode.yml on GitLab, in a nested group so that the project id gets
 * its slashes encoded. `UploadPanel` selects the GitLab source for this host.
 */
export const GITLAB_URL =
  "https://gitlab.com/example/group/sample-editor/-/raw/main/publiccode.yml";

/** A mocked response: the file to serve, or an error status. */
export type MockResponse = { status?: number; body?: Buffer | string };

/**
 * Serves `url` (and only that URL) as a raw YAML file, as
 * raw.githubusercontent.com would. With an error `status`, the body is
 * GitHub's plain-text error page unless one is given.
 */
export async function mockRawFile(
  page: Page,
  url: string,
  { status = 200, body = `${status}: Not Found` }: MockResponse,
): Promise<void> {
  await page.route(url, (route) =>
    route.fulfill({
      status,
      contentType: status === 200 ? "application/yaml" : "text/plain",
      headers: { "access-control-allow-origin": "*" },
      body,
    }),
  );
}

/**
 * Mocks the GitLab "get file from repository" API that `importFromGitlab`
 * calls (see `adaptToGitlabAPIUrl`). A 200 response carries `body`
 * base64-encoded in `content`, as GitLab does; an error status gets GitLab's
 * JSON error body.
 *
 * Returns the list of requested URLs, filled as requests arrive, so the spec
 * can check which API URL the app built.
 */
export async function mockGitlabFile(
  page: Page,
  { status = 200, body = "" }: MockResponse,
): Promise<string[]> {
  const requested: string[] = [];
  await page.route("https://gitlab.com/api/v4/projects/**", (route) => {
    requested.push(route.request().url());
    return route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      json:
        status === 200
          ? {
              content: Buffer.from(body).toString("base64"),
              encoding: "base64",
            }
          : { message: `${status} File Not Found` },
    });
  });
  return requested;
}
