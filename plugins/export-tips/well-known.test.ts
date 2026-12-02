import {createHash} from 'node:crypto';
import {strFromU8, unzipSync} from 'fflate';
import {describe, expect, it, vi} from 'vitest';
import type {DocTips, TipsDataset} from '../../src/export-tips/types';
import {buildWellKnownSkill, wellKnownFolders} from './well-known';

const doc: DocTips = {
  docId: 'general/typing',
  title: 'Typing',
  url: 'https://ngtips.com/22/general/typing',
  category: 'General',
  summary: 'Typing guide.',
  intro: '',
  tips: [],
  lastUpdatedAt: Date.UTC(2026, 3, 17, 14, 53, 24),
  sections: [
    {
      slug: 'general-guidelines',
      title: 'General guidelines',
      level: 2,
      intro: '',
      tips: [
        {
          id: 'general/typing/general-guidelines/do-type-everything',
          level: 'do',
          title: 'Do type everything.',
          hash: 'abc',
          blocks: [{kind: 'rule', markdown: '**Do** type everything.'}],
        },
      ],
    },
  ],
};

const dataset = (name: string, label: string, path: string): TipsDataset => ({
  version: {name, label, path},
  siteUrl: 'https://ngtips.com',
  docs: [doc],
});

describe('buildWellKnownSkill', () => {
  const skill = buildWellKnownSkill(dataset('current', '22', ''));
  const index = JSON.parse(skill.index);
  const [entry] = index.skills;

  it('lists one archive skill, following the discovery schema and the skill name rules', () => {
    expect(index.$schema).toBe('https://schemas.agentskills.io/discovery/0.2.0/schema.json');
    expect(index.skills).toHaveLength(1);
    expect(entry.type).toBe('archive');
    expect(entry.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(entry.name.length).toBeLessThanOrEqual(64);
    expect(entry.description.length).toBeLessThanOrEqual(1024);
  });

  it('has the SHA-256 of the archive as digest, and a url relative to the index', () => {
    expect(entry.digest).toBe(`sha256:${createHash('sha256').update(skill.zip).digest('hex')}`);
    expect(entry.digest).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(entry.url).toBe(skill.zipName);
    expect(skill.zipName).toBe('angular-tips-22.zip');
  });

  it('puts the files of the skill at the root of the archive, without any date in the content', () => {
    const files = unzipSync(skill.zip);
    expect(Object.keys(files).sort()).toEqual([
      'SKILL.md',
      'assets/angular-tips.manifest.json',
      'references/general-typing.md',
    ]);
    const skillMd = strFromU8(files['SKILL.md']);
    expect(skillMd).toContain('name: angular-tips');
    expect(skillMd).toContain('angular-tips-version: "22"');
    expect(skillMd).not.toContain('generated');
    expect(strFromU8(files['assets/angular-tips.manifest.json'])).not.toContain('generatedAt');
  });
});

describe('buildWellKnownSkill dates', () => {
  const dated = (lastUpdatedAt: number | undefined): TipsDataset => ({
    ...dataset('current', '22', ''),
    docs: [
      {...doc, lastUpdatedAt},
      {...doc, docId: 'general/other', lastUpdatedAt: lastUpdatedAt && lastUpdatedAt + 86_400_000},
    ],
  });
  it('gives the last update date of the page to its reference, and the latest one to the other files', () => {
    const zip = buildWellKnownSkill(dated(Date.UTC(2026, 3, 17, 14, 53, 24))).zip;
    // Reads the DOS date (with the time) of each entry, from the central directory
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const decoder = new TextDecoder();
    const dates: Record<string, string> = {};
    for (let i = 0; i < zip.length - 46; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;
      const time = view.getUint16(i + 12, true);
      const date = view.getUint16(i + 14, true);
      const name = decoder.decode(zip.subarray(i + 46, i + 46 + view.getUint16(i + 28, true)));
      const day = String(date & 31).padStart(2, '0');
      const month = String((date >> 5) & 15).padStart(2, '0');
      dates[name] = `${1980 + (date >> 9)}-${month}-${day} ${time >> 11}:${(time >> 5) & 63}`;
    }
    expect(dates['references/general-typing.md']).toBe('2026-04-17 14:53');
    expect(dates['references/general-other.md']).toBe('2026-04-18 14:53');
    expect(dates['SKILL.md']).toBe('2026-04-18 14:53');
    expect(dates['assets/angular-tips.manifest.json']).toBe('2026-04-18 14:53');
  });

  it('produces the same archive and digest whenever it is built, as long as the pages do not change', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      const first = buildWellKnownSkill(dated(Date.UTC(2026, 3, 17, 14, 53, 24)));
      vi.setSystemTime(new Date('2027-06-15T22:30:00Z'));
      const second = buildWellKnownSkill(dated(Date.UTC(2026, 3, 17, 14, 53, 24)));
      expect(second.index).toBe(first.index);
      expect(Buffer.from(second.zip).equals(Buffer.from(first.zip))).toBe(true);
      expect(buildWellKnownSkill(dated(Date.UTC(2026, 3, 18))).index).not.toBe(first.index);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses the current date for pages without last update date', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      const first = buildWellKnownSkill(dated(undefined));
      vi.setSystemTime(new Date('2026-01-02T10:00:00Z'));
      expect(buildWellKnownSkill(dated(undefined)).index).not.toBe(first.index);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('wellKnownFolders', () => {
  it('publishes the current version at the root and with its version number', () => {
    expect(wellKnownFolders(dataset('current', '22', ''))).toEqual(['', '/22']);
  });

  it('publishes an old version with its version number', () => {
    expect(wellKnownFolders(dataset('21', '21', '/21'))).toEqual(['/21']);
  });
});
