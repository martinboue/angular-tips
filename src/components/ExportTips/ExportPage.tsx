import React, {useCallback, useEffect, useMemo, useState, type DragEvent} from 'react';
import clsx from 'clsx';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import Link from '@docusaurus/Link';
import {useLocation} from '@docusaurus/router';
import {diffManifest, ImportError, readManifests, type DiffResult} from '@site/src/export-tips/import';
import {
  buildSkillFiles,
  defaultSkillOptions,
  exportedTips,
  renderBundle,
  sanitizeSkillName,
} from '@site/src/export-tips/serialize';
import {estimateTokens} from '@site/src/export-tips/text';
import {
  DEFAULT_EXPORT_OPTIONS,
  TIP_LEVELS,
  type DocTips,
  type Manifest,
  type Tip,
  type TipsDataset,
} from '@site/src/export-tips/types';
import {copyText, downloadMarkdown, downloadSkillZip} from './browser';
import CopyIcon from './icons/copy.svg';
import DownloadIcon from './icons/download.svg';
import OptionToggles from './OptionToggles';
import TipTree from './TipTree';
import styles from './styles.module.css';

const GUIDE_PATH = '/getting-started/use-with-ai';

interface ImportedState {
  manifest: Manifest;
  diff: DiffResult;
  fileNames: string[];
}

