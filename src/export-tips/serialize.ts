import {docTips, type DocTips, type ExportOptions, type Manifest, type Tip, type TipSection, type TipsDataset, type VersionInfo} from './types';

export const MANIFEST_FILE = 'angular-tips.manifest.json';

const LEGEND =
  '**Do** tips must always be followed. **Consider** tips should generally be followed, deviate only with a good reason. **Avoid** tips should almost never be done.';

/** Tips of a page that are selected. */
export function exportedTips(doc: DocTips, selected: ReadonlySet<string>, options: ExportOptions): Tip[] {
  return exportedSectionTips(docTips(doc), selected, options);
}

function exportedSectionTips(tips: Tip[], selected: ReadonlySet<string>, options: ExportOptions): Tip[] {
  return tips.filter((tip) => selected.has(tip.id));
}

export function renderTip(tip: Tip, options: ExportOptions): string {
  return tip.blocks
    .filter(
      (block) =>
        block.kind === 'rule' ||
        block.kind === 'text' ||
        (block.kind === 'why' && options.includeWhy) ||
        (block.kind === 'example' && options.includeExamples),
    )
    .map((block) => block.markdown)
    .join('\n\n');
}

function heading(level: number, text: string): string {
  return `${'#'.repeat(Math.min(Math.max(level, 1), 6))} ${text}`;
}

/** Whether a sub-section of the section (the deeper headings that follow it) has selected tips. */
function hasSelectedSubSection(
  sections: TipSection[],
  index: number,
  selected: ReadonlySet<string>,
  options: ExportOptions,
): boolean {
  for (let i = index + 1; i < sections.length && sections[i].level > sections[index].level; i++) {
    if (exportedSectionTips(sections[i].tips, selected, options).length > 0) {
      return true;
    }
  }
  return false;
}

/** Renders the exported tips of a page, or an empty string if there is none. */
export function renderDoc(
  doc: DocTips,
  selected: ReadonlySet<string>,
  options: ExportOptions,
  headingOffset = 0,
  titleSuffix = '',
): string {
  const parts: string[] = [];
  const pageTips = exportedSectionTips(doc.tips, selected, options);
  if (doc.intro) {
    parts.push(doc.intro);
  }
  parts.push(...pageTips.map((tip) => renderTip(tip, options)));
  doc.sections.forEach((section, index) => {
    const tips = exportedSectionTips(section.tips, selected, options);
    // A section is written when it, or one of its sub-sections, has selected tips, to keep its intro and the heading tree
    if (tips.length === 0 && !hasSelectedSubSection(doc.sections, index, selected, options)) {
      return;
    }
    parts.push(heading(section.level + headingOffset, section.title));
    if (section.intro) {
      parts.push(section.intro);
    }
    parts.push(...tips.map((tip) => renderTip(tip, options)));
  });
  if (exportedTips(doc, selected, options).length === 0) {
    return '';
  }
  return [heading(1 + headingOffset, `${doc.title}${titleSuffix}`), `Source: ${doc.url}`, ...parts].join('\n\n');
}

export function createManifest(
  version: VersionInfo,
  docs: DocTips[],
  selected: ReadonlySet<string>,
  options: ExportOptions,
  generatedAt = new Date().toISOString(),
): Manifest {
  return {
    format: 1,
    angularVersion: version.label,
    generatedAt,
    options,
    tips: docs.flatMap((doc) => exportedTips(doc, selected, options).map(({id, hash}) => ({id, hash}))),
  };
}

/** Single markdown file, containing all the exported tips of the given pages. */
export function renderBundle(
  dataset: Pick<TipsDataset, 'version' | 'docs'>,
  selected: ReadonlySet<string>,
  options: ExportOptions,
): string {
  const {version} = dataset;
  const docs = dataset.docs.filter((doc) => exportedTips(doc, selected, options).length > 0);
  const intro = `Angular ${version.label} best practices from ngtips.com. ${LEGEND}`;
  const parts =
    docs.length === 1
      ? [renderDoc(docs[0], selected, options, 0, ` (Angular ${version.label})`).replace(/\n\n/, `\n\n${intro}\n\n`)]
      : [
          heading(1, `Angular ${version.label} tips`),
          intro,
          ...docs.map((doc) => renderDoc(doc, selected, options, 1)),
        ];
  return `${parts.join('\n\n')}\n`;
}

