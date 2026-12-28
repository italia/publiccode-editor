import {
  isMap,
  isScalar,
  isSeq,
  parse,
  parseDocument,
  stringify,
  type Pair,
  type YAMLMap,
} from "yaml";

type Data = Record<string, unknown>;

// lineWidth: 0 keeps every line as typed, instead of folding long lines
export const toYaml = (data: unknown) => stringify(data, { lineWidth: 0 });

const isData = (value: unknown): value is Data =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isEqual = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => isEqual(item, b[i]));
  }
  if (isData(a) && isData(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => key in b && isEqual(a[key], b[key]))
    );
  }
  return a === b;
};

const isBlockMap = (node: unknown): node is YAMLMap =>
  isMap(node) && !node.flow && node.items.length > 0;

const rangeOf = (node: unknown) => {
  const range = (node as { range?: [number, number, number] | null })?.range;
  if (!range) {
    throw new Error("The YAML node has no position in the source");
  }
  return range;
};

const lineStart = (source: string, offset: number) =>
  source.lastIndexOf("\n", offset - 1) + 1;

const lineEnd = (source: string, offset: number) => {
  if (offset > 0 && source[offset - 1] === "\n") {
    return offset;
  }
  const newline = source.indexOf("\n", offset);
  return newline === -1 ? source.length : newline + 1;
};

/** The offset after the last character of a node, without what follows it. */
const contentEnd = (node: unknown): number => {
  if (isBlockMap(node)) {
    const { key, value } = node.items[node.items.length - 1];
    return contentEnd(value ?? key);
  }
  if (isSeq(node) && !node.flow && node.items.length > 0) {
    return contentEnd(node.items[node.items.length - 1]);
  }
  return rangeOf(node)[1];
};

const pairToYaml = (key: string, value: unknown, indent: string) =>
  toYaml({ [key]: value }).replace(/^(?=.)/gm, indent);

const updatePair = (
  source: string,
  { key, value }: Pair,
  start: number,
  end: number,
  current: unknown,
  next: unknown,
): string => {
  if (isEqual(current, next)) {
    return source.slice(start, end);
  }

  if (isBlockMap(value) && isData(next) && Object.keys(next).length > 0) {
    const firstChild = lineStart(source, rangeOf(value.items[0].key)[0]);
    if (firstChild > start) {
      return (
        source.slice(start, firstChild) +
        updateMap(source, value, current as Data, next)
      );
    }
  }

  const keyStart = rangeOf(key)[0];
  const yaml = pairToYaml(
    String(isScalar(key) ? key.value : key),
    next,
    source.slice(start, keyStart),
  );
  // Keep a comment at the end of the line, if the value still is on one line
  const isOneLine = yaml.indexOf("\n") === yaml.length - 1;
  const comment = source.slice(contentEnd(value ?? key), end).trimEnd();
  return isOneLine && /^\s+#.*$/.test(comment)
    ? yaml.replace(/\n$/, `${comment}\n`)
    : yaml;
};

/** The lines of a block map, from its first key to the end of its last value. */
const updateMap = (
  source: string,
  map: YAMLMap,
  current: Data,
  next: Data,
): string => {
  const firstKey = rangeOf(map.items[0].key)[0];
  let cursor = lineStart(source, firstKey);
  const indent = source.slice(cursor, firstKey);
  let result = "";

  for (const pair of map.items) {
    const key = String(isScalar(pair.key) ? pair.key.value : pair.key);
    const start = lineStart(source, rangeOf(pair.key)[0]);
    const end = lineEnd(source, contentEnd(pair.value ?? pair.key));

    result += source.slice(cursor, start); // comments and empty lines
    if (key in next) {
      result += updatePair(source, pair, start, end, current[key], next[key]);
    }
    cursor = end;
  }

  const added = Object.keys(next).filter((key) => !(key in current));
  if (added.length > 0 && result !== "" && !result.endsWith("\n")) {
    result += "\n";
  }
  return (
    result + added.map((key) => pairToYaml(key, next[key], indent)).join("")
  );
};

/**
 * Writes `data` into the YAML it comes from, changing only the lines of the
 * values that are different: the others keep their line breaks, quotes, order
 * and comments. When that isn't possible, `data` is serialized from scratch.
 */
export function updateYaml(source: string, data: unknown): string {
  const yaml = toYaml(data);

  try {
    const document = parseDocument(source);
    const { contents, errors } = document;
    const next = parse(yaml);

    if (errors.length > 0 || !isBlockMap(contents) || !isData(next)) {
      return yaml;
    }

    const current = document.toJS() as Data;
    const start = lineStart(source, rangeOf(contents.items[0].key)[0]);
    const { key, value } = contents.items[contents.items.length - 1];
    const end = lineEnd(source, contentEnd(value ?? key));
    const updated =
      source.slice(0, start) +
      updateMap(source, contents, current, next) +
      source.slice(end);

    return isEqual(parse(updated), next) ? updated : yaml;
  } catch {
    return yaml;
  }
}
