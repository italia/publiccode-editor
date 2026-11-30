import PublicCode from "./contents/publiccode";
import { collectRemovedKeys } from "./lib/utils";
import linter from "./linter";
import publicCodeAdapter from "./publiccode-adapter";

const minimalDefaultValues: Partial<PublicCode> = {
  maintenance: { type: "internal" },
};

describe("publiccode-adapter", () => {
  describe("maintenance normalization (issue #438)", () => {
    it("should clear contractors when maintenance.type is internal", () => {
      const publicCode = {
        maintenance: {
          type: "internal",
          contacts: [{ name: "Team" }],
          contractors: [{ name: "Acme", until: "2025-12-31" }],
        },
      } as unknown as PublicCode;

      const result = publicCodeAdapter({
        defaultValues: minimalDefaultValues,
        publicCode,
      });

      expect(result.maintenance?.type).toBe("internal");
      expect(result.maintenance?.contacts).toHaveLength(1);
      expect(result.maintenance?.contractors).toBeUndefined();
    });

    it("should clear contractors when maintenance.type is community", () => {
      const publicCode = {
        maintenance: {
          type: "community",
          contacts: [{ name: "Community" }],
          contractors: [{ name: "Acme" }],
        },
      } as unknown as PublicCode;

      const result = publicCodeAdapter({
        defaultValues: minimalDefaultValues,
        publicCode,
      });

      expect(result.maintenance?.contractors).toBeUndefined();
      expect(result.maintenance?.contacts).toHaveLength(1);
    });

    it("should keep contacts when maintenance.type is contract (contacts optional)", () => {
      const publicCode = {
        maintenance: {
          type: "contract",
          contacts: [{ name: "Internal" }],
          contractors: [{ name: "Acme", until: "2025-12-31" }],
        },
      } as unknown as PublicCode;

      const result = publicCodeAdapter({
        defaultValues: minimalDefaultValues,
        publicCode,
      });

      expect(result.maintenance?.contacts).toHaveLength(1);
      expect(result.maintenance?.contacts?.[0].name).toBe("Internal");
      expect(result.maintenance?.contractors).toHaveLength(1);
    });

    it("should clear both when maintenance.type is none", () => {
      const publicCode = {
        maintenance: {
          type: "none",
          contacts: [{ name: "X" }],
          contractors: [{ name: "Y" }],
        },
      } as unknown as PublicCode;

      const result = publicCodeAdapter({
        defaultValues: minimalDefaultValues,
        publicCode,
      });

      expect(result.maintenance?.contacts).toBeUndefined();
      expect(result.maintenance?.contractors).toBeUndefined();
    });
  });

  describe("does not mutate its input (issue #693)", () => {
    const adapt = (publicCode: PublicCode) =>
      publicCodeAdapter({ defaultValues: minimalDefaultValues, publicCode });

    it.each([
      ["internal", { type: "internal", contacts: [{ name: "Team" }] }],
      ["community", { type: "community", contacts: [{ name: "Team" }] }],
      ["none", { type: "none" }],
      [
        "contract",
        {
          type: "contract",
          contractors: [{ name: "Acme", until: "2025-12-31" }],
        },
      ],
    ])("leaves maintenance untouched for type %s", (_, maintenance) => {
      const publicCode = { maintenance } as unknown as PublicCode;
      const snapshot = structuredClone(publicCode);

      adapt(publicCode);

      expect(publicCode).toStrictEqual(snapshot);
    });

    it("leaves description untouched while deduplicating", () => {
      const publicCode = {
        description: {
          en: { screenshots: ["a.png", "a.png"], features: ["x", "x"] },
        },
      } as unknown as PublicCode;
      const snapshot = structuredClone(publicCode);

      const result = adapt(publicCode);

      expect(publicCode).toStrictEqual(snapshot);
      expect(result.description.en.screenshots).toEqual(["a.png"]);
      expect(result.description.en.features).toEqual(["x"]);
    });

    // linter() needs the blocks it destructures
    const required = {
      legal: { license: "MIT" },
      localisation: { localisationReady: true, availableLanguages: ["en"] },
    };

    it("reports no automatic correction for a clean maintenance block", () => {
      const raw = {
        ...required,
        maintenance: { type: "internal", contacts: [{ name: "Team" }] },
      } as unknown as PublicCode;

      const removed = collectRemovedKeys(raw, linter(adapt(raw)));

      expect(removed).toEqual([]);
    });

    it("still reports contractors actually present with type internal", () => {
      const raw = {
        ...required,
        maintenance: {
          type: "internal",
          contacts: [{ name: "Team" }],
          contractors: [{ name: "Acme" }],
        },
      } as unknown as PublicCode;

      const removed = collectRemovedKeys(raw, linter(adapt(raw)));

      expect(removed).toEqual(["maintenance.contractors"]);
    });
  });
});
