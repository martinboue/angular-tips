import {readdirSync, readFileSync} from 'node:fs';
import {join, posix} from 'node:path';
import {describe, expect, it} from 'vitest';
import {parseDocPath} from '../../src/export-tips/doc-id';
import {buildDataset, type VersionLike} from './dataset';

const siteDir = join(__dirname, '../..');

function listDocs(dir: string): string[] {
  return readdirSync(join(siteDir, dir), {withFileTypes: true}).flatMap((entry) => {
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      return listDocs(path);
    }
    return /\.mdx?$/.test(entry.name) ? [path] : [];
  });
}

function versionFromFolder(folder: string, versionName: string): VersionLike {
  return {
    versionName,
    label: versionName === 'current' ? '22' : versionName,
    path: versionName === 'current' ? '/' : `/${versionName}`,
    docs: listDocs(folder).map((file) => {
      const id = parseDocPath(file)!.docId;
      return {id, title: id, source: `@site/${file}`, permalink: `/${id}`};
    }),
  };
}

const versions = [
  versionFromFolder('docs', 'current'),
  ...readdirSync(join(siteDir, 'versioned_docs')).map((dir) =>
    versionFromFolder(`versioned_docs/${dir}`, dir.replace('version-', '')),
  ),
];

describe.each(versions)('real docs of version $versionName', (version) => {
  const options = {siteDir, siteUrl: 'https://ngtips.com'};

  it('finds every tip written as a Do, Consider or Avoid paragraph, with unique IDs', async () => {
    const dataset = await buildDataset(version, options);
    const ids = dataset.docs.flatMap((doc) => doc.sections.flatMap((s) => s.tips.map((t) => t.id)));
    expect(new Set(ids).size).toBe(ids.length);

    let expected = 0;
    for (const doc of version.docs) {
      const source = readFileSync(join(siteDir, doc.source.replace('@site/', '')), 'utf8');
      if (!/^exclude_from_export:\s*true\s*$/m.test(source.split('---')[1] ?? '')) {
        expected += source.split(/```[\s\S]*?```/).join('').match(/^\*\*(Do|Consider|Avoid)\*\*/gm)?.length ?? 0;
      }
    }
    expect(ids.length).toBe(expected);
    expect(ids.length).toBeGreaterThan(0);
  });

  it('only contains absolute links', async () => {
    const dataset = await buildDataset(version, options);
    const markdown = dataset.docs
      .flatMap((doc) => doc.sections.flatMap((s) => s.tips.flatMap((t) => t.blocks.map((b) => b.markdown))))
      .join('\n');
    expect(markdown).not.toMatch(/\]\((\.|[a-z-]+\.mdx?)/);
  });

  it('shows an export button on every page not excluded in its front matter, even without tips', async () => {
    const {docs, buttonDocs} = await buildDataset(version, options);
    const buttonIds = buttonDocs.map((doc) => doc.docId);
    expect(docs.every((doc) => buttonIds.includes(doc.docId))).toBe(true);
    expect(buttonIds).not.toContain('contributing');
    expect(buttonIds).not.toContain('getting-started/index');
  });
});

it('shows an export button on the category index pages, which have no tips', async () => {
  const {docs, buttonDocs} = await buildDataset(versions[0], {siteDir, siteUrl: 'https://ngtips.com'});
  expect(buttonDocs.map((doc) => doc.docId)).toContain('general/index');
  expect(docs.map((doc) => doc.docId)).not.toContain('general/index');
});
