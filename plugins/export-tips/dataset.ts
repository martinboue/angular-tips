import {readFile} from 'node:fs/promises';
import {join, posix} from 'node:path';
import {collectTips, isExcludedFromExport} from '../../src/export-tips/collect';
import {parseDocSource} from '../../src/export-tips/doc-id';
import type {DocTips, TipsDataset} from '../../src/export-tips/types';
import {createLinkRewriter} from './links';
import {parseMdx} from './parse';

interface SidebarItemLike {
  type: string;
  id?: string;
  label?: string;
  items?: SidebarItemLike[];
  link?: {type: string; id?: string};
}

/** The subset of the Docusaurus docs plugin version that is needed here. */
export interface VersionLike {
  versionName: string;
  label: string;
  path: string;
  docs: Array<{id: string; title: string; source: string; permalink: string}>;
  sidebars?: Record<string, SidebarItemLike[]>;
}

export interface DatasetOptions {
  siteDir: string;
  siteUrl: string;
}

/** A page which can be exported, i.e. not excluded in its front matter, even if it has no tip. */
export interface ButtonDoc {
  docId: string;
  category: string | null;
}

export interface BuiltDataset extends TipsDataset {
  /** Pages showing an export button. Only the pages having tips are in `docs`. */
  buttonDocs: ButtonDoc[];
}

/** Docs in sidebar order, with the label of their top level category. */
function sidebarOrder(version: VersionLike): Array<{id: string; category: string | null}> {
  const ordered: Array<{id: string; category: string | null}> = [];
  const walk = (items: SidebarItemLike[], category: string | null) => {
    for (const item of items) {
      if ((item.type === 'doc' || item.type === 'ref') && item.id) {
        ordered.push({id: item.id, category});
      } else if (item.type === 'category') {
        const label = category ?? item.label ?? null;
        if (item.link?.type === 'doc' && item.link.id) {
          ordered.push({id: item.link.id, category: label});
        }
        walk(item.items ?? [], label);
      }
    }
  };
  Object.values(version.sidebars ?? {}).forEach((items) => walk(items, null));
  version.docs
    .filter((doc) => !ordered.some((entry) => entry.id === doc.id))
    .forEach((doc) => ordered.push({id: doc.id, category: null}));
  return ordered;
}

export async function buildDataset(version: VersionLike, options: DatasetOptions): Promise<BuiltDataset> {
  const permalinkBySource = new Map(version.docs.map((doc) => [doc.source.replace(/^@site\//, ''), doc.permalink]));
  const docsById = new Map(version.docs.map((doc) => [doc.id, doc]));
  const docs: DocTips[] = [];
  const buttonDocs: ButtonDoc[] = [];

  for (const {id, category} of sidebarOrder(version)) {
    const doc = docsById.get(id);
    const parsed = doc && parseDocSource(doc.source);
    if (!doc || !parsed) {
      continue;
    }
    const sourcePath = doc.source.replace(/^@site\//, '');
    const source = await readFile(join(options.siteDir, sourcePath), 'utf8');
    const rewriteUrl = createLinkRewriter({
      siteUrl: options.siteUrl,
      pagePermalink: doc.permalink,
      sourceDir: posix.dirname(sourcePath),
      permalinkBySource,
    });
    const tree = await parseMdx(source);
    if (isExcludedFromExport(tree)) {
      continue;
    }
    buttonDocs.push({docId: parsed.docId, category});
    const collected = collectTips(tree, {docId: parsed.docId, source, rewriteUrl});
    if (collected.sections.length === 0) {
      continue;
    }
    docs.push({
      docId: parsed.docId,
      title: doc.title,
      url: `${options.siteUrl.replace(/\/$/, '')}${doc.permalink}`,
      category,
      summary: collected.summary,
      sections: collected.sections,
    });
  }

  return {
    version: {
      name: version.versionName,
      label: version.label.replace(/^Version\s+/i, ''),
      path: version.path.replace(/\/$/, ''),
    },
    siteUrl: options.siteUrl.replace(/\/$/, ''),
    docs,
    buttonDocs,
  };
}
