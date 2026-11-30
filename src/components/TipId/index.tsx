import React, {useState} from 'react';
import Link from '@docusaurus/Link';
import {useDocsVersion} from '@docusaurus/plugin-content-docs/client';
import {usePluginData} from '@docusaurus/useGlobalData';
import {copyText} from '@site/src/components/ExportTips/browser';
import type {ExportTipsGlobalData} from '../../../plugins/export-tips';
import './styles.css';

/** Reveals the ID of a tip when hovering it, so that it can be copied or exported. */
export default function TipId({id}: {id: string}): React.ReactNode {
  const version = useDocsVersion();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const globalData = usePluginData('docusaurus-plugin-export-tips') as ExportTipsGlobalData | undefined;
  const exportPath = globalData?.versions[version.version]?.exportPath ?? '/ai-export';

  const copy = async () => {
    setCopied(await copyText(id));
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <span className="ngtips-tip-id" data-open={open}>
      <button
        type="button"
        className="ngtips-tip-id__trigger"
        aria-label="Show tip ID"
        aria-expanded={open}
        onClick={() => setOpen(!open)}>
        #
      </button>
      <span className="ngtips-tip-id__panel">
        <code>{id}</code>
        <button type="button" onClick={copy}>
          {copied ? 'Copied!' : 'Copy ID'}
        </button>
        <Link to={`${exportPath}?tip=${encodeURIComponent(id)}`}>Export</Link>
      </span>
    </span>
  );
}
