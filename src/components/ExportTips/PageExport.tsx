import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {usePluginData} from '@docusaurus/useGlobalData';
import {useDoc, useDocsVersion} from '@docusaurus/plugin-content-docs/client';
import {parseDocSource} from '@site/src/export-tips/doc-id';
import type {ExportTipsGlobalData} from '../../../plugins/export-tips';
import ExportIcon from './icons/export.svg';
import styles from './styles.module.css';

function ExportLink({to}: {to: string}) {
  return (
    <div className={styles.pageExport}>
      <Link to={to} className={clsx('button button--secondary button--sm', styles.iconButton)}>
        <ExportIcon aria-hidden="true" />
        Export for AI
      </Link>
    </div>
  );
}

/** "Export for AI" button of a documentation page, hidden when the page has no exportable tips. */
export function PageExport(): React.ReactNode {
  const {metadata} = useDoc();
  const version = useDocsVersion();
  const globalData = usePluginData('docusaurus-plugin-export-tips') as ExportTipsGlobalData | undefined;

  const docId = parseDocSource(metadata.source)?.docId;
  const info = globalData?.versions[version.version];
  if (!info || !docId || !info.docs.includes(docId)) {
    return null;
  }

  // The index page of a category exports the whole category
  const category = info.categoryByIndexDoc[docId];
  const query = category ? `category=${encodeURIComponent(category)}` : `page=${encodeURIComponent(docId)}`;
  return <ExportLink to={`${info.exportPath}?${query}`} />;
}

/** "Export for AI" button of a category page, which exports all the pages of the category. */
export function CategoryExport({category}: {category: string}): React.ReactNode {
  const version = useDocsVersion();
  const globalData = usePluginData('docusaurus-plugin-export-tips') as ExportTipsGlobalData | undefined;

  const info = globalData?.versions[version.version];
  if (!info?.categories.includes(category)) {
    return null;
  }
  return <ExportLink to={`${info.exportPath}?category=${encodeURIComponent(category)}`} />;
}
