import yamlSerializer from "../yaml-serializer";

const importStandard = async (url: URL) => {
  const { body, ok } = await fetch(url);

  if (!ok || body === null) {
    throw new Error();
  }

  return yamlSerializer(body);
};

export default importStandard;
