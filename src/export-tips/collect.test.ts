import {describe, expect, it} from 'vitest';
import {parseMdx} from '../../plugins/export-tips/parse';
import {collectTips, isExcludedFromExport} from './collect';
import {slugifyRule} from './text';

async function collect(source: string, docId = 'page/sample', rewriteUrl?: (url: string) => string) {
  return collectTips(await parseMdx(source), {docId, source, rewriteUrl});
}

describe('collectTips', () => {
  it('builds readable IDs from the page, the section and the rule', async () => {
    const {sections, title} = await collect(
      ['# Sample', '', '## General guidelines', '', '**Do** type everything.', '', '### Null safety', '', '**Avoid** using `any`.'].join('\n'),
    );
    expect(title).toBe('Sample');
    expect(sections.map((s) => s.tips.map((t) => t.id))).toEqual([
      ['page/sample/general-guidelines/do-type-everything'],
      ['page/sample/null-safety/avoid-using-any'],
    ]);
    expect(sections[1].level).toBe(3);
  });

  it('adds a suffix to duplicated IDs', async () => {
    const {rules} = await collect('## A\n\n**Do** it.\n\n**Do** it.\n\n**Do** it.');
    expect(rules.map((r) => r.tip.id)).toEqual(['page/sample/a/do-it', 'page/sample/a/do-it-2', 'page/sample/a/do-it-3']);
  });

  it('only detects rules written as paragraphs, not inside code or quotes', async () => {
    const {rules} = await collect(
      ['## A', '', '```md', '**Do** in code', '```', '', '> **Do** in a quote', '', '**Do** real one', '', 'Not **Do** at start'].join('\n'),
    );
    expect(rules.map((r) => r.tip.title)).toEqual(['Do real one']);
  });

  it('classifies blocks and converts admonitions to blockquotes', async () => {
    const source = [
      '## A',
      '',
      '**Consider** this.',
      '',
      '```ts title="✅ good"',
      'const a = 1;',
      '```',
      '',
      ':::info[Why?]',
      'Because.',
      ':::',
      '',
      ':::tip',
      'Hint.',
      ':::',
      '',
      '<Unknown />',
    ].join('\n');
    const {sections} = await collect(source);
    const blocks = sections[0].tips[0].blocks;
    expect(blocks.map((b) => b.kind)).toEqual(['rule', 'example', 'why', 'text']);
    expect(blocks[2].markdown).toBe('> **Why?** Because.');
    expect(blocks[3].markdown).toBe('> **Tip** Hint.');
  });

  it('keeps the text located before the first tip of a section as intro', async () => {
    const {sections} = await collect('## A\n\nSome context.\n\n**Do** it.');
    expect(sections[0].intro).toBe('Some context.');
  });

  it('gives tips located before any heading an ID without section, and ignores sections without tip', async () => {
    const {tips, sections, rules} = await collect('# T\n\n**Do** early.\n\n## Empty\n\nNothing.');
    expect(tips.map((t) => t.id)).toEqual(['page/sample/do-early']);
    expect(rules).toHaveLength(1);
    expect(sections).toEqual([]);
  });

  it('keeps everything located between the title and the first heading as the page intro', async () => {
    const {intro, summary} = await collect(
      '# T\n\nFirst paragraph.\n\n```ts\nconst a = 1;\n```\n\n:::tip\nHint.\n:::\n\n## A\n\n**Do** it.',
    );
    expect(intro).toBe('First paragraph.\n\n```ts\nconst a = 1;\n```\n\n> **Tip** Hint.');
    expect(summary).toBe('First paragraph.');
  });

  it('puts the content following a tip located before any heading in that tip, not in the page intro', async () => {
    const {intro, tips} = await collect('# T\n\nIntro.\n\n**Do** early.\n\nAfter the tip.\n\n## A\n\n**Do** it.');
    expect(intro).toBe('Intro.');
    expect(tips[0].blocks.map((b) => b.markdown)).toEqual(['**Do** early.', 'After the tip.']);
  });

  it('keeps the content of JSX blocks in a quote, and the label of summaries', async () => {
    const source = [
      '## A',
      '',
      '**Do** it.',
      '',
      '<details>',
      '  <summary>What is it?</summary>',
      '',
      '  It is a thing.',
      '',
      '  - one',
      '  - two',
      '</details>',
      '',
      '<br/>',
    ].join('\n');
    const {sections} = await collect(source);
    const blocks = sections[0].tips[0].blocks;
    expect(blocks.map((b) => b.kind)).toEqual(['rule', 'text']);
    expect(blocks[1].markdown).toBe('> **What is it?**\n>\n> It is a thing.\n>\n> - one\n> - two');
  });

  it('ignores imports, expressions and mdx-code-block, which are not content', async () => {
    const source = [
      'import Foo from "./foo";',
      '',
      '## A',
      '',
      '**Do** it.',
      '',
      '{/* a comment */}',
      '',
      '```mdx-code-block',
      "import DocCardList from '@theme/DocCardList';",
      '',
      '<DocCardList />',
      '```',
    ].join('\n');
    const {sections, intro} = await collect(source);
    expect(sections[0].tips[0].blocks).toHaveLength(1);
    expect(intro).toBe('');
  });

  it('classifies lists of ❌/✅ items as examples, at any depth, and other lists as text', async () => {
    const source = [
      '## A',
      '',
      '**Do** this.',
      '- ❌ bad',
      '- ✅ good',
      '',
      '**Do** that.',
      '- With primitives:',
      '  - ❌ bad',
      '  - ✅ good',
      '',
      '**Do** other.',
      '- first point',
      '- second point',
    ].join('\n');
    const {sections} = await collect(source);
    expect(sections[0].tips.map((t) => t.blocks.map((b) => b.kind))).toEqual([
      ['rule', 'example'],
      ['rule', 'example'],
      ['rule', 'text'],
    ]);
  });

  it('keeps a section without tip when one of its sub-sections has tips, to keep the heading tree', async () => {
    const {sections} = await collect(
      '## Parent\n\n### Child\n\n**Do** it.\n\n#### Grandchild\n\n**Do** that.\n\n## Empty\n\n### Also empty\n\nNothing.',
    );
    expect(sections.map((s) => [s.slug, s.level])).toEqual([
      ['parent', 2],
      ['child', 3],
      ['grandchild', 4],
    ]);
  });

  it('rewrites links and images without touching the rest of the markdown', async () => {
    const {sections} = await collect('## A\n\n**Do** read [this](../x#y) and `[not](a)`.', 'page/sample', (url) => `https://site/${url}`);
    expect(sections[0].tips[0].blocks[0].markdown).toBe('**Do** read [this](https://site/../x#y) and `[not](a)`.');
  });

  it('computes a hash which changes with the content, but not with whitespace', async () => {
    const hash = async (source: string) => (await collect(source)).sections[0].tips[0].hash;
    expect(await hash('## A\n\n**Do** it.\n\n```ts\nx\n```')).toBe(await hash('## A\n\n**Do**   it.\n\n\n```ts\nx\n```'));
    expect(await hash('## A\n\n**Do** it.')).not.toBe(await hash('## A\n\n**Do** it now.'));
  });
});

describe('isExcludedFromExport', () => {
  it.each([
    ['---\nexclude_from_export: true\n---\n# T', true],
    ['---\nsidebar_position: 1\nexclude_from_export: true\n---\n# T', true],
    ['---\nexclude_from_export: false\n---\n# T', false],
    ['---\nsidebar_position: 1\n---\n# T', false],
    ['# T\n\nexclude_from_export: true', false],
  ])('%j → %s', async (source, expected) => {
    expect(isExcludedFromExport(await parseMdx(source))).toBe(expected);
  });
});

describe('slugifyRule', () => {
  it('keeps the whole rule', () => {
    expect(slugifyRule('Consider using ChangeDetectionStrategy.OnPush for every components.')).toBe(
      'consider-using-changedetectionstrategy-onpush-for-every-components',
    );
  });
});
