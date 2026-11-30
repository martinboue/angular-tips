import type {MdNode} from '../../src/export-tips/collect';

type Parser = {parse(source: string): MdNode};
let parser: Promise<Parser> | undefined;

/** Parses MDX the same way Docusaurus does. These packages are ESM only, hence the dynamic imports. */
export function parseMdx(source: string): Promise<MdNode> {
  parser ??= (async () => {
    const [{unified}, {default: remarkParse}, {default: frontmatter}, {default: directive}, {default: gfm}, {default: mdx}] =
      await Promise.all([
        import('unified'),
        import('remark-parse'),
        import('remark-frontmatter'),
        import('remark-directive'),
        import('remark-gfm'),
        import('remark-mdx'),
      ]);
    return unified().use(remarkParse).use(frontmatter).use(directive).use(gfm).use(mdx) as unknown as Parser;
  })();
  return parser.then((p) => p.parse(source));
}
