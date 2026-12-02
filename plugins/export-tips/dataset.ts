import {readFile} from 'node:fs/promises';
import {join, posix} from 'node:path';
import {collectTips, isExcludedFromExport} from '../../src/export-tips/collect';
import {parseDocSource} from '../../src/export-tips/doc-id';
import {docTips, type DocTips, type TipsDataset} from '../../src/export-tips/types';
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
  docs: Array<{id: string; title: string; source: string; permalink: string; lastUpdatedAt?: number | null}>;
  sidebars?: Record<string, SidebarItemLike[]>;
}

export interface DatasetOptions {
  siteDir: string;
  siteUrl: string;
}

/** Docs in sidebar order, with the label of their top level category. */
function sidebarOrder(version: VersionLike): Array<{id: string; category: string | null; categoryIndex: boolean}> {
  const ordered: Array<{id: string; category: string | null; categoryIndex: boolean}> = [];
  const walk = (items: SidebarItemLike[], category: string | null) => {
    for (const item of items) {
      if ((item.type === 'doc' || item.type === 'ref') && item.id) {
        ordered.push({id: item.id, category, categoryIndex: false});
      } else if (item.type === 'category') {
        const label = category ?? item.label ?? null;
        if (item.link?.type === 'doc' && item.link.id) {
          // The page of a top level category is its index page
          ordered.push({id: item.link.id, category: label, categoryIndex: category === null});
        }
        walk(item.items ?? [], label);
      }
    }
  };
  Object.values(version.sidebars ?? {}).forEach((items) => walk(items, null));
  version.docs
    .filter((doc) => !ordered.some((entry) => entry.id === doc.id))
    .forEach((doc) => ordered.push({id: doc.id, category: null, categoryIndex: false}));
  return ordered;
}

export async function buildDataset(version: VersionLike, options: DatasetOptions): Promise<TipsDataset> {
  const label = version.label.replace(/^Version\s+/i, '');
  // The current version is served at the root of the site, but exports always use the version number in URLs:
  // `/22/routing` stays valid when 22 is not the current version anymore (`/22` redirects to the root until then).
  const publicPermalink = (permalink: string) =>
    version.versionName === 'current' ? `/${label}${permalink === '/' ? '' : permalink}` : permalink;
  const permalinkBySource = new Map(
    version.docs.map((doc) => [doc.source.replace(/^@site\//, ''), publicPermalink(doc.permalink)]),
  );
  const docsById = new Map(version.docs.map((doc) => [doc.id, doc]));
  const docs: DocTips[] = [];

  for (const {id, category, categoryIndex} of sidebarOrder(version)) {
    const doc = docsById.get(id);
    const parsed = doc && parseDocSource(doc.source);
    if (!doc || !parsed) {
      continue;
    }
    const sourcePath = doc.source.replace(/^@site\//, '');
    const source = await readFile(join(options.siteDir, sourcePath), 'utf8');
    const rewriteUrl = createLinkRewriter({
      siteUrl: options.siteUrl,
      pagePermalink: publicPermalink(doc.permalink),
      sourceDir: posix.dirname(sourcePath),
      permalinkBySource,
    });
    const tree = await parseMdx(source);
    if (isExcludedFromExport(tree)) {
      continue;
    }
    const collected = collectTips(tree, {docId: parsed.docId, source, rewriteUrl});
    if (docTips(collected).length === 0) {
      continue;
    }
    docs.push({
      docId: parsed.docId,
      title: doc.title,
      url: `${options.siteUrl.replace(/\/$/, '')}${publicPermalink(doc.permalink)}`,
      category,
      categoryIndex,
      summary: collected.summary,
      intro: collected.intro,
      tips: collected.tips,
      sections: collected.sections,
      ...(doc.lastUpdatedAt ? {lastUpdatedAt: doc.lastUpdatedAt} : {}),
    });
  }

  return {
    version: {
      name: version.versionName,
      label,
      path: version.path.replace(/\/$/, ''),
    },
    siteUrl: options.siteUrl.replace(/\/$/, ''),
    docs,
  };
}
