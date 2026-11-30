# Export tips for AI agents

This feature lets users export the tips of the site for AI agents: an agent skill (`.zip`), a single Markdown file, or `llms.txt` files. The user guide is [Use tips with AI agents](../../docs/getting-started/use-with-ai.mdx).

There is **no server**: the site is static. Everything that needs the `.mdx` sources runs **at build time** (Node.js), and everything that depends on user choices runs **in the browser**.

```
 BUILD TIME (Node.js, docusaurus build / start)            BROWSER (static site)
┌───────────────────────────────────────────────┐        ┌────────────────────────────────────────┐
│ docs/ + versioned_docs/*.mdx                  │        │ /ai-export page (ExportPage)           │
│   │ parse (remark)                            │        │   loads the tips JSON of the version   │
│   ▼                                           │  JSON  │   user selects tips and options        │
│ tips dataset of each version ─────────────────┼───────▶│   builds the files (serialize.ts)      │
│   │                                           │        │   downloads / copies them              │
│   ├─▶ routes /ai-export, /21/ai-export, …     │        │   reads the manifest to update a skill │
│   ├─▶ global data (exportable pages)          │        │                                        │
│   ├─▶ tip IDs shown on hover in the docs      │        │ Page buttons, hover IDs, navbar item   │
│   └─▶ llms.txt, llms-full.txt (postBuild)     │        └────────────────────────────────────────┘
└───────────────────────────────────────────────┘
```

Files are never uploaded anywhere: importing a previous export, building a zip or copying Markdown all happen in the user's browser.

## Where is the code?

| Folder | Runs | Role |
| --- | --- | --- |
| [`plugins/export-tips/`](.) | Build time (Node.js) | Docusaurus plugin and remark plugin. Reads the `.mdx` files. |
| [`src/export-tips/`](../../src/export-tips) | Both | Pure TypeScript with no Docusaurus dependency: tip model, serializers, import diff. |
| [`src/components/ExportTips/`](../../src/components/ExportTips) | Browser | React components of the export page and buttons. |
| [`src/components/TipId/`](../../src/components/TipId) | Browser | Tip ID revealed on hover in the docs. |
| [`src/theme/`](../../src/theme) | Browser | Swizzled Docusaurus components that add the buttons. |

`src/export-tips/` is shared on purpose: the build uses it to write `llms-full.txt`, and the browser uses the same code to build the downloads. Tip IDs shown in the docs and tip IDs in exports therefore always come from the same function.

## Build time (server side)

### 1. What is a tip?

A tip is a paragraph starting with **Do**, **Consider** or **Avoid** (`**Do** …`), followed by everything up to the next tip or heading: examples, `:::info[Why?]` blocks, other admonitions, lists.

[`collect.ts`](../../src/export-tips/collect.ts) walks the MDX syntax tree (mdast) of a page and produces, for each tip:

- an **ID**: `<page>/<section>/<start of the tip>`, e.g. `component/change-detection/zoneless/consider-using-zoneless`. It is readable and needs no change in the `.mdx` files. Section slugs match the heading anchors of Docusaurus. Duplicates get a `-2` suffix.
- a **hash** of the tip content (ignoring whitespace), used to detect changes between two versions.
- **blocks** (`rule`, `why`, `example`, `text`) so that the user can leave out "Why?" or code examples.
- a Markdown rendering where admonitions become blockquotes and relative links become absolute (`links.ts`), so the text stays usable outside the site.

Pages are parsed with `unified` + `remark-parse` + `remark-mdx` (+ directive, frontmatter and gfm), like Docusaurus does ([`parse.ts`](parse.ts)).

A page is left out of the export data (tree, skill, `llms.txt`) if its front matter contains `exclude_from_export: true`.

### 2. The Docusaurus plugin

[`index.ts`](index.ts) is registered in `docusaurus.config.ts` (`plugins: [exportTips]`). Once the docs plugin has loaded all versions (`allContentLoaded`), it builds a **dataset** per version ([`dataset.ts`](dataset.ts)): exportable pages in sidebar order, with their category, sections and tips. Then it:

- stores each dataset as a JSON file (`createData`) and adds one **route** per version: `/ai-export` for the current version, `/21/ai-export`, `/20/ai-export`, … Each route loads only its own version.
- publishes **global data** (`setGlobalData`): for each version, its export route, the pages having an export button (all the pages not excluded in their front matter), the categories having tips, and the pages that are the index of a category. The page buttons use it to know whether to show up, and where to link.
- on `postBuild`, writes `llms.txt` (index) and `llms-full.txt` (all tips) for each version in the output folder, e.g. `build/llms.txt` and `build/21/llms.txt`.

