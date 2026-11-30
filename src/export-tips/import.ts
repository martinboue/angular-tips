import {strFromU8} from 'fflate';
import {MANIFEST_FILE} from './serialize';
import type {DocTips, Manifest, Tip} from './types';

export class ImportError extends Error {}

export interface ImportedFile {
  name: string;
  data: Uint8Array;
}

function validate(manifest: Manifest | null, source: string): Manifest {
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.tips)) {
    throw new ImportError(`"${source}" is not an Angular Tips export.`);
  }
  if (manifest.format !== 1) {
    throw new ImportError(
      `"${source}" uses export format ${String(manifest.format)}, which is not supported by this version of the site.`,
    );
  }
  return manifest;
}

function parseJson(text: string, source: string): Manifest {
  try {
    return validate(JSON.parse(text) as Manifest, source);
  } catch (error) {
    if (error instanceof ImportError) {
      throw error;
    }
    throw new ImportError(`"${source}" is not a valid Angular Tips export.`);
  }
}

function readFile({name, data}: ImportedFile): Manifest {
  if (!name.toLowerCase().endsWith('.json')) {
    throw new ImportError(`"${name}" cannot be imported, use the ${MANIFEST_FILE} file of your skill.`);
  }
  return parseJson(strFromU8(data), name);
}

/** Reads the manifests of previous exports (manifest files) and merges them. */
export function readManifests(files: ImportedFile[]): Manifest {
  const manifests = files.map(readFile);
  if (manifests.length === 0) {
    throw new ImportError('No file to import.');
  }
  const tips = new Map<string, Manifest['tips'][number]>();
  for (const manifest of manifests) {
    manifest.tips.forEach((tip) => tips.set(tip.id, tip));
  }
  return {...manifests[0], tips: [...tips.values()]};
}

export interface DiffResult {
  /** Tips of the current version which are identical to the imported ones. Only these are selected. */
  unchanged: Tip[];
  /** Imported tips which no longer exist as they were: deleted, renamed or changed. */
  notFound: Manifest['tips'];
}

/** Compares the tips of a previous export with the tips of the current version, by ID and hash. */
export function diffManifest(manifest: Manifest, docs: DocTips[]): DiffResult {
  const current = new Map(docs.flatMap((doc) => doc.sections.flatMap((s) => s.tips)).map((tip) => [tip.id, tip]));
  const result: DiffResult = {unchanged: [], notFound: []};
  for (const previous of manifest.tips) {
    const tip = current.get(previous.id);
    if (tip?.hash === previous.hash) {
      result.unchanged.push(tip);
    } else {
      result.notFound.push(previous);
    }
  }
  return result;
}
