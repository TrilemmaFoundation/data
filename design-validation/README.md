# Foundation experience unification — design contract 1.0.0

> **Current navigation (contract 1.1.0):** Data and Playbook now render only
> their local subdomain header. The Foundation header is not imported by either
> app. The common footer remains. The double-header screenshots and validation
> below are historical evidence from the original 1.0.0 migration.

Implemented September 5, 2026. The canonical reference is the rendered Foundation
landing at `website_v2` revision `c6b1b7da2d8ca4c3c1d53b4912a91f45de9e0b1e`.
The applications remain separate repositories with independent builds and releases.

## Design and implementation

The versioned [contract](../src/design/README.md) contains portable CSS tokens,
shared chrome styles, navigation destinations, interaction rules, and SHA-256
checksums. `npm run check:design` verifies local bytes and semantic framework
mappings. For a coordinated release, run this from any app:

```sh
node scripts/check-design-contract.mjs --peers /path/to/other-app /path/to/third-app
```

The Foundation React adapter retains its existing shell. Data uses Next links and
server-rendered page content with a client navigation adapter. Playbook uses the
native Docusaurus routers, sidebars, search index, and document generators. Each
app vendors its own contract; no sibling runtime imports or component package is
required. Playbook's browser suite is also part of its CI workflow.

| Element | Verified treatment |
| --- | --- |
| Content / text | Paper `#F6F5F0` / ink `#101521`; white cards |
| Feature panels | Navy `#1E1E44` / paper text (legacy styling, pending the page restyle) |
| Primary button | Gold `#E3B656` / indigo `#1501A6`; gold-hover `#D4A645` on hover |
| Secondary button | Transparent with a 1px ink outline; tint on hover |
| Focus | Blue `#3C57F6` on light content; gold on the dark footer |
| Typography | Poppins headings and Inter body (contract fonts); monospace code |
| Shape | 8px controls, 14px cards; 44px minimum controls |
| Navigation | Dark Trilemma Foundation logo centered in the header and grouped site links; local Data/Playbook row |
| Reading | Light content, consistent heading rhythm, independently scrollable code |

The primary hover pair measures approximately **5.13:1**, correcting the previous
2.75:1 pair. Essential native field borders use azure. Selected Playbook sidebar
text uses navy, avoiding low contrast on the tinted selected background. Code
highlighting uses the same semantic palette in both saved Docusaurus theme modes.

## Coverage

[The route inventory](routes.json) is derived from the actual React router and role
catalog, or the fresh static HTML output. It includes all generated documentation
plugin instances, mirrors, author and tag pages, dataset guides, and fallback
probes. Generated files and public content formats were not edited to apply styles.

| Surface | Route smoke coverage | Representative visual / interaction coverage |
| --- | --- | --- |
| Foundation | 16 routes, including redirect and invalid-role/unknown-route probes | Landing, projects, People, opportunities and all four roles, mentorship, legal prose, fallbacks |
| Data | 178 static HTML routes; additionally all 159 dataset guides checked for mobile overflow | Catalog, filters/sort/pagination/history, collections, themes, guide variants, contribution studio, 404 |
| Playbook | 51 generated HTML routes | Home, human/agent docs and mirrors, templates, archetypes, standards, contribution, showcase, authors, search, 404 |

Chromium covers widths 320, 390, 768, 1023, 1024, 1280, and 1536px. Short-screen
checks cover 1024×600 for Foundation and mobile landscape menus. Firefox and WebKit
cover representative layouts and interactions. Text is tested at 200% scaling,
with narrow reflow, keyboard navigation, and reduced motion. This is automated
text scaling, not a claim that browser chrome zoom was manually exercised on every
route. Full route smoke coverage is broader than the representative screenshot set.

State checks include focus, disclosure/drawer opening and closing, focus restoration,
background isolation, selected/disabled controls, empty results, pagination/history,
loading, failed requests and retry, validation, successful mocked submissions,
clipboard success/failure, contribution download failure, and long content.
Application submissions use intercepted endpoints; no real applications were sent.

Existing lazy-loading checks and Data asset/input-latency budgets are retained.
Axe checks cover Data's catalog, mobile menu/filter dialog and reading/form families,
and Playbook's reading, search, feature, sidebar and code surfaces. Automated
accessibility checks supplement the visual/keyboard checks; they do not establish
that every possible content combination has been manually reviewed.

## Release and rollback

The current changes are local and uncommitted. Production deployment is separate.
Release each repository using its normal workflow after checking contract parity.
Retain each previous deployment artifact for rollback; no data migration, API
payload change, dataset schema change, or machine-readable document change is
required. The `2026` app is outside this work.

Run fresh builds before capturing screenshots. The optional `REFERENCE_URL`
environment variable enables comparisons against a served archive of the recorded
original revision. It is only a browser-test input and is never used at runtime.

## Data changes and evidence

Discovery follows introduction → stationary search/filter controls → results →
Build Path recommendations. Clear-filter feedback is also below the controls, so
it cannot move a focused search field. Local navigation and table headers use the
measured complete shell height. Build Paths use navy feature cards; guides and
metadata remain on light reading surfaces. Guide instructions use 16px prose.

Contribution selectors reflow at 200% text in Firefox and WebKit. Clipboard and
download failures preserve the draft and announce recovery instructions. The
original Foundation wordmark integrity assertion remains alongside new palette
mapping assertions. Metadata, source links, notebook actions and URL state remain.

![Original catalog, mobile](images/catalog-before-390.png)
![Updated catalog, mobile](images/catalog-after-390.png)
![Original catalog, desktop](images/catalog-before-1280.png)
![Updated catalog, desktop](images/catalog-after-1280.png)

Validation: `npm run lint`; `npm test` (533 tests); `npm run build` (includes types);
Playwright route/family/accessibility/performance suite. The final lint/unit/build
run used Node 22.18.0. The existing rapid-filter tests were repeated five times
while investigating one intermittent earlier run; all ten repetitions passed.

Final browser result: **79 passed**, 10 intentionally skipped browser-duplicate cases. See [validation summary](results.json).

## UI Fix follow-up

See the [UI Fix follow-up](ui-fix-follow-up.md) for the subsequent rendered audit,
additional repairs, and validation scope. The screenshots above record the initial
unification pass; the follow-up evidence records later corrections.
