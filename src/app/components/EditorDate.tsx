import {
  FieldPathByValue,
  useController,
  useFormContext,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useFieldLabels } from "../lib/useFieldLabels";
import PublicCode from "../contents/publiccode";
import { get } from "lodash";
import { Button, Icon, Input, UncontrolledTooltip } from "design-react-kit";
import { RequiredDeep } from "type-fest";
import { useRef } from "react";

type Props<T> = {
  fieldName: T;
  required?: boolean;
};

export default function EditorDate<
  T extends FieldPathByValue<RequiredDeep<PublicCode>, string>,
>({ fieldName, required }: Props<T>) {
  const { control } = useFormContext<PublicCode>();
  const {
    field: { onBlur, onChange, value, name, ref },
    formState: { errors },
  } = useController<PublicCode, T>({
    control,
    name: fieldName,
  });
  const { t } = useTranslation();

  const { label, description } = useFieldLabels(fieldName);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="editor-field" data-testid={`field-error-${fieldName}`}>
      <div className="position-relative">
        <label className="description-label active" htmlFor={fieldName}>
          {`${label}${required ? " *" : ""}`}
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
      <Input
        id={name}
        onBlur={onBlur}
        onChange={onChange}
        name={name}
        value={value || ""}
        innerRef={ref}
        valid={get(errors, fieldName) && false}
        validationText={get(errors, `${fieldName}.message`)}
        type="date"
      />
    </div>
  );
}
