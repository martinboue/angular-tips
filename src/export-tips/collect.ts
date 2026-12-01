import {Slugger, hashSource, slugifyRule} from './text';
import type {BlockKind, Tip, TipBlock, TipLevel, TipSection} from './types';

/** Minimal shape of an mdast node, so that this module does not depend on remark. */
export interface MdNode {
  type: string;
  name?: string;
  depth?: number;
  lang?: string | null;
  value?: string;
  url?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
  position?: {start: {offset?: number; column?: number}; end: {offset?: number}};
}

export interface CollectOptions {
  /** Document ID, i.e. path of the file relative to the docs folder, without extension. */
  docId: string;
  /** Raw source of the document. */
  source: string;
  /** Rewrites the URL of links and images, e.g. to make them absolute. */
  rewriteUrl?: (url: string) => string;
}

export interface CollectedRule {
  tip: Tip;
  /** Paragraph of the rule. */
  node: MdNode;
}

export interface CollectedDoc {
  title: string;
  summary: string;
  /** Everything located between the title and the first heading, or the first tip. */
  intro: string;
  /** Tips located before any heading. */
  tips: Tip[];
  /** Sections containing at least one tip, or having a sub-section which does (to keep the table of contents tree). */
  sections: TipSection[];
  rules: CollectedRule[];
}

const RULE_LABELS: Record<string, TipLevel> = {
  Do: 'do',
  Consider: 'consider',
  Avoid: 'avoid',
};

const IGNORED_NODES = new Set(['yaml', 'mdxjsEsm', 'mdxFlowExpression']);

/** Language of the code blocks used by Docusaurus to render components, which are not content. */
const MDX_CODE_BLOCK = 'mdx-code-block';

const EXAMPLE_MARKER = /^\s*[❌✅]/u;
const LINK_NODES = new Set(['link', 'image', 'definition']);

interface Edit {
  from: number;
  to: number;
  text: string;
}

/** Front matter key to set to `true` in a page which must not be exported. */
export const EXCLUDE_FRONT_MATTER_KEY = 'exclude_from_export';

const EXCLUDE_PATTERN = new RegExp(`^${EXCLUDE_FRONT_MATTER_KEY}:\\s*true\\s*$`, 'm');

/** Whether the front matter of the page opts it out of the export. */
export function isExcludedFromExport(root: MdNode): boolean {
  const frontMatter = root.children?.find((node) => node.type === 'yaml');
  return !!frontMatter?.value && EXCLUDE_PATTERN.test(frontMatter.value);
}

export function toText(node: MdNode): string {
  if (node.type === 'break') {
    return ' ';
  }
  if (typeof node.value === 'string') {
    return node.value;
  }
  return (node.children ?? []).map(toText).join('');
}

function getRuleLevel(node: MdNode): TipLevel | null {
  if (node.type !== 'paragraph') {
    return null;
  }
  const first = node.children?.[0];
  if (first?.type !== 'strong') {
    return null;
  }
  return RULE_LABELS[toText(first).trim()] ?? null;
}

function collectLinkEdits(node: MdNode, source: string, rewrite: (url: string) => string, edits: Edit[]): void {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (LINK_NODES.has(node.type) && node.url && start !== undefined && end !== undefined) {
    const raw = source.slice(start, end);
    const needle = node.type === 'definition' ? node.url : `](${node.url}`;
    const index = raw.lastIndexOf(needle);
    const rewritten = rewrite(node.url);
    if (index >= 0 && rewritten !== node.url) {
      const from = start + index + (node.type === 'definition' ? 0 : 2);
      edits.push({from, to: from + node.url.length, text: rewritten});
    }
  }
  node.children?.forEach((child) => collectLinkEdits(child, source, rewrite, edits));
}

