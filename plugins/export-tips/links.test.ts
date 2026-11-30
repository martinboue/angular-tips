import {describe, expect, it} from 'vitest';
import {createLinkRewriter} from './links';

describe('createLinkRewriter', () => {
  const rewrite = createLinkRewriter({
    siteUrl: 'https://ngtips.com',
    pagePermalink: '/21/component/change-detection',
    sourceDir: 'versioned_docs/version-21/component',
    permalinkBySource: new Map([['versioned_docs/version-21/reactivity.mdx', '/21/reactivity']]),
  });

  it.each([
    ['https://angular.dev/api', 'https://angular.dev/api'],
    ['mailto:a@b.c', 'mailto:a@b.c'],
    ['#zoneless', 'https://ngtips.com/21/component/change-detection#zoneless'],
    ['../reactivity#signals', 'https://ngtips.com/21/reactivity#signals'],
    ['../reactivity.mdx#signals', 'https://ngtips.com/21/reactivity#signals'],
    ['/img/logo.svg', 'https://ngtips.com/img/logo.svg'],
    ['../unknown.mdx', '../unknown.mdx'],
  ])('rewrites %s', (href, expected) => {
    expect(rewrite(href)).toBe(expected);
  });
});
