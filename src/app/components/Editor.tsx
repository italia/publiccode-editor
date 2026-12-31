import { Button, List, ListItem, notify } from "design-react-kit";
import { set } from "lodash";
import { useCallback, useEffect, useState } from "react";
import {
  FieldErrors,
  FieldPathByValue,
  FormProvider,
  Resolver,
  useForm,
} from "react-hook-form";
import useFormPersist from "react-hook-form-persist";
import { useTranslation } from "react-i18next";
import { RequiredDeep } from "type-fest";
import licenses from "../../generated/licenses.json";
import { allCountries, allLangs, displayName } from "../../i18n";
import categories from "../contents/categories";
import { DEFAULT_COUNTRY_SECTIONS } from "../contents/constants";
import * as countrySection from "../contents/countrySpecificSection";
import developmentStatus from "../contents/developmentStatus";
import maintenanceTypes from "../contents/maintenanceTypes";
import mimeTypes from "../contents/mime-types";
import platforms from "../contents/platforms";
import PublicCode, {
  defaultItaly,
  IT_COUNTRY_EXTENSION_VERSION,
  PublicCodeWithDeprecatedFields,
} from "../contents/publiccode";
import { latestVersion } from "../contents/latestVersion";
import { getPubliccodeYmlVersionList } from "../contents/publiccode-yml-version";
import scopes from "../contents/scopes";
import softwareTypes from "../contents/softwareTypes";
import fileImporter from "../importers/file.importer";
import importFromGitlab from "../importers/gitlab.importer";
import importStandard from "../importers/standard.importer";
import {
  CountrySection,
  useCountryStore,
  useITCountrySpecific,
  useLanguagesStore,
  useWarningStore,
  useYamlStore,
} from "../lib/store";
import { hasField, isDeprecated } from "../lib/formSchema";
import { experimentalPackages } from "../lib/sections";
import {
  collectRemovedKeys,
  fromYamlObject,
  getYaml,
  toYamlObject,
} from "../lib/utils";
import { deprecationMessage } from "../lib/deprecationMessages";
import { countries, upgrade } from "publiccode-schema";
import linter from "../linter";
import publicCodeAdapter from "../publiccode-adapter";
import { isVersionAtLeast, toSemVerObject } from "../semver";
import { validator } from "../validator";
import EditorAwards from "./EditorAwards";
import EditorBoolean from "./EditorBoolean";
import EditorContacts from "./EditorContacts";
import EditorContractors from "./EditorContractors";
import EditorDate from "./EditorDate";
import EditorDependsOn from "./EditorDependsOn";
import EditorDescriptionInput from "./EditorDescriptionInput";
import EditorExperimentalSections from "./EditorExperimentalSections";
import EditorFeatures from "./EditorFeatures";
import EditorFundedBy from "./EditorFundedBy";
import EditorInput from "./EditorInput";
import EditorMultiselect from "./EditorMultiselect";
import EditorRadio from "./EditorRadio";
import EditorScreenshots from "./EditorScreenshots";
import EditorSection from "./EditorSection";
import EditorSelect from "./EditorSelect";
import EditorSupports from "./EditorSupports";
import EditorToolbar from "./EditorToolbar";
import EditorUsedBy from "./EditorUsedBy";
import EditorVideos from "./EditorVideos";
import PubliccodeYmlLanguages from "./PubliccodeYmlLanguages";
import { yamlLoadEventBus } from "./UploadPanel";

const validatorFn = async (values: PublicCode) => {
  try {
    const yaml = getYaml(values) ?? "";
    const results = await validator({
      publiccode: yaml,
      data: toYamlObject(values),
      baseURL: values.url,
    });
    return results;
  } catch {
    console.log("error  validating");
  }
};

