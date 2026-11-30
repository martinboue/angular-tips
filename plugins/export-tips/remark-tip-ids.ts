import {posix, relative, sep} from 'node:path';
import {collectTips, isExcludedFromExport, type MdNode} from '../../src/export-tips/collect';
import {parseDocPath} from '../../src/export-tips/doc-id';

export interface RemarkTipIdsOptions {
  siteDir: string;
}

/**
 * Adds a `<TipId>` element at the end of each tip rule, to reveal its ID when hovering the tip.
 * IDs come from the same function as the export, so they are always consistent.
 */
export default function remarkTipIds({siteDir}: RemarkTipIdsOptions) {
  return (tree: MdNode, file: {path?: string; value: unknown}) => {
    if (!file.path) {
      return;
    }
    const parsed = parseDocPath(relative(siteDir, file.path).split(sep).join(posix.sep));
    if (!parsed || isExcludedFromExport(tree)) {
      return;
    }
    const {rules} = collectTips(tree, {docId: parsed.docId, source: String(file.value)});
    for (const {tip, node} of rules) {
      node.children ??= [];
      node.children.push({
        type: 'mdxJsxTextElement',
        name: 'TipId',
        attributes: [{type: 'mdxJsxAttribute', name: 'id', value: tip.id}],
        children: [],
      } as MdNode);
    }
  };
}
