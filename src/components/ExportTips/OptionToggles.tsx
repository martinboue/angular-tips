import React from 'react';
import type {ExportOptions} from '@site/src/export-tips/types';
import styles from './styles.module.css';

interface Props {
  options: ExportOptions;
  onChange: (options: ExportOptions) => void;
}

export default function OptionToggles({options, onChange}: Props) {
  return (
    <>
      <label className={styles.inline}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={options.includeWhy}
          onChange={(event) => onChange({...options, includeWhy: event.target.checked})}
        />
        Include "Why?" explanations
      </label>
      <label className={styles.inline}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={options.includeExamples}
          onChange={(event) => onChange({...options, includeExamples: event.target.checked})}
        />
        Include code examples
      </label>
    </>
  );
}
