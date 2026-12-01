import React, {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {docTips, type DocTips, type Tip, type TipSection} from '@site/src/export-tips/types';
import styles from './styles.module.css';

export type CheckState = 'none' | 'some' | 'all';

export function checkState(tips: Tip[], selected: ReadonlySet<string>): CheckState {
  const count = tips.filter((tip) => selected.has(tip.id)).length;
  return count === 0 ? 'none' : count === tips.length ? 'all' : 'some';
}

export function Checkbox({state, label, onChange}: {state: CheckState; label: string; onChange: () => void}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = state === 'some';
    }
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className={styles.checkbox}
      checked={state === 'all'}
      aria-label={label}
      onChange={onChange}
    />
  );
}

/** Renders text with `inline code` spans. */
function InlineCode({text}: {text: string}) {
  return (
    <>
      {text.split('`').map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part))}
    </>
  );
}

interface SectionNode {
  section: TipSection;
  children: SectionNode[];
}

export interface TipTreeProps {
  docs: DocTips[];
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
  /** Tips that are not visible are neither displayed nor affected by checkboxes. */
  isVisible?: (tip: Tip) => boolean;
  /** Expands every node. */
  expandAll?: boolean;
}

export default function TipTree({
  docs,
  selected,
  onChange,
  isVisible = () => true,
  expandAll = false,
}: TipTreeProps) {
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());

  const toggleTips = (tips: Tip[]) => {
    const next = new Set(selected);
    const all = tips.every((tip) => selected.has(tip.id));
    tips.forEach((tip) => (all ? next.delete(tip.id) : next.add(tip.id)));
    onChange(next);
  };

  const isOpen = (key: string) => overrides.get(key) ?? expandAll;

  const toggleOpen = (key: string) => setOverrides((current) => new Map(current).set(key, !isOpen(key)));

  const renderTip = (tip: Tip, depth: number) => (
    <li key={tip.id} className={styles.tip} style={{paddingLeft: `${depth * 1.25 + 3.25}rem`}}>
      <label className={styles.tipLabel}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={selected.has(tip.id)}
          onChange={() => toggleTips([tip])}
        />
        <span className={clsx(styles.level, styles[`level-${tip.level}`])}>{tip.level}</span>
        <span className={styles.tipTitle}>
          <InlineCode text={tip.title.replace(/^(Do|Consider|Avoid)\s+/, '')} />
        </span>
      </label>
    </li>
  );

  const renderNode = (key: string, name: string, tips: Tip[], children: ReactNode, depth: number) => {
    const open = isOpen(key);
    const state = checkState(tips, selected);
    const selectedCount = tips.filter((tip) => selected.has(tip.id)).length;
    return (
      <li key={key} className={styles.node}>
        <div className={styles.nodeHeader} style={{paddingLeft: `${depth * 1.25}rem`}}>
          <button
            type="button"
            className={styles.expander}
            aria-expanded={open}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
            onClick={() => toggleOpen(key)}>
            <span className={clsx(styles.chevron, open && styles.chevronOpen)} aria-hidden="true" />
          </button>
          <Checkbox state={state} label={`Select ${name}`} onChange={() => toggleTips(tips)} />
          <button type="button" className={styles.nodeTitle} onClick={() => toggleOpen(key)}>
            {name}
          </button>
          <span className={styles.count}>
            {selectedCount}/{tips.length}
          </span>
        </div>
        {open && children}
      </li>
    );
  };

  /** Sections nested like the headings of the page, i.e. like its table of contents. */
  const sectionTree = (doc: DocTips): SectionNode[] => {
    const roots: SectionNode[] = [];
    const stack: SectionNode[] = [];
    for (const section of doc.sections) {
      const node: SectionNode = {section, children: []};
      while (stack.length > 0 && stack[stack.length - 1].section.level >= section.level) {
        stack.pop();
      }
      (stack.length > 0 ? stack[stack.length - 1].children : roots).push(node);
      stack.push(node);
    }
    return roots;
  };

  const nodeTips = ({section, children}: SectionNode): Tip[] => [
    ...section.tips.filter(isVisible),
    ...children.flatMap(nodeTips),
  ];

  const renderSectionNode = (doc: DocTips, node: SectionNode, depth: number): ReactNode[] => {
    const tips = nodeTips(node);
    if (tips.length === 0) {
      return [];
    }
    const {section} = node;
    return [
      renderNode(
        `${doc.docId}/${section.slug}`,
        section.title,
        tips,
        <ul className={styles.list}>
          {section.tips.filter(isVisible).map((tip) => renderTip(tip, depth))}
          {node.children.flatMap((child) => renderSectionNode(doc, child, depth + 1))}
        </ul>,
        depth,
      ),
    ];
  };

  const renderSections = (doc: DocTips, depth: number) =>
    sectionTree(doc).flatMap((node) => renderSectionNode(doc, node, depth));

  /** Pages in the order of the sidebar: pages of a category are grouped where the category appears first. */
  const groups = useMemo(() => {
    const result: Array<{category: string | null; docs: DocTips[]}> = [];
    const byCategory = new Map<string, DocTips[]>();
    docs.forEach((doc) => {
      if (!doc.category) {
        result.push({category: null, docs: [doc]});
        return;
      }
      let categoryDocs = byCategory.get(doc.category);
      if (!categoryDocs) {
        categoryDocs = [];
        byCategory.set(doc.category, categoryDocs);
        result.push({category: doc.category, docs: categoryDocs});
      }
      categoryDocs.push(doc);
    });
    return result;
  }, [docs]);

  const visibleTips = (doc: DocTips) => docTips(doc).filter(isVisible);

  /** What a page contains: its tips located before any heading, then its sections. */
  const renderDocContent = (doc: DocTips, depth: number): ReactNode[] => [
    ...doc.tips.filter(isVisible).map((tip) => renderTip(tip, depth)),
    ...renderSections(doc, depth + 1),
  ];

  const renderDoc = (doc: DocTips, depth: number) => {
    const tips = visibleTips(doc);
    return tips.length === 0
      ? []
      : [renderNode(doc.docId, doc.title, tips, <ul className={styles.list}>{renderDocContent(doc, depth)}</ul>, depth)];
  };

  return (
    <ul className={styles.list}>
      {groups.flatMap(({category, docs: categoryDocs}) => {
        if (!category) {
          return categoryDocs.flatMap((doc) => renderDoc(doc, 0));
        }
        const tips = categoryDocs.flatMap(visibleTips);
        if (tips.length === 0) {
          return [];
        }
        // The index page of a category is the category itself, not one of its children
        const indexDoc = categoryDocs.find((doc) => doc.categoryIndex);
        return [
          renderNode(
            `category:${category}`,
            category,
            tips,
            <ul className={styles.list}>
              {indexDoc ? renderDocContent(indexDoc, 0) : []}
              {categoryDocs.filter((doc) => doc !== indexDoc).flatMap((doc) => renderDoc(doc, 1))}
            </ul>,
            0,
          ),
        ];
      })}
    </ul>
  );
}
