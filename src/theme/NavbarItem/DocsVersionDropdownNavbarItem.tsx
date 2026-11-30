import React, {type ReactNode} from 'react';
import {useLocation} from '@docusaurus/router';
import {usePluginData} from '@docusaurus/useGlobalData';
import {translate} from '@docusaurus/Translate';
import {
  useActiveVersion,
  useDocsPreferredVersion,
  useVersions,
} from '@docusaurus/plugin-content-docs/client';
import DropdownNavbarItem from '@theme/NavbarItem/DropdownNavbarItem';
import OriginalDropdown from '@theme-original/NavbarItem/DocsVersionDropdownNavbarItem';
import type {Props} from '@theme/NavbarItem/DocsVersionDropdownNavbarItem';
import type {ExportTipsGlobalData} from '../../../plugins/export-tips';

/**
 * On the export page, switching version stays on the export page of the other version.
 * The original dropdown would go to the main doc of that version, as the export page is not a doc.
 */
function ExportVersionDropdown({
  mobile,
  docsPluginId,
  dropdownItemsBefore,
  dropdownItemsAfter,
  exportPaths,
  ...props
}: Props & {exportPaths: Record<string, string>}): ReactNode {
  const versions = useVersions(docsPluginId);
  const activeVersion = useActiveVersion(docsPluginId) ?? versions[0]!;
  const {savePreferredVersionName} = useDocsPreferredVersion(docsPluginId);

  const items = [
    ...dropdownItemsBefore,
    ...versions.map((version) => ({
      label: version.label,
      to: exportPaths[version.name] ?? version.path,
      isActive: () => version === activeVersion,
      onClick: () => savePreferredVersionName(version.name),
    })),
    ...dropdownItemsAfter,
  ];
  const label = mobile
    ? translate({id: 'theme.navbar.mobileVersionsDropdown.label', message: 'Versions'})
    : activeVersion.label;

  return (
    <DropdownNavbarItem
      {...props}
      mobile={mobile}
      label={label}
      to={mobile ? undefined : exportPaths[activeVersion.name]}
      items={items}
    />
  );
}

export default function DocsVersionDropdownNavbarItem(props: Props): ReactNode {
  const {pathname} = useLocation();
  const data = usePluginData('docusaurus-plugin-export-tips') as ExportTipsGlobalData | undefined;
  const exportPaths = Object.fromEntries(
    Object.entries(data?.versions ?? {}).map(([name, {exportPath}]) => [name, exportPath]),
  );
  const onExportPage = Object.values(exportPaths).includes(pathname.replace(/\/$/, '') || '/');
  return onExportPage ? (
    <ExportVersionDropdown {...props} exportPaths={exportPaths} />
  ) : (
    <OriginalDropdown {...props} />
  );
}
