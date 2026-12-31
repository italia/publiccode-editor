import { Button } from "design-react-kit";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResetFormConfirm } from "./ResetFormConfirm";

interface Props {
  trigger: () => void;
  reset: () => void;
  languages: Array<string>;
  yamlLoaded: boolean;
}

const EditorToolbar = (props: Props): JSX.Element => {
  const { t } = useTranslation();
  const [isConfirmVisible, setConfirmVisible] = useState(false);

  return (
    <div className="content__toolbar border-top">
      <div className="gap-2 d-flex justify-content-center mx-auto col-md-6">
        <Button
          onClick={() => setConfirmVisible(true)}
          disabled={!props.languages || props.languages.length === 0}
          className="content__toolbar-reset-button"
          data-testid="toolbar-reset"
        >
          {t("editor.form.reset.button")}
        </Button>
        <Button
          color="primary"
          disabled={!props.languages || props.languages.length === 0}
          onClick={props.trigger}
          className="content__toolbar-primary-button"
          data-testid="toolbar-submit"
        >
          {props.yamlLoaded
            ? t("editor.form.validate.button")
            : t("editor.form.generate")}
        </Button>
      </div>
      <ResetFormConfirm
        display={isConfirmVisible}
        toggle={() => setConfirmVisible(false)}
        submit={() => {
          setConfirmVisible(false);
          props.reset();
        }}
        submitLabel={t("editor.form.reset.button")}
      />
    </div>
  );
};

export default EditorToolbar;
