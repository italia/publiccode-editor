/** @jest-environment jsdom */

import i18n from "i18next";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { FormProvider, useForm } from "react-hook-form";

import { getSupportedLanguages } from "../../i18n";
import developmentStatus from "../contents/developmentStatus";
import maintenanceTypes from "../contents/maintenanceTypes";
import PublicCode, {
  publicCodeDummyObjectFactory,
} from "../contents/publiccode";
import softwareTypes from "../contents/softwareTypes";
import EditorRadio from "./EditorRadio";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// The real module reads import.meta.env, which Jest cannot parse
jest.mock("../contents/constants", () => ({ FALLBACK_LANGUAGE: "en" }));

jest.mock(
  "design-react-kit",
  () => {
    const React = jest.requireActual<typeof import("react")>("react");
    type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
      innerRef?: React.Ref<HTMLInputElement>;
    };
    return {
      FormGroup: ({ children }: { children?: React.ReactNode }) =>
        React.createElement("div", null, children),
      Input: ({ innerRef, ...props }: InputProps) =>
        React.createElement("input", { ...props, ref: innerRef }),
      Label: (props: { children?: React.ReactNode; htmlFor?: string }) =>
        React.createElement(
          "label",
          { htmlFor: props.htmlFor },
          props.children,
        ),
    };
  },
  { virtual: true },
);

const FIELDS = [
  { fieldName: "developmentStatus", data: developmentStatus },
  { fieldName: "softwareType", data: softwareTypes },
  { fieldName: "maintenance.type", data: maintenanceTypes },
] as const;

type Props = {
  fieldName: (typeof FIELDS)[number]["fieldName"];
  data: ReadonlyArray<string>;
};

function TestForm({ fieldName, data }: Props) {
  const methods = useForm<PublicCode>({
    defaultValues: publicCodeDummyObjectFactory(),
  });

  return (
    <FormProvider {...methods}>
      <EditorRadio fieldName={fieldName} data={[...data]} required />
    </FormProvider>
  );
}

describe("EditorRadio", () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = (props: Props) =>
    act(async () => root.render(<TestForm {...props} />));

  const describedBy = (id: string) => {
    const descriptionId = document
      .getElementById(id)
      ?.getAttribute("aria-describedby");
    return descriptionId
      ? document.getElementById(descriptionId)?.textContent
      : descriptionId;
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    await i18n.changeLanguage("en");
  });

  it("describes an option in the language of the UI", async () => {
    await i18n.changeLanguage("it");
    await render({ fieldName: "maintenance.type", data: maintenanceTypes });

    expect(describedBy("maintenance.type-none")).toBe(
      "Non manutenuto attivamente.",
    );
  });

  it("shows only the value of an option without a description", async () => {
    await render({ fieldName: "softwareType", data: ["library", "unknown"] });

    expect(describedBy("softwareType-library")).toBeTruthy();
    expect(describedBy("softwareType-unknown")).toBeNull();
    expect(container.querySelectorAll("small")).toHaveLength(1);
  });

  // Without a text of its own a language would show the English one
  it.each(getSupportedLanguages())(
    "has a description for every option in %s",
    (language) => {
      const missing = FIELDS.flatMap(({ fieldName, data }) =>
        data
          .map((value) => `publiccodeyml.${fieldName}.options.${value}`)
          .filter((key) => !i18n.getResource(language, "translation", key)),
      );

      expect(missing).toEqual([]);
    },
  );
});
