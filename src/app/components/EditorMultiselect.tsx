import { get } from "lodash";
import { useEffect, useMemo, useRef } from "react";
import {
  FieldPathByValue,
  useController,
  useFormContext,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Multiselect } from "react-widgets";
import { Filter } from "react-widgets/Filter";
import { RequiredDeep } from "type-fest";
import PublicCode, {
  PublicCodeWithDeprecatedFields,
} from "../contents/publiccode";
import flattenObject from "../flatten-object-to-record";
import { Button, Icon, UncontrolledTooltip } from "design-react-kit";
import { createAccessibleMultiselectTagList } from "./AccessibleMultiselectTagList";

type Props<T> = {
  fieldName: T;
  required?: boolean;
  data: Array<{ value: string; text: string }>;
  filter?: Filter<{ value: string; text: string }>;
  deprecated?: boolean;
};

type PublicCodeData = PublicCode | PublicCodeWithDeprecatedFields;

function filterValidValues(
  value: string[] | undefined,
  data: Array<{ value: string; text: string }>,
): string[] {
  if (!value || !Array.isArray(value)) return [];
  const validValues = data.map((item) => item.value);
  return value.filter((val) => validValues.includes(val));
}

export default function EditorMultiselect<
  T extends FieldPathByValue<RequiredDeep<PublicCodeData>, Array<string>>,
>({ fieldName, required, data, filter, deprecated }: Props<T>): JSX.Element {
  const { control } = useFormContext<PublicCodeData>();
  const {
    field: { onBlur, onChange, value },
    formState: { errors },
  } = useController<PublicCodeData, T>({
    control,
    name: fieldName,
  });
  const { t } = useTranslation();

  const filteredValue = filterValidValues(value, data);

  useEffect(() => {
    if (
      value &&
      Array.isArray(value) &&
      filteredValue.length !== value.length
    ) {
      onChange(filteredValue);
    }
  }, [value, filteredValue, onChange]);

  const label = t(`publiccodeyml.${fieldName}.label`);
  const description = t(`publiccodeyml.${fieldName}.description`);
  const errorMessage = get(errors, `${fieldName}.message`);

  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const errorsRecord = flattenObject(
      errors as Record<string, { type: string; message: string }>,
    );
    const formFieldKeys = Object.keys(errorsRecord);
    const isFirstError =
      formFieldKeys && formFieldKeys.length && formFieldKeys[0] === fieldName;

    if (isFirstError) {
      inputRef.current?.focus();
    }
  }, [errors, fieldName, inputRef]);

  // Keep a ref to the latest value so the (stable) tag list can remove items
  // without being recreated on every change (which would remount the input and
  // steal focus).
  const filteredValueRef = useRef(filteredValue);
  filteredValueRef.current = filteredValue;
  const TagList = useMemo(
    () =>
      createAccessibleMultiselectTagList<{ value: string; text: string }>(
        (item) =>
          onChange(filteredValueRef.current.filter((v) => v !== item.value)),
      ),
    [onChange],
  );

  return (
    <div>
      <div className="position-relative mb-2">
        <label className="description-label active" htmlFor={fieldName}>
          {`${label}${required ? " *" : ""}${
            deprecated ? ` - ${t(`editor.form.deprecatedField`)}` : ""
          }`}
        </label>
        <Button
          type="button"
          innerRef={buttonRef}
          className="info-icon-wrapper"
          aria-label={`${t("editor.form.moreInfo")}: ${label}`}
        >
          <Icon icon="it-info-circle" className="info-icon mb-2" />
        </Button>
        <UncontrolledTooltip placement="bottom" target={buttonRef}>
          {description}
        </UncontrolledTooltip>
      </div>
      <div className="form-group">
        <Multiselect
          id={fieldName}
          onBlur={onBlur}
          onChange={(arr) => onChange(arr.map((e) => e.value))}
          value={filteredValue}
          data={data}
          dataKey="value"
          textField="text"
          filter={filter}
          ref={inputRef}
          inputProps={{ "aria-label": label }}
          tagListComponent={TagList}
        />

        {errorMessage && (
          <div
            className="form-feedback just-validate-error-label"
            data-testid={`field-error-${fieldName}`}
          >
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
