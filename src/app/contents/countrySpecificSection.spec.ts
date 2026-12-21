import { initialSections, queryParamFor } from "./countrySpecificSection";

describe("initialSections", () => {
  it.each([
    ["none", "none", ["none"]],
    ["none", "italy", ["none"]],
    ["italy", "none", ["italy"]],
    ["all", "italy", ["all"]],
  ])("param %s with default %s gives %j", (param, defaults, expected) => {
    expect(initialSections(param, defaults)).toEqual(expected);
  });

  it.each([
    [null, "none", ["none"]],
    [null, "italy", ["italy"]],
    ["", "italy", ["italy"]],
    ["germany", "italy", ["italy"]],
  ])("param %j falls back to default %s", (param, defaults, expected) => {
    expect(initialSections(param, defaults)).toEqual(expected);
  });
});

describe("queryParamFor", () => {
  it.each([
    ["none", "none", null],
    ["italy", "none", "italy"],
    ["all", "none", "all"],
    ["italy", "italy", null],
    ["none", "italy", "none"],
    ["all", "italy", "all"],
  ] as const)("%s with default %s gives %j", (value, defaults, expected) => {
    expect(queryParamFor(value, defaults)).toBe(expected);
  });

  it("treats an empty default as none", () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    expect(queryParamFor("none", "")).toBeNull();
  });
});
