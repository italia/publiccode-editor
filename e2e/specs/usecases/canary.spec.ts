import { expect, test } from "../../support/test";

// Canary (spec §2.3, B2): when the WASM validator is missing, the resolver
// gets no results and Generate reports success. Generating from an empty form
// must instead report errors, which only the WASM produces, so this test fails
// if the validator is not active.
test("an empty form produces validation errors from the WASM validator", async ({
  editorPage,
}) => {
  // The fallback language (en) is preselected, so Generate is enabled.
  await editorPage.submit();

  const errors = editorPage.notification("Validation errors");
  await expect(errors).toBeVisible();
  // With an empty `url` the parser reports a generic error (no key), listed
  // in the notification body rather than next to a field.
  await expect(errors.getByRole("listitem")).not.toHaveCount(0);
  await expect(
    editorPage.notification("Validation completed with success"),
  ).toHaveCount(0);
});