const checkWarnings = async (values: PublicCode) => {
  const res = await validatorFn(values);
  const warnings = new Map<string, { type: string; message: string }>();

  let counter = 0;

  for (const { key, description } of res?.warnings || []) {
    //if no key is provided, create a unique one
    const warningKey = !key ? `Generic Warning ${++counter}` : key;

    warnings.set(warningKey, {
      type: "warning",
      message: description,
    });
  }

  return { warnings };
};

const resolver: Resolver<PublicCode | PublicCodeWithDeprecatedFields> = async (
  values,
) => {
  console.log(values);

  // return { values, errors: {} }; //@TODO REMOVE:  USED TO IGNORE VALIDATIONS

  const res = await validatorFn(values as PublicCode);

  if (res?.errors.length === 0)
    return {
      values,
      errors: {},
    };

  const errors: Record<string, { type: string; message: string }> = {};

  let counter = 0;

  for (const { key, description } of res?.errors || []) {
    const errorKey = !key ? `GenericError${++counter}` : key;
    set(errors, errorKey, {
      type: "error",
      message: description,
    });
  }

  return { values: {}, errors };
};

const defaultValues = {
  publiccodeYmlVersion: latestVersion(),
  legal: {},
  localisation: { availableLanguages: [] },
  maintenance: { contacts: undefined, contractors: undefined },
  dependsOn: { open: [], proprietary: [], hardware: [] },
  platforms: [],
  categories: undefined,
  description: {},
  it: defaultItaly,
};

const isNotTheSameVersion = (version1: string, version2: string) => {
  const v1 = toSemVerObject(version1);
  const v2 = toSemVerObject(version2);

  return (
    v1.major !== v2.major || v1.minor !== v2.minor || v1.patch !== v2.patch
  );
};

