import {describe, expect, it} from 'vitest';
import {createLinkRewriter} from './links';
import {parseMdx} from './parse';
import remarkTipIds from './remark-tip-ids';
import {buildDataset} from './dataset';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import type {MdNode} from '../../src/export-tips/collect';

describe('createLinkRewriter', () => {
  const rewrite = createLinkRewriter({
    siteUrl: 'https://ngtips.com',
    pagePermalink: '/21/component/change-detection',
    sourceDir: 'versioned_docs/version-21/component',
    permalinkBySource: new Map([['versioned_docs/version-21/reactivity.mdx', '/21/reactivity']]),
  });

  it.each([
    ['https://angular.dev/api', 'https://angular.dev/api'],
    ['mailto:a@b.c', 'mailto:a@b.c'],
    ['#zoneless', 'https://ngtips.com/21/component/change-detection#zoneless'],
    ['../reactivity#signals', 'https://ngtips.com/21/reactivity#signals'],
    ['../reactivity.mdx#signals', 'https://ngtips.com/21/reactivity#signals'],
    ['/img/logo.svg', 'https://ngtips.com/img/logo.svg'],
    ['../unknown.mdx', '../unknown.mdx'],
  ])('rewrites %s', (href, expected) => {
    expect(rewrite(href)).toBe(expected);
  });
});

describe('remarkTipIds', () => {
  const siteDir = join(__dirname, '../..');
  const options = {siteDir};

  it('displays the same IDs as the export', async () => {
    const docId = 'component/change-detection';
    const path = join(siteDir, `docs/${docId}.mdx`);
    const source = readFileSync(path, 'utf8');
    const tree = await parseMdx(source);
    remarkTipIds(options)(tree, {path, value: source});

    const displayed = (tree.children ?? [])
      .flatMap((node) => node.children ?? [])
      .filter((child: MdNode) => child.name === 'TipId')
      .map((child) => (child as unknown as {attributes: Array<{value: string}>}).attributes[0].value);

    const dataset = await buildDataset(
      {versionName: 'current', label: '22', path: '/', docs: [{id: docId, title: docId, source: `@site/docs/${docId}.mdx`, permalink: `/${docId}`}]},
      {siteDir, siteUrl: 'https://ngtips.com'},
    );
    const exported = dataset.docs[0].sections.flatMap((s) => s.tips.map((t) => t.id));
    expect(displayed.length).toBeGreaterThan(0);
    expect(displayed).toEqual(exported);
  });

  it('ignores docs excluded in their front matter, and files outside of the docs', async () => {
    const excluded = '---\nexclude_from_export: true\n---\n## A\n\n**Do** it.';
    const regular = '## A\n\n**Do** it.';
    for (const [path, source] of [
      [join(siteDir, 'docs/contributing.mdx'), excluded],
      [join(siteDir, 'src/pages/other.mdx'), regular],
    ]) {
      const tree = await parseMdx(source);
      remarkTipIds(options)(tree, {path, value: source});
      expect(JSON.stringify(tree)).not.toContain('TipId');
    }
  });
});
