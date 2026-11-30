export type TipLevel = 'do' | 'consider' | 'avoid';

export const TIP_LEVELS: readonly TipLevel[] = ['do', 'consider', 'avoid'];

export type BlockKind =
  /** The rule paragraph itself (always exported). */
  | 'rule'
  /** A "Why?" admonition. */
  | 'why'
  /** A code block. */
  | 'example'
  /** Any other content: paragraphs, lists, tables, other admonitions. */
  | 'text';

export interface TipBlock {
  kind: BlockKind;
  /** Plain markdown, with absolute links and admonitions converted to blockquotes. */
  markdown: string;
}

export interface Tip {
  /** Stable and human-readable ID: `<doc-id>/<section-slug>/<rule-slug>`. */
  id: string;
  level: TipLevel;
  /** Plain text of the rule, e.g. "Consider using `OnPush` for every component." */
  title: string;
  /** Short hash of the tip source, used to detect changes between two versions. */
  hash: string;
  blocks: TipBlock[];
}

export interface TipSection {
  slug: string;
  title: string;
  /** Heading depth, from 2 to 6. */
  level: number;
  /** Markdown located between the heading and the first tip. */
  intro: string;
  tips: Tip[];
}

export interface DocTips {
  docId: string;
  title: string;
  /** Absolute URL of the page. */
  url: string;
  /** Sidebar category label, or null for root pages. */
  category: string | null;
  /** First paragraph of the page. */
  summary: string;
  sections: TipSection[];
}

export interface VersionInfo {
  /** Docusaurus version name, e.g. `current` or `21`. */
  name: string;
  /** Angular major version displayed to users, e.g. `22`. */
  label: string;
  /** Base path of the docs for this version, without trailing slash, e.g. `` or `/21`. */
  path: string;
}

export interface TipsDataset {
  version: VersionInfo;
  siteUrl: string;
  docs: DocTips[];
}

export interface ExportOptions {
  levels: TipLevel[];
  includeWhy: boolean;
  includeExamples: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  levels: [...TIP_LEVELS],
  includeWhy: true,
  includeExamples: true,
};

export interface ManifestTip {
  id: string;
  hash: string;
}

export interface Manifest {
  format: 1;
  angularVersion: string;
  generatedAt: string;
  options: ExportOptions;
  tips: ManifestTip[];
}
