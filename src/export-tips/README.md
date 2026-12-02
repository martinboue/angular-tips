# export-tips

Core of the "export for AI" feature: it turns the tips of the documentation into files for AI agents, and reads them back to update an old export.

It is **plain TypeScript with no dependency on Docusaurus or React**. It runs in two places, which is why it lives apart from the plugin and the components:

- **at build time** (Node.js), in [`plugins/export-tips`](../../plugins/export-tips), to read the `.mdx` files and write `llms.txt` and the skill published for `npx skills add`;
- **in the browser**, in [`src/components/ExportTips`](../components/ExportTips), to build the downloads and read an imported manifest.

The same code builds the files in both places, so what is published and what a user downloads always follow the same rules.

For the whole picture (what is built when, what runs in the browser), see the [feature README](../../plugins/export-tips/README.md).

## Files

| File | Used by | Role |
| --- | --- | --- |
| [`types.ts`](types.ts) | everything | The data model: a page (`DocTips`) has an intro, tips located before any heading, and sections, each with tips. A tip (`Tip`) has an ID, a level (Do / Consider / Avoid), a content hash and its blocks (`rule`, `why`, `example`, `text`). Also the export options and the manifest. |
| [`collect.ts`](collect.ts) | build | Reads the MDX syntax tree of a page and finds its tips, sections and intros. Builds the tip IDs, converts admonitions and JSX blocks to Markdown quotes, and rewrites links. |
| [`doc-id.ts`](doc-id.ts) | build | Page ID from the path of a file, e.g. `docs/http/index.mdx` is `http`. |
| [`text.ts`](text.ts) | both | Slugs for headings and rules, the content hash of a tip, and a token estimate. |
| [`serialize.ts`](serialize.ts) | both | Writes the outputs from the selected tips: the single Markdown file, the files of an agent skill (`SKILL.md`, `references/`, manifest) and the `llms.txt` index. |
| [`import.ts`](import.ts) | browser | Reads the `angular-tips.manifest.json` of a previous skill and compares its tips with the current ones, by ID and hash. |

The flow is: **collect** (MDX to tips) → **serialize** (selected tips to files) → **import** (a previous manifest back to a selection).

## Rules to keep in mind

- **A tip** is a top-level paragraph starting with `**Do**`, `**Consider**` or `**Avoid**`. It owns everything up to the next tip or heading.
- **Tip IDs** are `<page>/<section>/<rule>`, or `<page>/<rule>` before any heading. Every exported skill refers to them, so changing how they are built makes old skills unrecognized.
- **Hashes** cover the source of a tip. A change to how tips are parsed changes hashes, and an imported skill then shows those tips as "not found".
- **Nothing here may use browser or Node-only APIs.** The Node-only parts (reading files, parsing MDX, zip and hashing for the published skill) are in `plugins/export-tips`.
