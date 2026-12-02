import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {strToU8, zipSync} from 'fflate';
import {buildSkillFiles, DEFAULT_SKILL_OPTIONS, referencePath} from '../../src/export-tips/serialize';
import {DEFAULT_EXPORT_OPTIONS, docTips, type TipsDataset} from '../../src/export-tips/types';

/** Agent Skills discovery: https://github.com/cloudflare/agent-skills-discovery-rfc */
const DISCOVERY_SCHEMA = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json';
const WELL_KNOWN_DIR = '.well-known/agent-skills';

/**
 * Zip entries store a DOS date, which fflate computes from local time fields. Using the UTC fields as local ones
 * gives the same bytes in any timezone, so the digest only depends on the last update dates of the pages.
 */
function zipDate(timestamp: number): Date {
  const date = new Date(timestamp);
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  );
}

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

  // Each reference has the last update date of its page, other files the most recent one. Entries are sorted,
  // so the archive (and its digest) only changes when the content of the pages does.
  // Pages without last update date (not committed yet) get the current date
  const now = Date.now();
  const updatedAt = new Map(dataset.docs.map((doc) => [referencePath(doc.docId), doc.lastUpdatedAt || now]));
  const latest = updatedAt.size > 0 ? Math.max(...updatedAt.values()) : now;
  const entries = Object.entries(files)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, content]): [string, [Uint8Array, {mtime: Date}]] => [
      path,
      [strToU8(content), {mtime: zipDate(updatedAt.get(path) ?? latest)}],
    ]);
  // The archive is the skill folder itself: files are at its root, not in a wrapper folder
  const zip = zipSync(Object.fromEntries(entries));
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
