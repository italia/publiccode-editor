/** @jest-environment node */
import importStandard from "./standard.importer";

const URL_TO_IMPORT = new URL(
  "https://raw.githubusercontent.com/org/repo/main/publiccode.yml",
);

const mockFetch = (response: Response) =>
  jest.spyOn(global, "fetch").mockResolvedValue(response);

describe("importStandard", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the parsed YAML of a successful response", async () => {
    mockFetch(new Response("name: my-software\nurl: https://example.org\n"));

    await expect(importStandard(URL_TO_IMPORT)).resolves.toEqual({
      publicCode: { name: "my-software", url: "https://example.org" },
      source: "name: my-software\nurl: https://example.org\n",
    });
  });

  it("rejects a 404 response, even if its body is valid YAML", async () => {
    mockFetch(new Response("404: Not Found", { status: 404 }));

    await expect(importStandard(URL_TO_IMPORT)).rejects.toThrow();
  });

  it("rejects a 500 response, even if its body is valid YAML", async () => {
    mockFetch(new Response("error: Internal Server Error", { status: 500 }));

    await expect(importStandard(URL_TO_IMPORT)).rejects.toThrow();
  });

  it("rejects a successful response without a body", async () => {
    mockFetch(new Response(null));

    await expect(importStandard(URL_TO_IMPORT)).rejects.toThrow();
  });
});
