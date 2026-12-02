import {createHash} from 'node:crypto';
import {strFromU8, unzipSync} from 'fflate';
import {describe, expect, it} from 'vitest';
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

describe('wellKnownFolders', () => {
  it('publishes the current version at the root and with its version number', () => {
    expect(wellKnownFolders(dataset('current', '22', ''))).toEqual(['', '/22']);
  });

  it('publishes an old version with its version number', () => {
    expect(wellKnownFolders(dataset('21', '21', '/21'))).toEqual(['/21']);
  });
});