function ImportReport({state, version}: {state: ImportedState; version: string}) {
  const {manifest, diff} = state;
  return (
    <div className={styles.report}>
      <strong>
        Imported {state.fileNames.join(', ')} ({manifest.tips.length} tips, Angular {manifest.angularVersion})
      </strong>
      {manifest.angularVersion !== version && (
        <p>
          Exported from Angular {manifest.angularVersion}, compared with Angular {version}. The next export will be for
          Angular {version}.
        </p>
      )}
      <p>
        {diff.unchanged.length} unchanged {diff.unchanged.length === 1 ? 'tip is' : 'tips are'} selected.
        {diff.notFound.length === 0 && ' Nothing else changed.'}
      </p>
      {diff.notFound.length > 0 && (
        <details>
          <summary>
            {diff.notFound.length} {diff.notFound.length === 1 ? 'tip' : 'tips'} not found
          </summary>
          <p className={styles.muted}>These tips were deleted, renamed or changed since your export.</p>
          <ul className={styles.removed}>
            {diff.notFound.map((tip) => (
              <li key={tip.id}>
                <code>{tip.id}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** IDs of the tips matching the query, by tip, section, page or category name. */
function matchingTipIds(docs: DocTips[], query: string): Set<string> {
  const text = query.trim().toLowerCase();
  const includes = (value: string | null) => !!value && value.toLowerCase().includes(text);
  const ids = new Set<string>();
  for (const doc of docs) {
    const docMatches = !text || includes(doc.title) || includes(doc.category);
    for (const section of doc.sections) {
      const sectionMatches = docMatches || includes(section.title);
      for (const tip of section.tips) {
        if (sectionMatches || includes(tip.title) || tip.id.includes(text)) {
          ids.add(tip.id);
        }
      }
    }
  }
  return ids;
}

export default function ExportPage({dataset}: {dataset: TipsDataset}): React.ReactNode {
  const {version, docs} = dataset;
  const location = useLocation();
  const allIds = useMemo(() => docs.flatMap((doc) => doc.sections.flatMap((s) => s.tips.map((t) => t.id))), [docs]);

  const [selected, setSelected] = useState<Set<string>>(() => new Set(allIds));
  const [options, setOptions] = useState(DEFAULT_EXPORT_OPTIONS);
  const [query, setQuery] = useState('');
  const [skillOverrides, setSkillOverrides] = useState<{name?: string; description?: string}>({});
  const [revealIds, setRevealIds] = useState<ReadonlySet<string>>(new Set());
  const [preselected, setPreselected] = useState(false);
  const [imported, setImported] = useState<ImportedState | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tip = params.get('tip');
    if (tip && allIds.includes(tip)) {
      setSelected(new Set([tip]));
      setRevealIds(new Set([tip]));
      setPreselected(true);
    } else {
      const pages = params.getAll('page');
      const category = params.get('category');
      const matching = docs.filter((doc) => pages.includes(doc.docId) || (category && doc.category === category));
      if (matching.length > 0) {
        const ids = matching.flatMap((doc) => doc.sections.flatMap((s) => s.tips.map((t) => t.id)));
        setSelected(new Set(ids));
        // Expands the pages, unless there are too many of them
        setRevealIds(new Set(pages.length > 0 ? ids : []));
        setPreselected(true);
      }
    }
    // Only when the page is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matchingIds = useMemo(() => matchingTipIds(docs, query), [docs, query]);
  const isVisible = useCallback(
    (tip: Tip) => options.levels.includes(tip.level) && matchingIds.has(tip.id),
    [options.levels, matchingIds],
  );

  const visibleIds = useMemo(
    () => docs.flatMap((doc) => doc.sections.flatMap((s) => s.tips.filter(isVisible).map((t) => t.id))),
    [docs, isVisible],
  );

  const exportedDocs = useMemo(
    () => docs.filter((doc) => exportedTips(doc, selected, options).length > 0),
    [docs, selected, options],
  );
  const exportedCount = useMemo(
    () => exportedDocs.reduce((sum, doc) => sum + exportedTips(doc, selected, options).length, 0),
    [exportedDocs, selected, options],
  );
  const markdown = useMemo(
    () => renderBundle({version, docs}, selected, options),
    [version, docs, selected, options],
  );

  const skillDefaults = defaultSkillOptions(version, exportedDocs);
  const skill = {
    name: skillOverrides.name ?? skillDefaults.name,
    description: skillOverrides.description ?? skillDefaults.description,
  };
  const empty = exportedCount === 0;

  const selectVisible = (select: boolean) => {
    const next = new Set(selected);
    visibleIds.forEach((id) => (select ? next.add(id) : next.delete(id)));
    setSelected(next);
  };

  const levelToggle = (level: (typeof TIP_LEVELS)[number], checked: boolean) =>
    setOptions({
      ...options,
      levels: TIP_LEVELS.filter((l) => (l === level ? checked : options.levels.includes(l))),
    });

  const importFiles = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }
    try {
      const contents = await Promise.all(
        files.map(async (file) => ({name: file.name, data: new Uint8Array(await file.arrayBuffer())})),
      );
      const manifest = readManifests(contents);
      const diff = diffManifest(manifest, docs);
      setSelected(new Set(diff.unchanged.map((tip) => tip.id)));
      setOptions({...DEFAULT_EXPORT_OPTIONS, ...manifest.options});
      setRevealIds(new Set());
      setImported({manifest, diff, fileNames: files.map((file) => file.name)});
      setImportError(null);
      setPreselected(false);
      setQuery('');
    } catch (error) {
      setImportError(error instanceof ImportError ? error.message : 'This file could not be read.');
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void importFiles([...event.dataTransfer.files]);
  };

  const skillName = sanitizeSkillName(skill.name);
  const downloadZip = () =>
    downloadSkillZip(
      `angular-tips-v${version.label}.zip`,
      skillName,
      buildSkillFiles({...dataset, docs}, selected, options, skill),
    );

  const copy = async () => {
    setCopied(await copyText(markdown));
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Layout title="Export for AI" description="Export Angular tips for AI agents.">
      <main className="container margin-vert--lg">
        <span className="badge badge--secondary">Version: {version.label}</span>
        <Heading as="h1">
          Export tips for AI agents
        </Heading>
        <p>
          Choose the tips you want to give to your AI agent, then download them as an agent skill or as a single
          Markdown file. You can import a previous export to update it. Tips are exported for the version you are
          browsing, use the version selector in the navigation bar to change it.{' '}
          <Link to={GUIDE_PATH}>Read the guide</Link>.
        </p>

        <div className={styles.layout}>
          <section aria-label="Tips">
            {preselected && (
              <div className="alert alert--info margin-bottom--md">
                Only the tips you came with are selected.{' '}
                <button
                  type="button"
                  className="button button--link button--sm"
                  onClick={() => {
                    setSelected(new Set(allIds));
                    setPreselected(false);
                  }}>
                  Select all tips
                </button>
              </div>
            )}
            <div className={styles.toolbar}>
              <input
                type="search"
                className={styles.search}
                placeholder="Search tips, sections or pages"
                aria-label="Search tips, sections or pages"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {TIP_LEVELS.map((level) => (
                <label key={level} className={styles.inline}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={options.levels.includes(level)}
                    onChange={(event) => levelToggle(level, event.target.checked)}
                  />
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </label>
              ))}
              <button type="button" className="button button--secondary button--sm" onClick={() => selectVisible(true)}>
                Select all
              </button>
              <button type="button" className="button button--secondary button--sm" onClick={() => selectVisible(false)}>
                Select none
              </button>
            </div>
            <TipTree
              docs={docs}
              selected={selected}
              onChange={setSelected}
              isVisible={isVisible}
              expandAll={query.trim().length > 0}
              revealIds={revealIds}
            />
            {visibleIds.length === 0 && <p className={styles.muted}>No tip matches.</p>}
          </section>

          <aside className={styles.aside}>
            <div className={styles.card}>
              <Heading as="h2">Export</Heading>
              <p className={clsx(styles.muted, 'margin-bottom--sm')}>
                {exportedCount} {exportedCount === 1 ? 'tip' : 'tips'} from {exportedDocs.length}{' '}
                {exportedDocs.length === 1 ? 'page' : 'pages'}, about {estimateTokens(markdown).toLocaleString('en')}{' '}
                tokens.
              </p>
              <div className={styles.actions}>
                <OptionToggles options={options} onChange={setOptions} />
              </div>
              <details className="margin-top--md">
                <summary className={styles.muted}>Skill details</summary>
                <label className={styles.field}>
                  Name
                  <input
                    value={skill.name}
                    maxLength={64}
                    onChange={(event) => setSkillOverrides({...skillOverrides, name: event.target.value})}
                  />
                </label>
                <label className={styles.field}>
                  Description
                  <textarea
                    rows={4}
                    maxLength={1024}
                    value={skill.description}
                    onChange={(event) => setSkillOverrides({...skillOverrides, description: event.target.value})}
                  />
                </label>
              </details>
              <div className={clsx(styles.actions, 'margin-top--md')}>
                <button type="button" className={clsx('button button--primary', styles.iconButton)} disabled={empty} onClick={downloadZip}>
                  <DownloadIcon aria-hidden="true" />
                  Download skill (.zip)
                </button>
                <button
                  type="button"
                  className={clsx('button button--secondary', styles.iconButton)}
                  disabled={empty}
                  onClick={() => downloadMarkdown(`angular-tips-v${version.label}.md`, markdown)}>
                  <DownloadIcon aria-hidden="true" />
                  Download single file (.md)
                </button>
                <button type="button" className={clsx('button button--secondary', styles.iconButton)} disabled={empty} onClick={copy}>
                  <CopyIcon aria-hidden="true" />
                  {copied ? 'Copied!' : 'Copy Markdown'}
                </button>
              </div>
            </div>

            <div className={styles.card}>
              <Heading as="h2">Update a previous export</Heading>
              <div
                className={clsx(styles.dropzone, dragging && styles.dropzoneActive)}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}>
                <p className={styles.muted}>Drop the <code>angular-tips.manifest.json</code> file of your previous skill here</p>
                <input
                  type="file"
                  multiple
                  accept=".json"
                  aria-label="Import a previous export"
                  onChange={(event) => {
                    void importFiles([...(event.target.files ?? [])]);
                    event.target.value = '';
                  }}
                />
              </div>
              {importError && <div className="alert alert--danger margin-top--sm">{importError}</div>}
              {imported && (
                <ImportReport
                  state={imported}
                  version={version.label}
                />
              )}
            </div>
          </aside>
        </div>
      </main>
    </Layout>
  );
}