export interface SkillOptions {
  name: string;
  description: string;
}

export function sanitizeSkillName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64)
      .replace(/-+$/, '') || 'angular-tips'
  );
}

export const DEFAULT_SKILL_OPTIONS: SkillOptions = {
  name: 'angular-tips',
  description:
    'Angular best practices from ngtips.com. Use when writing, reviewing, refactoring or answering questions about Angular code: components, templates, signals and reactivity, routing, forms, HTTP, dependency injection, testing, performance, project structure and more.',
};

export function referencePath(docId: string): string {
  return `references/${docId.replace(/\//g, '-')}.md`;
}

function oneLine(text: string, maxLength = 200): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > maxLength ? `${line.slice(0, maxLength - 1).trimEnd()}…` : line;
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

/** Files of an Agent Skill, relative to the skill folder. */
export function buildSkillFiles(
  dataset: Pick<TipsDataset, 'version' | 'siteUrl' | 'docs'>,
  selected: ReadonlySet<string>,
  options: ExportOptions,
  skill: SkillOptions,
  generatedAt = new Date().toISOString(),
): Record<string, string> {
  const {version} = dataset;
  const docs = dataset.docs.filter((doc) => exportedTips(doc, selected, options).length > 0);
  const files: Record<string, string> = {};
  const index: string[] = [];

  for (const doc of docs) {
    const count = exportedTips(doc, selected, options).length;
    const path = referencePath(doc.docId);
    files[path] = `${renderDoc(doc, selected, options)}\n`;
    const summary = doc.summary ? `: ${oneLine(doc.summary)}` : '';
    index.push(`- [${doc.title}](${path}) (${count} ${count === 1 ? 'tip' : 'tips'})${summary}`);
  }

  const frontmatter = [
    '---',
    `name: ${sanitizeSkillName(skill.name)}`,
    `description: ${yamlString(skill.description.replace(/\s+/g, ' ').trim().slice(0, 1024))}`,
    'metadata:',
    `  source: ${yamlString(dataset.siteUrl)}`,
    `  angular-tips-version: ${yamlString(version.label)}`,
    `  generated: ${yamlString(generatedAt)}`,
    '---',
  ].join('\n');

  files['SKILL.md'] = [
    frontmatter,
    heading(1, `Angular v${version.label} tips`),
    `Best practices for Angular v${version.label}, exported from ${dataset.siteUrl}.`,
    heading(2, 'How to use'),
    `Before writing or reviewing Angular code, read the references matching the task. ${LEGEND}`,
    'Tips may come with a "Why?" explanation and examples, where ❌ is a bad example and ✅ is a good example.',
    heading(2, 'References'),
    index.join('\n'),
  ].join('\n\n') + '\n';

  files[`assets/${MANIFEST_FILE}`] =
    `${JSON.stringify(createManifest(version, docs, selected, options, generatedAt), null, 2)}\n`;
  return files;
}

/** Index following the llms.txt convention (https://llmstxt.org). */
export function buildLlmsIndex(dataset: TipsDataset, fullTextUrl: string): string {
  const {version, docs} = dataset;
  const lines = [
    '# Angular Tips',
    '',
    `> Best practices for building maintainable Angular ${version.label} applications.`,
    '',
    `The full content of all the tips is available in a single file: [llms-full.txt](${fullTextUrl}).`,
  ];
  const categories = [...new Set(docs.map((doc) => doc.category))];
  for (const category of categories) {
    lines.push('', `## ${category ?? 'Guides'}`, '');
    for (const doc of docs.filter((d) => d.category === category)) {
      const count = docTips(doc).length;
      const summary = doc.summary ? oneLine(doc.summary) : `${count} tips`;
      lines.push(`- [${doc.title}](${doc.url}): ${summary}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
