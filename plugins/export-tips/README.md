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
│   ├─▶ global data (export routes)             │        │   reads the manifest to update a skill │
│   └─▶ llms.txt, llms-full.txt (postBuild)     │        │                                        │
└───────────────────────────────────────────────┘        │ Navbar item                            │
                                                         └────────────────────────────────────────┘
```

Files are never uploaded anywhere: importing a previous export, building a zip or copying Markdown all happen in the user's browser.

## Where is the code?

| Folder | Runs | Role |
| --- | --- | --- |
| [`plugins/export-tips/`](.) | Build time (Node.js) | Docusaurus plugin. Reads the `.mdx` files. |
| [`src/export-tips/`](../../src/export-tips) | Both | Pure TypeScript with no Docusaurus dependency: tip model, serializers, import diff. |
| [`src/components/ExportTips/`](../../src/components/ExportTips) | Browser | React components of the export page. |
| [`src/theme/`](../../src/theme) | Browser | Swizzled Docusaurus navbar items. |

`src/export-tips/` is shared on purpose: the build uses it to write `llms-full.txt`, and the browser uses the same code to build the downloads.

## Build time (server side)

### 1. What is a tip?

A tip is a paragraph starting with **Do**, **Consider** or **Avoid** (`**Do** …`), followed by everything up to the next tip or heading: examples, `:::info[Why?]` blocks, other admonitions, lists, JSX blocks.

[`collect.ts`](../../src/export-tips/collect.ts) walks the MDX syntax tree (mdast) of a page and produces, for each tip:

- an **ID**: `<page>/<section>/<tip>`, e.g. `component/change-detection/zoneless/consider-using-zoneless`, where the last part is the whole tip text slugified. Tips located before the first heading have no section: `<page>/<tip>`. The page of an `index` file is identified by its folder (`http/index.mdx` is the page `http`, so `http/<section>/<tip>`). It is readable and needs no change in the `.mdx` files. Section slugs match the heading anchors of Docusaurus. Duplicates get a `-2` suffix.
- a **hash** of the tip content (ignoring whitespace), used to detect changes between two versions.
- **blocks** (`rule`, `why`, `example`, `text`) so that the user can leave out "Why?" or examples. Examples are code blocks, and lists containing ❌/✅ items (at any depth).
- a Markdown rendering where admonitions become blockquotes and relative links become absolute (`links.ts`), so the text stays usable outside the site.

It also keeps, for each page:
- the **page intro**: everything between the title and the first heading (or the first tip), always exported;
- the **section intro**: the text between a heading and its first tip.

**JSX blocks** (such as `<details>`) are not exported as such: their content is, in a blockquote, and `<summary>` becomes a bold label. Imports, `{…}` expressions, front matter and `mdx-code-block` fences (used by Docusaurus to render components) are ignored.

Pages are parsed with `unified` + `remark-parse` + `remark-mdx` (+ directive, frontmatter and gfm), like Docusaurus does ([`parse.ts`](parse.ts)).

A page is left out of the export data (tree, skill, `llms.txt`) if it has no tip, or if its front matter contains `exclude_from_export: true`.

### 2. The Docusaurus plugin

[`index.ts`](index.ts) is registered in `docusaurus.config.ts` (`plugins: [exportTips]`). Once the docs plugin has loaded all versions (`allContentLoaded`), it builds a **dataset** per version ([`dataset.ts`](dataset.ts)): exportable pages in sidebar order, with their category, sections and tips. Then it:

- stores each dataset as a JSON file (`createData`) and adds one **route** per version: `/ai-export` for the current version, `/21/ai-export`, `/20/ai-export`, … Each route loads only its own version.
- publishes **global data** (`setGlobalData`): for each version, its export route. The navbar item and the version dropdown use it to link to the export page of a version.
- on `postBuild`, writes `llms.txt` (index) and `llms-full.txt` (all tips) for each version in the output folder, e.g. `build/llms.txt` and `build/21/llms.txt`.
- on `postBuild`, publishes the skill containing all the tips of each version, for `npx skills add <url>` ([`well-known.ts`](well-known.ts)): `/.well-known/agent-skills/index.json` and the skill archive `angular-tips-<version>.zip`, following the [Agent Skills discovery](https://github.com/cloudflare/agent-skills-discovery-rfc) proposal. The index gives the SHA-256 of the archive, which the CLI verifies. The archive contains the skill folder itself (`SKILL.md` at its root, no wrapper folder). Each version is published in its own folder (`/21/.well-known/…`), and the current version is also published at the root (`/.well-known/…`) and in `/<current version>/.well-known/…`. So `npx skills add https://ngtips.com` installs the current version, and `https://ngtips.com/21` or `https://ngtips.com/22` a specific one.

These files only exist after `npm run build`, not with `npm start`. They are added to the sitemap with the `createSitemapItems` option of the sitemap plugin in `docusaurus.config.ts`.

**URLs in exports always contain the version number**, also for the current version, which is served at the root of the site (`https://ngtips.com/22/routing` rather than `https://ngtips.com/routing`). This keeps links in exported skills valid when the version is not the current one anymore. For the current version, `docusaurus.config.ts` redirects `/<current version>/…` to `/…` (`@docusaurus/plugin-client-redirects`), see `currentVersion` there.

## Browser (front side)

### Entry points

- **Navbar button** (`ExportNavbarItem`): links to the export page of the version being browsed. On narrow screens it is a regular link of the mobile menu.
- **Version dropdown** (`src/theme/NavbarItem/DocsVersionDropdownNavbarItem.tsx`): on an export page, switching version stays on the export page.

### The export page

[`ExportPage.tsx`](../../src/components/ExportTips/ExportPage.tsx) receives the dataset of the version as a route module. The version always comes from the route, there is no version picker.

- Everything is selected at first.
- [`TipTree.tsx`](../../src/components/ExportTips/TipTree.tsx) is the tri-state tree (category → page → section → tip). Search matches tips, sections, pages and categories.
- The Do / Consider / Avoid checkboxes select or unselect all the tips of a level. Options: "Why?" explanations, code examples, skill name and description.
- Files are built **in the browser** with the pure functions of [`serialize.ts`](../../src/export-tips/serialize.ts), then downloaded through a `Blob` (zip created with `fflate`), or copied to the clipboard ([`browser.ts`](../../src/components/ExportTips/browser.ts)).

### Exported formats

- **Agent skill** (`angular-tips-v<version>.zip`): `SKILL.md` (front matter, how to read the tips, index of references), `references/<page>.md` (one file per page), and `assets/angular-tips.manifest.json`.
- **Single Markdown file**: all selected tips in one file, without manifest.
- **`llms.txt` / `llms-full.txt`**: generated at build time, see above.

### Updating a previous export

The manifest of a skill is `{format, angularVersion, options, tips: [{id, hash}]}`. When the user drops it on the export page ([`import.ts`](../../src/export-tips/import.ts)):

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
- `plugins/export-tips/*.test.ts`: link rewriting, and a check on the real docs of every version (every `**Do|Consider|Avoid**` paragraph is found, IDs are unique, links are absolute).
