/** Location of a doc file, relative to the site directory. */
const DOC_PATH = /^(docs|versioned_docs\/version-([^/]+))\/(.+?)\.mdx?$/;

export interface ParsedDocPath {
  /** Docusaurus version name: `current` for the `docs` folder, otherwise the version, e.g. `21`. */
  versionName: string;
  /**
   * Path of the file inside its docs folder, without extension, e.g. `component/change-detection`.
   * An `index` page is identified by its folder, e.g. `http` for `http/index`.
   */
  docId: string;
}

/** `http/index` is the page `http`, as the page `http` of a version without folder. */
function withoutIndex(docId: string): string {
  return docId.replace(/\/index$/, '') || docId;
}

/** Parses a posix path relative to the site directory, e.g. `docs/component/change-detection.mdx`. */
export function parseDocPath(relativePath: string): ParsedDocPath | null {
  const match = DOC_PATH.exec(relativePath);
  return match ? {versionName: match[2] ?? 'current', docId: withoutIndex(match[3])} : null;
}

/** Parses a Docusaurus doc source, e.g. `@site/docs/component/change-detection.mdx`. */
export function parseDocSource(source: string): ParsedDocPath | null {
  return parseDocPath(source.replace(/^@site\//, ''));
}