function applyEdits(source: string, from: number, to: number, edits: Edit[]): string {
  let output = '';
  let cursor = from;
  for (const edit of edits.filter((e) => e.from >= from && e.to <= to).sort((a, b) => a.from - b.from)) {
    output += source.slice(cursor, edit.from) + edit.text;
    cursor = edit.to;
  }
  return output + source.slice(cursor, to);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Whether a list contains ❌/✅ items, at any depth: such a list shows examples. */
function isExampleList(list: MdNode): boolean {
  return (list.children ?? []).some(
    (item) =>
      (item.children?.[0] && EXAMPLE_MARKER.test(toText(item.children[0]))) ||
      (item.children ?? []).some((child) => child.type === 'list' && isExampleList(child)),
  );
}

const quote = (text: string): string =>
  text
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');

/** Filter keeping the sections which have tips, or sub-sections (deeper headings that follow) having tips. */
function hasTipsInTree(sections: TipSection[]) {
  return (section: TipSection, index: number): boolean => {
    if (section.tips.length > 0) {
      return true;
    }
    for (let i = index + 1; i < sections.length && sections[i].level > section.level; i++) {
      if (sections[i].tips.length > 0) {
        return true;
      }
    }
    return false;
  };
}

export function collectTips(root: MdNode, {docId, source, rewriteUrl}: CollectOptions): CollectedDoc {
  const edits: Edit[] = [];
  if (rewriteUrl) {
    collectLinkEdits(root, source, rewriteUrl, edits);
  }

  const markdownOf = (nodes: MdNode[]): string => {
    const from = nodes[0].position!.start.offset!;
    const to = nodes[nodes.length - 1].position!.end.offset!;
    const markdown = applyEdits(source, from, to, edits);
    // Content indented in a JSX element keeps its indentation on the following lines: remove it
    const indent = (nodes[0].position!.start.column ?? 1) - 1;
    if (indent === 0) {
      return markdown;
    }
    const strip = new RegExp(`^ {1,${indent}}`);
    return markdown
      .split('\n')
      .map((line, index) => (index === 0 ? line : line.replace(strip, '')))
      .join('\n');
  };

  const admonitionBlock = (node: MdNode): TipBlock | null => {
    const children = node.children ?? [];
    const hasLabel = children[0]?.data?.directiveLabel === true;
    const label = hasLabel ? toText(children[0]).trim() : capitalize(node.name ?? 'note');
    const body = hasLabel ? children.slice(1) : children;
    if (body.length === 0) {
      return null;
    }
    const lines = markdownOf(body).split('\n');
    const quoted = (line: string) => (line ? `> ${line}` : '>');
    const markdown =
      body[0].type === 'paragraph'
        ? [`> **${label}** ${lines[0]}`, ...lines.slice(1).map(quoted)].join('\n')
        : [`> **${label}**`, '>', ...lines.map(quoted)].join('\n');
    const kind: BlockKind = node.name === 'info' && /^why/i.test(label) ? 'why' : 'text';
    return {kind, markdown};
  };

  /** Content of a JSX element, as markdown. Its tags are not kept: only what it contains. */
  const jsxContent = (node: MdNode): string =>
    (node.children ?? [])
      .map((child) => {
        if (child.type === 'mdxJsxFlowElement') {
          return jsxContent(child);
        }
        if (IGNORED_NODES.has(child.type) || !child.position) {
          return '';
        }
        // `<summary>Title</summary>` on one line is parsed as a paragraph containing an inline element
        const inline = child.type === 'paragraph' && child.children?.length === 1 ? child.children[0] : null;
        if (inline?.type === 'mdxJsxTextElement' && inline.name === 'summary') {
          return `**${toText(inline).trim()}**`;
        }
        return toBlock(child)?.markdown ?? '';
      })
      .filter(Boolean)
      .join('\n\n');

  const toBlock = (node: MdNode): TipBlock | null => {
    if (IGNORED_NODES.has(node.type) || !node.position) {
      return null;
    }
    if (node.type === 'containerDirective') {
      return admonitionBlock(node);
    }
    if (node.type === 'mdxJsxFlowElement') {
      const content = jsxContent(node);
      return content ? {kind: 'text', markdown: quote(content)} : null;
    }
    if (node.type === 'code') {
      return node.lang === MDX_CODE_BLOCK ? null : {kind: 'example', markdown: markdownOf([node])};
    }
    return {kind: node.type === 'list' && isExampleList(node) ? 'example' : 'text', markdown: markdownOf([node])};
  };

  const slugger = new Slugger();
  const usedIds = new Set<string>();
  const sections: TipSection[] = [];
  const pageTips: Tip[] = [];
  const rules: CollectedRule[] = [];
  const introBlocks: string[] = [];
  let title = '';
  let summary = '';
  let section: TipSection | null = null;
  let current: {tip: Tip; raw: string[]} | null = null;

  const closeTip = () => {
    if (current) {
      current.tip.hash = hashSource(current.raw.join('\n'));
      current = null;
    }
  };

  const uniqueId = (base: string): string => {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) {
      id = `${base}-${n}`;
    }
    usedIds.add(id);
    return id;
  };

  for (const node of root.children ?? []) {
    if (node.type === 'heading') {
      closeTip();
      const text = toText(node).trim();
      const slug = slugger.slug(text);
      if (node.depth === 1) {
        title = text;
        section = null;
      } else {
        section = {slug, title: text, level: node.depth ?? 2, intro: '', tips: []};
        sections.push(section);
      }
      continue;
    }

    const level = getRuleLevel(node);
    if (level) {
      closeTip();
      const ruleText = toText(node).replace(/\s+/g, ' ').trim();
      const ruleSlug = slugifyRule(ruleText);
      const tip: Tip = {
        // Tips located before any heading have no section in their ID
        id: uniqueId(section ? `${docId}/${section.slug}/${ruleSlug}` : `${docId}/${ruleSlug}`),
        level,
        title: ruleText,
        hash: '',
        blocks: [{kind: 'rule', markdown: markdownOf([node])}],
      };
      (section ? section.tips : pageTips).push(tip);
      rules.push({tip, node});
      current = {tip, raw: [source.slice(node.position!.start.offset, node.position!.end.offset)]};
      continue;
    }

    const block = toBlock(node);
    if (!block) {
      continue;
    }
    if (current) {
      current.tip.blocks.push(block);
      current.raw.push(source.slice(node.position!.start.offset, node.position!.end.offset));
    } else if (section) {
      if (block.kind === 'text') {
        section.intro = section.intro ? `${section.intro}\n\n${block.markdown}` : block.markdown;
      }
    } else {
      introBlocks.push(block.markdown);
      if (!summary && node.type === 'paragraph') {
        summary = block.markdown;
      }
    }
  }
  closeTip();

  return {
    title,
    summary,
    intro: introBlocks.join('\n\n'),
    tips: pageTips,
    sections: sections.filter(hasTipsInTree(sections)),
    rules,
  };
}
