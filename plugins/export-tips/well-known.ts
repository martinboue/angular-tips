import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {strToU8, zipSync} from 'fflate';
import {buildSkillFiles, DEFAULT_SKILL_OPTIONS} from '../../src/export-tips/serialize';
import {DEFAULT_EXPORT_OPTIONS, docTips, type TipsDataset} from '../../src/export-tips/types';

/** Agent Skills discovery: https://github.com/cloudflare/agent-skills-discovery-rfc */
const DISCOVERY_SCHEMA = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json';
const WELL_KNOWN_DIR = '.well-known/agent-skills';

export interface WellKnownSkill {
  /** `index.json`, listing the skill. */
  index: string;
  zipName: string;
  /** Archive of the skill, with `SKILL.md` at its root. */
  zip: Uint8Array;
}

/** Index and archive of the skill containing all the tips of a version, as expected by `npx skills add <url>`. */
export function buildWellKnownSkill(dataset: TipsDataset): WellKnownSkill {
  const allTips = new Set(dataset.docs.flatMap((doc) => docTips(doc).map((tip) => tip.id)));
  const files = buildSkillFiles(dataset, allTips, DEFAULT_EXPORT_OPTIONS, DEFAULT_SKILL_OPTIONS);

  // The archive is the skill folder itself: files are at its root, not in a wrapper folder
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)])));
  const zipName = `${DEFAULT_SKILL_OPTIONS.name}-${dataset.version.label}.zip`;

  const index = {
    $schema: DISCOVERY_SCHEMA,
    skills: [
      {
        name: DEFAULT_SKILL_OPTIONS.name,
        type: 'archive',
        description: DEFAULT_SKILL_OPTIONS.description,
        // Relative to the index
        url: zipName,
        digest: `sha256:${createHash('sha256').update(zip).digest('hex')}`,
      },
    ],
  };
  return {index: `${JSON.stringify(index, null, 2)}\n`, zipName, zip};
}

/**
 * Folders, relative to the output folder, in which the skill of a version is published.
 * A version is always available with its number (`/21`, `/22`), and the current version also at the root,
 * so `npx skills add https://ngtips.com` installs the current version.
 */
export function wellKnownFolders(dataset: TipsDataset): string[] {
  const {version} = dataset;
  const isCurrent = version.name === 'current';
  return isCurrent ? ['', `/${version.label}`] : [version.path];
}

export async function writeWellKnownSkill(outDir: string, dataset: TipsDataset): Promise<void> {
  const skill = buildWellKnownSkill(dataset);
  for (const folder of wellKnownFolders(dataset)) {
    const dir = join(outDir, folder, WELL_KNOWN_DIR);
    await mkdir(dir, {recursive: true});
    await writeFile(join(dir, 'index.json'), skill.index);
    await writeFile(join(dir, skill.zipName), skill.zip);
  }
}
