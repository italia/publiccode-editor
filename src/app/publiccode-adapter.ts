import { format, parseISO } from "date-fns";
import PublicCode from "./contents/publiccode";
import { removeDuplicate } from "./yaml-upload";

const publicCodeAdapter = ({
  defaultValues,
  publicCode,
}: {
  defaultValues: Partial<PublicCode>;
  publicCode: PublicCode | null;
}) => {
  if (!publicCode) {
    throw new Error("Public Code import error");
  }

  const values = { ...defaultValues, ...publicCode } as PublicCode;

  const { usedBy, releaseDate, description, maintenance } = publicCode;

  // automigrate riuso.codiceIPA -> organisation.uri (urn:x-italian-pa:[codiceIPA])
  try {
    const codiceIPA: string | undefined = publicCode?.it?.riuso?.codiceIPA;
    const existingOrgUri: string | undefined = publicCode?.organisation?.uri;
    if (!existingOrgUri && codiceIPA) {
      values.organisation = { uri: `urn:x-italian-pa:${codiceIPA}` } as never;
    }
  } catch {
    // noop
  }

  if (usedBy) {
    values.usedBy = removeDuplicate(usedBy);
  }

  // Normalize `supports` (v0.7): tolerate items imported as plain strings by
  // wrapping them into the canonical { id } object shape.
  if (Array.isArray(publicCode.supports)) {
    values.supports = publicCode.supports.map((s) =>
      typeof s === "string" ? { id: s } : s,
    );
  }

  if (description) {
    // Copy each language instead of editing it in place: the caller compares
    // the imported object with the result to report automatic corrections.
    values.description = Object.fromEntries(
      Object.entries(description).map(([lang, currentDescription]) => {
        const copy = { ...currentDescription };

        if (copy.screenshots) {
          copy.screenshots = removeDuplicate(copy.screenshots);
        }

        if (copy.features) {
          copy.features = removeDuplicate(copy.features);
        }

        return [lang, copy];
      }),
    );
  }

  if (releaseDate) {
    if ((releaseDate as unknown) instanceof Date) {
      values.releaseDate = format(releaseDate, "yyyy-MM-dd");
    }

    if (typeof releaseDate === "string") {
      values.releaseDate = format(parseISO(releaseDate), "yyyy-MM-dd");
    }
  }

  if (maintenance) {
    const { type, contractors } = maintenance;

    // Normalize a copy: setting keys on the imported `maintenance` would make
    // them look removed by the linter, i.e. a spurious automatic correction.
    const normalized = { ...maintenance };
    values.maintenance = normalized;

    if (type === "none") {
      normalized.contacts = undefined;
      normalized.contractors = undefined;
    }

    // Normalize: only one of contacts/contractors is valid per maintenance.type
    // (see #438 - imported YAML may have both, causing validation to fail)
    if (type === "community" || type === "internal") {
      normalized.contractors = undefined;
    }

    if (contractors && type === "contract") {
      normalized.contractors = contractors.map((contractor) => {
        if (!contractor.until) {
          return contractor;
        }

        if ((contractor.until as unknown) instanceof Date) {
          return {
            ...contractor,
            until: format(contractor.until as unknown as Date, "yyyy-MM-dd"),
          };
        }

        if (typeof contractor.until === "string") {
          try {
            return {
              ...contractor,
              until: format(parseISO(contractor.until), "yyyy-MM-dd"),
            };
          } catch {
            return contractor;
          }
        }

        return contractor;
      });
    }
  }

  return values;
};

export default publicCodeAdapter;
