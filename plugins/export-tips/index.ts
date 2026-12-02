import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {LoadContext, Plugin} from '@docusaurus/types';
import {buildLlmsIndex, renderBundle} from '../../src/export-tips/serialize';
import {DEFAULT_EXPORT_OPTIONS, docTips, type TipsDataset} from '../../src/export-tips/types';
import {buildDataset, type VersionLike} from './dataset';
import {writeWellKnownSkill} from './well-known';

export const PLUGIN_NAME = 'docusaurus-plugin-export-tips';

const DOCS_PLUGIN = 'docusaurus-plugin-content-docs';

export interface ExportTipsGlobalData {
  versions: Record<string, {exportPath: string}>;
}

export default function exportTipsPlugin(context: LoadContext): Plugin {
  let datasets: TipsDataset[] = [];

  return {
    name: PLUGIN_NAME,

    async allContentLoaded({allContent, actions}) {
      const {createData, addRoute, setGlobalData} = actions;
      const docsContent = allContent[DOCS_PLUGIN]?.default as {loadedVersions: VersionLike[]} | undefined;
      const versions = docsContent?.loadedVersions ?? [];

      datasets = await Promise.all(
        versions.map((version) =>
          buildDataset(version, {siteDir: context.siteDir, siteUrl: context.siteConfig.url}),
        ),
      );

      const globalData: ExportTipsGlobalData = {versions: {}};
      for (const dataset of datasets) {
        const {version} = dataset;
        const exportPath = `${version.path}/ai-export`;

        const datasetFile = await createData(`version-${version.name}.json`, JSON.stringify(dataset));
        addRoute({
          path: exportPath,
          component: '@site/src/components/ExportTips/ExportPage',
          modules: {dataset: datasetFile},
          exact: true,
        });

        globalData.versions[version.name] = {exportPath};
      }
      setGlobalData(globalData);
    },

    async postBuild({outDir}) {
      for (const dataset of datasets) {
        const dir = join(outDir, dataset.version.path);
        const fullTextUrl = `${dataset.siteUrl}${dataset.version.path}/llms-full.txt`;
        const allTips = new Set(dataset.docs.flatMap((doc) => docTips(doc).map((t) => t.id)));
        await mkdir(dir, {recursive: true});
        await writeFile(join(dir, 'llms.txt'), buildLlmsIndex(dataset, fullTextUrl));
        await writeFile(
          join(dir, 'llms-full.txt'),
          renderBundle(dataset, allTips, DEFAULT_EXPORT_OPTIONS),
        );
        await writeWellKnownSkill(outDir, dataset);
      }
    },
  };
}
