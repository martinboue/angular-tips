export type TipLevel = 'do' | 'consider' | 'avoid';

export const TIP_LEVELS: readonly TipLevel[] = ['do', 'consider', 'avoid'];

export type BlockKind =
  /** The rule paragraph itself (always exported). */
  | 'rule'
  /** A "Why?" admonition. */
  | 'why'
  /** A code block, or a list of ❌/✅ examples. */
  | 'example'
  /** Any other content: paragraphs, lists, tables, other admonitions, JSX blocks (as a quote). */
  | 'text';

export interface TipBlock {
  kind: BlockKind;
  /** Plain markdown, with absolute links and admonitions converted to blockquotes. */
  markdown: string;
}

export interface Tip {
  /** Stable and human-readable ID: `<doc-id>/<section-slug>/<rule-slug>`, or `<doc-id>/<rule-slug>` before any heading. */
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
  /** Whether this page is the index page of its category: it is then displayed as the category itself. */
  categoryIndex?: boolean;
  /** First paragraph of the page. */
  summary: string;
  /** Everything located between the page title and the first heading, or the first tip. */
  intro: string;
  /** Tips located before any heading. */
  tips: Tip[];
  sections: TipSection[];
  /** Last update of the page, in milliseconds since the epoch, as displayed by Docusaurus. */
  lastUpdatedAt?: number;
}

/** All the tips of a page, in document order. */
export function docTips(doc: Pick<DocTips, 'tips' | 'sections'>): Tip[] {
  return [...doc.tips, ...doc.sections.flatMap((section) => section.tips)];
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
  includeWhy: boolean;
  includeExamples: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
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
  options: ExportOptions;
  tips: ManifestTip[];
}
