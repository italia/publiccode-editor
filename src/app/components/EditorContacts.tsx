import {
  Button,
  Icon,
  Input,
  Table,
  UncontrolledTooltip,
} from "design-react-kit";
import { debounce, get } from "lodash";
import { useController, useFieldArray, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useRef } from "react";
import PublicCode from "../contents/publiccode";

const fieldName = "maintenance.contacts";
const subfields = ["name", "email", "phone", "affiliation"] as const;
const setValueAsUndefinedFields = new Set(["email", "phone", "affiliation"]);

export default function EditorContacts(): JSX.Element {
  const { control, register } = useFormContext<PublicCode, typeof fieldName>();
  const { append, fields, remove } = useFieldArray<
    PublicCode,
    typeof fieldName
  >({
    control,
    name: fieldName,
  });
  const {
    field,
    formState: { errors },
  } = useController<PublicCode, typeof fieldName>({
    control,
    name: fieldName,
  });
  const { t } = useTranslation();
  // Error on the list itself, e.g. when it is empty. React Hook Form moves it to
  // `root` when it validates again after a row is added or removed.
  const errorMessage =
    get(errors, `${fieldName}.message`) ??
    get(errors, `${fieldName}.root.message`);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const debouncedOnChangeRef = useRef<
    Record<string, ReturnType<typeof debounce>>
  >({});

  return (
    <div className="form-group">
      <fieldset className="editor-contacts">
        <div className="position-relative">
          <legend className="editor-subsection-title">
            {t(`publiccodeyml.${fieldName}.label`)} *
          </legend>
          <Button
            type="button"
            innerRef={buttonRef}
            className="info-icon-wrapper"
            aria-label={`${t("editor.form.moreInfo")}: ${t(
              `publiccodeyml.${fieldName}.label`
            )}`}
          >
            <Icon icon="it-info-circle" className="info-icon mb-2" />
          </Button>
          <UncontrolledTooltip placement="bottom" target={buttonRef}>
            {t(`publiccodeyml.${fieldName}.affiliation.description`)}
          </UncontrolledTooltip>
        </div>
        {field.value?.length === 0 ? (
          <p>
            <small>{t("editor.form.noContacts")}</small>
          </p>
        ) : (
          <Table responsive>
            <thead>
              <tr>
                <th className="align-top">#</th>
                <th className="align-top">
                  {t(`publiccodeyml.${fieldName}.name.label`)} *
                </th>
                <th className="align-top">
                  {t(`publiccodeyml.${fieldName}.email.label`)}
                </th>
                <th className="align-top">
                  {t(`publiccodeyml.${fieldName}.phone.label`)}
                </th>
                <th className="align-top">
                  {t(`publiccodeyml.${fieldName}.affiliation.label`)}
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {fields.map(({ id }, index) => (
                <tr key={id} data-testid={`contacts-item-${index}`}>
                  <th scope="row">{index + 1}</th>
                  {subfields.map((subfield) => {
                    const { ref, ...reg } = register(
                      `${fieldName}.${index}.${subfield}`,
                      {
                        setValueAs: (value) =>
                          setValueAsUndefinedFields.has(subfield) &&
                          value === ""
                            ? undefined
                            : value,
                      }
                    );

                    const fieldKey = `${index}.${subfield}`;
                    if (!debouncedOnChangeRef.current[fieldKey]) {
                      debouncedOnChangeRef.current[fieldKey] = debounce(
                        reg.onChange,
                        500
                      );
                    }

                    return (
                      <td key={subfield}>
                        <Input
                          {...reg}
                          onChange={debouncedOnChangeRef.current[fieldKey]}
                          label={true}
                          aria-label={t(
                            `publiccodeyml.${fieldName}.${subfield}.label`
                          )}
                          innerRef={ref}
                          valid={
                            get(errors, `${fieldName}.${index}.${subfield}`) &&
                            false
                          }
                          validationText={get(
                            errors,
                            `${fieldName}.${index}.${subfield}.message`
                          )}
                        />
                      </td>
                    );
                  })}
                  <td>
                    <Button
                      color="link"
                      icon
                      onClick={() => remove(index)}
                      testId={`contacts-remove-${index}`}
                      size="xs"
                    >
                      <Icon icon="it-delete" size="sm" title="Remove feature" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Button
          color="primary"
          testId="contacts-add"
          onClick={() =>
            append({ name: "", email: "", phone: "", affiliation: "" })
          }
        >
          {t("editor.form.addnew")}
        </Button>
        {errorMessage && (
          <div
            className="form-feedback just-validate-error-label"
            data-testid={`field-error-${fieldName}`}
          >
            {errorMessage}
          </div>
        )}
      </fieldset>
    </div>
  );
}