export default function Editor() {
  //#region UI
  const { t } = useTranslation();
  const { countrySections } = useCountryStore();
  const { resetWarnings, setWarnings } = useWarningStore();
  const {
    publiccodeYmlVersion,
    setPubliccodeYmlVersion,
    setYaml,
    resetYaml,
    isPublicCodeImported,
    setIsPublicCodeImported,
    yaml,
  } = useYamlStore();
  const { languages, setLanguages, resetLanguages } = useLanguagesStore();
  const { setCountrySections } = useCountryStore();
  // Whether upgrade() has something to migrate in the imported file.
  const [upgradable, setUpgradable] = useState(false);
  const { showCountryExtensionVersion, setShowCountryExtensionVersion } =
    useITCountrySpecific();
  const getNestedValue = (
    obj: PublicCodeWithDeprecatedFields,
    path: string,
  ) => {
    return path.split(".").reduce((acc, key) => (acc as never)?.[key], obj);
  };

  type PublicCodeDeprecatedField = FieldPathByValue<
    RequiredDeep<PublicCodeWithDeprecatedFields>,
    string | Array<string>
  >;

  const isDeprecatedFieldVisible = (fieldName: PublicCodeDeprecatedField) => {
    const values = getValues() as PublicCodeWithDeprecatedFields;
    if (!values) {
      return false;
    }
    const fieldValue = getNestedValue(values, fieldName); //values[fieldName]
    if (fieldValue === null || fieldValue === undefined) {
      return false;
    }
    return true;
  };
  const isContractorsVisible = () => {
    const {
      maintenance: { type },
    } = getValues() as PublicCode;
    return type === "contract";
  };
  const isContactsVisible = () => {
    const {
      maintenance: { type },
    } = getValues() as PublicCode;
    return type === "internal" || type === "community";
  };
  const isConformeVisible = () => {
    const values = getValues() as PublicCode;
    if (!values?.it?.conforme) {
      return false;
    }
    const conforme = values.it.conforme;
    return (
      conforme.lineeGuidaDesign !== undefined ||
      conforme.modelloInteroperabilita !== undefined ||
      conforme.misureMinimeSicurezza !== undefined ||
      conforme.gdpr !== undefined
    );
  };
  //#endregion

  //#region form definition
  const methods = useForm<PublicCode | PublicCodeWithDeprecatedFields>({
    defaultValues,
    resolver,
    mode: "onTouched",
    reValidateMode: "onChange",
  });
  const { getValues, handleSubmit, watch, setValue, reset } = methods;

  // Show a field only if it exists in the declared publiccode.yml version
  // (e.g. `supports` from 0.7.0, `organisation`/`fundedBy` from 0.5.0), and
  // mark the ones deprecated in it: both come from the form schema of that
  // version (publiccode-json-schema).
  const declaredVersion = watch("publiccodeYmlVersion");
  const isFieldAvailable = (field: string) => hasField(declaredVersion, field);
  const deprecatedIn = (field: string) => isDeprecated(declaredVersion, field);

  const checkPubliccodeYmlVersion = useCallback((publicCode: PublicCode) => {
    const { publiccodeYmlVersion } = publicCode;
    setPubliccodeYmlVersion(publiccodeYmlVersion);
  }, []);

  const checkItCountryExtensionVersion = useCallback(
    (publicCode: PublicCode) => {
      const { it } = publicCode;
      if (!it) {
        return;
      }

      const { countryExtensionVersion } = it;
      const isCountryExtensionVersionDefined = Boolean(countryExtensionVersion);
      const isDifferentFromSpecificDefinedValue = Boolean(
        IT_COUNTRY_EXTENSION_VERSION !== countryExtensionVersion,
      );

      const countryExtensionVersionVisible =
        isCountryExtensionVersionDefined && isDifferentFromSpecificDefinedValue;

      setShowCountryExtensionVersion(countryExtensionVersionVisible);
    },
    [],
  );

  useFormPersist("form-values", {
    watch,
    setValue,
    onDataRestored: useCallback(
      (pc: PublicCode) => {
        setLanguages(Object.keys(pc?.description));
        checkPubliccodeYmlVersion(pc);
        checkItCountryExtensionVersion(pc);
      },
      [setLanguages],
    ),
    storage: window?.localStorage, // default window.sessionStorage
    exclude: [],
  });

  const resetMaintenance = useCallback(
    (value: Partial<PublicCode>) => {
      const maintenanceType = (value as PublicCode).maintenance.type;

      if (maintenanceType === "none") {
        setValue("maintenance.contacts", undefined);
        setValue("maintenance.contractors", undefined);
      }

      if (maintenanceType === "community" || maintenanceType === "internal") {
        setValue("maintenance.contractors", undefined);
      }

      if (maintenanceType === "contract") {
        setValue("maintenance.contacts", undefined);
      }
    },
    [setValue],
  );

  useEffect(() => {
    const subscription = watch((value, { name }) => {
      if (name === "maintenance.type") {
        resetMaintenance(value as PublicCode);
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, resetMaintenance]);
  //#endregion

  //#region form action handlers
  const submitHandler = handleSubmit(
    async (data) => {
      if (data) {
        setFormDataAfterImport(async () => data as PublicCode);
        const seconds15 = 1000 * 15;
        notify(
          t("editor.form.validate.success.title"),
          <>
            <p>{`${t("editor.form.validate.success.text")}.`}</p>
            <p>{`${t("editor.form.validate.success.warning")}`}</p>
          </>,
          {
            duration: seconds15,
            dismissable: true,
            state: "success",
          },
        );
      }
    },
    (e: FieldErrors<PublicCode>) => {
      const genericErrors = Object.entries(e).filter(([key]) =>
        key.startsWith("GenericError"),
      );

      const body = genericErrors.length ? (
        <List className="it-list">
          {genericErrors.map(([key, value]) => (
            <ListItem key={key}>
              <span className="text">
                {(value as { message: string }).message}
              </span>
            </ListItem>
          ))}
        </List>
      ) : (
        t("editor.form.validate.error.text")
      );

      notify(t("editor.form.validate.error.title"), body, {
        dismissable: true,
        state: "error",
      });
      console.error("Errors:", e);
    },
  );

  const resetFormHandler = () => {
    resetYaml();
    resetLanguages();
    reset({ ...defaultValues });
    resetWarnings();
    setUpgradable(false);
    setCountrySections([
      DEFAULT_COUNTRY_SECTIONS.split(",")[0] as CountrySection,
    ]);
  };

  const setFormDataAfterImport = async (
    fetchData: () => Promise<PublicCode | null>,
    removedFields: string[] = [],
    source = useYamlStore.getState().yaml,
  ): Promise<boolean> => {
    try {
      const publicCode = await fetchData().then((publicCode) => {
        return publicCodeAdapter({
          publicCode,
          defaultValues: defaultValues as unknown as Partial<PublicCode>,
        });
      });

      setLanguages(Object.keys(publicCode.description));

      if (publicCode.it) {
        setCountrySections(["italy"]);
      }

      const yaml = getYaml(publicCode, source);

      if (yaml) {
        setYaml(yaml);
        reset(publicCode);
      }

      checkItCountryExtensionVersion(publicCode);
      checkPubliccodeYmlVersion(publicCode);
      setIsPublicCodeImported(true);
      const declared = publicCode.publiccodeYmlVersion || latestVersion();
      // Not for files newer than latestVersion(): upgrade() would downgrade them.
      setUpgradable(
        isVersionAtLeast(latestVersion(), declared) &&
          (upgradeToLatest(publicCode).applied.length > 0 ||
            isNotTheSameVersion(declared, latestVersion())),
      );

      const res = await checkWarnings(publicCode);
      const warningsFromValidator = Array.from(res.warnings).map(
        ([key, { message }]) => ({
          key,
          message,
        }),
      );

      const autofixWarning =
        removedFields.length > 0
          ? [
              {
                key: t("editor.form.validate.info.title"),
                message: removedFields.join(", "),
              },
            ]
          : [];

      setWarnings([...warningsFromValidator, ...autofixWarning]);
      return true;
    } catch (error: unknown) {
      notify("Import error", (error as Error).message, {
        dismissable: true,
        state: "error",
      });
      return false;
    }
  };

  const processImported = async (
    raw: PublicCode,
    source?: string,
  ): Promise<boolean> => {
    try {
      try {
        getValues();
      } catch {
        console.log("getValues() error");
      }
      const adapted = publicCodeAdapter({
        publicCode: raw as PublicCode,
        defaultValues: defaultValues as unknown as Partial<PublicCode>,
      });
      const sanitized = linter(adapted);
      const removed = collectRemovedKeys(raw, sanitized);

      return await setFormDataAfterImport(
        async () => adapted as PublicCode,
        removed,
        source,
      );
    } catch {
      // fall back to standard flow on any error
      return await setFormDataAfterImport(
        async () => raw as PublicCode,
        [],
        source,
      );
    }
  };

  // The standard's migrations up to the latest supported version, without
  // the ones that drop information (publiccode-json-schema's upgrade()).
  const upgradeToLatest = (values: PublicCode) =>
    upgrade(toYamlObject(values), { countries, to: latestVersion() });

  const upgradeHandler = async () => {
    const { data, applied, remaining } = upgradeToLatest(
      getValues() as PublicCode,
    );
    const imported = await processImported(fromYamlObject(data));
    if (!imported) return;

    notify(
      t("editor.upgrade.done", { version: latestVersion() }),
      <>
        <p>{t("editor.upgrade.applied", { count: applied.length })}</p>
        {remaining.length > 0 && (
          <>
            <p>{t("editor.upgrade.remaining")}</p>
            <List className="it-list">
              {remaining.map((f) => (
                <ListItem key={`${f.id}:${f.key}`}>
                  <span className="text">
                    <strong>{f.key}</strong>: {deprecationMessage(f)}
                  </span>
                </ListItem>
              ))}
            </List>
          </>
        )}
      </>,
      { dismissable: true, state: "success" },
    );
  };

  const loadFileYamlHandler = async (file: File) => {
    resetFormHandler();
    try {
      const { publicCode, source } = await fileImporter(file);
      const imported = await processImported(publicCode, source);

      if (imported) {
        notify(t("editor.success"), t("editor.importsuccess"), {
          state: "success",
        });
      }
    } catch {
      notify(t("editor.errors.yamlloading"), t("editor.errors.yamlloading"), {
        state: "error",
      });
    }
  };

  const loadRemoteYamlHandler = async (event: {
    url: string;
    source: "gitlab" | "other";
  }) => {
    resetFormHandler();
    try {
      console.log("loadRemoteYamlHandler", event);
      const { publicCode, source } =
        event.source === "gitlab"
          ? await importFromGitlab(new URL(event.url))
          : await importStandard(new URL(event.url));
      const imported = await processImported(publicCode, source);
      if (imported) {
        notify(t("editor.success"), t("editor.importsuccess"), {
          state: "success",
        });
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      notify(t("editor.errors.yamlloading"), t("editor.errors.yamlloading"), {
        state: "error",
      });
    }
  };
  //#endregion

  useEffect(() => {
    yamlLoadEventBus.on("loadRemoteYaml", loadRemoteYamlHandler);
    yamlLoadEventBus.on("loadFileYaml", loadFileYamlHandler);

    return () => {
      yamlLoadEventBus.off("loadRemoteYaml", loadRemoteYamlHandler);
      yamlLoadEventBus.off("loadFileYaml", loadFileYamlHandler);
    };
  }, []);

  return (
    <div className="content__editor-wrapper">
      <div className="container content__main pt-2">
        <FormProvider {...methods}>
          <form onSubmit={submitHandler}>
            {isPublicCodeImported && upgradable && (
              <div className="d-flex align-items-center gap-3 mb-3">
                <Button
                  type="button"
                  color="primary"
                  size="sm"
                  onClick={upgradeHandler}
                >
                  {t("editor.upgrade.button")}
                </Button>
                <small>
                  {t("editor.upgrade.description", { version: latestVersion() })}
                </small>
              </div>
            )}
            {isPublicCodeImported &&
              publiccodeYmlVersion &&
              isNotTheSameVersion(publiccodeYmlVersion, latestVersion()) && (
                <div>
                  <span>
                    <EditorSelect<"publiccodeYmlVersion">
                      fieldName="publiccodeYmlVersion"
                      data={getPubliccodeYmlVersionList(publiccodeYmlVersion)}
                      required
                    />
                  </span>
                </div>
              )}
            <EditorSection title={t("editor.sections.name")}>
              <span>
                <EditorInput<"name"> fieldName="name" required />
              </span>
              <span>
                <EditorInput<"applicationSuite"> fieldName="applicationSuite" />
              </span>
            </EditorSection>
            <EditorSection title={t("editor.sections.description-and-features")}>
              <div>
                <PubliccodeYmlLanguages />
              </div>
              {languages
                .map((lang) => (
                  <div
                    className="languages"
                    key={`publiccodeyml.description.${lang}`}
                  >
                    <div className="editor-subsection-title mb-4">
                      {t(`publiccodeyml.description.title`)} (in{" "}
                      {displayName(lang, undefined, "language")})
                    </div>
                    <div>
                      {isDeprecatedFieldVisible(
                        `description.${lang}.genericName` as never,
                      ) && (
                        <span>
                          <EditorDescriptionInput<"genericName">
                            fieldName="genericName"
                            lang={lang}
                            deprecated={deprecatedIn(
                              "description.*.genericName",
                            )}
                          />
                        </span>
                      )}
                      <div>
                        <EditorDescriptionInput<"localisedName">
                          fieldName="localisedName"
                          lang={lang}
                        />
                      </div>
                      <span>
                        <EditorDescriptionInput<"shortDescription">
                          fieldName="shortDescription"
                          lang={lang}
                          required
                        />
                      </span>
                      <span>
                        <EditorDescriptionInput<"documentation">
                          fieldName="documentation"
                          lang={lang}
                        />
                      </span>
                      <span>
                        <EditorDescriptionInput<"apiDocumentation">
                          fieldName="apiDocumentation"
                          lang={lang}
                        />
                      </span>
                      <span>
                        <EditorFeatures lang={lang} />
                      </span>
                      <span>
                        <EditorScreenshots lang={lang} />
                      </span>
                    </div>
                    <div>
                      <span>
                        <EditorVideos lang={lang} />
                      </span>
                    </div>
                    <div>
                      <span>
                        <EditorAwards lang={lang} />
                      </span>
                    </div>
                    <div>
                      <EditorDescriptionInput<"longDescription">
                        fieldName="longDescription"
                        lang={lang}
                        required
                        textarea
                      />
                      {/* <EditorMDInput<"longDescription">
                      fieldName='longDescription'
                      lang={lang}
                      required
                    /> */}
                    </div>
                  </div>
                ))
                .reverse()}
            </EditorSection>
            <div>
              <EditorSection title={t("editor.sections.repository-and-documentation")}>
                <span>
                  <EditorInput<"url"> fieldName="url" required />
                </span>
                <span>
                  <EditorInput<"landingURL"> fieldName="landingURL" />
                </span>
                <span>
                  <EditorInput<"isBasedOn"> fieldName="isBasedOn" />
                </span>
                {isFieldAvailable("fundedBy") && (
                  <div>
                    <EditorFundedBy />
                  </div>
                )}
                <span>
                  <EditorInput<"roadmap"> fieldName="roadmap" />
                </span>
              </EditorSection>
              <EditorSection title={t("editor.sections.software-details")}>
                <span>
                  <EditorInput<"softwareVersion"> fieldName="softwareVersion" />
                </span>
                <span>
                  <EditorDate<"releaseDate"> fieldName="releaseDate" />
                </span>
                <span>
                  <EditorRadio<"developmentStatus">
                    fieldName="developmentStatus"
                    data={developmentStatus}
                    required
                  />
                </span>
                <span>
                  <EditorMultiselect<"categories">
                    fieldName="categories"
                    data={categories.map((e) => ({ text: e, value: e }))}
                    filter="contains"
                  />
                </span>
                <span>
                  <EditorMultiselect<"platforms">
                    fieldName="platforms"
                    data={platforms.map((e) => ({ text: e, value: e }))}
                    required
                    filter="contains"
                  />
                </span>
                <span>
                  <EditorUsedBy />
                </span>
                <span>
                  <EditorRadio<"softwareType">
                    fieldName="softwareType"
                    data={softwareTypes}
                    required
                  />
                </span>
              </EditorSection>
              <EditorSection title={t("editor.sections.logo-and-screenshots")}>
                {isDeprecatedFieldVisible("inputTypes") && (
                  <span>
                    <EditorMultiselect<"inputTypes">
                      fieldName="inputTypes"
                      deprecated={deprecatedIn("inputTypes")}
                      data={Object.keys(mimeTypes).map((o) => ({
                        text: o,
                        value: o,
                      }))}
                    />
                  </span>
                )}
                {isDeprecatedFieldVisible("outputTypes") && (
                  <span>
                    <EditorMultiselect<"outputTypes">
                      fieldName="outputTypes"
                      deprecated={deprecatedIn("outputTypes")}
                      data={Object.keys(mimeTypes).map((o) => ({
                        text: o,
                        value: o,
                      }))}
                    />
                  </span>
                )}
                {isDeprecatedFieldVisible("monochromeLogo") && (
                  <span>
                    <EditorInput<"monochromeLogo">
                      fieldName="monochromeLogo"
                      deprecated={deprecatedIn("monochromeLogo")}
                    />
                  </span>
                )}
                <span>
                  <EditorInput<"logo"> fieldName="logo" />
                </span>
              </EditorSection>
              {isFieldAvailable("supports") && <EditorSupports />}
              {isFieldAvailable("organisation") && (
                <EditorSection title={t("editor.sections.organisation")}>
                  <span>
                    <EditorInput<"organisation.uri">
                      fieldName="organisation.uri"
                      required
                    />
                  </span>
                  <span>
                    <EditorInput<"organisation.name"> fieldName="organisation.name" />
                  </span>
                </EditorSection>
              )}
              <EditorDependsOn />
              <EditorSection title={t("editor.sections.localisation")}>
                <span>
                  <EditorBoolean<"localisation.localisationReady">
                    fieldName="localisation.localisationReady"
                    required
                  />
                </span>
                <div>
                  <EditorMultiselect<"localisation.availableLanguages">
                    fieldName="localisation.availableLanguages"
                    data={allLangs().map(({ text, value }) => ({
                      text: text || "",
                      value,
                    }))}
                    required
                  />
                </div>
              </EditorSection>
              <EditorSection title={t("editor.sections.purpose-and-audience")}>
                <span>
                  <EditorMultiselect<"intendedAudience.scope">
                    fieldName="intendedAudience.scope"
                    data={scopes.map((e) => ({ text: e, value: e }))}
                    filter="contains"
                  />
                </span>
                <span>
                  <EditorMultiselect<"intendedAudience.countries">
                    fieldName="intendedAudience.countries"
                    data={allCountries().map(({ text, value }) => ({
                      text: text || "",
                      value,
                    }))}
                    filter="contains"
                  />
                </span>
                <span>
                  <EditorMultiselect<"intendedAudience.unsupportedCountries">
                    fieldName="intendedAudience.unsupportedCountries"
                    data={allCountries().map(({ text, value }) => ({
                      text: text || "",
                      value,
                    }))}
                    filter="contains"
                  />
                </span>
              </EditorSection>
              <EditorSection title={t("editor.sections.legal-and-reuse")}>
                <span>
                  <EditorSelect<"legal.license">
                    fieldName="legal.license"
                    data={licenses}
                    required
                    filter={(item, word) =>
                      item.text
                        .toLowerCase()
                        .includes(word.toLocaleLowerCase()) ||
                      item.value
                        .toLowerCase()
                        .includes(word.toLocaleLowerCase())
                    }
                  />
                </span>
                {isDeprecatedFieldVisible("legal.authorsFile") && (
                  <span>
                    <EditorInput<"legal.authorsFile">
                      fieldName="legal.authorsFile"
                      deprecated={deprecatedIn("legal.authorsFile")}
                    />
                  </span>
                )}
              </EditorSection>
              <EditorSection title={t("editor.sections.maintenance")}>
                <span>
                  <EditorRadio<"maintenance.type">
                    fieldName="maintenance.type"
                    data={maintenanceTypes}
                    required
                  />
                </span>
                {isContractorsVisible() && (
                  <span>
                    <EditorContractors />
                  </span>
                )}
                {isContactsVisible() && (
                  <span>
                    <EditorContacts key={yaml} />
                  </span>
                )}
              </EditorSection>
            </div>
            {countrySection.isVisible(countrySections, "italy") && (
              <EditorSection title={t("countrySpecificSection.italy")}>
                <div>
                  <div className="alert alert-warning" role="alert">
                    {t("countrySpecificSection.italyDeprecated")}
                  </div>
                  {isPublicCodeImported && showCountryExtensionVersion && (
                    <div>
                      <div className="form-group">
                        <EditorSelect<"it.countryExtensionVersion">
                          fieldName="it.countryExtensionVersion"
                          data={[
                            {
                              text: IT_COUNTRY_EXTENSION_VERSION,
                              value: IT_COUNTRY_EXTENSION_VERSION,
                            },
                          ]}
                          required
                        />
                      </div>
                    </div>
                  )}
                  {isConformeVisible() && (
                    <div className="mt-4">
                      <h5 className="editor-subsection-title">
                      {t("publiccodeyml.it.conforme.label")}
                    </h5>
                      <div className="row">
                        <div className="col-md-6">
                          <EditorBoolean<"it.conforme.lineeGuidaDesign">
                            fieldName="it.conforme.lineeGuidaDesign"
                            deprecated={deprecatedIn(
                              "it.conforme.lineeGuidaDesign",
                            )}
                          />
                        </div>
                        <div className="col-md-6">
                          <EditorBoolean<"it.conforme.modelloInteroperabilita">
                            fieldName="it.conforme.modelloInteroperabilita"
                            deprecated={deprecatedIn(
                              "it.conforme.modelloInteroperabilita",
                            )}
                          />
                        </div>
                      </div>
                      <div className="row">
                        <div className="col-md-6">
                          <EditorBoolean<"it.conforme.misureMinimeSicurezza">
                            fieldName="it.conforme.misureMinimeSicurezza"
                            deprecated={deprecatedIn(
                              "it.conforme.misureMinimeSicurezza",
                            )}
                          />
                        </div>
                        <div className="col-md-6">
                          <EditorBoolean<"it.conforme.gdpr">
                            fieldName="it.conforme.gdpr"
                            deprecated={deprecatedIn("it.conforme.gdpr")}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="mt-4">
                    <h5 className="editor-subsection-title">
                      {t("publiccodeyml.it.piattaforme.label")}
                    </h5>
                    <div className="row">
                      <div className="col-md-6">
                        <EditorBoolean<"it.piattaforme.spid">
                          fieldName="it.piattaforme.spid"
                          deprecated={deprecatedIn("it.piattaforme.spid")}
                        />
                      </div>
                      <div className="col-md-6">
                        <EditorBoolean<"it.piattaforme.cie">
                          fieldName="it.piattaforme.cie"
                          deprecated={deprecatedIn("it.piattaforme.cie")}
                        />
                      </div>
                    </div>
                    <div className="row">
                      <div className="col-md-6">
                        <EditorBoolean<"it.piattaforme.anpr">
                          fieldName="it.piattaforme.anpr"
                          deprecated={deprecatedIn("it.piattaforme.anpr")}
                        />
                      </div>
                      <div className="col-md-6">
                        <EditorBoolean<"it.piattaforme.pagopa">
                          fieldName="it.piattaforme.pagopa"
                          deprecated={deprecatedIn("it.piattaforme.pagopa")}
                        />
                      </div>
                    </div>
                    <div className="row">
                      <div className="col-md-6">
                        <EditorBoolean<"it.piattaforme.io">
                          fieldName="it.piattaforme.io"
                          deprecated={deprecatedIn("it.piattaforme.io")}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="mt-4">
                    <h5 className="editor-subsection-title">
                      {t("publiccodeyml.it.riuso.label")}
                    </h5>
                    <div>
                      <EditorInput<"it.riuso.codiceIPA">
                        fieldName="it.riuso.codiceIPA"
                        deprecated={deprecatedIn("it.riuso.codiceIPA")}
                      />
                    </div>
                  </div>
                </div>
              </EditorSection>
            )}
            <EditorExperimentalSections
              packages={experimentalPackages().filter((c) =>
                countrySection.isVisible(countrySections, c.id),
              )}
              version={declaredVersion}
            />
          </form>
        </FormProvider>
      </div>
      <EditorToolbar
        reset={() => resetFormHandler()}
        trigger={() => submitHandler()}
        languages={languages}
        yamlLoaded={isPublicCodeImported}
      />
    </div>
  );
}
