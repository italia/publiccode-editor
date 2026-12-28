import { expect, test } from "../../support/test";

// Country-specific sections in a build with
// VITE_DEFAULT_COUNTRY_SECTIONS=italy (spec §6.7, issue #701). Runs only in
// the `country-italy` project, against `dist-italy`.

const PARAM = "countrySpecific";

test("the Italy section is visible by default", async ({ editorPage }) => {
  await expect(editorPage.italySection).toBeVisible();
  expect(editorPage.queryParam(PARAM)).toBeNull();
});

// B5, #717: `?countrySpecific=none` must win over the build default.
test("?countrySpecific=none hides the Italy section", async ({
  editorPage,
}) => {
  await editorPage.goto({ [PARAM]: "none" });

  await expect(editorPage.italySection).toHaveCount(0);
  expect(editorPage.queryParam(PARAM)).toBe("none");
});
