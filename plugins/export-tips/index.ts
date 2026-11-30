import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';
import {buildLlmsIndex, renderBundle} from '../../src/export-tips/serialize';
import {DEFAULT_EXPORT_OPTIONS, type TipsDataset} from '../../src/export-tips/types';
import {buildDataset, type VersionLike} from './dataset';

export const PLUGIN_NAME = 'docusaurus-plugin-export-tips';

const DOCS_PLUGIN = 'docusaurus-plugin-content-docs';

export interface ExportTipsGlobalData {
  versions: Record<
    string,
    {
      exportPath: string;
      /** IDs of the exportable pages. */
      docs: string[];
      /** Categories having exportable pages. */
      categories: string[];
      /** Category of the exportable pages which are the index of a category. */
      categoryByIndexDoc: Record<string, string>;
    }
  >;
}

export default function exportTipsPlugin(context: LoadContext): Plugin {
  let datasets: TipsDataset[] = [];

  return {
    name: PLUGIN_NAME,

    async allContentLoaded({allContent, actions}) {
      const {createData, addRoute, setGlobalData} = actions;
      const docsContent = allContent[DOCS_PLUGIN]?.default as {loadedVersions: VersionLike[]} | undefined;
      const versions = docsContent?.loadedVersions ?? [];

      const built = await Promise.all(
        versions.map((version) =>
          buildDataset(version, {siteDir: context.siteDir, siteUrl: context.siteConfig.url}),
        ),
      );
      datasets = built.map(({buttonDocs, ...dataset}) => dataset);

      const globalData: ExportTipsGlobalData = {versions: {}};
      for (const [index, dataset] of datasets.entries()) {
        const {buttonDocs} = built[index];
        const {version} = dataset;
        const exportPath = `${version.path}/ai-export`;

        const datasetFile = await createData(`version-${version.name}.json`, JSON.stringify(dataset));
        addRoute({
          path: exportPath,
          component: '@site/src/components/ExportTips/ExportPage',
          modules: {dataset: datasetFile},
          exact: true,
        });

        const categories = [...new Set(dataset.docs.flatMap((doc) => (doc.category ? [doc.category] : [])))];
        globalData.versions[version.name] = {
          exportPath,
          docs: buttonDocs.map((doc) => doc.docId),
          categories,
          categoryByIndexDoc: Object.fromEntries(
            buttonDocs
              .filter(({docId, category}) => category && categories.includes(category) && /(^|\/)index$/.test(docId))
              .map(({docId, category}) => [docId, category!]),
          ),
        };
      }
      setGlobalData(globalData);
    },

    async postBuild({outDir}) {
      for (const dataset of datasets) {
        const dir = join(outDir, dataset.version.path);
        const fullTextUrl = `${dataset.siteUrl}${dataset.version.path}/llms-full.txt`;
        const allTips = new Set(dataset.docs.flatMap((doc) => doc.sections.flatMap((s) => s.tips.map((t) => t.id))));
        await mkdir(dir, {recursive: true});
        await writeFile(join(dir, 'llms.txt'), buildLlmsIndex(dataset, fullTextUrl));
        await writeFile(
          join(dir, 'llms-full.txt'),
          renderBundle(dataset, allTips, DEFAULT_EXPORT_OPTIONS),
        );
      }
    },
  };
}
