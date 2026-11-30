import React, {type ReactNode} from 'react';
import {useActiveVersion} from '@docusaurus/plugin-content-docs/client';
import DefaultNavbarItem from '@theme/NavbarItem/DefaultNavbarItem';
import type {Props} from '@theme/NavbarItem/DefaultNavbarItem';

/** Link to the export page of the Angular version being browsed. */
export default function ExportNavbarItem(props: Props): ReactNode {
  const version = useActiveVersion('default');
  const to = `${(version?.path ?? '').replace(/\/$/, '')}/ai-export`;
  return <DefaultNavbarItem {...props} to={to} />;
}
