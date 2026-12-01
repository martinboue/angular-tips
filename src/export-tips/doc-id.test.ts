import {describe, expect, it} from 'vitest';
import {parseDocPath, parseDocSource} from './doc-id';

describe('parseDocPath', () => {
  it.each([
    ['docs/component/change-detection.mdx', 'current', 'component/change-detection'],
    ['versioned_docs/version-21/routing.mdx', '21', 'routing'],
    ['docs/http/index.mdx', 'current', 'http'],
    ['versioned_docs/version-20/ui-libraries/index.mdx', '20', 'ui-libraries'],
    ['docs/index.mdx', 'current', 'index'],
  ])('%s', (path, versionName, docId) => {
    expect(parseDocPath(path)).toEqual({versionName, docId});
  });

  it('identifies an index page like the page of the same name in a version without folder', () => {
    expect(parseDocSource('@site/docs/ui-libraries/index.mdx')?.docId).toBe(
      parseDocSource('@site/versioned_docs/version-19/ui-libraries.mdx')?.docId,
    );
  });
});