These files only exist after `npm run build`, not with `npm start`. They are added to the sitemap with the `createSitemapItems` option of the sitemap plugin in `docusaurus.config.ts`.

### 3. Tip IDs in the docs

[`remark-tip-ids.ts`](remark-tip-ids.ts) is a remark plugin registered in `docs.beforeDefaultRemarkPlugins`, so it applies to `docs/` and `versioned_docs/`. It appends a `<TipId id="…" />` element at the end of each tip paragraph, using the same `collectTips()` as the dataset. `TipId` is exposed to MDX by `src/theme/MDXComponents`.

## Browser (front side)

### Entry points

- **Navbar button** (`ExportNavbarItem`): links to the export page of the version being browsed. On narrow screens it is a regular link of the mobile menu.
- **Version dropdown** (`src/theme/NavbarItem/DocsVersionDropdownNavbarItem.tsx`): on an export page, switching version stays on the export page.
- **Page button** (`PageExport`, added by wrapping `DocItem/Content`): links to `/ai-export?page=<page>`. On the index page of a category such as HTTP, it links to `?category=<category>`.
- **Category page button** (`CategoryExport`, added by wrapping `DocCategoryGeneratedIndexPage`): links to `?category=<category>`.
- **Tip ID** (`TipId`): on hover, shows the ID, with a copy button and a link to `/ai-export?tip=<id>`.

### The export page

[`ExportPage.tsx`](../../src/components/ExportTips/ExportPage.tsx) receives the dataset of the version as a route module. The version always comes from the route, there is no version picker.

- The URL parameters `tip`, `page` and `category` define the initial selection. Without parameter, everything is selected.
- [`TipTree.tsx`](../../src/components/ExportTips/TipTree.tsx) is the tri-state tree (category → page → section → tip). Search matches tips, sections, pages and categories.
- The Do / Consider / Avoid checkboxes select or unselect all the tips of a level. Options: "Why?" explanations, code examples, skill name and description.
- Files are built **in the browser** with the pure functions of [`serialize.ts`](../../src/export-tips/serialize.ts), then downloaded through a `Blob` (zip created with `fflate`), or copied to the clipboard ([`browser.ts`](../../src/components/ExportTips/browser.ts)).

### Exported formats

- **Agent skill** (`angular-tips-v<version>.zip`): `SKILL.md` (front matter, how to read the tips, index of references), `references/<page>.md` (one file per page), and `assets/angular-tips.manifest.json`.
- **Single Markdown file**: all selected tips in one file, without manifest.
- **`llms.txt` / `llms-full.txt`**: generated at build time, see above.

### Updating a previous export

The manifest of a skill is `{format, angularVersion, generatedAt, options, tips: [{id, hash}]}`. When the user drops it on the export page ([`import.ts`](../../src/export-tips/import.ts)):

1. The file is read locally and validated (`.json` only, `format` must be supported).
2. Each tip is looked up in the dataset of the browsed version, **by ID and hash**.
3. Tips with the same ID and hash are **unchanged** and are selected. All the others (deleted, renamed, moved or changed) are listed as **not found**.
4. The options of the previous export are restored. If the manifest was made for another Angular version, a banner says so, and the next export is written for the browsed version.

## Adding or changing things

- **Exclude a page**: add `exclude_from_export: true` to its front matter.
- **Change what a tip contains** (new block kind, different Markdown): `collect.ts` for parsing, `serialize.ts` for output. A change in how tips are parsed or rendered changes hashes, so users updating an old skill see those tips as not found.
- **Change IDs**: avoid it. Every existing export refers to IDs, so changing how they are built makes all previous skills unrecognized.
- **New manifest format**: bump `format` in `types.ts` and handle the old one in `import.ts`.

## Tests

```bash
npm run test
```

- `src/export-tips/*.test.ts`: tip parsing, IDs and hashes, serializers, import and diff.
- `plugins/export-tips/*.test.ts`: link rewriting, tip IDs shown in the docs match exported IDs, and a check on the real docs of every version (every `**Do|Consider|Avoid**` paragraph is found, IDs are unique, links are absolute).
