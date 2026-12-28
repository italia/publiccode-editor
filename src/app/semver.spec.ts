import { isMinorThanLatest, isVersionAtLeast, toSemVerObject } from "./semver";

describe("semver test", () => {
  it("should run", () => {
    expect(true).toBe(true);
  });

  it("should return true if is minor than latest", () => {
    //arrange
    const versionsUnderTests = [
      toSemVerObject("0.1"),
      toSemVerObject("0.2"),
      toSemVerObject("0.2.1"),
      toSemVerObject("0.3.0"),
      toSemVerObject("0.4.0"),
      toSemVerObject("0.4.1"),
      toSemVerObject("0.5"),
      toSemVerObject("0.7"),
      toSemVerObject("0.8"),
    ];
    //act
    const [
      actual01,
      actual02,
      actual021,
      actual03,
      actual04,
      actual041,
      actual05,
      actual07,
      actual08,
    ] = versionsUnderTests.map((v) => isMinorThanLatest(v));

    //assert
    expect(actual01).toBeTruthy();
    expect(actual02).toBeTruthy();
    expect(actual021).toBeTruthy();
    expect(actual03).toBeTruthy();
    expect(actual04).toBeTruthy();
    expect(actual041).toBeTruthy();
    expect(actual041).toBeTruthy();
    expect(actual05).toBeTruthy();
    expect(actual07).toBeTruthy();
    expect(actual08).toBeFalsy();
  });

  it("isVersionAtLeast compares versions component-wise", () => {
    expect(isVersionAtLeast("0.7.0", "0.7.0")).toBe(true);
    expect(isVersionAtLeast("0.7.1", "0.7.0")).toBe(true);
    expect(isVersionAtLeast("1.0.0", "0.7.0")).toBe(true);
    expect(isVersionAtLeast("1.0.0", "0.5.0")).toBe(true);
    expect(isVersionAtLeast("0.7", "0.7.0")).toBe(true);
    expect(isVersionAtLeast("0.5.0", "0.7.0")).toBe(false);
    expect(isVersionAtLeast("0.6.9", "0.7.0")).toBe(false);
    expect(isVersionAtLeast("0.2", "0.5.0")).toBe(false);
  });
});
