import {describe, expect, it} from 'vitest';
import {strToU8} from 'fflate';
import {diffManifest, ImportError, readManifests} from './import';
import {buildSkillFiles, createManifest, DEFAULT_SKILL_OPTIONS, renderBundle, renderDoc} from './serialize';
import {DEFAULT_EXPORT_OPTIONS, type DocTips, type Manifest, type Tip, type VersionInfo} from './types';

const version: VersionInfo = {name: 'current', label: '22', path: ''};

function tip(id: string, hash = 'h-' + id, level: Tip['level'] = 'do'): Tip {
  return {id, level, title: id, hash, blocks: [{kind: 'rule', markdown: `**Do** ${id}`}]};
}

function doc(docId: string, sections: Record<string, Tip[]>): DocTips {
  return {
    docId,
    title: docId,
    url: `https://ngtips.com/${docId}`,
    category: null,
    summary: '',
    intro: '',
    tips: [],
    sections: Object.entries(sections).map(([slug, tips]) => ({slug, title: slug, level: 2, intro: '', tips})),
  };
}

const manifestOf = (tips: Array<[string, string]>): Manifest => ({
  format: 1,
  angularVersion: '21',
  generatedAt: '2026-01-01T00:00:00.000Z',
  options: DEFAULT_EXPORT_OPTIONS,
  tips: tips.map(([id, hash]) => ({id, hash})),
});

describe('diffManifest', () => {
  const docs = [
    doc('a', {
      s1: [tip('a/s1/do-same', 'same'), tip('a/s1/do-changed', 'new-hash'), tip('a/s1/do-brand-new')],
      s2: [tip('a/s2/do-moved-here', 'moved-hash')],
    }),
  ];

  it('only keeps tips with the same ID and content, the others are not found', () => {
    const diff = diffManifest(
      manifestOf([
        ['a/s1/do-same', 'same'],
        ['a/s1/do-changed', 'old-hash'],
        ['a/old/do-moved-here', 'moved-hash'],
        ['a/s1/do-deleted', 'gone'],
      ]),
      docs,
    );
    expect(diff.unchanged.map((t) => t.id)).toEqual(['a/s1/do-same']);
    expect(diff.notFound.map((t) => t.id)).toEqual(['a/s1/do-changed', 'a/old/do-moved-here', 'a/s1/do-deleted']);
  });
});

describe('renderDoc', () => {
  const block = (kind: 'rule' | 'example' | 'why' | 'text', markdown: string) => ({kind, markdown});
  const page: DocTips = {
    docId: 'p',
    title: 'Page',
    url: 'https://ngtips.com/p',
    category: null,
    summary: '',
    intro: 'Page intro.',
    tips: [{id: 'p/early', level: 'do', title: 'early', hash: 'h', blocks: [block('rule', '**Do** early.')]}],
    sections: [
      {slug: 'parent', title: 'Parent', level: 2, intro: 'Parent intro.', tips: []},
      {
        slug: 'child',
        title: 'Child',
        level: 3,
        intro: '',
        tips: [
          {
            id: 'p/child/x',
            level: 'do',
            title: 'x',
            hash: 'h',
            blocks: [
              block('rule', '**Do** x.'),
              block('example', '- ❌ bad\n- ✅ good'),
              block('example', '```ts\nconst a = 1;\n```'),
              block('why', '> **Why?** Because.'),
            ],
          },
        ],
      },
      {slug: 'other', title: 'Other', level: 2, intro: 'Other intro.', tips: []},
    ],
  };
  const all = new Set(['p/early', 'p/child/x']);

  it('writes the page intro, then the tips before any heading, then the sections', () => {
    const markdown = renderDoc(page, all, DEFAULT_EXPORT_OPTIONS);
    expect(markdown.indexOf('Page intro.')).toBeLessThan(markdown.indexOf('**Do** early.'));
    expect(markdown.indexOf('**Do** early.')).toBeLessThan(markdown.indexOf('## Parent'));
  });

  it('writes the heading and the intro of a section having selected sub-sections, but not of other sections', () => {
    const markdown = renderDoc(page, all, DEFAULT_EXPORT_OPTIONS);
    expect(markdown).toContain('## Parent\n\nParent intro.\n\n### Child');
    expect(markdown).not.toContain('Other');
  });

  it('removes code blocks and ❌/✅ lists when examples are not included, and the why when it is not included', () => {
    const markdown = renderDoc(page, all, {...DEFAULT_EXPORT_OPTIONS, includeExamples: false, includeWhy: false});
    expect(markdown).toContain('**Do** x.');
    expect(markdown).not.toMatch(/❌|✅|const a|Because/);
  });

  it('writes nothing for a page without selected tip, even if it has an intro', () => {
    expect(renderDoc(page, new Set(), DEFAULT_EXPORT_OPTIONS)).toBe('');
  });
});

describe('export files', () => {
  const docs = [doc('a', {s1: [tip('a/s1/do-one'), tip('a/s1/avoid--two', 'h', 'avoid')]})];
  const selected = new Set(['a/s1/do-one', 'a/s1/avoid--two']);
  const dataset = {version, docs};

  it('writes a single page as a markdown file without any manifest', () => {
    const markdown = renderBundle(dataset, selected, DEFAULT_EXPORT_OPTIONS);
    expect(markdown).toContain('# a (Angular 22)');
    expect(markdown).not.toContain('manifest');
  });

  it('names the reference files after the page, with a single dash between parent and child', () => {
    const nested = [doc('general/typing', {s1: [tip('general/typing/s1/do-one')]})];
    const files = buildSkillFiles({version, siteUrl: 'https://ngtips.com', docs: nested}, new Set(['general/typing/s1/do-one']), DEFAULT_EXPORT_OPTIONS, DEFAULT_SKILL_OPTIONS);
    expect(Object.keys(files)).toContain('references/general-typing.md');
    expect(files['SKILL.md']).toContain('(references/general-typing.md)');
  });

  it('only exports selected tips', () => {
    const only = new Set(['a/s1/do-one']);
    expect(createManifest(version, docs, only, DEFAULT_EXPORT_OPTIONS).tips.map((t) => t.id)).toEqual(['a/s1/do-one']);
    expect(renderBundle(dataset, only, DEFAULT_EXPORT_OPTIONS)).not.toContain('avoid');
  });

  it('reads manifests from json files, and merges them', () => {
    const read = (name: string, tips: Array<[string, string]>) => ({name, data: strToU8(JSON.stringify(manifestOf(tips)))});
    const manifest = readManifests([
      read('a.json', [['a/s1/do-one', 'h']]),
      read('b.json', [['a/s1/do-one', 'h'], ['b/s/do-two', 'h2']]),
    ]);
    expect(manifest.tips.map((t) => t.id)).toEqual(['a/s1/do-one', 'b/s/do-two']);
  });

  it('rejects files which are not json, are not exports, or have an unknown format', () => {
    expect(() => readManifests([{name: 'x.md', data: strToU8('# hello')}])).toThrow(/cannot be imported/);
    expect(() => readManifests([{name: 'x.json', data: strToU8('{}')}])).toThrow(ImportError);
    expect(() => readManifests([{name: 'x.zip', data: strToU8('PK')}])).toThrow(/cannot be imported/);
    const future = JSON.stringify({...manifestOf([]), format: 2});
    expect(() => readManifests([{name: 'x.json', data: strToU8(future)}])).toThrow(/format 2/);
  });
});
