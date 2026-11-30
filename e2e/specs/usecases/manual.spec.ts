import {
  CONTACTS,
  CONTRACT_FORM,
  CONTRACTOR,
  FEATURES,
  FULL_EXPECTED,
  FULL_FORM,
  REMOVED_CONTACT,
  REMOVED_FEATURE,
  REQUIRED_FIELDS,
} from "../../data/manual";
import type { EditorPage } from "../../support/editor-page";
import { FormDriver } from "../../support/form-driver";
import { mockOEmbed } from "../../support/routes";
import { expect, test } from "../../support/test";

// Filling the form from empty (spec §6.1, issue #684).

const SUCCESS = "Validation completed with success";
const ERRORS = "Validation errors";

/** Closes a notification, so a later one with the same title is unambiguous. */
async function dismiss(editorPage: EditorPage, title: string): Promise<void> {
  const notification = editorPage.notification(title);
  await notification.getByRole("button", { name: new RegExp(title) }).click();
  await expect(notification).toHaveCount(0);
}

test("fills the form from empty to a valid publiccode.yml", async ({
  editorPage,
  page,
}) => {
  await mockOEmbed(page);
  const form = new FormDriver(editorPage);

  // The issue asks for Generate to be disabled until a language is chosen,
  // but that state does not exist: the fallback language is preselected and
  // the last language cannot be removed. Assert what the app does instead.
  const english = editorPage.languagesSelect.getByText("English", {
    exact: true,
  });
  await expect(english).toBeVisible();
  await expect(editorPage.submitButton).toBeEnabled();
  await form.removeLanguage("en");
  await expect(english).toBeVisible();

  await form.fill(FULL_FORM);
  await expect(page.getByTestId("oembed-mock")).toBeVisible();

  await form.addToList("en", "features", ...FEATURES);
  await form.removeFromList("en", "features", REMOVED_FEATURE);
  await expect(
    form.languageBlock("en").getByTestId(/^features-item-/),
  ).toHaveText(FULL_EXPECTED.description.en.features);

  for (const contact of CONTACTS) await form.addRow("contacts", contact);
  await form.removeRow("contacts", REMOVED_CONTACT);
  await expect(page.getByTestId(/^contacts-item-/)).toHaveCount(
    CONTACTS.length - 1,
  );

  await editorPage.generate();
  await expect(editorPage.notification(SUCCESS)).toBeVisible();
  expect(await editorPage.previewObject()).toEqual(FULL_EXPECTED);

  await dismiss(editorPage, SUCCESS);
  await editorPage.validate();
  await expect(editorPage.notification(SUCCESS)).toBeVisible();
  await expect(editorPage.notification(ERRORS)).toHaveCount(0);
});

test("switching maintenance from internal to contract clears the contacts", async ({
  editorPage,
  page,
}) => {
  const form = new FormDriver(editorPage);
  await form.fill(CONTRACT_FORM);

  await form.radio("maintenance.type", "internal");
  await form.addRow("contacts", CONTACTS[0]);
  await expect(page.getByTestId("contacts-item-0")).toBeVisible();

  await form.radio("maintenance.type", "contract");
  await expect(page.getByTestId("contacts-add")).toHaveCount(0);
  // Back to internal: the contact entered before is gone.
  await form.radio("maintenance.type", "internal");
  await expect(page.getByTestId("contacts-add")).toBeVisible();
  await expect(page.getByTestId(/^contacts-item-/)).toHaveCount(0);

  await form.radio("maintenance.type", "contract");
  await form.addRow("contractors", CONTRACTOR);

  await editorPage.generate();
  await expect(editorPage.notification(SUCCESS)).toBeVisible();
  const generated = (await editorPage.previewObject()) as {
    maintenance: unknown;
  };
  expect(generated.maintenance).toEqual({
    type: "contract",
    contractors: [CONTRACTOR],
  });
});

test("an empty form shows the errors of the required fields", async ({
  editorPage,
}) => {
  await editorPage.generate();

  await expect(editorPage.notification(ERRORS)).toBeVisible();
  await expect(editorPage.notification(SUCCESS)).toHaveCount(0);
  for (const field of REQUIRED_FIELDS) {
    await editorPage.expectFieldError(field);
  }
});
