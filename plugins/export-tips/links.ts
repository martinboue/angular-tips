import {posix} from 'node:path';

export interface LinkContext {
  /** Production URL of the site, e.g. `https://ngtips.com`. */
  siteUrl: string;
  /** Permalink of the page containing the link, e.g. `/component/change-detection`. */
  pagePermalink: string;
  /** Directory of the page source, relative to the site directory, e.g. `docs/component`. */
  sourceDir: string;
  /** Permalink of each doc of the version, by source path relative to the site directory. */
  permalinkBySource: ReadonlyMap<string, string>;
}

const SCHEME = /^([a-z][a-z0-9+.-]*:|\/\/)/i;

/** Makes a link of a doc absolute, so that it keeps working outside of the website. */
export function createLinkRewriter({siteUrl, pagePermalink, sourceDir, permalinkBySource}: LinkContext) {
  const origin = siteUrl.replace(/\/$/, '');

  return (href: string): string => {
    if (SCHEME.test(href)) {
      return href;
    }
    if (href.startsWith('#')) {
      return `${origin}${pagePermalink}${href}`;
    }
    if (href.startsWith('/')) {
      return `${origin}${href}`;
    }
    const [pathPart, ...rest] = href.split(/(?=[?#])/);
    const suffix = rest.join('');
    if (/\.mdx?$/.test(pathPart)) {
      const permalink = permalinkBySource.get(posix.normalize(posix.join(sourceDir, pathPart)));
      return permalink ? `${origin}${permalink}${suffix}` : href;
    }
    return new URL(href, `${origin}${pagePermalink}`).href;
  };
}
