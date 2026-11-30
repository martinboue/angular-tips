import React, {type ReactNode} from 'react';
import DocCategoryGeneratedIndexPage from '@theme-original/DocCategoryGeneratedIndexPage';
import type DocCategoryGeneratedIndexPageType from '@theme/DocCategoryGeneratedIndexPage';
import type {WrapperProps} from '@docusaurus/types';
import {CategoryExport} from '@site/src/components/ExportTips/PageExport';
import styles from '@site/src/components/ExportTips/page-content.module.css';

type Props = WrapperProps<typeof DocCategoryGeneratedIndexPageType>;

export default function DocCategoryGeneratedIndexPageWrapper(props: Props): ReactNode {
  return (
    <div className={styles.wrapper}>
      <CategoryExport category={props.categoryGeneratedIndex.title} />
      <DocCategoryGeneratedIndexPage {...props} />
    </div>
  );
}
