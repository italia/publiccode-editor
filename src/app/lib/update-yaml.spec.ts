import { parse } from "yaml";
import { updateYaml } from "./update-yaml";

const source = `# The metadata of the software
publiccodeYmlVersion: '0.4'

name: Moodle filter # the display name
url: 'https://example.org/repo.git'
releaseDate: "2024-01-31"
platforms: [web, linux]

# Read by the catalogue
description:
  it:
    shortDescription: >
      A short description
      on two lines
    longDescription: |
      First line

      Second line
    features:
      - 'one'
      - two
  en:
    shortDescription: "Short"
maintenance:
  type: internal
  contacts:
    - name: Mario Rossi
# The end
`;

const withChange = (change: (data: ReturnType<typeof parse>) => void) => {
  const data = parse(source);
  change(data);
  const updated = updateYaml(source, data);
  expect(parse(updated)).toEqual(data);
  return updated;
};

describe("updateYaml", () => {
  it("keeps the source as it is when nothing changed", () => {
    expect(withChange(() => {})).toBe(source);
  });

  it("does not depend on the order of the keys", () => {
    const data = Object.fromEntries(Object.entries(parse(source)).reverse());

    expect(updateYaml(source, data)).toBe(source);
  });

  it("changes only the lines of a changed value", () => {
    const updated = withChange((data) => {
      data.name = "New name";
      data.description.it.longDescription = "First line\n\nNew line\n";
    });

    expect(updated).toBe(
      source
        .replace("name: Moodle filter #", "name: New name #")
        .replace("Second line", "New line"),
    );
  });

  it("changes a list without touching the text next to it", () => {
    const updated = withChange((data) => {
      data.description.it.features.push("three");
    });

    expect(updated).toBe(
      source.replace(
        "      - 'one'\n      - two\n",
        "      - one\n      - two\n      - three\n",
      ),
    );
  });

  it("removes the keys that are no longer there", () => {
    const updated = withChange((data) => {
      delete data.releaseDate;
      delete data.description.en;
    });

    expect(updated).toBe(
      source
        .replace('releaseDate: "2024-01-31"\n', "")
        .replace('  en:\n    shortDescription: "Short"\n', ""),
    );
  });

  it("adds the new keys at the end of their section", () => {
    const updated = withChange((data) => {
      data.landingURL = "https://example.org";
      data.description.it.genericName = "Filter";
    });

    expect(updated).toBe(
      source
        .replace("      - two\n", "      - two\n    genericName: Filter\n")
        .replace("# The end", "landingURL: https://example.org\n# The end"),
    );
  });

  it("drops the comment of a line replaced by a block of text", () => {
    const updated = withChange((data) => {
      data.name = "One\nTwo\n";
    });

    expect(updated).toBe(
      source.replace(
        "name: Moodle filter # the display name\n",
        "name: |\n  One\n  Two\n",
      ),
    );
  });

  it("adds a key to a source without a newline at the end", () => {
    expect(updateYaml("name: 'a'", { name: "a", url: "b" })).toBe(
      "name: 'a'\nurl: b\n",
    );
  });

  it("does not fold long lines", () => {
    const line = "word ".repeat(40).trim();

    expect(updateYaml("name: a\n", { name: line })).toBe(`name: ${line}\n`);
  });

  it("serializes the data from scratch when it can't be written in the source", () => {
    const data = { name: "a", url: "b" };
    const expected = "name: a\nurl: b\n";

    expect(updateYaml("name: [unclosed", data)).toBe(expected);
    expect(updateYaml("{ name: c }", data)).toBe(expected);
    // removing `name` would leave the alias without its anchor
    expect(updateYaml("x: &x a\nname: *x\n", data)).toBe(expected);
  });
});
