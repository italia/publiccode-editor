const yamlMimeTypes = ["application/yaml", "application/x-yaml", "text/yaml"];

export const hasYamlFileExtension = (value?: string) => {
  const ext = value?.split(/[. ]+/).pop();
  return ext === "yml" || ext === "yaml";
};

export const isYamlFile = (file?: File | null) => {
  if (!file) return false;

  if (file.type) {
    return yamlMimeTypes.includes(file.type.toLowerCase());
  }

  // Browsers that don't map .yml/.yaml to a MIME type report an empty `type`
  // (on any OS), so fall back to the file extension.
  return hasYamlFileExtension(file.name);
};

export const removeDuplicate = <T>(array: Array<T>) => [...new Set(array)];
