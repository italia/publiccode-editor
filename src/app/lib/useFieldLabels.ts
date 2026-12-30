import { useTranslation } from "react-i18next";

/**
 * Returns the translated label and description of a publiccode.yml field,
 * read from the `publiccodeyml.<fieldPath>.label` and
 * `publiccodeyml.<fieldPath>.description` keys.
 *
 * `describeOption` returns what one of the values of the field means, read
 * from `publiccodeyml.<fieldPath>.options.<value>`, or an empty string when
 * the value has no such text.
 *
 * The editor components receive `fieldPath` as a generic type parameter:
 * building the key here, from a plain string, keeps i18next's key typing
 * from having to resolve a template literal over an unresolved generic.
 */
export function useFieldLabels(fieldPath: string): {
  label: string;
  description: string;
  describeOption: (value: string) => string;
} {
  const { t } = useTranslation();
  const prefix: string = `publiccodeyml.${fieldPath}`;

  return {
    label: t(`${prefix}.label`),
    description: t(`${prefix}.description`),
    describeOption: (value) =>
      t(`${prefix}.options.${value}`, { defaultValue: "" }),
  };
}
