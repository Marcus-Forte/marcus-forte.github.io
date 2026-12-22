# AGENTS.md

Marcus Forte's personal site and CV: a static [Astro](https://astro.build) site deployed to GitHub Pages at <https://marcus-forte.github.io/>.

## Commands

- `npm install` (or `npm ci`): install dependencies. Node is pinned in `.nvmrc` (26; `package.json` requires `>=26`). Run `nvm use` first.
- `npm run dev`: dev server on port 4321, bound to all interfaces (`--host`).
- `npm run build`: runs `astro check` (type-checks `.astro` and `.ts` under the strict tsconfig) and then `astro build` into `dist/`. There are no tests or linter; this build is the check. Run it after every change.
- `npm run preview`: serve the built `dist/`.
- Formatting is Prettier with `printWidth: 120` and `objectWrap: "collapse"` (`.prettierrc.json`).

## Deployment

Pushing to `main` deploys: `.github/workflows/deploy.yml` runs `npm ci && npm run build` and publishes `dist/` with `actions/deploy-pages`. `dist/` is git-ignored; never commit it. A type error in `astro check` fails the deploy.

## Architecture

All content is data; pages only render it.

- The site is a single landing page: `src/pages/index.astro` renders the hero, About and Professional Experience, then the sections in `src/components/sections/` (Education, Skills, Milestones, Publications, PersonalProjects, Contact). Each section's `id` is its nav target (`/#education`, ...), so nav clicks only scroll. Only the project detail pages and the 404 are separate pages. The old per-tab URLs (`/education`, ...) redirect to their anchors through `redirects` in `astro.config.mjs`. When you add a section, update `index.astro` and the nav in `BaseLayout.astro`.
- `src/data/icv.ts` defines the CV schema (`CurriculumVitae`, `Project`, `PersonalProject`, `Skill`, `Publication`, ...). `Project` is generic over the skill-ID type.
- `src/data/marcus.ts` holds the actual content: the `skills` array (`as const`), `MarcusSkillId` derived from it, the `projects` and `personalProjects` lists, and the exported `cv: CurriculumVitae<MarcusSkillId>`. Because project `skills` are typed as `MarcusSkillId[]`, an unknown skill ID is a build error. Add the skill to `skills` first.
- To edit or add content, change `src/data/marcus.ts`. Each project's `id` becomes its URL: `src/pages/projects/[id].astro` and `src/pages/personal-projects/[id].astro` build one static page per entry through `getStaticPaths`. A personal project can have a `demo` link. Images and logos are referenced by absolute paths such as `/sioux.png` and stored in `public/`.
- Text fields (`description`, `responsabilities`, ...) may contain line breaks or inline `<br />`/HTML. Pages render them with `textToHtmlBreaks` (`src/utils/text.ts`), and the PDF strips the markup.
- `src/utils/timeline.ts` (`buildTimeline`) lays out `cv.projects` as a git-graph-style lane timeline on the home page. It parses `period` strings in the form `"MM/YYYY - MM/YYYY"` or `"MM/YYYY - Current"`; keep that format. Projects flagged `secondary: true` (side work such as the PhD) are left out of that timeline and shown in their own "Side Quests" timeline as compact cards with their one-line `summary`: to the right of the main timeline from 1360px, below it on narrower screens. Both timelines render their lanes with `src/components/LaneGraph.astro`.
- PDF export runs entirely in the browser. `BaseLayout.astro` serialises `{ cv, skillKinds, photoUrl }` into the hidden `#pdf-cv-data` element on every page. The nav's `[data-export-pdf]` button opens the `[data-export-dialog]` theme picker (dark or light). `src/scripts/pdf-export.ts` then lazy-loads `pdfmake` and builds the CV PDF from `PALETTES[theme]`, with the circle-cropped photo and contacts in the header. Main projects are listed newest first, and `secondary` projects go in a compact "Side Quests" section. `?export`, `?export=light` or `?export&theme=light` trigger a download on page load. The script works on untyped JSON and keeps its own copy of the text helpers (the bundled Roboto font lacks some glyphs such as `→`, which it replaces). When you add or rename a CV field, update both the Astro pages and `pdf-export.ts`.
- All styling is in `src/styles/global.css`, imported by `BaseLayout.astro`. The nav links are hard-coded in that layout.

## Stray files

The root `style.css` and `CV Marcus Forte.md` are not used by the build, and `src/components/LaneGraph.astro` is empty. `README.md` still says Node `>=22.12.0`, but `.nvmrc` and `package.json` say 26.
