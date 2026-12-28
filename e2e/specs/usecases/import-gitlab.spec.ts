import YAML from "yaml";
import { adaptToGitlabAPIUrl } from "../../../src/app/importers/gitlab-url-adapter";
import { sampleBuffer, VALID_SAMPLES } from "../../data/files";
import { GITLAB_URL, mockGitlabFile } from "../../support/routes";
import { expect, test } from "../../support/test";

// Importing a publiccode.yml from GitLab (spec §6.4, issue #690).

const IMPORTED = "File imported successfully";
const LOAD_ERROR = "Error loading yaml";

for (const { version, sample } of VALID_SAMPLES) {
  test(`imports a ${version} file from GitLab through its API`, async ({
    editorPage,
    page,
  }) => {
    const valid = sampleBuffer(sample);
    const requested = await mockGitlabFile(page, { body: valid });

    // No source is picked: the panel selects GitLab for gitlab.com URLs.
    await editorPage.importUrl(GITLAB_URL);

    await expect(editorPage.notification(IMPORTED)).toBeVisible();
    expect(await editorPage.previewObject()).toEqual(
      YAML.parse(valid.toString()),
    );
    expect(requested).toEqual([adaptToGitlabAPIUrl(new URL(GITLAB_URL))]);
  });
}

test("a file with non-ASCII characters is imported intact", async ({
  editorPage,
  page,
}) => {
  const utf8 = sampleBuffer("utf8");
  const expected = YAML.parse(utf8.toString()) as { name: string };
  await mockGitlabFile(page, { body: utf8 });

  await editorPage.importUrl(GITLAB_URL);

  await expect(editorPage.notification(IMPORTED)).toBeVisible();
  expect(await editorPage.previewObject()).toEqual(expected);
  await expect(editorPage.field("name")).toHaveValue(expected.name);
});

test("a 404 response is reported", async ({ editorPage, page }) => {
  await mockGitlabFile(page, { status: 404 });

  await editorPage.importUrl(GITLAB_URL);

  await expect(editorPage.notification(LOAD_ERROR)).toBeVisible();
  await expect(editorPage.notification(IMPORTED)).toHaveCount(0);
});
