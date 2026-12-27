import { getYaml, parseYaml } from "./utils";
import { publicCodeDummyObjectFactory } from "../contents/publiccode";

describe("getYaml", () => {
  it("does not fold long lines", () => {
    const longLine = "word ".repeat(40).trim();
    const longDescription = `${longLine}\n\n- ${longLine}\n- short item\n`;
    const yaml =
      getYaml({
        ...publicCodeDummyObjectFactory(),
        name: longLine,
        description: { en: { shortDescription: "", longDescription } },
      }) ?? "";

    expect(yaml).toContain(`name: ${longLine}\n`);
    expect(yaml).toContain(
      `longDescription: |\n      ${longLine}\n\n      - ${longLine}\n      - short item\n`
    );
    expect(parseYaml(yaml)?.description.en.longDescription).toBe(
      longDescription
    );
  });
});
