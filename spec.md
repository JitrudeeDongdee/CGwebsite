# CGwebsite — house-design plan drawing engine

## Architecture
- Vite + React 19 + react-three-fiber (three.js) SPA, TypeScript, oxlint.
- Package manager: **pnpm** (pinned via `packageManager` field, `pnpm-lock.yaml` committed). npm/yarn lockfiles must not be reintroduced.
- **MUI (Material-UI) is installed and in use** for all UI chrome (`@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled`), driven by a custom theme. The r3f canvas layers are NOT MUI — they read theme colours via `useTheme().scene` (see Theming).
- **Routing**: `react-router-dom` v7 with two routes — `/` (Designer) and `/admin` (Leads back-office); unknown paths redirect to `/`. Mounted in `main.tsx` as `AppThemeProvider > BrowserRouter > App`.
- **i18n**: `i18next` + `react-i18next` + browser language detector. Detection is **`localStorage` only** (`cg:language`) — the site opens in Thai for every first-time visitor whatever the browser language is; adding `navigator` back would open it in English for English browsers. Two languages, **Thai (default/fallback)** and **English**, both fully populated (140 leaf keys each, 15 top-level groups, in exact sync). All user-facing strings go through `t(...)`. Language persisted in localStorage key `cg:language`.

## Product requirements (stated by user) — status
- **Bilingual (Thai + English).** ✅ Implemented. Thai is the default/fallback; English confirmed as the second language. i18n layer is in from the start, no hardcoded UI strings.
- **Dark/light theme.** ✅ Implemented via `AppThemeProvider` — a `ThemePreference` of `system | light | dark`; `system` follows `useMediaQuery('(prefers-color-scheme: dark)')`, the other two are explicit overrides. **The default is `light` for a first-time visitor regardless of the OS setting** (`DEFAULT_PREFERENCE`); every choice, `system` included, is persisted in `cg:theme-preference` (an empty key now means "hasn't chosen", not "follow the OS"). three.js material/grid colours are themed **separately** from the MUI/DOM side via `sceneColors[mode]`.
- **2D view looks like a real architectural floor plan.** ✅ Mitered double-line wall poché, dimension strings with measurements, door swing arcs / window glazing symbols, room-area labels — not the old debug thin-lines-and-dots look.
- **3D view stays simple and structural.** ✅ Implemented (`scene3d/`), and **substantially upgraded 2026-11-07** (see "3D view — realism pass"): patterned finishes, real window/door units, eaves and fascia, two storeys, furniture, a cutaway. Still a readable impression rather than a photoreal render.

## Source layout

### `src/drawing/` — pure state/geometry (no three.js; only `useDrawingState.ts` imports React, only `state.ts` calls `crypto.randomUUID()`)
- `types.ts` — `Point`, `DrawNode`, `DrawWall` (`thickness?`), `DrawOpening` (door/window, bound to a wall by `offset` along it), `DrawFixture` (column/furniture, `nodeId?` links junction columns), `DrawRoomLabel` (name stamped at a point), `DrawingState`, `SnapTarget`.
- `tools.ts` — `ToolMode` union: `select | draw | opening{kind,width} | fixture{kind}`; `SELECT_TOOL`, `DRAW_TOOL`.
- `geometry.ts` — `GRID_SIZE=0.5`, `SNAP_THRESHOLD=0.35`, `NODE_HIT_RADIUS=0.35`, `WALL_HIT_DISTANCE=0.35`; `snapToGrid`, `distanceToSegment`, `findNodeAt`, `findWallAt`, `findSnapTarget`, `polygonArea` (shoelace), `findClosedLoop` (DFS single-cycle).
- `rooms.ts` — **`findRooms(state): PlanFaces`** — half-edge planar-graph face traversal → `{ rooms: Room[], totalArea, exteriorWallIds: Set }`. This is the real multi-room area engine (the old single-loop `findClosedLoop` still exists but rooms are now derived from faces). `pointInPolygon` ray-casting.
- `wallOutline.ts` — `EXTERIOR_WALL_THICKNESS=0.2`, `INTERIOR_WALL_THICKNESS=0.1`, `DEFAULT_WALL_THICKNESS=0.1`; `computeWallOutlines` turns centrelines into mitered filled poché bands (miter limit 4, square end-caps).
- `openings.ts` — `OPENING_PRESETS` (door 0.8/0.9, window 1.0/1.5 m); `placeOpenings` resolves offsets to world geometry; `offsetAlongWall`, `findOpeningAt`.
- `fixtures.ts` — `FIXTURE_CATALOG` with real sizes (column 0.2×0.2 solid; beds, sofa, table, kitchen, toilet, sink as outlines); `fixtureSpec`, `findFixtureAt` (rotated-footprint hit test).
- `materials.ts` — flat-colour surface palettes for 3D: `WALL_MATERIALS`, `FRAME_MATERIALS`, `ROOF_MATERIALS` + `*_SURFACE` records and `GLASS_SURFACE` (`{color,roughness,metalness,opacity}`).
- `roof.ts` — `ROOF_SHAPES = ['gable','hip','shed','flat']`, `ROOF_OVERHANG=0.4`, `ROOF_RISE=1.2`; `buildRoof(bounds, shape, eaves)` → flat triangle vertex list.
- `building3d.ts` — `WALL_HEIGHT=2.7`, `DOOR_HEIGHT=2.0`, `WINDOW_SILL=0.9`, `WINDOW_HEIGHT=1.2`; `buildBuilding3D(state, exteriorWallIds)` splits each wall along its length around openings (solids + headers + sills), returns `{ walls, panels, bounds }`. Split-not-CSG.
- `state.ts` — immutable reducers: `createInitialState`, `commitWall`, `moveNode`/`finishNodeMove` (snap + merge onto target), `deleteWall`/`deleteNode` (drop orphans), `duplicateWall`, `addOpening`/`deleteOpening`, `loadPlan`, `moveWall`/`finishWallMove` (sideways drag along normal), `setRoomLabel`, `addFixture`/`moveFixture`/`rotateFixture`/`deleteFixture`. Private `syncStructuralColumns` keeps one column per junction.
- `templates.ts` — `PLAN_TEMPLATES`: four starter plans (`studio-6x4`, `one-bed-6x6`, `two-bed-8x6`, `shop-6x8`), each a closed, furnished, planarized footprint centred on origin. Junction columns added later by `loadPlan`.
- `useDrawingState.ts` — React hook wrapping the above with **undo/redo history** (`MAX_HISTORY=50`, `commit` vs `amend` for live drags). Public surface (see Data Contracts).

### `src/scene/` — 2D top-down r3f view layer (orthographic, locked top-down)
- `DrawingCanvas.tsx` — wiring hub: owns `<Canvas orthographic>` (pos `[0,20,0]`, zoom 38), calls `useInteraction`, toggles `OrbitControls.enabled` imperatively on pointer down/up, right-click cancels in-progress wall else context menu. Renders grid, `GroundPlane`, `WallsView`, `OpeningsView`, `FixturesView`, `GhostPreview`, `RoomAreaLabels`, `DimensionStrings`, `NodesView`, `DraftWallView`, `SnapIndicator`.
- `useInteraction.ts` — pointer-gesture state machine; CAD-style **click-to-place** wall drawing, drag-to-move for nodes/fixtures/walls (`DRAG_THRESHOLD=0.08` distinguishes click vs drag), placement dispatch by `tool.type`.
- `GroundPlane.tsx` — single invisible input surface; every pointer event → one plan-space `{x,y}` via `onDown/onMove/onUp/onContextMenu`; handles pointer capture (uses `e.nativeEvent.target`).
- `CameraControls.tsx` — OrbitControls for pan + pinch-zoom only, `enableRotate={false}`, arrow-key panning; `enabled` toggled imperatively via ref.
- `CameraFit.tsx` — on `token` change, frames the whole plan (`MARGIN=2.5`).
- `WallsView` / `NodesView` / `OpeningsView` / `FixturesView` — render poché walls, corner nodes, door/window symbols, furniture/column plan symbols.
- `DraftWallView` / `SnapIndicator` / `GhostPreview` — rubber-band preview, snap ring, translucent placement ghost.
- `DimensionLabel` / `DimensionStrings` — per-wall length text + overall building width/depth dimension runs (drafting convention).
- `RoomAreaLabels.tsx` — room name + area at each centroid as **DOM** (drei `<Html>`) so Thai glyphs render; colours reach it via CSS vars `--room-label-name` / `--room-label-area` injected by `AppThemeProvider`.

### `src/scene3d/Scene3D.tsx` — 3D massing view
Own perspective `<Canvas shadows>` (fov 45), free orbit (`maxPolarAngle ≈ π/2.05`), hemisphere + shadow-casting directional light. Turns the 2D plan into 3D via `buildBuilding3D`; walls/openings as boxes (windows → `GLASS_SURFACE`), roof as `buildRoof` BufferGeometry. Props: `{ state, exteriorWallIds, options: Building3DOptions }` where `Building3DOptions = { roof: RoofShape; wall: WallMaterial; frame: FrameMaterial; roofMaterial: RoofMaterial }`.

### `src/ui/` — MUI chrome (all MUI; most use i18n)
`ToolSidebar` (templates + opening presets + fixture catalog palette), `BottomToolbar` (select/draw + undo/redo/fit), `Building3DPanel` (roof shape + roof/wall/frame materials), `RoofPreview` / `ItemPreview` (inline SVG thumbnails), `AreaSummary`, `EstimatePanel` (grade toggle + price breakdown + disclaimer), `CanvasContextMenu`, `RoomNameDialog`, `LeadFormDialog`, `LanguageSwitcher`, `SettingsMenu` (theme preference).

### `src/pages/`
- `DesignerPage.tsx` — main composition: `useDrawingState()` + local state for `tool`, `grade`, `view: 'plan' | 'three'`, `building3d` options, context menu, lead form, `fitToken`. Layout: `ToolSidebar` | canvas (2D `DrawingCanvas` or 3D `Scene3D`) | right panel (`Building3DPanel` in 3D, `AreaSummary`, `EstimatePanel`). Computes `estimate` via `estimatePrice`, persists leads via `leadRepository`. Global keydown: Escape (cancel), Cmd/Ctrl+Z / Shift undo-redo. **Both side panels collapse (2026-11-08)**: `ToolSidebar` (232px) and the area/price column (288px) cost 520px of a fixed-height layout, which is most of a small laptop — so each has a chevron handle pinned to the canvas edge (`PanelHandle`), vertically centred because the top-left corner is the plan/3D toggle and the bottom holds the hint text and `BottomToolbar`. State is per visitor in `cg:designer-tools-panel` / `cg:designer-info-panel` (try/catch — blocked site data throws), and the default when nothing is stored is **closed below the `lg` breakpoint, open at or above it**. Read in the `useState` initialiser, not an effect: starting open and snapping shut after mount would reflow the canvas and re-fit the plan on every load. ⚠️ With the right panel shut in 3D view, `Building3DPanel` (roof/material controls) is behind the handle — that is the trade, and the handle stays visible.
- `AdminPage.tsx` — leads back-office: MUI `Table` of leads from `leadRepository.list()`, inline status `Select` (`LEAD_STATUSES`) persisted via `updateStatus`, localStorage notice.

### `src/pricing/`
- `types.ts` — `MATERIAL_GRADES = ['economy','standard','premium']`; `PriceConfig` (currency, `pricePerSqm` per grade, `openingPrice` per kind); `PriceEstimate`.
- `estimate.ts` — `estimatePrice(areaSqm, grade, config, openings)` → `PriceEstimate | null` (null when area ≤ 0/non-finite). `total = areaCost + openingsCost`. Furniture/floors/roof/parking deliberately excluded (Phase 2). `formatCurrency` via `Intl.NumberFormat`.
- `config.ts` — **PLACEHOLDER** rates (`PLACEHOLDER_PRICE_CONFIG`, not real company pricing): THB, per-sqm economy 12,000 / standard 18,000 / premium 25,000; door 8,000 / window 6,000. Persisted in localStorage `cg:price-config`.

### `src/leads/`
- `types.ts` — `LEAD_STATUSES = ['new','contacted','won','lost']`; `LeadContact` (name/phone/email/province/timeline); `Lead` (id, contact, status, createdAt, frozen `plan` snapshot, grade, estimate); `LeadRepository` interface (all async, so a Supabase backend can drop in later).
- `localStorageRepository.ts` — `LocalStorageLeadRepository` on key `cg:leads`; `list` sorts by `createdAt` desc; singleton `leadRepository`.

### `src/theme/`
- `palette.ts` — `brand` tokens: `blueprint` (deep blue, primary), `terracotta` (clay, secondary), `neutral` (warm paper); plus `sceneColors` (separate light/dark sets for three.js — real hex, since materials can't use CSS vars).
- `theme.ts` — `buildTheme(mode)` augments MUI `Theme` with `scene: SceneColors`; maps brand → MUI palette; Thai-capable font stack (IBM Plex Sans Thai Looped → Noto Sans Thai → system); `borderRadius: 8`; buttons `textTransform:none`, `disableElevation`.
- `AppThemeProvider.tsx` — see Theming above; exposes `useThemeMode()`.

## Data Contracts
- `DrawingState = { nodes: Record<string, DrawNode>, walls: DrawWall[], openings: DrawOpening[], fixtures: DrawFixture[], roomLabels: DrawRoomLabel[] }` — shared between `drawing/` and every `scene/`, `scene3d/` consumer. Also the frozen `Lead.plan` snapshot shape. Do not change without checking all consumers.
- `useDrawingState()` returns: read state (`state`, `roomArea`, `rooms`, `exteriorWallIds`); wall ops (`addWall`, `removeWall`, `copyWall`, `dragWallBy`, `finalizeWallMove`); node ops (`beginNodeDrag`, `updateNodePosition`, `finalizeNodeMove`, `removeNode`); opening ops (`placeOpening`, `removeOpening`); fixture ops (`placeFixture`, `updateFixturePosition`, `finalizeFixtureMove`, `turnFixture`, `removeFixture`); plan/room ops (`applyTemplate`, `nameRoom`, `clearAll`); history (`undo`, `redo`, `canUndo`, `canRedo`). Live drags use `*Position`/`dragWallBy` (amend, no undo step) then a `finalize*` (one undo step).
- `useInteraction(options)` where `options` carries `state`, `tool`, and all the drawing-state callbacks above → `{ draft, moveSnap, cursor, isDrawing, onDown, onMove, onUp, cancelDrawing }`. `GroundPlane` and `DrawingCanvas` depend on this exact shape.
- Pointer input into `useInteraction` is a normalized `Point` (`{x,y}` world/grid units, not screen px) — produced by `GroundPlane`'s raycast, one code path for mouse and touch.
- `Building3DOptions = { roof, pitch, storeys, wall, wallColor, frame, roofMaterial, roofColor, showRoof, furniture }` — shared between `DesignerPage`, `Building3DPanel`, `Scene3D`. Colours are hex strings from `WALL_COLORS` / `ROOF_COLORS`; `storeys` is 1 or 2; `showRoof: false` is the cutaway.
- `PriceEstimate` / `PriceConfig` — shared between `pricing/`, `EstimatePanel`, and `Lead.estimate`.

## Done
- **Full 2D plan editor**: CAD click-to-place wall drawing with grid + node + wall-midpoint snapping; node/wall/fixture drag-to-move; connected walls follow moved corners; snap-merge joins corners at a shared node.
- **Architectural floor-plan look**: mitered poché walls (0.2 exterior / 0.1 interior), overall dimension strings, per-wall length labels, door swing arcs, window glazing.
- **Multi-room area detection** via half-edge face traversal (`findRooms`) — total + per-room area, exterior-wall set derived from the outer face. (Supersedes the spike's single-loop-only limitation.)
- **Openings**: doors/windows bound to walls by offset, preset widths, survive wall moves/stretches.
- **Fixtures**: furniture + structural columns; junction columns auto-synced to corners.
- **Room names**: stamped at a point, rename/clear via dialog + context menu.
- **Templates**: four furnished starter plans, auto-framed on load.
- **3D view**: extruded walls, punched door/window panels, parametric roof (gable/hip/shed/flat), wall/frame/roof material choices, free orbit.
- **Undo/redo** across all edits (50-step history, live-drag aware).
- **Pricing estimate**: area × grade rate + opening costs (placeholder THB rates), formatted, with disclaimer.
- **Leads**: lead-capture dialog → localStorage repo → admin table with editable status.
- **Theming**: MUI custom theme, brand palette, dark/light following OS with manual override; three.js scene colours themed separately.
- **i18n**: Thai (default) + English, fully translated, language switcher.
- **MUI**: installed and used for all chrome.
- **Plan gallery + file import/export**: `src/ui/PlanGallery.tsx` (scroll strip below the canvas) lists built-in templates + drop-in plans fetched from `public/plans/manifest.json`. `src/drawing/planFile.ts` defines the portable `PlanFile` format (`cg-house-plan` v1 wrapping `DrawingState`) + `parsePlanFile`/`planFileToJson`; upload (JSON) and download are gated behind sign-in. Gallery cards preview each plan as an **isometric 2.5D massing thumbnail** (`IsoThumbnail` in `ItemPreview.tsx`), not a flat plan.
- **Mock auth**: `src/auth/AuthProvider.tsx` — localStorage `cg:session`, `requireAuth(action)` gate + app-wide dialog; gates download/upload/send-to-team. **NOT real security** — placeholder until a real provider lands (Supabase Auth chosen).
- **Login/Sign-up page** (`/login`, `src/pages/LoginPage.tsx`): visual-only email + Google + Facebook sign in/up UI; buttons are clickable but non-functional (surface a "preview mode" notice). Real wiring deferred.
- Package manager is pnpm; `pnpm run build` passes (see Current state).
- Four pointer-race/coordinate bugs from the spike are fixed and documented in `MEMORY.md` (template CSS offset, R3F `e.target`, OrbitControls-vs-React-prop race, `useInteraction` stale-state race).

### `src/content/` — editable site content (not code)
- **`contact.json` — the ONE place to edit contact channels.** An array of `{ kind: 'phone'|'line'|'email'|'facebook'|'address', value, url? }` where `value` is one string (phone/email/LINE id) or a `{ th, en }` pair for text that must be translated (the address); `contact.ts` types it and derives the link (`tel:` for a phone with ≥6 digits, `mailto:` for an email, and line/address only when the entry carries an explicit `url` — we never invent a LINE or map URL) plus the i18n label key `mkt.contact.<kind>Label`. Values of `-` / `—` / empty count as "not filled in yet": never linked, and hidden from the footer. A channel may also carry an optional `label: {th,en}` that overrides the kind's default — needed as soon as a kind repeats, because two rows both reading "โทร" tell a visitor nothing about which number to try first (the backup phone and backup e-mail added 2026-10-03 use it). ⚠️ Both renderers used the **label as the React key**, which silently collides once a kind appears twice; the contact page now keys on `${kind}-${index}`. Read by the marketing **footer** and the **contact page** (icons + clickable values). Changing a number/email here updates both. On the **contact page** the icon tiles are the site's primary red, except **LINE (`#06C755` green)** and **Facebook (`#1877F2` blue)**, which carry their own brand colour (icon stays white); LINE uses an inline brand glyph since MUI has no LINE icon.
  - **Two addresses as of 2026-12-14** — the company opened a second physical location, a city-centre **storefront** (`ต.สะเดียง อ.เมืองเพชรบูรณ์`, geo 16.4260215/101.1644312, map `https://maps.app.goo.gl/DVZVLkCJ2ECfDEAB9`, phone `081-887-5231` same as HQ, hours **every day 08:00–18:00**) selling **furniture + electrical appliances**, alongside the HQ warehouse/office (`ต.บ้านโตก`, Mon–Sat 08:00–17:00). Both `address` channels carry a `label` override (HQ "สำนักงานใหญ่ / โกดังโชว์บ้านน็อคดาวน์", branch "หน้าร้าน สาขาตัวเมือง (เฟอร์นิเจอร์ + เครื่องใช้ไฟฟ้า)") per the repeat-kind rule above, and each links to its own map pin. The storefront has **no house number/road** — tambon + area + the map pin only, never an invented street (Plus code `C5G7+CQ3`). Verified in the browser: footer and `/contact` both render the two addresses with working, distinct map links and no key collision.

### SEO files
- **`scripts/generate-seo-files.mjs`** (runs as npm `prebuild`, also `pnpm run seo`) writes `public/robots.txt` + `public/sitemap.xml`. Routes come from the app + **the live catalogue in Supabase**: the `/home/:service` pages (canonical — `/` and `/home` only redirect, so they're deliberately not listed), `/products` + every published product, `/portfolio` + every published project, `/community`, `/about`, `/contact`, `/design`. It no longer Disallows anything on a production build — the private screens are kept out by `X-Robots-Tag: noindex` instead (see "Private screens" below).
- ⚠️ **It used to regex the seed arrays in `src/catalog/*.ts`, and rotted silently.** Those stopped being the catalogue when content moved into Supabase; measured 2026-10-06 the sitemap advertised **7 project URLs that 404** and omitted **all 20 real projects** (25 URLs total, now 54). Reading the live data is the only version of this that stays true.
- Reads with the **anon key**, never the service key: RLS then returns exactly the published rows a visitor can see, so an unpublished draft cannot reach the index through a `.eq('published', true)` that someone forgets. The build env already carries both `VITE_SUPABASE_*` vars for the bundle.
- `lastmod` is each row's own `updated_at` (kept current by the `touch_updated_at` trigger), emitted as a **full W3C datetime** — truncating to a bare date would shift a row edited in the Thai evening back a day, since the column is UTC and local time is +07. Listing pages (`/products`, `/portfolio`, `/community`) take the newest `updated_at` of what they list; static pages take the build date.
- **Four build modes, all verified:** no `SITE_URL`/`CF_PAGES_URL` → robots only, no sitemap; a preview branch → `Disallow: /`, no sitemap; `SITE_URL` set but **Supabase not configured** → robots only plus a warning naming why; Supabase configured but unreachable → **the build fails** (exit 1, no file written) rather than publishing a sitemap from a fallback that would be wrong for months.
- The origin is **`SITE_URL`** — the same env var `vite.config.ts` uses for og:url/og:image. Without it robots.txt is still written but **the sitemap is skipped** (and a stale one deleted): guessed absolute URLs are worse than none. Build for real with `SITE_URL=https://<domain> pnpm run build`.
- `tsconfig.node.json` uses `module: esnext` + `moduleResolution: bundler` so `vite.config.ts` can import from `src/` (Vite bundles the config itself).
- **Open Graph / Twitter cards** — the `tdd-site-meta` plugin in `vite.config.ts` injects them into `index.html` at build: `og:type/site_name/locale(+alternate)/title/description`, `twitter:card=summary_large_image` + title/description always; `og:url`, `og:image` (+`width/height/alt`) and `twitter:image` only when `SITE_URL` is set. Title/description are **read back out of `index.html`** so the card and the search result can't drift apart. The share image is `public/brand/og-card.png` (1200×630, blueprint-grid card with the shield + Thai tagline) — regenerate with `pnpm run og` (`scripts/make-og-card.py`, Pillow; not part of the build, output committed).
- ~~Because this is a client-rendered SPA, these tags are site-wide~~ — **superseded 2026-10-06 by prerendering** (below). `index.html` is still the fallback for routes that are not prerendered.

### IndexNow auto-ping on production deploy — `scripts/ping-indexnow.mjs` (2026-12-14)
The sitemap tells crawlers what changed, but only when they next come by. **IndexNow** is a push:
one POST to `api.indexnow.org` and the participating engines fetch the listed URLs within
minutes/hours instead of days. ⚠️ **IndexNow covers Bing, Yandex, Seznam and Naver — NOT Google.**
Google is not a participant and has no general-purpose submit API (its Indexing API is
JobPosting/BroadcastEvent only); Google is still reached the way it always was, via the sitemap's
`<lastmod>` and Search Console. One submission to `api.indexnow.org` propagates to every participant,
so we submit once.
- **Key file** `public/<key>.txt` (`public/a7f3c9e1b4d28650f1e3a9c7d5b20486.txt`): the body is exactly
  the 32-hex key, and the key is also the file's stem, so it deploys to
  `https://thaidongdee.com/a7f3c9e1b4d28650f1e3a9c7d5b20486.txt` for ownership verification. This is a
  **public verification file by design, not a secret** — committing it is correct. ⚠️ It must stay
  committed and must NOT be swept by a gitignore rule (checked: it isn't; `public/sitemap.xml` is the
  only ignored thing under `public/`). The key in `ping-indexnow.mjs` (`KEY`) and this file must stay
  in step.
- **`scripts/ping-indexnow.mjs`** (ESM, dependency-free `fetch`, Node 18+) runs as **`postbuild`**, so
  it fires after `dist/` and the sitemap exist. It reads the built sitemap (`dist/sitemap.xml`, then
  `public/sitemap.xml`), parses the `<loc>` tags — **not** a rebuilt route list, so it can't drift from
  what was published — filters to our own host (IndexNow rejects a mixed-host list), and POSTs
  `{host,key,keyLocation,urlList}`. Origin logic is the SEO script's: `SITE_URL` wins, else the stable
  `<project>.pages.dev` from `CF_PAGES_URL` (the per-deployment label stripped).
- **Production only**, detected like the SEO script: `CF_PAGES_BRANCH`/`WORKERS_CI_BRANCH` === `main`.
  A preview or local build (no branch var, or a non-main branch) **skips with a printed notice** rather
  than pinging the preview host or nothing. `pnpm run indexnow -- --dry-run` parses and reports without
  POSTing.
- **Best-effort, non-negotiable safety shape** (same rule as the Deploy-Fail-Log logger): the whole
  script is wrapped in try/catch and **always `process.exit(0)`**. A missing key, no `SITE_URL`, a
  missing/empty sitemap, a network error or a non-2xx response each print one line and exit 0 — it is
  impossible for this step to fail or meaningfully slow the build. No new runtime dependencies.
- **Minor accepted race**: Cloudflare publishes `dist/` a few seconds AFTER the build finishes, so at
  the instant we POST the new pages may not be live. IndexNow crawling is delayed by minutes/hours, so
  the engines fetch well after the deploy is live — fine, and noted in a comment in the script.
- **No new env var**: it reuses `SITE_URL` (falling back to `CF_PAGES_URL`), both already on Cloudflare
  Pages Production per Phase 2.5. **Post-merge**: nothing manual is required for the origin; the first
  production deploy after merge serves the key file, which IndexNow fetches to validate ownership on the
  first submit.

### Private screens: noindex, not Disallow — `public/_headers` (2026-11-08)
`/admin`, `/admin/*`, `/login` and `/account` answer **HTTP 200 with the SPA shell** (a static host
cannot 401 them), carried no `robots` meta and no `X-Robots-Tag`, and were listed in robots.txt as
`Disallow`. That is the wrong tool and quietly the worse outcome: **Disallow stops crawling, not
indexing.** A disallowed URL that is linked anywhere can still be listed URL-only, and because Google
may not fetch it, it can never read a noindex — so the entry cannot be removed afterwards.
- **`public/_headers`** (new; Cloudflare Pages serves it from the deploy root like `_redirects`) sends
  `X-Robots-Tag: noindex` for those paths, and the `Disallow` lines are **gone** from
  `generate-seo-files.mjs` so Google is allowed to fetch the page and read it. Nothing there is secret —
  a login form and an empty shell; the real gate is Supabase Auth + RLS. ⚠️ `/admin/*` does not match
  `/admin` itself, so both need a rule.
- **A second, independent signal in the app**: `useSeo({ index: false })` in `AdminLayout` (covers every
  guarded screen at once), `AdminLoginPage` (outside the guard) and `LoginPage`. The header depends on
  the host reading `_headers` — the assets-only `wrangler.jsonc` Worker flow is the known caveat — and a
  header cannot be checked from inside the app, so the meta covers the case where it does not arrive.
- ⚠️ **The header itself is NOT verified yet.** `pnpm run serve:dist` does not model `_headers`, so it
  can only be read off the deployed site: `curl -s -o /dev/null -D - https://thaidongdee.com/admin | grep -i x-robots`.
  Per MEMORY.md, a header is only true once read back **with a GET**.

### `/design` had the home page's title (fixed 2026-11-08)
`/design` is **in the sitemap** — we actively invite Google — but it is not prerendered (three.js) and
`DesignerPage` never called `useSeo`, so it served `index.html`'s site-wide title and description with
**no canonical**: a duplicate of the home page at a URL we advertise ourselves. It now sets
`app.seoTitle` / `app.seoDesc` (th + en), which also gives it the canonical `useSeo` writes. Verified in
the browser: title, description, `canonical=/design`, `robots=index, follow`.
(Found while auditing `/admin`; `/design` turned out to be the one actually costing anything.)

### Contracting local search — "รับเหมา เพชรบูรณ์" (2026-10-07)
Goal stated by the owner: someone searching **รับเหมา เพชรบูรณ์** should find us. The page already had
the phrase in title/h1, but "ผู้รับเหมา" appeared nowhere and the h2s were generic, so:
- **`src/pages/home/ContractingLocalSection.tsx`**, rendered by `HomePage` on `/home/contracting` only:
  intro (whole province, small jobs welcome — both confirmed by the owner), the work types (taken from real
  portfolio entries), all 11 districts as chips, and a 5-question FAQ (MUI Accordion keeps collapsed answers
  mounted, so the prerendered HTML carries every answer) + **FAQPage JSON-LD**. Google only shows FAQ rich
  results for gov/health sites, so the markup aids understanding, not a snippet. Strings: `mkt.contractingLocal.*`.
- `FeaturedSection` / `PortfolioSection` take an optional `heading`; `HomePage` reads
  `mkt.service.<cat>.productsHead` / `.workHead` and falls back to the generic label, so only contracting
  changes for now ("บริการรับเหมาก่อสร้างและงานระบบ", "ผลงานรับเหมาก่อสร้างในเพชรบูรณ์").
- JSON-LD `areaServed` lists every Phetchabun district (`อำเภอ…`) besides the provinces.
- **Facebook Page (2026-10-07):** `https://www.facebook.com/cg9723/` ("หจก.ไทยดวงดี : CG อิเล็กทรอนิคส์", a public Page — checked via its og tags, not a personal profile) is the `facebook` channel in `contact.json` (footer + contact page) and the JSON-LD `sameAs`. Only a business Page belongs in `sameAs`; never a personal profile.
- **Company e-mail (2026-10-07):** `contact@thaidongdee.com` replaces the two personal Gmail addresses in `contact.json` and the JSON-LD `email`. It is Cloudflare Email Routing (free) → Email Worker `contact-forward` (Cloudflare dashboard, not this repo), which forwards each message to both Gmail inboxes; the second forward is wrapped so a failure there never bounces the mail. Personal addresses no longer appear on the site.
- **LINE shown as the short link (2026-10-09):** the `line` channel in `contact.json` now reads `thaidongdee.com/line` and links there (footer + contact page) instead of showing the basic ID `@610byzdy`; the ID now lives only in `_redirects`.
- **`/line` short link (2026-10-08):** `public/_redirects` sends `/line` (and `/line/`) to the LINE OA add-friend URL with a **302**, so printed material and images can say `thaidongdee.com/line` instead of `@610byzdy`. 302 on purpose: if a Premium ID replaces the basic ID, change the target here and every printed link follows.
- **Articles — `/articles`, `/articles/:slug` (2026-10-08).** Knowledge articles that answer what people search
  *before* they hire anyone, each pointing at the real jobs/products behind it (`related`). Content is
  **`src/content/articles.json`** (bilingual `{th,en}`), typed by `src/content/articles.ts`; JSON rather than a
  table because `scripts/prerender.mjs` and `scripts/generate-seo-files.mjs` read the same file to write each
  article's static HTML and sitemap entry (lastmod = the article's `published` date). Detail pages carry
  **`BlogPosting` JSON-LD**. Linked from the footer's company column (not the header, to keep the nav short).
  First three: On Grid vs Off Grid solar, what to prepare before a contractor's quote, knock-down house basics.
  ⚠️ **No prices in article text** until the company confirms real figures. Adding an article = append to the
  JSON; the next build prerenders it and adds it to the sitemap.
  **Three more added 2026-12-14** (all `category: house`, `published: 2026-12-14`), written to answer real
  knock-down-house queries the site already gets Search Console impressions for: `knockdown-house-budget-50000`
  ("บ้านน็อคดาวน์ งบ 50,000" — sets honest expectations for a ~50k budget and what drives the real price up;
  states **no TDD price**, per the no-prices rule, and points at `/design` + `/contact`), `knockdown-house-heat`
  ("บ้านน็อคดาวน์ร้อนไหม" — roof/wall/insulation/ventilation, how to keep a prefab cool), and
  `knockdown-house-lifespan` ("บ้านน็อคดาวน์อยู่ได้กี่ปี" — what affects durability + maintenance). Each puts the
  target phrase in the title, first heading and body; `related` points only at guaranteed-valid routes
  (`/design`, `/home/house`, `/products?category=house`, and the existing `/articles/knockdown-house-basics`)
  rather than Supabase catalogue slugs. Verified: `pnpm run build` exits 0 (tsc clean); against a local
  empty-catalogue Supabase stub all 6 articles prerender to `dist/articles/<slug>.html` with their own
  title/canonical and all 6 appear in the sitemap (the 3 new ones with `lastmod 2026-12-14`); `pnpm run lint`
  exits 0 (26 pre-existing warnings, 0 errors).
- The bigger lever is off-site and outside this repo: the verified Google Business Profile (map pack),
  reviews, and links from the company's Facebook posts.

### Article covers, hand-drawn diagrams, a navbar link, and a shareable 3D sample (2026-12-14)
The three knock-down-house articles were text-only; this adds a real cover photo and one explanatory
diagram to each, puts `/articles` in the header nav, and gives the budget article a 3D sample house
**any logged-out reader can open**. All schema additions are **append-only and all-optional**, so the
other three articles (and any future one) are untouched.
- **Schema** (`src/content/articles.ts`): `Article.cover?: { src; alt: Localized }` (a real TDD photo
  via a relative `portfolio/<file>.jpg` path resolved by `imageUrl()`), `ArticleSection.diagram?: string`
  (a key selecting a drawn SVG), and `Article.action?: { to; label: Localized }` (an in-app CTA link).
- **Covers are real, verified photos**, each `GET`-checked 200 before use: `knockdown-house-budget-50000`
  and `knockdown-house-heat` → `portfolio/knockdown-1br-handover.jpg` (a finished small house — reuse
  accepted as the most on-topic image we have); `knockdown-house-lifespan` →
  `portfolio/post-1-mtq6g7pt.jpg` (a steel floor frame). Rendered at the top of `ArticleDetailPage` and as
  the `ArticlesPage` card image (both in a reserved `16/9` aspect-ratio box per the MEMORY.md skeleton
  note, filled by `SmartImage`), and added to the `BlogPosting` JSON-LD `image` and the prerenderer's
  `og:image` for each article (`scripts/prerender.mjs` reads `a.cover?.src`).
- **Diagrams** are hand-drawn **theme-aware, bilingual, responsive SVG** components in the new
  `src/content/ArticleDiagrams.tsx` (keyed by `ArticleDiagram name=…`), NOT images — so they recolour in
  dark mode (via `useTheme()`), translate (via `i18n.resolvedLanguage`), and scale with the column.
  One per article, each on the section it explains: `budget-factors` = the cost factors ranked by relative
  weight with **NO baht figures** (per the no-prices rule); `heat-section` = a cross-section of heat gain +
  mitigations (roof/insulation, eaves shade, cross-ventilation, raised floor); `lifespan-factors` = what
  makes a prefab last (pad foundation, steel frame, sealed roof, maintenance cycle). They prerender into
  the static HTML as inline `<svg role="img" aria-label=…>`.
- **Navbar** (`src/ui/SiteHeader.tsx`): `/articles` ("บทความ" / "Articles") added to the shared `NAV`
  array after Portfolio, so it appears in both the desktop nav and the mobile drawer (`mkt.nav.articles`
  already existed).
- **The 3D sample — works for logged-out visitors.** Saved plans are owner-only (RLS), so a saved-plan
  link would NOT open for a reader; built-in **templates** load from code with no auth. So: a new built-in
  template **`budget-1bed-6x4`** in `src/drawing/templates.ts` (6×4 m, 3 rooms / 24.00 m², a `finish` of
  white fibre-cement gable + dark metal roof), a new route **`/design/t/:templateId`** in `App.tsx` (two
  path segments, never collides with `/design/:planId`) that `DesignerPage` reads via `useParams`,
  `applyTemplate()`s with **no auth and no plan fetch**, applies the template's `finish`, and opens
  **directly in 3D** (`view` initial state is `'three'` when `templateId` is set). The budget article's
  `action` CTA ("ดูบ้านตัวอย่างแบบ 3 มิติ" / "View a sample house in 3D") links there. `/design/t/:id` is
  `noindex` (like a saved plan) — it is a tool state, not a page. **Browser-verified logged-out**: the CTA
  opened the house in 3D with no sign-in prompt (header still "เข้าสู่ระบบ"); 2D + the summary tab showed
  3 rooms / 24.00 m².
- Verified: `pnpm run build` exits 0 (tsc clean); against a local empty-catalogue Supabase stub all 6
  articles prerender with their covers (`<img>` → storage URL, `og:image` set), the inline diagram SVG, and
  the budget page carries `href="/design/t/budget-1bed-6x4"` + the CTA label; the listing cards show both
  covers and the navbar shows `href="/articles"` บทความ; the sitemap still lists all 6 articles.
  `pnpm run lint` = 0 errors, 26 pre-existing warnings (none in the new files). Browser-checked in light and
  dark: covers, diagrams (recolour in dark) and the 3D CTA all render.

### Local SEO / structured data (2026-10-06)
- **JSON-LD** (`index.html`, `GeneralContractor`) carries the real `geo`
  (16.345432, 101.099445 — checked against Phetchabun's bounding box before writing it, since a
  transposed pair puts the pin in the ocean and nobody notices until a customer does) and
  `openingHoursSpecification` (Mon–Sat 08:00–17:00; Sunday as `opens == closes == "00:00"`, which is
  how schema.org says "closed"). `url` points at `/home/house` (`/` now 301s) and `logo` at
  `brand/favicon-256.png` — it pointed at `brand/logo-shield.png`, which the site stopped using when the
  logo became `favicon.svg`. Because the prerenderer uses `dist/index.html` as its template, all 54 pages
  inherit it.
  - **Second location added 2026-12-14.** The city-centre storefront is modelled as a **`department`** of the
    `GeneralContractor` (type **`FurnitureStore`** — it sells furniture + appliances; schema has no appliance type),
    with its own `name` (`ร้าน CG อิเล็กทรอนิคส์ (สาขาตัวเมือง)` — the site's `อิเล็กทรอนิคส์` spelling, not the
    Google listing's typo `ร้าซีจีอิเล็กทรอนิกส์`), `address` (PostalAddress, addressLocality `ตำบลสะเดียง`, region
    เพชรบูรณ์, 67000, TH — no streetAddress, there is none), `geo` (16.4260215/101.1644312), `telephone`
    `+66818875231`, `hasMap` (the goo.gl pin), and `openingHoursSpecification` **Mo–Su 08:00–18:00**. HQ's `geo`
    and hours are untouched. JSON-LD re-validated (parses, both locations present). **GBP for the branch is
    deferred** (owner: website now, Google Business Profile later) — note the storefront already has an
    **unclaimed Google listing at 4.5★ / 4 reviews** worth claiming when GBP is done.
- **Google-Search favicon (2026-10-08).** `index.html` carried only `<link rel="icon" type="image/svg+xml">`,
  and Google Search routinely ignores an SVG-only icon → it showed the generic globe next to the result.
  Added **raster PNG icons** `public/brand/favicon-{48,96,192}.png` (sizes a multiple of 48, downscaled from
  `favicon-256.png`) as `rel="icon" type="image/png"` plus an `apple-touch-icon`, keeping the SVG first for
  browsers. All prerendered pages inherit them via the `dist/index.html` template. ⚠️ Google only refreshes
  the search favicon when it re-crawls the home page, so the globe persists for days/weeks after deploy — not
  an error. (Separately: a plain Google text result shows NO og:image thumbnail by design — `og:image`
  = `brand/og-card.png`, 1200×630, is for FB/LINE/Twitter SHARE cards, verified 200, and is already correct.)
- **The address links to the map** (`contact.json` gained a `url` on the address channel, the same pin as
  `geo`), so the footer and contact page stop showing it as dead text.
- **Local keywords.** `<h1>` was "บ้านน็อคดาวน์" and the word **เพชรบูรณ์ appeared in no page's body at
  all**. Service pages now headline e.g. "บ้านน็อคดาวน์ บ้านสำเร็จรูป เพชรบูรณ์" via a SEPARATE
  `mkt.home.svcSeoN` key — ⚠️ do NOT put the search phrase in `svcN`: that label is also the category
  filter chip, the card title and an admin table cell, and a long string breaks all three (tried, caught).
  `ServiceAreaSection` names the districts individually, because someone in หล่มสัก searches for หล่มสัก.
- **Canonical + soft 404.** Nothing carried a canonical, and `/` plus every mistyped URL answered 200 with
  the SPA shell before moving in JavaScript — each one a duplicate of the landing page to a crawler.
  `_redirects` sends `/ → /home/house` as a **301**; `useSeo` writes a canonical for the current URL and a
  `robots` meta; an unknown path renders `NotFoundPage` with `noindex, follow` instead of redirecting
  home. It cannot return a 404 *status* (static host, the CDN already said 200) — `noindex` is the part
  that counts.
- **Descriptions clamp at 155** (`clampDescription`), not 300: Google renders ~155 and drops the rest, so
  the old limit was two-thirds invisible and ended mid-sentence. The prerenderer repeats the rule so the
  static head and the one the SPA sets after boot agree. Thai has no spaces, so the word-boundary cut
  falls back to a hard cut.
- **Images carry `width`/`height` attributes** (1600×1200 for a 4:3 slot — catalog photos are stored at a
  1600px long edge). The wrapper's `aspectRatio` reserved the box in CSS, but the `<img>` had no intrinsic
  size, so the HTML a crawler reads — and a browser before CSS applies — saw a zero-height image. The hero
  also gets `fetchPriority="high"`.

### Prerender / SSG — `scripts/prerender.mjs` + `src/entry-server.tsx` (2026-10-06)
Every URL used to serve the same `index.html` with an empty `<div id="root">` and one site-wide title/OG
card. Google renders JS and coped; **Facebook and LINE do not**, so every shared link previewed as the
same generic card whatever page it pointed at.

`pnpm run build` is now `tsc -b && vite build && build:ssr && prerender`: an SSR bundle of
`src/entry-server.tsx`, then a script that fetches the catalogue from Supabase and writes
`dist/<route>/index.html` for all **48 content routes** (5 static + 23 products + 20 projects), each with
its own `<title>`, `description`, `canonical`, `og:*`/`twitter:*` (including a per-row `og:image` from
Storage) and fully rendered body.
- ⚠️ **`prerenderToNodeStream` from `react-dom/static`, NOT `renderToString`.** Every route is
  `React.lazy`; `renderToString` does not wait for Suspense, it emits the fallback. The first attempt did
  exactly that and produced **48 byte-identical files** — header and footer, no page content. The failure
  is silent: the files exist and look plausible.
- ⚠️ **`useEffect` does not run while prerendering**, so `CatalogProvider` takes an `initial` prop and the
  build hands it the rows it already fetched. Without it every prerendered page is an empty shop.
- **Deliberately not hydration** (how it takes over: "Opening a page", 2026-12-24). `main.tsx` keeps `createRoot`, which discards the prerendered DOM and
  renders fresh. That costs one re-render and avoids the entire hydration-mismatch class: the HTML is
  built as Thai + light (the documented defaults) while a returning visitor may have chosen English or
  dark, and that cannot be known at build time.
- Emotion styles are collected per render with a fresh `createCache`, or one page's styles leak into the
  next.
- **Not prerendered:** `/design` (a three.js canvas), `/admin/*` and `/login` — private, and robots
  already disallows them. They keep the SPA fallback.
- ⚠️ **Pages are written as `dist/<route>.html`, never `<route>/index.html`.** A directory index makes
  Cloudflare Pages enforce a trailing slash with a **308** — measured on the deployed site, every page
  did it — which puts a redirect in front of every internal link and leaves the canonical (`/about`)
  disagreeing with the URL serving it (`/about/`). See MEMORY.md.
- Check a build with **`pnpm run serve:dist`** (`scripts/serve-dist.mjs`), which models Pages' asset-first
  rule including that 308. ⚠️ `vite preview` does NOT — it applies its own SPA fallback
  first and serves `index.html` for every route, which makes prerendering look broken locally. Verify
  with a server that mimics the asset-first rule.
- A route that fails to render **fails the build** (exit 1): a skipped route silently keeps the old
  generic-card behaviour, which is the bug being fixed.
- **No Supabase env → prerender is skipped, except on `main` (2026-10-06).** Cloudflare Pages keeps
  Preview and Production env vars separately and only Production had `VITE_SUPABASE_*`, so every
  preview build died on `fetch('/rest/v1/…')` → "Invalid URL". A preview or local build without the vars
  now warns and exits 0 (SPA fallback still serves every route); a production build (`CF_PAGES_BRANCH`
  / `WORKERS_CI_BRANCH` = `main`) still fails, because shipping without prerender silently undoes the SEO.
  Setting the vars in Pages → Settings → Environment variables → **Preview** gives previews real HTML too.
- `/home` and `/home/` are a real **301** to `/home/house` in `_redirects` (no file exists for the alias,
  so it used to answer 200 with the SPA shell and move in JavaScript).
- Needs `@emotion/server` + `@emotion/cache` as devDependencies.
- `public/robots.txt` is committed; `public/sitemap.xml` is gitignored (per-domain, regenerated each build).

## Persistence / backends (current = localStorage, all swappable)
- Leads → `cg:leads`; price config → `cg:price-config`; theme preference → `cg:theme-preference`; language → `cg:language`. `LeadRepository` is async by design so a real backend (Supabase noted) can replace the localStorage impl without touching callers.

## Todo / Out of scope
- **Real pricing rates** — `config.ts` is explicitly placeholder; needs the company's actual per-sqm and per-opening numbers, and the Phase-2 cost factors (floor count, roof type, parking) that `estimate.ts` currently ignores.
- **Real backend** for leads + price config (currently localStorage only).
- **Physical touch-device testing** — the pointer path is unified for mouse/touch but has not been verified on a real touch device (drag-to-draw, node drag, pinch-zoom, hit-area sizing, Safari double-tap-zoom suppression).
- ~~**Bundle size**~~ — done 2026-09-06: routes + `Scene3D` are lazy-loaded (see Phase 2.5). The largest remaining chunk is `Scene3D` (904 kB / 239 kB gzip, three.js), which only the 3D view pulls.
- **No automated tests** — no test runner configured; verification is manual + build/lint. Geometry math (`polygonArea`, loops, faces) is the obvious first candidate for unit tests.
- Known minor: duplicated rename-room `MenuItem` block in `CanvasContextMenu.tsx`.

## Roadmap — full company website
Agreed direction to grow this from a tool into CG's company site.

**✅ Phase 1 — DONE (2026-07-29): marketing shell + Home/About/Contact.**
- `src/marketing/MarketingLayout.tsx` — sticky nav + mobile drawer + footer (every footer entry is a link: บริการ → `/home/:service`, บริษัท → `/about` `/portfolio` `/products?category=house` `/contact`, ติดต่อ → from `src/content/contact.json`); its own scroll container (`height:100vh; overflowY:auto`) because `#root`/body are `height:100vh; overflow:hidden` for the designer. Wraps marketing routes via `<Outlet/>`.
- `src/marketing/i18n.ts` — marketing strings registered as a `mkt.*` group via `i18n.addResourceBundle` (deliberately NOT edited into `locales/*.json`, to avoid colliding with concurrent edits there).
- `src/pages/AboutPage.tsx` — rewritten 2026-09-07 to cover **every** service line, not just knock-down houses: the headline, intro and four value cards (โปร่งใส / ครบวงจร / ได้มาตรฐาน / พร้อมเครื่องมือ) name contracting, electrical & fibre-optic work, built-in furniture and equipment rental. Below the CEO block, `WorkStrip` now renders the home **`PortfolioSection`** (the same paged 4×2 card grid as `/home/:service`, over every delivered project) rather than its old horizontal rail — the owner asked for the two to match. It is placed **outside** the page `<Wrap>` so `PortfolioSection`'s own `Wrap` sets the gutter (nesting would double the side padding), and is now the page's last block — the old trailing "ออกแบบบ้าน / ติดต่อ" CTA buttons were removed at the owner's request (so `Button`/`RouterLink` are no longer imported here). The `mkt.about.work*` strings are now unused — `PortfolioSection` carries the `mkt.home.work*` heading.
- `src/pages/HomePage.tsx` — hero (CTA → `/` designer), 4 service cards (บ้านน็อคดาวน์ = core + electronics/furniture/equipment-rental), featured models from `PLAN_TEMPLATES` with `IsoThumbnail` 3D previews + prices, portfolio strip, stats band, final CTA. `AboutPage.tsx`, `ContactPage.tsx` — contact form (→ localStorage `cg:contact-messages`, no backend yet) plus the contact-channel rail (phone / LINE / email / **Facebook** / address) read from `src/content/contact.json`, the same source as the footer.
- **Logo**: `src/ui/LogoMark` (`src/ui/Logo.tsx`) renders **`public/favicon.svg`** — the same file as the browser-tab icon, so header, footer and tab all change in one place; an inline copy of the artwork is the fallback. (`public/brand/logo-shield.png` is no longer referenced.)
- **One unified header** `src/ui/SiteHeader.tsx` (brand + marketing nav + "ออกแบบบ้าน" CTA → `/` + admin + login + lang/theme + mobile drawer), mounted by BOTH shells — dense 48px to keep the designer's `calc(100vh - 48px)` layout valid.
- `App.tsx` split into two layout routes: `AppShell` (SiteHeader + fixed-height column) for `/design /login /admin`; `MarketingLayout` (SiteHeader + scroll + footer) for `/home /products /portfolio /about /contact`. **Landing `/` redirects to `/home/house`; the designer tool lives at `/design`** (reversed from the earlier "tool at /" decision, per the user). All "ออกแบบบ้าน" CTAs point to `/design`.
- `AboutPage` includes a CEO/leadership section — **ชูชาติ ดวงดี / Chuchat Duangdee**, CEO; the photo is in place at `public/team/ceo.jpg` (900×900 JPEG, ~124 kB — converted down from the 1254×1254 PNG that was dropped in), shown in a 380px square column. Build + preview verified; content/figures/photo are placeholders pending real company data.

**✅ Phase 2 — DONE (2026-07-29): Products + Portfolio.**
- `src/catalog/` — bilingual seed content + helpers (swappable to a repo/backend later): `types.ts` (`Product`, `Project`, `Localized`, `ProductCategory`), `products.ts` (~10 seed products across house/electronics/furniture/rental + `getProduct`/`productsByCategory`/`heroProductFor`; `Product.bestSeller` marks one per line for the hero badge), `projects.ts` (~6 seed projects + `getProject`), `categories.tsx` (per-category label key + colour + icon), `useLocalized.ts`, `CatalogImage.tsx`.
- **Catalog images live in Supabase Storage** (bucket `catalog`, public read / staff write — migration `20260907090000_catalog_storage.sql`). `src/supabase/storage.ts` `imageUrl(path)` resolves the SAME relative path (`portfolio/<slug>.jpg`) to a Storage public URL when Supabase is configured and to `public/<path>` when it isn't, so a checkout with no Supabase project still renders the seed images. `catalog/images.ts` picks the path: the row's `imagePath` (`image_path`) if set, else the `<folder>/<slug>.jpg` convention. A missing object just 404s into `SmartImage`'s placeholder panel. Upload with `pnpm run images:upload` (`--dry-run` / `--delete-local`) or straight from `scripts/import-project.mjs`; both need `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (CLI only — the key bypasses RLS). Objects are uploaded **asking for** `Cache-Control: public, max-age=3600, stale-while-revalidate=86400`, deliberately not `immutable`/1-year: paths are stable (`portfolio/<slug>.jpg`), so a corrected photo overwrites the same key — Supabase's CDN does purge on overwrite (measured ~10 s), but a browser that already cached an immutable response would keep the old photo for a year. Confirmed working 2026-10-07: a **GET** of any object returns `cache-control: public, max-age=3600, stale-while-revalidate=86400` with `cf-cache-status: HIT`, and the stored object metadata carries the same value (`POST /storage/v1/object/list/<bucket>` → `metadata.cacheControl`). ⚠️ **A HEAD of the same URL answers `cache-control: no-cache`** — Supabase's HEAD handler does not carry the header. That is a quirk of HEAD, not what browsers get, and it cost a round of wrong conclusions here: verify with `curl -s -o /dev/null -D - <url>` (GET), never `curl -sI` (HEAD). See MEMORY.md. Verified end-to-end on 2026-09-07: upload → public URL 200 byte-identical → a published row with `image_path`/`source_url` rendered the photo and the "ดูโพสต์ต้นฉบับ" button on `/portfolio/:slug` → test row and object deleted. **Brand assets stay in `public/`** (`brand/`, `team/ceo.jpg`) so the logo never waits on a Storage round trip.
- **WebP copies (2026-12-27)**, replacing the JPEG `thumbs/` (400px) and `medium/` (960px). Pages load
  `web/<400|960|1600>/<path>`; the uploaded photo is kept for the lightbox, share cards and as the fallback.
  - WebP quality 70, **cropped to at most a square around the centre**: every slot is at least as wide as it is tall and crops there
    anyway. A new slot that is taller than wide, or that must show the whole photo, has to use `imageUrl`.
  - Made on upload in two places that must stay in step: `src/admin/client.ts` (browser) and `scripts/lib/storage.mjs` (every
    script). The extension stays `.jpg`; the format is the Content-Type. Safari cannot write WebP, so photos uploaded there get JPEG copies.
  - ⚠️ **Storage 404s a missing copy**, so every reader falls back to the full photo. `pnpm run images:web`
    (`scripts/make-web-photos.mjs`) makes missing ones and redoes Safari's. Run it after a script from an older checkout has uploaded photos.
  - Card slots take the 400px copy (`thumb`), large ones the `srcset` (`responsive`). Phones with a 3x screen are steered to 960px
    (`SHARP_PHONE` in `SmartImage`).
  - Measured 2026-12-27, preview against live on the same machine (Lighthouse, phone, median of 3): photos per page down 41-72%
    (`/home/contracting` 1,457 to 738 kB), largest photo or text up 0.2-0.9 s sooner, score up 1-6 points.
  - `thumbs/` and `medium/` are still in the bucket and nothing on `main` reads them. Deleting them is the owner's decision.
- `src/ui/SmartImage.tsx` — renders a real photo if present else a fallback; an absolute URL is used as-is, a bare path is resolved against the deploy base. **Image naming convention** (drop real photos here, no code change): CEO → `public/team/ceo.jpg`; products → `public/products/<slug>.jpg`; portfolio → `public/portfolio/<slug>.jpg`. `CatalogImage` fallback = flat category-coloured panel + icon.
- **Per-service home pages** (`/home/:service` — house / electronics / furniture / rental): `HomePage` renders the SAME layout for the company home and for each service line; `useParams().service` swaps the content. Hero (service title/lead, its 3 highlights in the trust row, CTA: house→`/design`, others→`/contact`, hero card = that line's **best seller**, badged "ขายดี", linking to its product page — house models render as an iso plan thumbnail, other lines as their catalog photo), the 4 service cards (all links to `/home/:service`; only the one being viewed is outlined in primary — the house line is marked by its permanent "งานหลัก" chip, not a border), featured block (house plans on `/home` + `/home/house`, catalog products otherwise) with a **see-all button → `/products?category=<cat>`**, portfolio filtered to that category (section hidden when empty) with a **see-all button → `/portfolio?category=<cat>`**, stats, CTA. Strings live in the `mkt.service.*` i18n group. **`/home` (and `/`, and any unknown path) redirects to `/home/house`** — the house line is the landing page; `/home` is kept only as an alias, so `HomePage`'s company-wide variant (the `cat === null` branch) is currently unreachable, kept for the day a combined home is wanted again. Unknown `/home/:service` → `/home` → `/home/house`; the older `/services/:service` URLs redirect to `/home/:service`. The hero is a **fixed height on desktop** (`HERO_HEIGHT` 700 at md / 600 at lg+) with per-breakpoint line clamps on title/lead/highlights and a fixed hero-media height, so every service's hero is exactly the same height (verified 900/1024/1200/1440 px in both languages, no clipping); on mobile it grows with its content. `CatalogImage` gained an optional `height` prop for slots that must line up. `MarketingLayout` resets its own scroll container on route change (it scrolls internally, so the browser doesn't reset it).
- Pages: `ProductsPage` (`/products`, card grid), `PortfolioPage` (`/portfolio`) — both share **`useCatalogQuery` + `CatalogToolbar`**: category toggles, a search box and pagination (each page sets its own `PAGE_SIZE` — `ProductsPage` is **16 = a 4×4 grid** (4 columns at `md`, 2 at `xs`); portfolio is 9), all held in the URL (`?category=&q=&page=`) so any view is linkable; changing a filter resets to page 1 and a stale `?page=` clamps into range, `ProductDetailPage` (`/products/:slug`, specs table + CTA — house→`/` designer, others→`/contact`), `ProjectDetailPage` (**`/portfolio/:service/:slug`** — the category is in the path so the page can offer service-specific CTAs: house → `/design`, everything else → `/contact`, plus that service's home `/home/:service` and `/products?category=…`. `catalog/images.ts` `projectPath()` builds it, and `/portfolio/:slug` — plus any wrong category in the path — redirects to the canonical URL, so older links and the previous sitemap keep working). Wired in `App.tsx` under `MarketingLayout`; `SiteHeader` nav now points สินค้า→`/products`, ผลงาน→`/portfolio`; Home links updated. **The Admin entry is hidden from the header** (`SHOW_ADMIN_LINK = false` in `SiteHeader.tsx`, desktop button + mobile drawer) until sign-in carries real roles — flip it to a role check then; the `/admin` route itself still works by URL. Build + preview verified.
- ⚠️ **Portfolio from Facebook — decided 2026-09-06/07: unfurl the link, never scrape.** The owner posts finished jobs on a **personal profile**, which has no read API (Graph API covers Pages only), and scraping the page is against Meta's terms and breaks on markup changes and expiring photo URLs. What *does* work, measured against a real post on 2026-09-07: fetching the post URL server-side and reading its **Open Graph tags** — the same metadata Facebook publishes for link previews. Findings baked into `scripts/lib/facebook.mjs`: send **no browser User-Agent** (a Chrome UA gets HTTP 400; curl's default gets 200 + og tags); `og:description` is the caption **truncated at ~300 chars**; `og:image` is the **first photo only**, ~1000px wide on a short-lived signed fbcdn URL (download immediately, never hot-link); `og:title` is just the profile name, so a real title must still be typed. `scripts/import-from-post.mjs` chains it (`--kind community` files the post under public-benefit work instead of the portfolio): unfurl → download → downscale (`lib/image.mjs`, only ever DOWN — `sips -Z` upscales otherwise, measured 1066px→1600px at 3x the bytes) → upload to the `catalog` bucket → upsert a **draft** row (`published = false`) with `image_path` + `source_url`. **A job is usually documented across several posts**, so `projects.sources` (jsonb `[{url?,label?,caption?,images?}]`, migration `20260907180000`, `source_url` mirrors the first) holds them in order — **each update carries its own photos and words while the project around them (id/slug, title, year, category, cover) is shared**; the row's `images` is the union (cover first) so cards need no knowledge of sources. An update survives its link being cleared (`url` optional), and re-fetching a changed link ADDS its photo to that update while REPLACING its text: the editor lists them as **collapsible cards** (label + photo count on the closed row, so a long job stays reorderable) with per-card fetch, label, bilingual caption, its own photo strip, up/down reordering and delete; the shared block above holds only what the whole job shares — ids, title, year, category, the shared description, and which photo is the cover (chosen with "ตั้งเป็นปก" under any timeline photo, never a second combined gallery) — "ดึงข้อมูล" unfurls all of them (one photo each), and `ProjectDetailPage` renders them as a **timeline** — a single source still shows as one "ดูโพสต์ต้นฉบับ" button. Verified end-to-end on the owner's real post (`pai-chaloem-abt-sadiang`). An embedded FB post iframe was rejected: unstyleable, tracking cookies, and the text isn't indexable as ours.
- **Admin screens (products)** — `/admin/products` lists every product (cover, name, category, price, a **star for the category's best seller** with the same confirm-before-stealing-it dialog, publish switch, edit, delete) and `/admin/products/edit[/:id]` edits one: bilingual name/short description/price unit, price (blank = "สอบถามราคา"), a photo grid with click-to-set-cover, ⌘V paste and a dashed add tile, and a repeatable spec table. Calls live in `src/admin/productApi.ts`; the API enforces one best seller per category. `scripts/seed-products.mjs` pushes the bundled seed products (now 21) into Supabase and can generate a placeholder photo for each, at `products/<slug>-<content hash>.jpg`. Three sources, in descending order of how well they actually worked: **`--drawn-images`** renders a flat vector illustration of the product from `scripts/lib/draw-product.py` (a `DRAWINGS` map of slug → draw function over a shared room/palette, so the catalogue grid reads as a set); **`--web-images`** pulls a LoremFlickr stock photo; **`--mock-images`** writes a flat brand-colour card with the product name. Every generated image is captioned so it cannot be mistaken for real work.

⚠️ **Stock photos did not work for this catalogue and the drawings are the default for a reason.** For appliance keywords LoremFlickr returned a neon shopfront sign, a cat, a Renaissance painting and red padding; Wikimedia Commons has genuine appliance photos under free licences, but they carry competitors' brand marks (Panasonic, Fagor, Whirlpool, Zojirushi, Breville) — a rival's badge on our own catalogue card is worse than an obvious placeholder. ~~Two furniture items use hand-picked stock photos~~ — **replaced 2026-10-08.** `built-in-kitchen` and
`built-in-wardrobe` now use the drawn illustrations from `scripts/lib/draw-product.py` (the `kitchen` and
`wardrobe` functions already existed), uploaded as `products/<slug>-<hash>.jpg` with the row's `image_path`
/`images` repointed. **Why a drawing and not another photo:** no licence can be verified for an arbitrary
web image, and even a correctly-licensed stock photo is still someone else's kitchen shown as our product —
the same problem, legally tidier. There are **no furniture projects in the portfolio** (checked: 0 rows), so
the company has no photo of its own to use here yet. The drawings carry the pipeline's caption
("ภาพตัวอย่าง (วาดจำลอง) — <slug>") so they cannot be mistaken for real work. **The real fix is still a photo
of an actual job**; drop one in and the row can be repointed in a minute.
⚠️ **The old objects are deliberately left in the bucket**: the prerendered `og:image` for those two pages
still points at them until the next deploy, so deleting them now would break the share cards. Delete
`products/built-in-kitchen-c3f97352.jpg` and `products/built-in-wardrobe-55da6bbf.jpg` (and their `thumbs/`
copies) AFTER a redeploy has rebuilt the static HTML.

**Appliance / materials line added 2026-09-07** (all quote-only — per-model prices would go stale in the seed): `refrigerator`, `chest-freezer`, `washing-machine`, `microwave-oven`, `rice-cooker`, `electric-kettle`, `air-conditioner`, `electric-car` (electronics), `bed-frame` (furniture), `steel-sections` (filed under `contracting` because the catalogue has **no building-materials category** — that mismatch is open, and a 6th `materials` category is the fix if more materials get sold).
- **Admin screens (portfolio)** — `/admin/portfolio` (`AdminPortfolioListPage`) is the list: cover thumbnail, title, category, year, photo count, publish switch, and links to the public page, the original post, the editor and delete. `/admin/portfolio/edit` (`AdminPortfolioEditPage`) adds one and `/admin/portfolio/edit/:id` edits one — **rows are addressed by their uuid, never by slug**, so the slug is editable at any time (migration `20260907170000` makes it nullable: blank means the site uses the id in the URL, via `projectRef()`). Shared calls live in `src/admin/portfolioApi.ts`. New items default to **published**, this Buddhist year (`buddhistYear()` — Facebook publishes no post date, verified), province เพชรบูรณ์, and a `<category>-<running number>` working title; the bilingual fields are laid out Thai-left / English-right, and the photo area shows a click-to-upload dropzone when empty. Paste a post link → "ดึงข้อมูล" prefills the caption and photo (several links, one per line, pull one photo each) → fill in the rest → save as draft or publish. The list also has a **star per row: the one featured project of its category** — the API clears the previous one so the rule can't be broken by two tabs, and taking the star from another project asks for confirmation first (starring an empty category, or unstarring, is immediate). Pasting an image (⌘V) uploads it into the update last clicked — the listener is on the window, because a `paste` with nothing focused never reaches a plain div. The list has a publish switch, a link to the original post, **edit** (loads the row back into the form — the slug is locked there, since upsert matches on it and renaming would create a second row; the photo already in Storage is kept unless a new one is fetched) and delete (which also removes the image from the bucket). **Multiple photos per project**: `projects.images text[]` (migration `20260907160000`, cover first; `image_path` mirrors `images[0]` so older readers keep working) — the admin form uploads any number of files straight into `portfolio/<slug>/…` in the bucket (`POST /api/upload`, base64 so the dev handler needs no multipart parser), shows them as a grid with "ตั้งเป็นปก" and delete, and a photo pulled from the Facebook post is added to the same gallery. `catalog/images.ts` `projectImagePaths()` returns the gallery (falling back to the single cover), and `src/ui/ImageGallery.tsx` renders cover + thumbnail strip + a lightbox with arrow-key/prev/next navigation on the project page. **The slug is optional**: left blank it is derived from the post id (`post-<id>`), or a random `project-<id>` when there is no link — nobody has to invent a URL to save a draft. Valid categories are the database's CHECK constraint rather than a list copied into the API, so adding one only needs a migration.
- **Listing screens: list / grid, and starred rows pinned (2026-10-07).** `/admin/products`, `/admin/portfolio`
  and `/admin/community` each switch between the table and a card grid from a toggle beside the filters. The
  choice is stored **per screen** (`cg:admin-view:<products|portfolio|community>`, read/written in try/catch —
  blocked site data throws rather than returning null), because the right answer differs by content: portfolio
  work is recognised by its photo, products are scanned by name and price. `list` stays the default.
  `src/admin/AdminGridCard.tsx` is a **shell with slots**, not a card per screen — the two row types carry
  different fields but identical chrome, and two copies would drift the first time one screen gained a button;
  for the same reason each page defines its star button and row actions once and both views render them.
  Every picture is an aspect-ratio box the image fills (identical whatever the photo's proportions), and the
  title and chip rows have **reserved heights** so cards match across rows, not only within one.
  Rows with the star (`best_seller` / `featured`) sort to the top — they are what each service home page leads
  with, so they are the rows most often checked. Sorted after filtering, and `Array.sort` is stable, so
  everything else keeps the API's order; community has no star and is left alone. Matches how the public
  `/portfolio` listing already orders items.
- **Photos without a post link (fixed 2026-09-07).** Uploads used to go only through a timeline entry, and the loose-photo section was hidden whenever it was empty — i.e. exactly when someone needed it — so a job with no Facebook post had nowhere to put a photo, and a paste with no card focused was refused. "รูปของงาน (ไม่ผูกกับอัปเดต)" is now always shown with its own dashed + tile, a paste with no card focused lands there, and the upload toast says to press save: **the file reaches Storage immediately but the row only learns about it on save**, so an upload followed by leaving the page looked like a failed upload when the photo was really sitting unreferenced in the bucket.
- **`/portfolio` lists starred work first.** The star already picked a category's featured project but the listing ignored it, and at `PAGE_SIZE` 6 a starred item could land on page 3. `PortfolioPage` sorts the filtered array by `featured` (stable sort, so everything else keeps its order).
- **A lone update's photos (fixed 2026-09-07).** One source collapses to a single "ดูโพสต์ต้นฉบับ" button rather than a one-entry timeline, but `ProjectDetailPage`'s loose-photo filter excluded photos belonging to ANY source, including that un-rendered one — a job posted about once showed its cover and nothing else. The filter now excludes only photos of a timeline entry that actually renders.
  - **No access control yet, and development-only, by explicit decision (2026-09-07).** The browser can't fetch facebook.com (no CORS) or hold the service-role key, so the endpoints live in `vite-dev-api.mts` — a Vite plugin with `apply: 'serve'`, i.e. they exist only while `pnpm run dev` runs on the owner's machine; the key stays in the dev process and never reaches the bundle. `/api/unfurl`, `GET|POST /api/projects`, `PATCH|DELETE /api/projects/:slug`. The page says all of this in a banner. **The `/admin/portfolio` route AND the page's dynamic import are both gated behind `import.meta.env.DEV` in `App.tsx`** (fixed 2026-09-07) — statically `false` in a production build, so Rollup drops the AdminPortfolioPage chunk and its `/api/*` calls entirely and the URL falls through to the catch-all redirect on the deployed site. Verified: a prod `dist/` contains no `AdminPortfolioPage` chunk and no `/api/unfurl`/`/api/projects` string, while `/admin` (leads) still ships. **Before this ships publicly it needs staff auth**: move the handlers to `supabase/functions/import-post`, gate on the caller's role, and only then re-expose the route in prod.

**✅ Mobile pass — DONE (2026-09-07).** The site was built desktop-first and every listing stacked one
full-width card per row below 600px: `/home/house` ran **8,327px at 375px — 10.3 full screens** before the
footer. It is now **4,356px (5.4 screens)**, with nothing above the `md` breakpoint changed (verified at
1280px: services 4 columns, models/work 3, all still `grid`, no horizontal overflow).
- **`RAIL_SX` / `RAIL_CARD_SX`** (`HomePage.tsx`) — a row of cards that is a `grid` on desktop and a
  scroll-snapped, swipeable **rail** on a phone, used by the featured products, featured models, portfolio
  and community sections. The rail bleeds to the screen edge (`mx: -3; px: 3`) so the next card peeks rather
  than looking cut off. A two-column grid was tried first and rejected: three cards left one alone on the
  last row, which reads as a broken layout rather than as "that is all of them".
- **Listing pages go two-up on a phone** (`/products`, `/portfolio`, `/community`, and the About value
  cards). `sm` and `md` are untouched — `sm` was already two columns.
- **About** — the CEO portrait leads on a phone: full width, 4:5, with the name and title set over the
  bottom of the photo. It had been capped at 260px to save height, which left the face of the company as a
  small square adrift in the column. The four value cards pay for it (icon beside the title at 28px), and
  the intro drops to 23px/14.5px.
- **⚠️ Thai text clamping gotcha.** `-webkit-line-clamp` at exactly N line-heights leaves the **tone marks
  and upper vowels of the next line poking through the cut**, because they sit well above their baseline.
  Every clamp on the site therefore sets a `maxHeight` a few pixels SHORT of the line boundary
  (e.g. `lineHeight: 1.6` with `maxHeight: '2.85em'` for two lines, not `3.2em`). Measured, not guessed —
  44.8px bled, 40px did not.
- **`joinMeta`** (`src/catalog/meta.ts`) — the "location · year · area" line. Building it with a literal
  `·` left the separator behind when a field was empty: community items carry no province and rendered
  "· 2569"; two imported jobs have no year and rendered "เพชรบูรณ์ ·".
- Footer links were 20px tall; they get vertical padding on touch widths only (32–45px measured).

**✅ Phase 3.4 / 3.5 — DONE (2026-09-13): real auth and a production back office.**
The admin screens ship to the deployed site and staff sign in to use them. The dev-only
`vite-dev-api.mts` is no longer the back end.

- **`src/auth/AuthProvider.tsx` is Supabase Auth**, not the localStorage mock. It exposes `user`
  (anyone signed in — still what gates the designer's download/upload/send-to-team), `role` read from
  `public.profiles`, `isStaff`, and a `loading` flag. **`loading` matters**: without waiting for the
  first `getSession()` a page reload bounces a signed-in admin straight back to the login screen.
  `onAuthStateChange` keeps tabs in step and picks up token refreshes.
- **`src/admin/AdminGuard.tsx`** wraps every `/admin/*` route at the layout level, so a new admin
  screen cannot be added unprotected. Three distinct states — still checking / signed out / signed in
  with no role — because conflating them makes the area impossible to debug. Signed out **redirects
  straight to `/login?next=<path>`** (`replace`, so Back leaves the admin area rather than bouncing);
  `next` carries path + query, so a deep link like `/admin/products/edit/<id>` survives the sign-in and
  lands back on that record. Signed in with no role still gets a card, not a redirect — being unknown
  to the system and being unapproved are different problems and must not look alike.
- **The admin talks to Supabase directly** (`src/admin/client.ts`), as the signed-in user. There is no
  admin server and that is the point: every policy already routes through `public.is_staff()`, so a
  middle tier would add a second place to get authorisation wrong without adding a check. Uploads go
  browser → Storage, resized to 1600px with a canvas first (downscale-only; phone photos are 3–8 MB
  against a 10 MB bucket cap).
- **`/admin/messages`** is new, and is why this phase mattered: `contact_messages` and `leads` are
  staff-read-only, and with no staff account **a message that arrived was stored correctly and seen by
  nobody**. The screen lists both, flags unanswered messages, and toggles `handled`.
- **Contact-form subject (2026-10-11).** The `/contact` form gained a **topic dropdown** (`mkt.contact.topics.*`:
  quote / productPrice / service / other) + an **optional free-text detail**; together they compose a
  `subject` ("ขอใบเสนอราคา — ตู้เย็น") stored on a new `contact_messages.subject` column (migration
  `20261011140000`, nullable) and shown bold above the message in `/admin/messages`. A product page's
  "ขอใบเสนอราคา" CTA deep-links to `/contact?topic=productPrice&detail=<product name>` so the form opens
  pre-filled; `ContactPage` reads `?topic=`/`?detail=` (topic validated against the option list). The form
  also carries an **optional `organization`** field (บริษัท/หน่วยงาน the sender is contacting on behalf of),
  stored on a second nullable column added by the same migration and shown next to the name in
  `/admin/messages`.
- **Two sign-in pages, deliberately apart (2026-10-03).** `/login` is the customer one (the designer's
  save / download / send-to-team gate); **`/admin/login`** is staff-only, with no sign-up and no social
  buttons, and `AdminGuard` sends signed-out visitors there. Its route sits OUTSIDE the guard — inside,
  the guard would redirect to a page it is itself guarding. ⚠️ **Separate pages, NOT separate accounts**:
  both authenticate against the same Supabase Auth pool, and what keeps a customer out of the back office
  is their profile having no role (`is_staff()` in RLS). Signing in at `/admin/login` with a customer
  account says so on the page rather than failing opaquely.
- **Customer sign-up — `/login` (2026-10-03).** Sign-in and sign-up in one form; a customer account
  unlocks only the designer's save / download / send-to-team actions and carries no role, so it can
  never reach `/admin`. Three details that are easy to get wrong:
  - With confirmation on, `signUp` returns a user but **no session** — the form must say "check your
    inbox", not behave as if the person is signed in. The whole form is replaced by that panel, so a
    second submit cannot fire a second e-mail.
  - **Supabase will not reveal that an address is already registered**: it answers with a user whose
    `identities` array is empty, which looks identical to a fresh sign-up. That privacy property is kept
    — the message is the same either way — so the form cannot be used to enumerate accounts.
  - The confirmation link returns to `/login?confirmed=1`, which must also be on Supabase's redirect
    allow-list or it bounces to the project's Site URL.

  ⚠️ **SMTP is the blocker, and it is live.** `mailer_autoconfirm = false` and the project still uses
  Supabase's built-in sender: a real sign-up attempt on 2026-10-03 returned **`email rate limit
  exceeded`**. Until a real SMTP provider is configured, sign-up is unusable in production. **Resend
  needs a verified sending domain and this site has none** (it runs on `thai-dd.pages.dev`), so the
  option that works today is **SendGrid Single Sender Verification**, which verifies one plain address
  with no domain — `smtp.sendgrid.net:587`, username literally `apikey`, password = the API key.
  Deliverability from an unauthenticated sender is poor (expect spam folders); a custom domain remains
  the real fix.
- **`/login` performs a real sign-in.** Sign-up, password reset and the Google/Facebook buttons were
  deleted rather than left as decoration: **accounts are created by an administrator** in the Supabase
  dashboard, who then grants a role in SQL, so self-service sign-up could only ever produce an account
  that can do nothing. The header's Admin link is now `isStaff` rather than a hardcoded `false`.
- **Facebook import stays on the owner's machine.** A browser cannot fetch facebook.com (CORS), so
  `/api/unfurl` in `vite-dev-api.mts` remains the only server-side piece; `unfurlAvailable`
  (`import.meta.env.DEV`) disables the two fetch buttons everywhere else and says why. Everything
  else — text, photos from the device, publishing — works on the deployed site.

**Verified against the live database, not just the UI**: signed out, `/admin` shows the sign-in prompt;
as staff, the message the contact form stored on 2026-09-06 is readable and a publish toggle round-trips;
as a signed-in user with **no** role, `select` on `contact_messages` returns `[]`, `insert` into
`projects` is refused `42501`, and an upload to the `catalog` bucket is refused 403. `pnpm run build`
ships the admin chunks (largest 31 kB) with no `service_role` string in the bundle.

**Dashboard — `/admin` (2026-10-03), phase 1 of 2.** Replaces the module-card home page (deleted; the
sidebar now does that navigation). Counts come from `src/admin/statsApi.ts` as `head: true` COUNT queries
— ten totals transfer no rows, where fetching and counting in JS would grow with the catalogue and push
the work onto a phone. The "ต้องจัดการ" box leads, before the raw totals: a dashboard that opens with
counts makes you hunt for the one number that is actually a task. A project is `kind <> 'community'`
rather than `kind = 'project'`, because rows created before that column existed have it NULL.

The **GA4 card is now live** — see "GA4 dashboard stats" below. (It was a placeholder until 2026-10-07
because `VITE_GA_ID` was unset and reading the Data API needs a server-held key; both are resolved.)

**Back-office sidebar — `src/admin/AdminLayout.tsx` (2026-10-03).** Every `/admin` screen sits beside a
collapsible left nav. Two components by width, deliberately: a **permanent** drawer on `md`+ that shrinks
to a 64px icon rail (names move into tooltips, since an icon alone says nothing), and a normal overlay
below that, opened from a floating button — a rail would eat a fifth of a 375px screen and still not be
readable. Collapsed state persists in `cg:admin-nav-collapsed`, inside try/catch because blocked storage
throws. `src/admin/modules.tsx` holds the one list both the sidebar and the admin home page read, so a
new screen appears in both or neither. `activeModule()` matches **longest-prefix**: every admin path
starts with `/admin`, so a plain `startsWith` would light up the dashboard on every screen.

**Role management — `/admin/users`, migration `20260913140000_admin_manages_roles.sql`.** Adding or
removing a staff member is a screen, not a SQL edit. Two things are deliberately NOT in the migration:
who works here (an employee's e-mail in a migration is committed to git forever and replayed into every
environment, and a new hire would mean a code change and a redeploy), and the first admin — only an
admin can appoint one, so that single grant stays manual:

    update public.profiles set role = 'admin' where email = 'you@example.com';

⚠️ **`profiles` had a SELECT policy and nothing else**, so an UPDATE matched zero rows and PostgREST
answered **200 with an empty body** — a silent no-op that looks exactly like success. `setRole` therefore
treats an empty result as a failure and names the migration in the message; without that check the
screen would have reported success for a change that never happened. `profiles_admin_update` also
refuses `id = auth.uid()`: a sole admin demoting themselves would lock every human out of role
management permanently, recoverable only with the service key.

**Still open:** `/admin/leads` is the legacy localStorage table, superseded by `/admin/messages`.

## Contact-message notifications — `functions/api/notify-contact.ts` (2026-10-12)
Until now a submitted contact form only landed in `contact_messages`; **nobody was notified** and a
message was seen only when staff happened to open `/admin/messages`. Now a **Supabase Database Webhook**
on `contact_messages` (event INSERT) POSTs each new row to the Pages Function `notify-contact`, which
fans it out over two independent channels:
- **E-mail** via the **Brevo** transactional API (`POST /v3/smtp/email`) → `NOTIFY_EMAIL_TO`
  (contact@thaidongdee.com). `replyTo` is set to the customer's own address so staff can reply directly.
- **LINE** via the **Messaging API** `push` → each id in `LINE_NOTIFY_TO` (the staff group/room/user).
  ⚠️ **Never broadcast**: with no target set, LINE is skipped rather than messaging the OA's customers.
  (LINE Notify shut down 2025-03-31 and is not an option; this is the Messaging API plan from 2026-09-13.)
- Firing from the **DB webhook**, not the form, so every insert is covered wherever it came from and no
  key/token reaches the browser — same shape as `admin-users.ts` / `ga-stats.ts`, dependency-free `fetch`.
- **Best-effort + independent**: a channel whose env vars are unset is skipped; one failing never blocks
  the other. The endpoint is authenticated by a shared `x-webhook-secret` header (refuses 503 if the
  secret is unset, 401 on mismatch) so it can't be used to spam the team; once authenticated it always
  returns 200 (a channel failure is in the body) so the webhook is not retried into re-spamming.
- Verified with a local Node harness (stubbed `fetch`): GET→405, bad/absent secret→401, full env → a
  correctly-shaped Brevo body (sender/to/subject/replyTo) + a LINE push to **each** target, missing env →
  both skipped with zero outbound calls (still 200), non-INSERT ignored. tsc clean.
- ⚠️ **Manual, post-deploy** (cannot be verified from code — needs live keys): set the Production env
  vars in Cloudflare Pages (see `.env.example`: `CONTACT_WEBHOOK_SECRET`, `BREVO_API_KEY`,
  `NOTIFY_EMAIL_TO/FROM[/_NAME]`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_NOTIFY_TO`); issue a LINE Messaging
  API channel access token for the OA and capture the staff **group id** (add the OA to the group, read
  `source.groupId` from a webhook event — e.g. point the channel's webhook at webhook.site once); then
  create the Supabase webhook (Database → Webhooks → `contact_messages`, Insert, HTTP Request, URL
  `https://thaidongdee.com/api/notify-contact`, header `x-webhook-secret`). Same Pages-Functions caveat as
  admin-users/ga-stats: the committed `wrangler.jsonc` assets-only Worker flow does NOT run `functions/`.
- Scoped to `contact_messages` only; the designer's `leads` could be wired the same way later.

**🚀 Phase 2.5 — Deploy to Cloudflare Pages (2026-09-06).** Ship the marketing site publicly *before*
starting Phase 3, so the DB work happens against a real deployment.

- **Host: Cloudflare Pages** (chosen by the user). Static build, no server. Recommended wiring is Pages'
  **Git integration** (Dashboard → Workers & Pages → Create → connect the GitHub repo): build command
  `pnpm run build`, output dir `dist`, production branch `main`. No API token in the repo, and every branch
  gets a preview URL for free. A GitHub Actions deploy workflow is the alternative if the repo must stay
  disconnected — it needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` secrets.
- **`public/_redirects`** — the one thing that actually blocks a deploy. `BrowserRouter` uses real paths, so
  without a `/* /index.html 200` rewrite every URL except `/` 404s on refresh or when shared. Note
  `pnpm run preview` does this fallback on its own, so the bug is invisible locally — it only appears on the
  host. The file also maps `/version` → `/version.json`.
- **`/version`** — `vite.config.ts` emits `dist/version.json` (`{version, sha, built_at}`) at build time; sha
  comes from `CF_PAGES_COMMIT_SHA` / `GITHUB_SHA`, falling back to local git. Satisfies the global rule.
- **Build env vars** (Pages → Settings → Environment variables; see `.env.example`):
  `SITE_URL` = the canonical origin, used by `scripts/generate-seo-files.mjs` (robots/sitemap) *and* by the
  og:url/og:image tags. It **falls back to Cloudflare's own `CF_PAGES_URL`**, so a Pages build is
  self-configuring and needs no variable set; with neither, sitemap and og:url/og:image are skipped rather
  than guessed. `CF_PAGES_URL` is the *deployment's* URL (`https://<hash>.<project>.pages.dev`, a new hash
  every build), so on a production build the deployment label is stripped to reach the stable
  `<project>.pages.dev` — otherwise the sitemap advertises 25 URLs that go stale on the next deploy.
  Workers Builds (the dashboard's newer "Create an app" flow) has **no** URL variable at all, so `SITE_URL`
  must be set by hand there; it does provide `WORKERS_CI_BRANCH` / `WORKERS_CI_COMMIT_SHA`, which the build
  reads alongside the `CF_PAGES_*` pair. `wrangler.jsonc` is committed for that flow — an assets-only Worker
  whose `not_found_handling: "single-page-application"` is the Workers equivalent of `_redirects`. `VITE_GA_ID` = GA4 measurement ID, production only.
- **Domain decision (2026-09-06):** no custom domain is being bought soon, so the site launches on
  `<project>.pages.dev` **and is indexed there** (the user's call, knowing that those URLs will later compete
  with a real domain and need redirects/canonicals when one arrives).
- **Preview deployments are not indexed.** Every branch push on Pages is published at its own public
  `<hash>.<project>.pages.dev`; indexing those would make the site compete with copies of itself. A build
  whose `CF_PAGES_BRANCH` is not `main` gets `robots.txt` = `Disallow: /`, no sitemap, and a
  `<meta name="robots" content="noindex, nofollow">` (robots.txt alone doesn't stop a crawler that already
  has the URL from a link). A local or GitHub Actions build has no `CF_PAGES_BRANCH` and is treated as
  production, so `pnpm run build` keeps behaving normally. Verified by building all three cases.
- **GA4** — `src/analytics/ga.ts` + `RouteAnalytics` (mounted in `App`). Loads gtag.js only when `VITE_GA_ID`
  is set, so dev/preview traffic never reaches the company's property. Uses `send_page_view: false` plus an
  explicit `page_view` per route change, because GA's automatic page view fires once per script load and
  would report an entire SPA session as a single page.
- **Share tags** — og/twitter tags injected into `index.html` at build. They are **site-wide, not per route**:
  a crawler that doesn't run JS only ever sees that one file. Per-page cards need prerendering (below).

**LIVE since 2026-09-06: https://thai-dd.pages.dev** (Cloudflare Pages, Git integration, production branch
`main`). Verified against the deployed site: every route returns 200 on a direct request (the `_redirects`
proof), `/version` and `/version.json` both serve `{version:"main", sha, built_at}`, `robots.txt` allows
indexing, `sitemap.xml` has 25 URLs, og/twitter tags are present, the home page loads ~215 kB of JS with no
three.js, and GA is inert (no `VITE_GA_ID` set yet).

**Accepted risks — the user decided to launch with these known-broken (2026-09-06), traffic being ~zero:**
- **Prices on the site are placeholders.** `products.ts` (฿432k–฿972k) and the per-sqm rates in
  `pricing/config.ts` are invented numbers shown to customers with no disclaimer.
- **Every form is a dead end.** `/contact` and `LeadFormDialog` write to the *visitor's own* localStorage and
  then say "ส่งเรียบร้อย ทีมงานจะติดต่อกลับ". Nothing reaches the team. Phase 3's backend is the fix.
- **`/admin` is public and unguarded** (no auth check in `AdminPage`), and the header links to it for
  everyone; `/login` is a non-functional mock. (Both are now guarded, and kept out of the index by `X-Robots-Tag: noindex` rather than Disallow — see "Private screens".)

**Code-splitting — DONE (2026-09-06).** Routes are `React.lazy` (only `HomePage` stays eager, since `/`
redirects to it), each layout wraps its `<Outlet/>` in `<Suspense fallback={<RouteFallback/>}>`, and
`Scene3D` is lazy *inside* `DesignerPage` so three.js/r3f/drei only downloads when someone actually opens the
3D view. Measured on the built site: the marketing home went from **480 kB → 212 kB** of JS (encoded, 12
files) with no three.js at all; `/design` is 233 kB, and the 231 kB `Scene3D` chunk arrives on the 3D toggle.
`src/ui/RouteFallback.tsx` holds the spinner — it must NOT live in `App.tsx`, which imports the layouts that
use it (import cycle).

**Still open after this phase:** per-route `<title>`/meta/OG (needs prerender or SSG) · a real 1200×630 share
image (`brand/logo-shield.png` is 540×515 and will be cropped) · ~~a PDPA cookie-consent banner before GA4 counts as compliant~~ (done 2026-10-09, see "Cookie consent") · custom domain + DNS.

**🔨 Phase 3 — IN PROGRESS: real backend (Supabase) + admin for catalog content.** Schema/RLS/repositories/Storage + a dev-only portfolio import have landed on `feat/supabase-catalog-admin` (see Current state); real auth and the production admin UI are still pending.

**Decision (2026-09-06, reverses the earlier "separate repo" note): the admin stays in THIS repo**, as a
self-contained `src/admin/` folder behind lazy-loaded `/admin/*` routes. Reasons: `Product` / `Project` /
`Localized` / `CATEGORY_META` are shared with the marketing pages and would immediately need a versioned
shared package if split; splitting gives **no** security benefit (the admin bundle is client-side either
way — the real gate is Supabase Auth + RLS on the server); one repo = one deploy, one pipeline, one
migration history for a team this size. Keep `src/admin/` free of imports *from* marketing pages (one-way
dependency: admin → catalog/types, never the reverse) so a future split stays cheap.
*Split later only when:* another team owns admin, it needs its own release cycle, or it must sit on a
separate domain / behind VPN.

**Order matters — backend first.** Products today are a hardcoded seed (`src/catalog/products.ts`) and every
"backend" is localStorage. An admin written against localStorage would only edit data in the editor's own
browser; site visitors would see nothing. So:

**3.0 — Hosting + cost (decided 2026-09-06).** Supabase Free for dev/staging, **Pro ($25/mo) for production**
once the site goes live. Free tier gives 500 MB DB / 1 GB storage / 5 GB egress / 50k MAU / 2 projects —
all far above what ~16 catalog rows and their photos need. Its two real problems are **auto-pause after
1 week of inactivity** (a quiet marketing site WILL hit this, and every page that reads the catalog then
errors) and **no backups** (the `leads` table is real customer contact data). Both are patched with cron,
so free tier can carry us until launch:
- `.github/workflows/supabase-keepalive.yml` — **written (2026-09-06)**: daily 03:00 UTC `select 1` so the
  project never idles into a pause. Runs in a pinned `postgres:17-alpine` container so the client version
  never has to be guessed.
- `.github/workflows/supabase-backup.yml` — **written (2026-09-06)**: daily 18:00 UTC `pg_dump --schema=public
  --format=custom`, uploaded as a workflow artifact with 90-day retention (GitHub's max). It restores the
  DATA, not Supabase's `auth` users — those need Supabase's own tooling. It also fails on a dump < 1 KB,
  because a "successful" backup of nothing is the failure mode that goes unnoticed for months.
- Both read `SUPABASE_DB_URL` from a repo secret. **Missing secret → warning + skip; a broken/failed
  connection → hard failure.** The distinction is deliberate: "not set up yet" and "set up but broken" must
  not look the same in the Actions log. The cost of the warning path is that a skipped keepalive is quiet —
  so after creating the Supabase project, set the secret and confirm one green run of each workflow.
- **Both workflows only start running once they are on the default branch** (GitHub schedules cron from
  there, not from a feature branch).
- ⚠️ This keeps a free project *alive*, it does not buy an SLA. Move to Pro the moment downtime costs a
  real customer.
- **SQL client access (DBeaver / pgAdmin / TablePlus):** Supabase is plain Postgres — connect with the
  Postgres driver, `db.<project-ref>.supabase.co:5432`, db `postgres`, user `postgres`, **SSL required**.
  Direct connection is **IPv6-only** unless the IPv4 add-on is bought; on an IPv4-only network use the
  session pooler instead (`aws-<region>.pooler.supabase.com:5432`, user **`postgres.<project-ref>`**).
  Never use port 6543 (transaction mode) from a GUI client — no prepared statements. Note that connecting
  as `postgres` **bypasses RLS entirely**, so 3.6's RLS verification must NOT be done through a SQL client.

**3.1 — Supabase project + schema.** Tables mirroring the existing types (bilingual columns as `jsonb`
`{th,en}` so `Localized` maps 1:1):
- `products` — `id uuid pk`, `slug text unique`, `category text check in (house|electronics|furniture|rental|contracting)`,
  `name jsonb`, `short_desc jsonb`, `price_from numeric null`, `price_unit jsonb null`, `specs jsonb`
  (array of `{label,value}`), `featured bool`, `sort_order int`, `published bool default false`,
  `image_path text null`, `created_at`/`updated_at timestamptz`.
- `projects` — same shape as `Project`: `slug`, `title jsonb`, `location jsonb`, `year text`, `category`,
  `area text null`, `description jsonb`, `featured bool`, `published bool`, `image_path text null`.
- `leads` — flatten `Lead`: contact columns + `status text`, `plan jsonb` (frozen `DrawingState`),
  `grade text`, `estimate jsonb`, `created_at`.
- `contact_messages` — replaces localStorage `cg:contact-messages`.
- `price_config` — single row replacing `cg:price-config`, so pricing stops being per-browser.
- `profiles` — `id uuid` (= `auth.users.id`), `role text check in (admin|staff)`. Role lives in a table, not
  in client state.

**3.2 — RLS (this is the actual security boundary).**
- `products` / `projects`: `select` to `anon` **only where `published = true`**; all writes require
  `exists (select 1 from profiles where id = auth.uid() and role in ('admin','staff'))`.
- `leads` / `contact_messages`: `insert` allowed to `anon` (public forms), `select`/`update` admin-only —
  otherwise anyone could read every customer's phone number.
- `price_config`: public `select`, admin-only `update`.
- Storage bucket `catalog` (public read, admin write) replaces the `public/products/<slug>.jpg` convention;
  `SmartImage` gains a Supabase-URL path and keeps the local-file fallback.

**3.3 — Repositories (same async pattern as `LeadRepository`).** `src/catalog/repository.ts`:
```ts
interface ProductRepository {
  list(opts?: { category?: ProductCategory; includeUnpublished?: boolean }): Promise<Product[]>
  get(slug: string): Promise<Product | null>
  create(input: Omit<Product, 'id'>): Promise<Product>
  update(id: string, patch: Partial<Omit<Product, 'id'>>): Promise<Product>
  remove(id: string): Promise<void>
}
```
Plus `ProjectRepository` (identical shape over `Project`). Ship **two** implementations: `SeedProductRepository`
(wraps today's static arrays, read-only — keeps the site working with no Supabase config) and
`SupabaseProductRepository`, selected by whether `VITE_SUPABASE_URL` is set. Marketing pages switch from
importing `PRODUCTS` directly to reading through the repo — that refactor is the whole point and must land
before any admin UI.

**3.4 — Real auth.** Replace the mock `src/auth/AuthProvider.tsx` (localStorage `cg:session`) with Supabase
Auth: email+password (Google/Facebook later — the `/login` buttons already exist as visuals). `requireAuth`
keeps its current call sites; add `useRole()` reading `profiles`. Sign-up must NOT self-assign a role —
roles are granted by an existing admin or directly in the DB.

**3.5 — Admin UI (`src/admin/`, lazy-loaded).**
- Routes: `/admin` (dashboard) · `/admin/products` (table: search + category filter + published toggle) ·
  `/admin/products/new` · `/admin/products/:id` (bilingual form — TH/EN tabs per field, specs repeater,
  image upload, publish switch) · `/admin/projects/*` (same) · `/admin/leads` (the current `AdminPage` table,
  moved) · `/admin/pricing` (edit `price_config` — finally kills the placeholder rates being per-browser).
- `AdminGuard` component: redirect to `/login` when signed out, show "no access" when role is missing.
  Client-side guard is UX only — RLS is what actually enforces it.
- All of `src/admin/*` behind `React.lazy` + `Suspense` so the marketing bundle doesn't grow (main chunk is
  already ~1.68 MB / 490 kB gzip).

**3.6 — Verify before calling it done.** `pnpm run build` + `pnpm run lint`; create/edit/publish a product in
admin and confirm it appears on `/products` in a **signed-out** browser; confirm a signed-out client cannot
`select` an unpublished row or any lead (test against the API directly, not through the UI).

**Open questions (ask, do not guess):** who hosts Supabase (company account vs dev account); whether product
prices shown publicly are final or "from" figures; whether `AdminPage`'s existing localStorage leads need
migrating into Supabase or can be dropped.

**Business (stated by user):** CG's main line is **knock-down / prefab houses**; secondary lines are **electronics** and **furniture**; also **construction-equipment rental**; and **general contracting** (`contracting` category — งานรับเหมาทั่วไป, e.g. fiber-optic cabling, electrical systems, added 2026-09-07). The public site must present these.

**`contracting` category (added 2026-09-07):** a 5th `ProductCategory` — teal `#0F6E56`, `EngineeringIcon`, label `mkt.home.svc5`. Wired through `types.ts`, `categories.tsx` (`CATEGORY_META` + `PRODUCT_CATEGORIES`), `HomePage` services array (5th card — the `md:repeat(4,1fr)` grid wraps it to a 2nd row), and the `mkt.home.svc5`/`mkt.service.contracting` i18n (th+en). Seed content: 2 quote-only products (`fiber-optic-cabling` — best seller, `electrical-systems`) + 1 project (`fiber-cabling-udon`). DB CHECK constraints widened by `supabase/migrations/20260907140000_add_contracting_category.sql`. Verified on `/home/contracting` and `/products?category=contracting` (tsc -b clean, no console errors).

**Key decisions:**
- **Keep the plan designer at `/`** (the tool stays the landing page). The marketing Home lives at a separate route (e.g. `/home`); nav links between them.
- **The admin back-office stays in THIS repo** (decided 2026-09-06, reversing the earlier separate-repo note) — isolated under `src/admin/`, lazy-loaded `/admin/*` routes, one-way dependency admin → catalog. See Phase 3 for the rationale and the split-later triggers. (`AdminPage` at `/admin` is the legacy leads table; it moves to `/admin/leads`.)
- Marketing content bilingual via i18n / `{th,en}` data fields; content stored through async repositories (localStorage now, swappable to a backend later), same pattern as `LeadRepository`.

**Planned public pages / sections:**
- **Home** (marketing) — hero + CTA to `/` designer, "what we do" service cards, featured products, featured portfolio, why-us + stats, testimonials, contact CTA, footer.
- **Products** (`/products`, `/products/:slug`) — categorized: knock-down house models / electronics / furniture / equipment rental; specs, price-from, images, "customize in the designer".
- **Portfolio** (`/portfolio`, `/portfolio/:slug`) — past projects (location, year, images, description).
- **About** (`/about`), **Contact** (`/contact`, reuse `LeadFormDialog` logic), optional **FAQ**.
- **MarketingLayout**: richer NavBar (+ mobile drawer) + Footer, replacing the current minimal AppBar for marketing routes.

**Planned data model:** `Product`, `Project`, `SiteContent`, `Testimonial`, `TeamMember`, `Faq` (+ repositories) — see the fuller breakdown discussed in-session.

**Cross-cutting flags:** SPA has weak SEO — marketing pages want prerender/SSG + per-route meta/OG; bundle already > 500 kB so lazy-load routes; real image hosting needs a backend; admin + gated actions need real auth (Supabase Auth chosen — Phase 3) — the `/login` page is currently a visual mock only.

## In progress — SVG 2D editor migration (spike/drawing-engine, uncommitted)
The 2D view is being moved off react-three-fiber onto a **pure-SVG vector renderer** so the on-screen plan and the (planned) PDF export share one code path and look identical — the reference being a siamplan.com construction set.
- **`src/sheet/`** (new):
  - `planSheetGeometry.ts` — pure helpers: `sheetBounds`, `planGrid` (structural grid axes → numbered ①②③ / lettered Ⓐ-Ⓔ bubbles), `dimensionChain`, `nodeDegrees`.
  - `PlanSheet.tsx` — the plan drawn as vector SVG (hollow mitered double-line walls via `computeWallOutlines`, door swing arcs / window glazing, fixtures, room name+area, grid bubbles, chained dimension runs). **Theme-aware** paper (follows dark/light via a `SheetPalette` from `useTheme().scene`); exposes `PRINT_SHEET_PALETTE` for a future black-on-white PDF. Accepts a controlled `viewBox` and `svgProps`. **Gotcha fixed:** `vector-effect:non-scaling-stroke` is NOT inherited from a `<g>` — it must sit on each stroked element, else `strokeWidth` is read in metres and walls balloon into a solid fill.
  - `PlanEditor.tsx` — interactive wrapper: owns pan (middle/Space-drag) + wheel-zoom-to-cursor `viewBox` state, converts pointer→world via the SVG CTM, and **reuses the existing `scene/useInteraction` state machine** (it was already pure). Overlays: node handles, rubber-band draft wall, snap ring, and a translucent **ghost preview** that follows the cursor for fixtures/openings/draw.
- **Wall types**: `src/drawing/wallTypes.ts` — `WALL_TYPES` (auto / exterior 0.2 / load-bearing 0.25 / interior 0.1 / partition 0.075). The draw tool (`tools.ts`) now carries `{ wallTypeId, thickness }`; `commitWall`/`addWall` accept an explicit `thickness`. Sidebar's old **Starter plans** list is replaced by a **Wall types** palette (templates still available in the gallery). `ItemPreview` gains `WallTypePreview`.
- `DesignerPage` now renders `PlanEditor` (not `DrawingCanvas`) in the plan view; the r3f `scene/` 2D components are currently unused but retained.
- `vite.config.ts` honours `PORT` env (autoPort dev servers).
- **Verified** (dev server, both themes): drawing, node handles, live grid+dimensions, ghost preview, wall-type palette, bottom toolbar, theme-following paper. `pnpm run build` passes.
- **TODO next**: (1) remove the right-panel Material-grade toggle → single estimate + a bottom-toolbar **material mode** where clicking a room assigns materials for a detailed per-area estimate (requested, not yet designed/built); (2) PDF A4 export (cover + plan + elevations + 3D snapshot + door/window schedule + BOQ) auto-download after design; (3) delete the now-dead r3f `scene/` 2D files once the SVG editor is signed off; (4) touch-device testing of the new pointer path.

## Admin user management — `/admin/users` + `functions/api/admin-users.ts` (2026-10-06)
Full staff account management from the back office, not just roles.
- **The privileged operations run in a Cloudflare Pages Function** (`functions/api/admin-users.ts`), because they need the Supabase **service_role** key which must never reach the browser. The browser calls `/api/admin-users` with the signed-in user's access token; the function verifies that token against GoTrue **and** that the caller is `role = 'admin'` in `profiles` (service_role read), then performs the action. Dependency-free (plain `fetch` to GoTrue + PostgREST). Ships with the Pages build — **no Supabase CLI / Docker** — the one manual step is setting `SUPABASE_SERVICE_ROLE_KEY` as a **Production secret** in Cloudflare Pages (it reuses the existing `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
- Actions (email-only for passwords — nobody types another person's password): **invite** (`/auth/v1/invite`), **send set/reset-password email** (`/auth/v1/recover`, anon key), **change email** (`admin/users/{id}` with `email_confirm: true`), **change display name** (stored in auth `user_metadata.full_name`/`name`), plus the existing **role** change (straight to `profiles`, RLS-enforced). Invite/reset links `redirect_to` the site `/login` (the recovery landing). Needs SMTP — Brevo is already configured.
- **`src/admin/usersApi.ts`** adds `callAdmin()` (token-bearing POST), `listAuthUsers`, `inviteUser`, `sendPasswordReset`, `updateUserEmail`, `updateUserName`. **`src/pages/AdminUsersPage.tsx`**: name column, invite button, per-row menu (rename / change email / reset password), success snackbar.
- **Degrades gracefully**: if the function isn't deployed / the secret is unset, the page falls back to `listProfiles()` (list + role changes still work) and shows a warning explaining the Cloudflare secret step; the management buttons are disabled.
- ⚠️ **Assumes the Cloudflare *Pages* deployment** (Git integration, which reads `functions/`). The committed `wrangler.jsonc` assets-only Worker flow does NOT run Pages Functions — if the project is ever moved to that flow, `/api/admin-users` needs a Worker route instead.
- Cannot be verified from this environment (the page is behind `AdminGuard`/sign-in and the function needs the production secret); verify after deploy by signing in as admin.

## GA4 dashboard stats — `/admin` + `functions/api/ga-stats.ts` (2026-10-07)
Real visitor numbers on the back-office dashboard, replacing the honest placeholder card.
- ⚠️ **Fixed 2026-10-09: nothing was actually being recorded until then.** The `gtag` shim pushed a rest-parameter array instead of `arguments`, so gtag.js loaded but never sent a hit (see MEMORY.md). Numbers before the fix are zero, not low.
- **Tagging is done (item 1):** a GA4 property **"TDD Website"** (property id `557855535`, web stream
  `16057882667`, measurement id **`G-X71E2D3Z9G`**) collects from `thaidongdee.com`. `VITE_GA_ID` is set in
  Cloudflare Pages (Production) and verified in the live bundle. (The earlier auto-created "when-cookie-deram"
  property is orphaned — safe to delete.)
- **Reading the numbers (item 2) is a Cloudflare Pages Function**, same shape as `admin-users.ts`: the browser
  POSTs to `/api/ga-stats` with the signed-in user's access token, the function verifies it + `role='admin'`
  (service_role read), then calls the **GA4 Data API** as a Google **service account**. The service-account
  JWT is signed in-function with **WebCrypto** (`crypto.subtle`, RS256) and exchanged for an OAuth token — so
  the function stays dependency-free (no `google-auth-library`). It runs `runRealtimeReport` (active users) +
  two `runReport` totals (7 / 28 days: users / sessions / pageviews) + top pages + **top products by
  `itemName`/`itemsViewed`** (answers "which products do people look at", from our `view_item` events). The
  two breakdowns are best-effort (a wrong item-metric name can't blank the headline numbers).
- **`src/admin/gaApi.ts`** `loadGaStats()` returns `{configured:true, …}` or `{configured:false, reason}` —
  not-set-up is a normal state, not an error (only auth/Google failures throw), so the card shows three
  distinct states. **`src/pages/AdminDashboardPage.tsx`** `GaCard` renders live numbers, or names exactly
  which env var is still missing.
- **Manual deploy steps** (none are code): create a Google Cloud service account with the **Analytics Data
  API** enabled, grant it **Viewer** on the GA4 property (GA → Admin → Property access management), then set
  three Production env vars in Cloudflare Pages — `GA4_PROPERTY_ID=557855535`, `GA_SA_CLIENT_EMAIL`, and
  `GA_SA_PRIVATE_KEY` (a **secret**). Until all three are set the card says what's missing. Private key
  newlines may arrive as literal `\n`; the function normalises both.
- Same Pages-Functions caveat as admin-users: the committed `wrangler.jsonc` assets-only Worker flow does NOT
  run `functions/` — this assumes the Pages Git-integration deployment.

### Conversion events — `generate_lead`, `contact_click` (2026-11-07)
GA measured what people **looked at** (`page_view`, `view_item`, `select_item`) and nothing about whether
anyone actually made contact: a form send is an AJAX insert and a `tel:`/LINE/`mailto:` click leaves the
page, so neither is ever a page view. For a contractor's site that is the only number worth planning around.
- **`trackLead(method, topic?)` → GA4 `generate_lead`** (a recommended event, so it reports natively).
  `method` is `contact_form` (`ContactPage`) or `designer_plan` (`LeadFormDialog`). Fired **after** the
  record is stored, never on the click — `sendContactMessage` / `onSubmit` throw on failure, and a message
  that reached nobody must not be counted. Verified: a forced HTTP 400 on the insert produced **0** events.
- **`trackContactClick(channel, surface)` → custom `contact_click`**, with `contact_channel`
  (phone/line/email/facebook/address) and `contact_surface` (`footer` | `contact_page`). Both renderers read
  `contact.json`, so every channel is covered at one place each: `FooterLink` gained an optional `onClick`,
  and the contact page's `info` rows now carry their `kind`.
- ⚠️ **No personal data, ever.** `lead_topic` is the dropdown's KEY (`quote`, `productPrice`, …), never the
  free-text detail; no name, phone, e-mail or message text is passed. Google's terms forbid it and
  `/privacy` states in writing that this dataset holds none — a stray parameter makes the notice false.
  `mkt.privacy.collect4d` (th + en) and the notice's date were updated **in the same change**, per the rule
  in `PrivacyPage.tsx`.
- Consent is inherited for free: `trackEvent` no-ops until `window.gtag` exists, and gtag only loads after
  the visitor accepts (`RouteAnalytics`); after a withdrawal the `ga-disable-<ID>` flag drops the hits.
- **Verified locally** (`VITE_GA_ID=G-TESTONLY0`, Supabase insert stubbed in the browser so no real message
  or team notification was sent): all four `contact_click` variants and `generate_lead`
  (`method: contact_form`, `lead_topic: quote`) reach `gtag` with the right parameters, `dataLayer` entries
  are `[object Arguments]` (the 2026-10-09 failure mode is absent) and `page_view` physically reaches
  `/g/collect`. ⚠️ The event hits themselves could **not** be observed on the wire: GA stops sending after
  its config response for a measurement ID that does not exist — a hand-written `gtag('event', …)` control
  behaved identically, so this is the fake ID, not the code. **Confirm on the real property after deploy**
  (GA → Realtime / DebugView), then mark `generate_lead` as a key event in GA → Admin → Events.
- **Local dev + always-on structure (2026-10-07).** Pages Functions don't run under `pnpm run dev`, so the
  card used to error with "no such dev endpoint" locally. `vite-dev-api.mts` now mirrors `/api/ga-stats`
  (signing the SA JWT with `node:crypto`, no auth check — localhost only): set the same three vars in
  `.env.local` and the local card shows real numbers. ⚠️ its `.env.local` parser allows **digits** in names
  (`GA4_PROPERTY_ID`) — the older `credentials()` parser's `[A-Z_]` would silently skip it. `GaCard` now
  **always renders its full structure** (the three metric boxes + the top-products section), filling "—" and
  a short note when GA is unreachable or unconfigured, instead of collapsing to a bare error — so it reads as
  a dashboard panel in every state.

## Cookie consent (PDPA) + `/privacy` — `src/consent/`, `src/pages/PrivacyPage.tsx` (2026-10-09)
- **Opt-in.** GA4 is not loaded at all until the visitor accepts; undecided = declined. Choice stored in
  `cg:cookie-consent` as `{choice, at}` (the timestamp is what PDPA expects you to be able to show).
- **Banner** (`CookieConsent`): equal-weight "ใช้เฉพาะที่จำเป็น" / "ยอมรับคุกกี้สถิติ" buttons, non-blocking, links to
  `/privacy`. Renders nothing until mounted, so it is never baked into the 59 prerendered pages.
- **Withdrawal** from the footer's "ตั้งค่าคุกกี้" on every page: sets GA's `ga-disable-<ID>` flag and deletes `_ga*`
  cookies (a loaded script cannot be unloaded). `initGa` CLEARS that flag first — without it, accepting after the
  page had already applied "undecided → disabled" loaded GA and still sent nothing until a reload (bug caught while
  porting the work).
- `RouteAnalytics` listens for `cg:consent-change`, so accepting starts tracking from that page view, no reload.
- **`/privacy`** describes what the code actually does: forms, account, local profile store, GA (consent only),
  processors (Supabase — **AWS ap-south-1 Mumbai**, verified from the DB host's IPv6 against AWS ip-ranges, not
  Singapore as first drafted; Cloudflare; Google Analytics; Brevo; Google Maps embed). Controller = the registered
  name + registration no. Prerendered and in the sitemap. ⚠️ Any new form, cookie or processor must update it in
  the same change.
- Verified in the browser with `VITE_GA_ID=G-TEST00000`: undecided → no gtag script, no hits; accept → `page_view`
  sent immediately; reload → no banner, route changes counted; withdraw → `_ga` cookies gone, no further hits.
- Effect on numbers: GA now counts only visitors who accept, so it under-reports real traffic by design.

## Company info + certificates — `/admin/company`, `/admin/certificates` (2026-10-08)
The legal block on `/about` and a new **"ใบอนุญาตและเอกสารรับรอง"** section are edited from the back office instead of in code.
- **Migration `20261008120000_company_info_and_certificates.sql`** (additive, re-runnable): `company_info` — ONE row
  (`id = 1` enforced by a CHECK), typed columns (`legal_name`/`status`/`business_type`/`activities` as `{th,en}` jsonb,
  `registration_no`, `registered_on date`, `capital numeric`), seeded with the DBD values; public read, staff UPDATE only
  (no insert/delete — deleting it would blank the live legal block). `certificates` — `title`/`issuer` jsonb, `doc_no`,
  `issued_on`, `expires_on`, `file_path`, `file_type image|pdf`, `sort_order`, `published`; public reads published rows,
  staff write. New public bucket **`documents`** (images + **PDF**, 10 MB) — `catalog` only accepts images.
  Verified on a throwaway Postgres: applies twice, anon sees only published rows, anon writes refused, a 2nd company row rejected.
- **Order-independent rollout.** `CompanyProvider` (`src/company/`) starts from `COMPANY_FALLBACK`
  (`src/content/company.ts`) and keeps it when the fetch fails — which is what PostgREST's 404 (`PGRST205`) for a missing
  table looks like — and `scripts/prerender.mjs` `loadCompany()` treats the same failure as "use the fallback" instead of
  failing the build. So the code can deploy before the migration is pushed; nothing visible changes until it is.
- Dates are stored as ISO (CE) and **formatted per language** on display (th-TH → พ.ศ.); capital as a number → "1,500,000 บาท" / "THB 1,500,000".
- **Expired certificates are hidden from the public page automatically** (Bangkok date), and the admin list flags them.
  Unpublished rows are filtered client-side too, because a staff session can read them through RLS.
- ⚠️ The `documents` bucket is public: an unpublished certificate's file is still readable by anyone with its URL (random
  path). The admin page warns to redact ID-card numbers/signatures before uploading.
- The prerendered `/about` carries the certificates (`render(url, catalog, company)`), so they reach crawlers; a change
  in admin shows on the live SPA immediately and in the static HTML on the next deploy.
- Admin calls in `src/admin/companyApi.ts`; a refused UPDATE (RLS → 0 rows, HTTP 200) is reported as a failure, not success.

## Product models, multi-category, discount & instalments — (2026-10-10)
Four additive product features, all behind one migration
(`20261010120000_product_variants_categories_discount_installment.sql`). Every new column has a
default, and `repository.ts` / `productApi.ts` default each field, so a DB that hasn't run the
migration still loads and edits products (the new controls just do nothing until it runs).
- **Multi-category — primary + extras.** `category` stays the single primary one (URL `/home/:service`,
  best-seller-per-category, admin table, the product's own path); a new `extra_categories text[]` lists
  others it should ALSO appear under. `productInCategory()` (in `CatalogProvider`) is the one matcher —
  `useProductsByCategory` now uses it, so a product shows in every selected category's `/products` filter
  and service home. A CHECK keeps the array to the five valid categories; the primary is never duplicated
  into it. (NOT a pure array — chosen to avoid rewriting URL/best-seller/table logic; the fork the user picked.)
- **Instalments — a boolean** `installment`; shows a "ผ่อนได้" chip on cards + detail. No terms stored (the user's choice).
- **Discount** `discount jsonb` = `{kind:'amount'|'percent', value, start?, end?}`, null when off. A null/absent
  `start`/`end` is an open bound, so no dates = always on; it only shows while active (`discountActive`).
  `catalog/pricing.ts` is the one place the rules live (`applyDiscount`, `discountBadge`, `productPriceView`,
  `variantPriceView`); cards/detail show the original struck through + the sale price + a `-10%`/`-฿N` chip.
  A quote-only product shows a price range from its spec rows only when a value opens with the amount ("25 บาท/เมตร");
  baht inside a sentence is not a price (the solar kit's monthly electricity was shown as one until 2026-12-24).
- **Variants (รุ่น/ขนาด)** `variants jsonb` = `[{id, name:{th,en}, priceFrom, priceUnit?, images[]}]`, each
  with its own price and photos. The detail page gets a variant picker that swaps the price + main photo;
  cards show a "from" range (lowest price across the product + variants). Empty = single-price product, as before.
  Discount + instalments are **product-level** (apply to every variant) — per-variant was deliberately not built.
- **Admin** (`AdminProductEditPage` + `productApi.ts`, Supabase-direct, same in dev & prod): extra-category
  chips, an instalment switch, a discount editor (type toggle + value + optional datetime-local window with a
  live ฿X→฿Y preview), and a variants repeater with per-variant image upload (own Storage sub-folder `v-<id>`).
  `ProductPriceLine` / `ProductBadges` (`catalog/ProductPrice.tsx`) render the price + chips consistently on
  `FeaturedSection`, `ProductsPage` and the detail page (the old per-page `priceLabel` helpers are gone).
- ⚠️ **The migration must be run in Supabase** (SQL editor) before the columns exist; verified so far by
  `tsc -b` + `oxlint` (warnings-only) + `vite build`. The admin form is behind sign-in and needs the
  migration, so the end-to-end save/display is verified after deploy — same caveat as the other admin features.

## 3D view — realism pass (2026-11-07)
The owner's ask: a customer should see the house they want as closely as possible. Chosen
direction: make the in-app three.js view look real (no AI render service, no per-image cost); the
owner's priorities, in order, were **more materials/colours**, then **detail on the house itself**,
then **furniture**. Sky and planting were explicitly deferred.

- **Finishes are a PATTERN × a COLOUR**, not a fixed list: 7 wall patterns (plaster, painted,
  brick, timber lap, fibre cement, stone, bare concrete), 4 roof (tile, metal, shingle, concrete
  deck), 5 frame finishes, with 10 wall and 8 roof colour swatches. Picking a material sets the
  colour it usually comes in; the swatch row then overrides it. Catalogue in
  `src/drawing/materials.ts` (pure data — `drawing/` still imports no three.js).
- **Textures are DRAWN IN CODE** onto a canvas (`src/scene3d/textures.ts`), not loaded as images:
  no megabytes to download, no third-party licence, tiles seamlessly by construction, and the
  greys tint to any colour because the material's `color` multiplies them. The same canvas is the
  colour map and the bump map. ⚠️ **The repeat must be per surface**, not per material — a box's
  UVs run 0..1 whatever its size, so one shared material stretches the same brick over a 1 m pier
  and an 8 m wall. `tiledMaterial()` clones the texture per surface (clones share the one uploaded
  canvas) and `PatternedBox` owns and disposes it.
- **Roof** (`roof.ts`): slope anchored at the WALL LINE with the overhang hanging below it, a
  fascia/barge board round every open edge, 3 pitches (`PITCH_RISE`), gable and shed ends closed
  with **wall** finish rather than roofing, and UVs in metres with **V always down the slope** so
  one drawing of corrugated sheet runs the right way whichever side the ridge lands on.
- **Openings** (`Openings.tsx`): a window is jambs + head + sill + mullion + pane + a projecting
  sill; a door is frame + panelled leaf + lever + threshold. At any distance a customer looks
  from, the frame is most of what says "window" — the old single translucent slab said nothing.
- **Two storeys** (`building3d.ts`): `{ storeys: 1 | 2 }` repeats the same plan a floor up, with a
  floor band between that both fills the structural gap and is what makes it READ as two storeys,
  plus a plinth at the foot of the exterior walls. The upper floor can only be the same plan —
  there is one plan — and the panel says so.
- **Furniture in 3D** (`Furniture.tsx`): beds, sofa, table, kitchen run, toilet, basin, built from
  boxes at each fixture's OWN width/depth so nothing overhangs the plan symbol it came from.
  Free-standing columns are drawn; junction columns are not (they are buried in their wall).
  Which way a piece faces cannot be read from the plan — the 2D symbol is a bare rectangle — so
  the convention is **back at local -depth**: headboard, sofa back, kitchen splashback.
- **Cutaway** — "ถอดหลังคา" hides the roof AND raises the camera, because at the ~29° that reads
  best for the outside a 2.7 m wall hides nearly 5 m of floor (see MEMORY.md). Only on that
  toggle, never on a plan edit, which would yank the view out from under an orbit.
- Lighting is a hemisphere + a sun with a shadow camera fitted to the plan + a fill from the
  shaded side. `shadows="percentage"`: three 0.185 deprecated `PCFSoftShadowMap`, which both
  `shadows` and `shadows="soft"` ask for.
- **Deferred, by the owner's call:** camera presets, a download-image button, and any AI
  photoreal render. (Sky, the environment map and planting were deferred too, and landed the
  next day — see below.)
- Verified in the browser on the `two-bed-8x6` template: all four roof shapes, both pitches
  either side of normal, 1 and 2 storeys, brick + colour swatches, and the cutaway with every
  piece of furniture visible. `tsc -b` clean, `oxlint` warnings-only (the pre-existing
  fast-refresh class), `pnpm run build` passes.


### Sky, reflections and planting (2026-11-08)
The pieces the owner had put off until the house itself was done (PR #62, merged).

- **The sky is a gradient dome drawn in code**, not drei's `<Sky>`. ⚠️ The Preetham
  atmospheric shader rendered the whole viewport **white** here, the house with it: its output
  is scene-referred radiance meant to be paired with a low tone-mapping exposure, and bending
  the exposure of an entire architectural view around one backdrop is the wrong trade. The
  same gradient canvas is PMREM'd into `scene.environment`, so what a window reflects IS the
  sky above it — one drawing, both jobs, and they cannot drift apart.
- ⚠️ **A dome needs `side: BackSide` and nothing else.** Adding the usual `scale={[-1,1,1]}`
  mirror as well flips the winding back, so every face is culled and the sky renders *nothing*
  — which looks exactly like "the sky is not implemented", not like a bug.
- ⚠️ **The blue is pulled down towards the horizon on purpose.** A sphere's V is linear in
  polar angle (`v = 0.5 − elevation/180`), so a view looking 15° down only ever shows the top
  ~7° of sky — the palest part of a true gradient. The physically-correct first version looked
  like there was no sky at all.
- **The exterior camera dropped from ~29° to ~15°** above the horizon and its pivot moved up to
  `eaves * 0.75`. Steeper than about 22° and the top edge of a 45° frame falls BELOW the
  horizon: the sky is rendered and never seen. The ground now runs to `span * 30`, so its edge
  never shows as a disc against the dome.
- **Glazing** gained `envMapIntensity: 2.4`, and its opacity went 0.38 → 0.6: a transparent
  material's specular highlight is scaled by its alpha, so at the old value the sky barely
  registered and every window was a flat dark hole.
- **Planting** (`src/scene3d/Scenery.tsx`): low-poly trees and shrubs at FIXED offsets in
  multiples of the house's half-extent — fixed rather than random so the garden does not
  rearrange itself on every plan edit — and deliberately off the `+x/+z` corner, which is where
  the camera starts: a tree across the front elevation hides what the customer came to see.
  Behind a "แสดงต้นไม้รอบบ้าน" switch, on by default.
- With the roof off the sun drops to 1.25 and the hemisphere rises to 0.8. Hard sun across an
  open plan drops each room into a black triangle, and seeing the rooms is the whole point of
  that view.
- Verified in the browser on `two-bed-8x6`: sky and horizon above the roof, planting on and
  off, and the cutaway with every piece of furniture readable. `tsc -b` clean, `oxlint`
  warnings-only, `pnpm run build` passes; the `Scene3D` chunk is 922 kB (drei's `Sky` import
  is gone, so this work costs ~17 kB).

### Opening the 3D view was a blank wait — measured, then cut (2026-11-08)
The owner's report: pressing "3 มิติ" takes a long time, add a loading state or show a rough
picture first. Measured on the live site before changing anything, because the obvious
suspect (the chunk) was not the expensive part:

| step | cost |
|---|---|
| `Scene3D` chunk | **241 kB gzip / 922 kB parsed**, TTFB 0.31 s on a desktop connection |
| parse + compile | a few hundred ms, more on a phone |
| **drawing the surface patterns** | **~1.55 s for the five a scene uses, at 512², blocking the main thread** |

The patterns were the biggest piece *and* the worst-looking one: `<Suspense>` ended when the
chunk arrived, so the spinner disappeared and the pattern drawing then froze the page with a
**blank canvas** on screen. Three changes:
- **Textures are 256², drawn in a 512 coordinate space** (`ctx.scale`) so no line or mortar
  joint changes width relative to its tile. 1.55 s → **363 ms**, measured the same way. At the
  sizes these tile to (0.5–3 m) and the distance a house is viewed from, 256 is enough.
- **The chunk is prefetched and the patterns pre-drawn while the customer is still in the 2D
  editor** (`requestIdleCallback`, 6 s timeout, one pattern per idle slice so the editor never
  drops a frame). Verified with a `PerformanceObserver` — `Scene3D.tsx` and `textures.ts` are
  fetched before the 3D button is ever pressed. ⚠️ `performance.getEntriesByType('resource')`
  is capped at 250 entries and in dev that buffer is full long before, which made the first
  check say the prefetch had not run at all.
- **One material per finish, not per surface (2026-11-12).** The pattern-drawing fix above cut
  1.2 s, and the view still took ~22 s to open in dev. Profiling with `PerformanceObserver` found a
  **single 12-second blocking task** and 90 `tiledMaterial` calls: the previous design cloned the
  texture per surface so each box could carry its own `repeat`, which meant **a material per box —
  and three.js compiles a shader program per material, twice over, because shadows need their own
  depth variant.** The tiling moved onto each geometry's UVs (`scaleUv` / `tilesAcross` in
  `Surfaces.tsx`): a box's 0..1 UVs are multiplied by `size / tile`, the roof's metre UVs are
  divided by the tile, and `sharedMaterial()` hands out one material per pattern × colour × side.
  Same picture, ~6 materials instead of ~90. ⚠️ Shared materials are deliberately NOT disposed per
  surface; the geometries are.
- **`Scene3DLoading`** covers the view for the WHOLE wait — download *and* first frame — showing
  the plan's isometric massing thumbnail (the gallery's `IsoThumbnail`, instant SVG) so there is
  a rough picture of their own house instead of a blank canvas. It lifts on a signal from
  `<FirstFrame>` inside the Canvas, which waits for the **second** `useFrame` (materials compile
  and textures upload during the first), with an 8 s guard so a failed context can never leave
  the cover up hiding the evidence.

## The 12 m modular cabin sample — `cabin-12x3-4` (2026-11-12)
The owner supplied a render + floor plan of a 12 m modular cabin and asked for it on the site as
a sample, as close to the original as possible, adding whatever furniture or finishes were
missing.

- **The dimensions are measured, not guessed.** The supplied plan's `12000` dimension line is
  963 px → **12.46 mm/px**, and every wall, opening and piece of furniture was read off at that
  scale (`PIL`, column/row darkness profiles, then crops read by eye for what the numbers could
  not say). Shell: **12.0 × 3.43 m**, rounded to 3.4. Porch 1.35 m, bathroom 6.55–9.0 × 0–1.72,
  bedroom from 9.0. Enclosed floor area comes out 36.2 m² = (12 − 1.35) × 3.4, which is the
  arithmetic check that the trace closes.
- **`Spec.openEnd`** (new) leaves one shell wall out, for the covered porch. Leaving the wall out
  rather than putting a wide opening in it keeps the bay **out of the room list**, so its 4.6 m²
  is not counted as living area or priced as one — while the roof still spans it, because the
  roof follows the corner nodes, which are still there.
- **`Spec.furniture[].width/depth`** (new) override the catalogue size, for a piece built to fit:
  here the kitchen run, 1.0 × 0.65 against the bathroom wall rather than the catalogue's 2.4.
- **Eight new fixtures**, each with a 3D model: `sofaL`, `coffeeTable`, `diningRound` (table and
  its four chairs as one piece, as the plan draws it), `chair`, `fridge`, `wardrobe`,
  `nightstand`, `shower`. They appear in the sidebar palette automatically — it iterates
  `FIXTURE_CATALOG`.
- **`PlanTemplate.finish`** (new) is the 3D finish a plan is meant to be seen in, applied when it
  loads: charcoal fibre-cement cladding, dark standing-seam metal roof at the low pitch, black
  frames. Without it the sample opened in the plaster-and-tile defaults and read as a different
  house. ⚠️ It is typed from the primitives in `drawing/` (`WallMaterial`, `RoofShape`, …), NOT
  from `Building3DOptions`, which lives in `scene3d/` — `drawing/` does not import from there.
- ⚠️ **Known difference from the render: one wall finish per house.** The original is charcoal
  cladding with warm timber accent panels; the 3D applies a single wall finish to every wall, so
  the sample is charcoal throughout. Per-wall finishes are a real feature, not a tweak.
- Verified headlessly against the built plan (`findRooms` in the page, no rendering needed):
  13 walls, 9 openings, 15 pieces of furniture, 3 rooms, 36.2 m² — then in the browser in 2D and
  3D, including the porch reading as a roofed open bay.

## House styles — a shape you pick, not a colour you approximate (2026-11-12)
Asked for Nordic houses **as a choice**, explicitly not "take what exists and make it look
similar". Two things in the roof made the real thing impossible, and both are fixed here.

- ⚠️ **Pitch was a rise in metres, not an angle.** `PITCH_RISE` held 2.3 m for "steep" whatever
  was under it, so one setting gave 53° on a 3.4 m wide cabin and 21° on a 12 m one — two
  different roofs under one name, and no silhouette-defined style is buildable that way. It is
  now `PITCH_DEGREES` (15 / 25 / 38 / 48°) and `riseFor(pitch, halfSpan)`, worked out inside
  `buildRoof` from the span each shape's slope actually crosses (a shed crosses the whole depth,
  the rest half of it). Checked: 48° gives 3.89 m over a 3.5 m half-span and 6.66 m over 6 m.
- ⚠️ **The overhang was a constant 0.4 m.** `EAVES_DEPTHS` = flush (0.02) / normal (0.4) / deep
  (0.8), picked in the panel. **Flush skips the fascia and barge boards entirely** — there is no
  overhang to trim, and a band hanging off the wall face is the exact thing the Nordic archetype
  is defined by not having.
- **A gable end can take its own finish** (`gableWall` / `gableColor`): the timber gable above
  dark walls that reads as Nordic at a glance. The roof already built its gables as a separate
  mesh with the wall finish, so this is one material, not new geometry.
- **`src/drawing/houseStyle.ts`** holds `HouseFinish` (roof shape, pitch, eaves, finishes — only
  primitives from `drawing/`, never `Building3DOptions`, which lives in `scene3d/`) and
  `HOUSE_STYLES`: nordic, nordicLight, modernBox, thaiContemporary, cabin. The 3D panel leads
  with them, and every control below stays live, so a style is a starting point rather than a
  lock. `PlanTemplate.finish` is the same type, so a plan can carry the style it is meant to be
  seen in.
- **`nordic-barn-7x9`** is the first plan that is a style rather than a layout: one steep gable
  down the length, glazing in the gable end because that is the elevation the shape is for.
  Verified headlessly — 4 rooms, 63.0 m² = 7 × 9 exactly, 9 openings — and in the browser, where
  switching the same plan to Thai contemporary turns it into a hipped, tiled, deep-eaved house.

## Cutaway walls, and furniture that looks like furniture (2026-11-12)
Three things asked for together: hide the walls in the way as the view turns, show the palette
in 3D while the 3D view is up, and stop the plan reading as "a lot of rectangles".

- **`Cutaway` (`Scene3D.tsx`)** takes away the shell walls standing between the camera and the
  rooms, live as you orbit. Every shell piece carries the direction it faces (`WallBox.outward`,
  set in `building3d.ts` by flipping the wall's perpendicular away from the plan's centroid) and
  one `useFrame` over the group hides anything whose outward face is turned towards the camera
  (`facing < 0.35`, so a wall seen edge-wise stays). One frame loop, not a hook per mesh —
  there are about ninety and they all answer the same question. Interior walls and the **floor
  plinth stay up**: the plinth draws the outline of the room the wall was taken from, which is
  what makes it read as a cutaway rather than a demolition. Visibility is hierarchical in
  three.js, so a door or window only needs the tag on its own group.
- **`src/sheet/fixtureSymbols.tsx`** is one plan symbol per fixture — beds with pillows and a
  turned-down sheet, a sofa with its back and arms, a round table with four chairs, a kitchen
  run with burners and a sink, a crossed box for a wardrobe, an oval pan for a WC, a swept
  screen for a shower. Drawn in the fixture's own metres with the back at `-y`, the same
  convention the 3D models use. ⚠️ Used by BOTH the drawing sheet and the tool palette, so a
  piece cannot look like one thing to place and another once placed. The sheet passes
  `nonScaling` for its constant pen weight (see the `vector-effect` note above).
- **The palette follows the view**: plan symbols while the plan is up, a small isometric of the
  same piece once the 3D view is (`FIXTURE_HEIGHT` + the 2:1 projection the plan thumbnails
  already use, with the plan symbol laid on the top face by an SVG `matrix`). A 3D view with
  flat symbols beside it reads as two different tools.

## The catalogue dock — one panel in the corner, not two down the sides (2026-11-13)
The owner's report: the controls sit on BOTH sides and hide the house being looked at; make
picking things work like The Sims 4, with the choices in the bottom-right — and make the colour
picker look the same way.

- **`src/ui/CatalogDock.tsx`** replaces `ToolSidebar` (232px, left) and the info column (288px,
  right), **both deleted**, along with `Building3DPanel` whose contents moved into its tabs. Those
  two cost 520px of a fixed-height layout — on a 1024px laptop most of the screen — and the house
  got what was left. The dock is one `position: absolute` panel over the bottom-right corner of
  the drawing: a rail of category icons, then that category's tiles. Pressing the open category
  collapses it back to the rail, so the plan can always be cleared in one click.
  - Tabs follow the view: ผนัง / ประตู-หน้าต่าง / เฟอร์นิเจอร์ / สรุปราคา in 2D, and
    สไตล์ / หลังคา / ผนัง-สี / สรุปราคา in 3D. The remembered tab may not exist in the view now on
    screen, so `active` falls back to the first rather than rendering an empty panel.
  - **Expanded, it becomes a column down the side** (`33.333%`, full height, `minWidth` 360) rather
    than a bigger floating box — the owner asked for the big size to be "ข้างๆ", beside the house
    instead of on top of it. Normal/expanded in `cg:designer-dock-big`, open/collapsed in
    `cg:designer-dock-open`, both read in try/catch (blocked site data throws).
  - On a phone the rail turns horizontal and sits under the panel (`flexDirection: column-reverse`),
    because a vertical rail eats a fifth of 375px; the dock also lifts to `bottom: 68` there so the
    centred `BottomToolbar` stays reachable.
- **`src/ui/Swatch.tsx` is the one option tile, and the answer to "make the colour picker the
  same".** Wall types, doors, furniture, roof shapes, materials AND colours are all now the same
  square tile with the same selected ring — colours just at `SWATCH_SMALL` (32px) instead of 58.
  Before this, one screen offered colours as circles, materials as a segmented text control and
  furniture as full-width list rows: three answers to one question. The ring is an `outline`, not a
  thicker border, or selecting a tile would nudge its neighbours.
- **`src/ui/MaterialPreview.tsx`** draws each finish as a small SVG (brick courses, timber lap,
  vertical fibre/standing seam, stone, scalloped tile, shingles, speckle) tinted with the colour
  it is actually set to. ⚠️ It does NOT reuse `scene3d/textures.ts`: that module is part of the
  three.js chunk, and importing it would pull ~240 kB into the 2D editor to decorate a 58px square.
- `RoofPreview` became **`RoofShapePreview`** — bare SVG with no chrome, since the `Swatch` around
  it now owns the tile, the ring and the caption. `AreaSummary` / `EstimatePanel` gained `bare`,
  which drops their card chrome inside the dock (they are already inside a card).
- The four `app.panel*` i18n keys went with the side panels; `dock.*` is new.

### Furniture is grouped the way the shop groups products (2026-11-13)
Sixteen pieces in one undivided grid meant hunting for the fridge among the beds. `FixtureSpec`
gained `group`, and the furniture tab renders one drawer per `FIXTURE_GROUPS` entry.
`furniture` and `electronics` are deliberately the **same split the rest of the site uses**
(`ProductCategory`), so a sofa and a fridge mean the same thing wherever a customer meets them;
a built-in kitchen run is filed under furniture because that is how the products page sells it.
`sanitary` and `structure` are the designer's own — the shop has no category for a WC or a
structural column. **A `tv` fixture was added** (1.4 × 0.4): plan symbol in `fixtureSymbols.tsx`,
3D model in `Furniture.tsx`, `FIXTURE_HEIGHT` entry for the isometric preview.

### The plan gallery opens on one row (2026-11-13)
`PlanGallery` now has three steps — `hidden` / `row` / `full` — with a grab bar across its top:
drag up for the full wrapping grid, down to tuck the samples away, or click it to toggle. It opens
on **one row**, because the editor above it is the point of the page. The step is remembered in
`cg:designer-gallery-view`. ⚠️ The drag reads `viewRef`/`dragFrom` as **refs, not state**: two
pointer moves can land before React re-renders and both would otherwise read the stale step (the
same race as the `useInteraction` entry in MEMORY.md). `touchAction: 'none'` on the bar, or a
phone scrolls the page instead of dragging it.

Verified in the browser at 1440×900, both views: the plan runs the full width with the dock over
one corner; the 3D tab set swaps in; a roof colour click turned the roof brick red; the furniture
tab shows four drawers with the TV under เครื่องใช้ไฟฟ้า; the TV draws in plan and in 3D (seen in
the cutaway); the gallery stepped full→row→hidden→(clamped)→row under real pointer gestures with
each step persisted. `tsc -b` clean, `oxlint` 25 warnings (all the pre-existing
`only-export-components` class), `pnpm run build` passes.

## Each storey is its own plan — `src/drawing/floors.ts` (2026-11-13)
The owner's report: floor 1 and floor 2 are rarely the same, so there must be a way to pick a
storey and see that storey's plan. Until now a second storey in 3D was literally the ground floor
drawn again a level up — there was one `DrawingState`, and the panel said so rather than
pretending otherwise.

- **`DrawingState` is UNCHANGED, deliberately.** It is the shape every consumer in `sheet/`,
  `scene3d/` and the lead snapshot reads, so the stack sits ABOVE it: one floor is exactly a
  `DrawingState`, `useDrawingState().state` is still the floor being edited, and everything that
  works on a single floor needed no change at all. `floors.ts` holds the stack plus
  add/remove/clamp; `MAX_FLOORS = 2` is the only thing a third storey would need to change.
- **A new storey is a deep COPY of the one below.** The outer walls line up because they carry the
  load, so a copy is a few edits from right where a blank sheet is a redraw. Deep, or dragging a
  corner upstairs would move the one beneath it.
- **History holds the whole stack**, so undo spans the house; the active floor is kept OUT of it,
  because switching floors is looking at the plan, not changing it — and undo must not teleport the
  editor to another storey. ⚠️ One consequence, accepted: undo pressed while standing on floor 1
  can revert an edit made on floor 2. It is one document with one undo stack.
- **`buildBuilding3D(FloorPlan[])`** builds each storey from its own walls and openings. "Out" is
  decided per storey — a set-back upper floor would face some of its walls the wrong way off the
  ground floor's centroid. `roofBounds` is the TOP storey's footprint (the roof rests on what is
  actually under it) while `bounds` stays the union, for the ground plane and the camera. Columns
  stand on the storey they were drawn on rather than running the full height.
- `Building3DOptions.storeys` is **gone**: a two-storey house now means two plans, not a number in
  a panel, so the dock's storeys row went with it.
- **`FloorSwitcher`** (on the canvas, not in the dock — it decides what the canvas IS) stacks top
  storey first, the way a building is drawn in section. With one floor it shows only the add
  button. **In 3D it means something different**: it cuts the stack short (`floors.slice(0, n+1)`)
  so you can look at the ground floor with the one above it out of the way, plus a "ทั้งหลัง" chip
  to go back. Eaves height and roof footprint both derive from the floors handed in, so the roof
  simply drops onto whatever is now the top. The two selections are separate state — looking at a
  storey in 3D must not change which plan the next edit lands on — and add/remove are 2D-only.
- **The upper floor is drawn over a faint trace of the one below** (`PlanSheet` `underlay`), or its
  outer walls would have to be lined up from memory. Wall bands only: another floor's dimensions,
  labels and furniture would read as part of this one.
- **Area and price are the WHOLE house.** The summary lists each storey and the total; openings are
  counted across every floor. Quoting the floor you happened to be looking at would under-price a
  two-storey house by exactly the storey you were not.
- **File format v2.** `floors` is added and `state` STAYS at the top level as the ground floor, so a
  v1 reader opens a two-storey plan and sees its ground floor instead of failing. v1 files and bare
  `DrawingState` exports both still load. `Lead.plan` likewise stays the ground floor, with
  `floors` added alongside.
- Verified in the browser: added a storey to `nordic-barn-7x9`, deleted an interior wall upstairs
  (bedroom 11.40 → 17.48 m²), switched down and found floor 1 untouched; 3D built two real storeys
  with the missing wall visible in the cutaway; the summary read 63.00 + 63.00 = 126.00 m² and
  priced 8 doors / 10 windows across both floors; undo restored the upstairs wall; picking ชั้น 1
  in 3D built the ground floor alone with the roof on it. File format round-tripped in the page:
  v2 keeps two distinct floors, v1 and a bare state still load.

### A plain wheel scrolls the page again (2026-11-13)
The editor is a full viewport tall and swallowed every wheel event to zoom, so **nothing below it
could be reached by scrolling** — including the sample plans, which is how people get to another
house. Zoom is now **ctrl/⌘ + wheel**, the usual convention; a trackpad pinch already arrives as a
wheel event with `ctrlKey` set, so pinch-to-zoom keeps working with no extra handling. Measured: a
plain wheel over the canvas scrolled the page 278px with the viewBox unchanged, ctrl+wheel and
⌘+wheel both zoomed. ⚠️ `touchAction: 'none'` stays, so on a touch screen a drag over the canvas
still draws rather than scrolling — drawing matters more there, and that path is untested anyway.

### Gallery cards preview the house, not a block of walls (2026-11-13)
`IsoThumbnail` caps the footprint with a roof of the right shape (gable / hip / shed / flat) and
takes the plan's colours. A plan with no `finish` of its own falls back to the designer's defaults
(plaster walls, tile roof) — which is exactly what the 3D view would build for it, so the card
previews what you actually get. The overhang is small (0.18) and the pitch modest: seen from above
at this angle a generous overhang covers the walls, and a card that is all roof says nothing about
the house under it.


## Per-wall finishes, and the site around the house (2026-11-13)
From the owner's reference render of the 12 m cabin: add the steps, the house standing clear of
the ground, full-height glazing, curtains, wall lights, a fence and camping chairs — and **let the
wall material be chosen per wall, with each interior face its own colour.** That last one closes
the gap this spec has carried since the cabin landed ("one wall finish per house … per-wall
finishes are a real feature, not a tweak").

### Painting one wall at a time
- **`DrawWall.finish?: WallFinish`** — `{ material?, color?, insideColor? }`. Inside and outside
  are separate fields because they always are in practice: the render is charcoal cladding outside
  with timber accent panels, and a room is painted on its own. Any field left out falls back to
  the house default, so a plan that sets nothing behaves exactly as before.
- **A brush, not a property panel.** There is no "selected wall" in this editor, so `ToolMode`
  gains `paint`: pick a material and colour in the dock's ทาสีผนัง tab, then click the walls you
  want it on — the same shape as placing a door or a sofa. `setWallFinish` patches rather than
  replaces, so brushing the outside does not wipe the colour behind it; `clearWallFinishes` takes
  the whole house back to default.
- ⚠️ **Two faces on one box.** A `BoxGeometry`'s groups are +x, −x, +y, −y, +z, −z, and a wall box
  runs along local x with its thickness on z — so the two faces that matter are groups 4 and 5.
  `PatternedBox` rotates local +z by the box's own angle and compares it with `outward` to decide
  which is which, rather than re-deriving the sign the builder used. The inner face is always
  `paint`, never the cladding: a brick elevation does not mean a brick living room.
- `Building3DOptions.insideColor` is the house-wide room colour a painted wall overrides.

### The site — `src/scene3d/SitePieces.tsx`
All of it is in the render, all of it is switched from the 3D panel, and none of it touches the plan.
- **`raise`** (none / 45 cm / 90 cm) lifts the house onto **piers** — on a grid down the long
  sides, because a 12 m cabin on four posts reads as a table — with a skirt at the slab edge so it
  does not float.
- **Steps are built from the doors**, not placed by hand: a raised house with a door you cannot
  reach is worse than no steps, and the door already knows where it is and which way it faces.
  ~170 mm a rise, which is what a stair actually is.
- **Wall lights** flank each exterior door. A small emissive face, not a real light: a point light
  per door would cost a shadow map each and buy nothing in daylight, while the glow is the part
  you see.
- **Fence** — dark slats with gaps, set back from the house and only on the two FAR sides: the
  camera starts off the +x/+z corner, and a fence across the elevation the customer came to look
  at is a wall in front of the house.
- **Curtains** hang inside the glazing (`OpeningsView curtains`), sheer and drawn back to the
  jambs. They are what stops a big pane reading as a hole.
- **Full-height windows**: `DrawOpening.tall` drops the sill to the floor and takes the head up to
  the door height, so a run of glazing lines up with the doors beside it. New preset
  `openings.windowFull`, and the `cabin-12x3-4` sample's long elevations now use it.
- **`campChair` and `firePit`** fixtures, in a new `outdoor` group, with plan symbols and 3D models.

Verified in the browser on `cabin-12x3-4`: raised on piers with the skirt and steps, full-height
glazing with curtains behind it, and painting the long south elevation in timber left the rest of
the house charcoal — the render's accent-panel look. `tsc -b` clean, `oxlint` 26 warnings (all the
pre-existing `only-export-components` class), `pnpm run build` passes.

### Selecting, deleting and hover feedback (2026-11-13)
Furniture could always be dragged and right-click-deleted, but nothing on the sheet said a thing
was clickable and there was no keyboard delete.
- **Selection** is new: a plain click in select mode picks the fixture under the cursor (`onPick`
  from `useInteraction`), drawn with a dashed accent box behind its symbol. Clicking empty ground
  or pressing Escape clears it; deleting from the context menu clears it too, or the outline
  survives the thing it was round.
- **Delete / Backspace** removes the selected piece. Both, because half of everyone reaches for
  Backspace; the existing guard already stops either firing while a field has focus.
- **Hover** colours whatever the cursor is over in `palette.accent` (new on `SheetPalette`,
  mapped to `scene.node`) — fixtures in select mode, WALLS while the paint or opening tool is
  armed, since those are what a click would act on. A hovered wall also thickens: at the width a
  wall line is drawn, a colour change alone is easy to miss on a dense plan.
- The hover target is computed in `onMove` and compared before writing, so a move across empty
  ground does not re-render the sheet on every pointer event.
- Verified in the browser: hovering a bed turned it `#C1663F` and moving away returned it to
  `#123449`; clicking drew the dashed box; Delete took the plan from 22 fixture groups to 21;
  undo put it back.

⚠️ **Not matched to the render yet:** the wrap-around porch soffit lining, the gravel/paving
pattern of the yard, and the planter beds. The fence is off by default, since most plans are not
walled.


## Dragging furniture in the 3D view — `src/scene3d/useFixtureDrag.ts` (2026-11-13)
Furniture could only be moved on the 2D plan; in 3D it was a picture. Now a piece can be grabbed
and slid in the 3D view as well.

- **The piece slides along the horizontal plane through the point that was GRABBED**, not along
  the floor, so it tracks the cursor at the height it was picked up. The plane is taken from the
  hit itself (`plane.constant = -event.point.y`), which means the hook needs to know nothing about
  the scene's offsets — the recentring group, the raised floor and the storey height all drop out.
- **Plan and world coordinates differ by a constant translation and nothing else**, so the DELTA in
  world x/z is the delta in plan x/y. That is why no mapping between the two is needed either.
- ⚠️ **OrbitControls is switched off imperatively, in the same synchronous pointerdown**, not
  through a React prop — it listens to its own native pointer events, so a prop set here would not
  reach it before its listener saw the first move (the race in MEMORY.md). `Orbit` keeps its own
  stable ref and MIRRORS the instance onto the one handed in; a `controls ?? own` expression is a
  fresh value every render and would make its effect depend on something that always changes.
- `pointerup` is listened for on the **window**, with `pointercancel` beside it: a release outside
  the canvas (or a touch the browser takes over) would otherwise never commit the move and would
  leave the camera switched off.
- Everything the native move/up handlers read is a **ref** — they fire during the same gesture that
  writes it (MEMORY.md's `useInteraction` race).
- It calls the SAME three functions the 2D editor uses (`beginNodeDrag` / `updateFixturePosition` /
  `finalizeFixtureMove`), so a drag in either view is one undo step and the two views need no extra
  state between them.
- **Only the storey being edited is draggable.** A move is applied to the active floor's plan, so
  dragging another storey's sofa would quietly move a different one; other floors render as before
  and ignore the pointer. The cursor turns to a grab hand on hover, which is the only thing that
  says a piece can be picked up — there is no outline or handle on it in 3D.
- **The gesture owns the cursor**, not the hover: `grab` sets `grabbing`, the release clears it,
  and the piece's own `pointerout` is guarded on `isDragging()` — the piece slides under the
  cursor and can outrun it, which would otherwise drop the grab hand mid-drag. For the same
  reason a release that was NOT a drag returns immediately rather than clearing the cursor out
  from under a pointer still resting on a piece.
- **All three listeners are on the window**, not the canvas: a drag that leaves the canvas would
  otherwise freeze until the pointer came back. Moves cost nothing when nothing is being dragged.
- ⚠️ **Verified by arithmetic, NOT in the browser.** Both the in-app browser pane and the Chrome
  extension were unreachable while this was written. A Node check against the real three.js
  (camera → ray → plane → plan delta) confirms: the plane lands exactly at the asked height for
  y = 0 / 0.85 / 3.2; the plan delta equals the world delta; **a click with no movement leaves the
  piece at exactly its old coordinates** (no jump on a plain click); and a ray that cannot meet the
  plane returns no point rather than one behind the camera. What is NOT verified is the wiring —
  that the grab fires, that the camera really holds still during a drag, and the hover cursor.
## Sliding glazing, punched holes and floor voids (2026-11-13)
From the reference render again: there was no sliding glass door and no wall-to-wall glazing, and
no way to punch a plain hole in a wall or take the floor out of part of a plan.

### Flags on an opening, not new kinds
`DrawOpening` gains `sliding`, `fullWall` and `open` beside the existing `tall`. **Deliberately
not new `OpeningKind` values**: `kind` is read by pricing (`openingPrice` is per door/window), the
plan-file validator, the context menu and the templates, and a new kind would have had to be
taught to each. A sliding door IS a door — only how it is BUILT differs.
- **`sliding`** builds two glazed panes on a track. The panes LAP at the centre and sit at
  different depths, so one visibly passes behind the other — that overlap is what reads as
  "sliding" rather than "two windows". In plan it is the two-offset-panels symbol.
- **`fullWall`** is resolved against the wall rather than stored: `resolveOpening(opening,
  wallLength)` returns the span less a jamb each end, **centred**, so stretching the wall widens
  the glass instead of leaving a stripe of blank wall, and a bay placed where the pointer happened
  to be does not hang off one end. `PlacedOpening` now carries that resolved `width`, and
  `building3d` resolves it the same way — the plan and the model cut the same hole.
- **`open`** is a hole with nothing in it: no unit is emitted in 3D, and the plan draws only the
  gap and its jambs. Anything else would read as glazing.
- ⚠️ **Two pre-existing bugs found while wiring this**, both silent. The dock built its tool as
  `{kind, width}` and **dropped the flags**, so a full-height window placed from the palette came
  out ordinary — only templates, which bypass the palette, were ever right. And `planFile`'s
  validator dropped them too, so a saved plan came back with its glazing sitting on a sill. The
  palette's selected-tile check also keyed on kind+width, which two presets can now share, so it
  keys on the preset's `labelKey`.
- ⚠️ `OPENING_PRESETS` lost its `as const`: with literal types each preset had its own shape and
  the optional flags existed on only some of them, so `preset.sliding` did not compile. It is a
  declared `readonly OpeningPreset[]` now.

### Floor voids are a fixture
"ลบพื้นบางพื้นที่" is a `floorVoid` **fixture kind**, not a new entity. A fixture already carries
id / x / y / width / depth / rotation and already has placement, dragging, rotation, delete,
selection, undo, the file format and templates built around it — a new top-level array would have
needed all of that again, and `column` is precedent for a fixture that is not furniture.
- `findRooms` subtracts a void's area from the room it sits in, so it is neither counted as living
  area nor priced as one. The room's POLYGON is untouched: the walls have not moved, and the
  outline is what the drawing is. Clamped at zero — a void dragged larger than its room would
  otherwise report a negative area and then a negative price.
- In 3D the slab becomes a `THREE.Shape` of the footprint with one `Path` hole per void, because a
  `planeGeometry` cannot have one. `FurnitureView` skips it, as it already skips columns.
- In plan it is a dashed rectangle with a cross — the convention for a void rather than an object,
  so nobody reads it as a table.

### The cabin
`cabin-12x3-4`'s porch opening, its long elevation and the bedroom front are sliding glazed doors
now, all floor-to-head, which is the render's defining elevation.

**Verified headlessly against the real modules** (no browser — see the note in the 3D-drag section):
the cabin carries 3 sliders, all `tall`, and still closes to 36.21 m²; a wall-to-wall bay spans
7.76 m on an 8 m wall and 3.76 m on a 4 m one and is centred on both; an ordinary opening keeps its
own width and offset; a 2×2 void takes the total from 36.21 to 32.21 m² and its room from 21.80 to
17.80 with the polygon unchanged; an oversized void clamps at zero; and sliding, tall, open and the
void all survive a save-and-load round trip. `tsc -b` clean, `oxlint` 26 pre-existing warnings,
`pnpm run build` passes.


## The porch lining and the yard (2026-11-13)
The last three things the 3D view did not have from the reference render.

### The soffit finds the porch on its own
The timber lining under the roof is drawn over exactly the part of the footprint that is roofed
but is **NOT a room** — which, for a plan with `openEnd`, is precisely the covered bay. **No new
data was needed**: a porch is already defined as the bay left out of the room list, so the rooms
are cut out of the sheet as holes, the same way a floor void is cut out of the slab. Measured on
`cabin-12x3-4` that area is **4.59 m²**, against the 4.6 m² porch this spec recorded when the plan
was traced — the soffit lands on the porch and nowhere else.
- `FloorPlan` gained `rooms`, carried from the hook rather than recomputed in the scene.
- A plan whose footprint is all rooms (`two-bed-8x6`: 0.00 m² un-roomed) draws **nothing**. Without
  that guard the lining would be a timber sheet across every ceiling — and it would block the
  cutaway, which is the one view that exists to see down into the rooms.
- It uses the gable finish, so the timber reveal and a timber gable are one choice. The porch's
  inner WALLS can be lined with the per-wall paint brush; they are not hard-coded.

### The yard
- **`gravel` and `cobble` are two new drawn patterns.** Gravel is many small overlapping stones,
  each with a lit and a shaded edge, rather than noise: noise reads as dirt at this tile size while
  discrete stones read as chippings. Cobble is herringbone — the pairs at right angles are the
  whole point of the pattern and what makes it read as laid rather than printed.
- The flat paved apron is **gravel now, and wider** (2.6 m past the house, was 1.2), so the house
  stands in a plot instead of on a slab its own size.
- **One brick path, to the widest exterior door.** Every door gets steps, because you have to get
  down from each; a path radiating from all four doors of a 12 m cabin is clutter, and the render
  lays exactly one. `entryPathBoxes` is a pure function returning `WallBox`es in `building3d.ts`,
  so the caller draws them with the ordinary tiled-surface renderer and the herringbone keeps its
  real size. It starts past the flight — measured 1.00 m out against a 0.90 m run of steps.
- **Planting beds** along the far long elevation, against the wall rather than adrift in the yard:
  a bed against the house is landscaping and hides the join between gravel and plinth. Fixed
  offsets, so the planting does not rearrange itself on every plan edit.

Verified headlessly: the porch area, the no-porch guard, one path per plan at the widest door
across three templates, paths starting clear of the steps and sitting on the ground, and no path
at all for a plan with no exterior door. `tsc -b` clean, `oxlint` 26 warnings — **no new ones**
(`entryPathBoxes` moved to `building3d.ts` rather than being left in a component file, which is
what the rule actually asks for). `pnpm run build` passes. **Not seen in a browser.**


## Saving a plan, and its own URL — `src/plans/` (2026-11-15)
`/design` was a scratchpad: there was no way to keep a design or come back to it. A plan now has
a uuid, that uuid is the URL (`/design/<id>`), and there is a save button.

- **`PlanRepository`** is async behind a `localStorage` implementation — the same shape
  `LeadRepository` uses, for the same reason: swapping in a backend becomes a one-file change
  with no UI churn.
- **It stores the FINISHES as well as the floors.** A house reopened in the plaster-and-tile
  defaults is not the house that was saved, and finding it as you left it is the whole point of
  coming back. `options` is typed loosely (`Record<string, unknown>`) on purpose: `plans/` must not
  import from `scene3d/`, which pulls in three.js, and a saved plan should survive a field being
  added to `Building3DOptions`.
- **The name is asked for once**, on the first save; later saves just save. A plan called
  "Untitled" is one nobody finds again, and being prompted every time is what stops people saving
  at all.
- The first save mints the uuid and **replaces** the URL rather than pushing it: the editor you
  were already in is not a place to go Back to.
- Loading is keyed on the id and guarded by `loadedId`, or the effect would stamp the stored plan
  back over whatever is being drawn after every save.
- ⚠️ **`/design/<id>` is `noindex`.** `/design` is deliberately in the sitemap, but a saved plan is
  somebody's working document — without this, every plan anyone saved and shared would become its
  own thin, near-duplicate page of the designer.
- Saved plans appear first in the plan gallery, and clicking one **navigates to its URL** rather
  than loading it into the current editor, so the address bar always says which plan is on screen.
- An id this browser has never seen says so. An empty sheet would read as "the plan was lost".

⚠️ **A saved plan lives in this browser only, so the link opens on no other machine.** That is a
real limitation of this step, stated in the save dialog and in the not-found message rather than
left to be discovered — a URL with a uuid in it is exactly the kind of thing people assume they
can send to someone. The id and the route are what a backend needs anyway, so the next step is a
`plans` table with RLS and the save gated behind sign-in; everything else stays as it is.

Verified headlessly against the repository with a stubbed storage (15 checks): an unknown id
returns null rather than throwing; floors, finishes and the measured area all survive a
round trip; re-saving updates rather than duplicating and keeps `createdAt` while moving
`updatedAt`; two plans list newest first; remove takes one away; **a refused write rejects rather
than reporting success**; and corrupt stored data reads as empty instead of taking the editor
down. `tsc -b` clean, `oxlint` 26 pre-existing warnings, `pnpm run build` passes. **Not seen in a
browser.**


## Page speed — CLS 0.41 + hero LCP 10.5s on /home (2026-12-20, PR #88, live)
The `medium/` copies below were replaced by WebP ones on 2026-12-27 (see "WebP copies").
PageSpeed Insights on `/home/contracting` scored **Perf 53 mobile / 61 desktop**, dragged down by
two RED Core Web Vitals. Both fixed, cause pulled from Lighthouse's own audits (not guessed).
- **CLS 0.414** → the header/footer logo `<img src=favicon.svg height=30>` had no `width`
  ("unsized image element"). `src/ui/Logo.tsx` now sets `width = round(size × 96/112)` (=26 at
  size 30) + an explicit style width (was `auto`). Verified live: both logos render `26×30`.
- **LCP 10.5s mobile** had two causes:
  1. **Contention** — `ImageCarousel` marked slide 0 `eager` on *every* instance, so 8
     below-the-fold card carousels eager-fetched a photo on load (measured 9 eager, 8 below the
     fold), starving the hero on a throttled link. `ImageCarousel` gained an `eager` prop (default
     off); only the two hero banners opt in. 9 → 1 eager.
  2. **Oversized** — the prerendered HTML handed every device the 1600px original (955 kB; 3.7s on
     Slow 4G). Added a **~960px `medium/` variant** mirroring the 400px `thumbs/` system end to
     end: `mediumPath`/`mediumUrl` in `src/supabase/storage.ts` + `scripts/lib/storage.mjs`;
     generated at upload time in the CLI uploader and `src/admin/client.ts` (and deleted with the
     original); `scripts/backfill-mediums.mjs` (`pnpm images:mediums`) fills the gap for existing
     objects — **run 2026-12-20: 242 created, 0 failed**. `SmartImage` gained `srcSet`/`sizes`;
     `CatalogImage` a `responsive` mode emitting `thumb 400w / medium 960w / full 1600w` with the
     full URL as the always-valid `src` (a 404 candidate falls back to the full image, never the
     placeholder) — only the hero banners opt in (`sizes="(min-width: 1180px) 1132px, 100vw"`).
- **Measured live on thaidongdee.com**: a 375px phone loads the **medium 720×960, 306 kB** (was
  955 kB) — **−68%, ~649 kB**; a 1280px desktop still takes the full 1600px (quality unchanged).
  Both 200. The **yellow "Improve image delivery (3 MB)"** is largely addressed by the same medium
  variant. Remaining yellows (cache lifetimes, unused JS, render-blocking) are minor or
  architectural (createRoot/MUI) — deferred. ⚠️ Lab Perf score not re-measured (PSI keyless API
  globally 429; per-resource wins verified in-browser instead). Deployed via PR #88 squash
  `c238c2d`; `/version` on live confirms the sha.


## The canvas toolbar stands against the catalogue dock (2026-12-23)
The bottom toolbar (move / draw, undo / redo, fit, zoom, save) was tried top-right (PR #93) and on the
left (PR #94) before settling **beside the dock, against its "ผนัง" rail**, at the owner's request. It is
`src/ui/CanvasToolbar.tsx` (was `BottomToolbar`), plan view only.
- `CatalogDock` takes it as `toolbar` and lays the two out in **one flex row** anchored bottom-right, so
  the bar follows the dock as it collapses, opens or expands, with no widths to keep in step.
- On a phone the dock is the full width, so the bar lies down on top of it instead of beside it.
- The drawing hints' `maxWidth` stops short of the pair.

## `/design` does not scroll (2026-12-23)
The owner's call: the page must not move up and down. Supersedes "The plan gallery opens on one row"
and "A plain wheel scrolls the page again" (both 2026-11-13).
- The editor takes the height the header and the gallery's bar leave (`DesignerPage`, `overflow: hidden`).
  `AppShell` is `100dvh`, or a phone browser's own toolbar would cover the bottom bar.
- **`PlanGallery` is a 41px bar along the bottom**; the plans open OVER the drawing from it (click = one
  row, drag up = full grid). It always starts closed and closes when a plan is picked;
  `cg:designer-gallery-view` is no longer read. Upload/download stay on the bar, icons only below `md`.
- **A plain wheel zooms the plan** now that there is no page to scroll; pinch and ctrl/⌘ + wheel still do.

## The plan gallery is a panel in the bottom-left corner (2026-12-23)
The owner drew the box: left of the toolbar, bottom of the drawing. Replaces the bottom bar above
from 720px up; narrower than that there is no corner left beside the dock, so the bar stays.
- `PlanGallery corner` is passed to `CatalogDock` as `leading`, the first item of the row that already
  holds the toolbar and the dock, so the three cannot overlap (max 480px wide, 430px tall).
- Starts open, closes to its header once a plan is picked. Shown in 2D and 3D.
- The drawing hints share the corner: above the panel when it is shut, or open over an empty sheet.

## Day / night, and the view card (2026-12-23)
- **`Building3DOptions.night`**, a sun/moon toggle beside the 2D/3D one in `DesignerPage`. It is the mood of
  the drawing, not the site theme, and is saved with the plan. In 3D: night gradient dome + environment, stars
  as `<points>` (painted on the dome they read as smudges), a moon, cool light, glowing glazing, and warm point
  lights in the largest rooms (max 5) and at exterior doors (max 3, needs `wallLights`). None cast shadows.
  In 2D the sheet uses the dark theme through a nested `ThemeProvider`; on a site already in dark mode the day
  sheet is therefore dark too.
- **`FloorSwitcher`** shows "ชั้น 1" and a worded "+ เพิ่มชั้น" on a one-storey plan. In 3D it also holds
  "ถอดหลังคา" (moved out of the dock's style tab) and "กลับมุมเริ่มต้น" (`resetToken` on `Scene3D`).
  ⚠️ The reset spends the orbit's damping before moving the camera, or the leftover spin carries it off again.

## The gallery and the dock can be moved and resized (2026-12-23)
Every menu could be, for a few hours; the owner then asked for the toolbar and the 2D/3D + floors card to
stay put. Supersedes "the toolbar stands against the dock" above.
- **Fixed**: the 2D/3D + floors card (top left) and the toolbar (top right), drawn by `DesignerPage` over
  the movable panels so neither can be buried. The toolbar lies down on screens under 860px tall.
- **The storey buttons are the toolbar's last section, in 2D and 3D** (`CanvasToolbar floors`), and 3D has the
  toolbar too: undo, redo, reset camera, zoom, save. Move/draw are 2D only, as is removing a storey. The room the
  toolbar takes is in `src/ui/toolbarSpace.ts`; the dock sizes itself from it. On a narrow phone on its side the
  storeys go in the view card instead.
- **Shut, the plan gallery is one icon** (`RailButton`, the same as a dock category) fixed in the bottom-left
  corner, wherever the open panel was moved to; opening it brings back the panel's own place and size. Below 720px it is still the bar along the bottom.
- **Every menu shows its name** in the same `subtitle2` heading: มุมมอง (view card), เครื่องมือ (toolbar), the
  gallery title, and ตกแต่ง (the dock), whose open category is named below it, or beside it on a phone. Below 720px the view card is the same card. Only exception: a narrow
  phone lying on its side (440px tall or less), where the toolbar has no height for a name.
- **Movable**: `src/ui/FloatingPanel.tsx` wraps the plan gallery and the catalogue dock. Drag the grip to
  move, any edge or corner to resize, double-click the grip to put one back. Arrow keys on a focused grip
  move it; Shift + arrows resize.
- `useFloatingLayout` holds the positions, per browser, in `cg:designer-panels` (px from the drawing's
  top-left; clamped on render, so a smaller window never loses a panel). Entries for the now-fixed menus
  are ignored. A reset button appears beside 2D/3D once anything has been moved.
- A drag is state of that panel alone until release, so the plan and the 3D scene do not re-render.
- The dock's expand button still gives the full-height column; it clears the dock's own position.
- **Below 720px the menus stay docked**: the dock is most of the width there. Since 2026-12-31 it can be resized (see "The decorate menu can be resized on narrow screens").
- **No menu leaves the drawing or covers another (2026-12-24)**: `src/ui/panelFit.ts`. A drag slides to the nearest
  free place, a resize stops 8px short of a neighbour, and `settlePanels` moves (or, with no gap large enough,
  shrinks) a panel whose own styles would put it on another: dock first, then gallery. Inline and re-derived each
  time, so a panel goes back once there is room. A new fixed menu needs `{...FIXED_PANEL}` or it is ignored.
  The designer's box is `overflow: clip`, since `hidden` can still be scrolled by focus.

## A new storey no longer looks like the one below (2026-12-23)
Supersedes "a new storey is a deep COPY" (2026-11-13): a full copy was indistinguishable from floor 1.
- **"เพิ่มชั้น" asks what to start from** (`FloorStart`): `shell` = the outer walls only (`outerShell` in
  `drawing/floors.ts`; joints left by interior walls are merged back into one wall) or `copy` = everything.
  An empty ground floor, or one with nothing closed yet, is copied as is.
- **With two storeys the sheet is titled** "แปลนชั้น N" above the grid bubbles (`PlanSheet title`), the upper one
  is on a tinted sheet (`scene.backgroundUpper`, light and dark), and the storey below is traced in dashes.
  `fitView(bounds, titled)` leaves room for the title; adding a storey re-frames the plan.
- **A shell has no windows or doors**, so in 3D the upper storey is blank walls until they are added.
- Not built: turning the plan in 90 degree steps.

## Stairs (2026-12-23)
- **Dock tab "บันได"** (plan view, group `stairs`): `stairStraight` 0.9 x 3.75, `stairL` 2.65 x 2.65, `stairU` 1.9 x 2.65 m.
  16 risers of 18.4 cm (`LEVEL_HEIGHT / STAIR_RISERS`), 25 cm going. They are ordinary fixtures: drag, turn, delete, undo, save.
- **`src/drawing/stairs.ts` is the one source of the geometry**: treads, rails, walking line and the opening upstairs.
  The plan symbol, `src/scene3d/Stairs.tsx` and the floor cut all read it.
- **The opening above is derived, never stored** (`floorHoles(state, below)`): it follows the stairs, comes off the upper
  floor's area (`findRooms(state, below)`), and in 3D is cut from the slab with a guard rail, open where you step off.
  Upstairs the plan shows the same stairs marked "ลง".
- Copying a floor leaves its stairs behind. With no storey above, treads and rails that would pass the ceiling are left off.
- "แสดงเฟอร์นิเจอร์" off keeps the stairs. Stairs are not in the price estimate. No mirrored L or U yet.
- Fixed on the way: floor voids were cut mirrored front to back, and the floors stayed at ground level when the
  house was raised 45 or 90 cm.
- Placing any piece now shows its symbol under the cursor, not a bare rectangle.

## Modern two-storey sample, balconies and garage (2026-12-24)
- **`modern-two-storey-10x9`**, after a render the owner supplied: 3 bedrooms, 2 bathrooms, garage; 86.5 m2 down (garage
  17.5 of it), 89.5 m2 up after the stair opening. Only the FRONT was shown: depth and rooms are ours, width is scaled.
- **`PlanTemplate.buildUpper`** + `templateFloors()`: samples can have two storeys. `Spec.outline` replaces the plain
  rectangle, so storeys of different outline share one origin (the upper is 0.5 m wider on the left).
- **Fixtures `balcony` and `balconyFrame`** (`scene3d/Balcony.tsx`, group outdoor): back at `-depth`, against the wall. Not
  draggable in 3D. They stay when furniture is hidden.
- **`steppedRoof`**: a flat roof over a storey with a framed balcony splits into a raised part behind the frame and a lower
  canopy. Derived from the balcony, never stored.
- **Openings gained `garage` and `height`** (saved in plan files). Entry steps, wall lights and the path use `entryDoors`:
  ground level, not a garage. A garage door gets a drive.
- 3D for every plan: slabs follow each storey's own outline and have an underside, outside corners are filled, daytime
  shade is lighter (hemisphere 0.3 to 0.55). `HouseFinish` can set `raise` and `curtains`, else a sample gets the defaults.
- Not in the price: balconies, stairs, garage door extras. The garage's area is counted like a room's.

### Roof of the modern house, after the owner's aerial photo (2026-12-24)
- `steppedRoof` now has a pale parapet all round with the deck lying down inside it (`deck`, 10 cm over the wall tops: closer flickers).
  A framed balcony that lines up with the house loses its own lid; the raised roof runs out over it (`capped`).
- New roof material `gravel`. Five rows of panels on both halves, and two grey units in the middle that the parapet hides from the front.
- `acUnit` nearly as deep as it is wide draws a rooftop unit (`RooftopUnit`), otherwise the wall-side condenser as before.

## Pictures of the models in the decorate menu (2026-12-24)
Supersedes "the palette follows the view" (2026-11-12).
- Furniture, garden, stairs and balcony tiles show a picture of the 3D model that gets placed, in 2D and 3D alike:
  `public/plans/pieces/<kind>.webp` (47, about 100 kB, loaded lazily). Not product photos: only six kinds match something in the
  shop, and the model is what lands in the house. The real product still shows on pressing a piece while looking.
- Made by `node scripts/make-piece-pictures.mjs [kind...]` (dev server running), posed in `scripts/piece-studio.tsx`. Run it after adding a
  piece or changing a model. A floor void, or a piece with no picture yet, shows its plan symbol.
- Walls, doors and windows, and roof shapes keep their drawings.

## Searching the furniture and garden menus (2026-12-24)
Supersedes "Furniture is grouped the way the shop groups products" (2026-11-13): the menu lists pieces by room.
- `src/ui/PieceMenu.tsx`: a search box and room buttons (living, bedroom, kitchen, bathroom, house; garden and outdoor in the garden tab).
  Typing searches every piece in all menus, stairs included, in Thai and English whatever the page's language.
- `src/ui/pieceSearch.ts` holds both lists to keep up when adding a piece: `PLACES` (its rooms; without one it lands under "house") and
  `ALSO` (what else people call it, e.g. แอร์, ชักโครก).
- `SearchField` is shared with the plan gallery. Doors, walls, roofs and styles have few choices, so no search.

## The quote request in the designer reaches the team (2026-12-24)
- Every request sent from `/design` had been refused: `SupabaseLeadRepository.create` read the row back, which RLS allows only to staff.
  It now only inserts. A failed send keeps the form filled in and shows a message with our phone number.
- A house with two storeys is stored as `plan` = ground floor plus `plan.floors` = every storey (one jsonb column, no migration).
- The form no longer says the data stays in the browser; it links to `/privacy`.
- Not done: `/admin/messages` does not draw the plan or change a request's status, and `notify-contact` covers `contact_messages` only,
  so a new request notifies nobody.

## House style in front of every plan's name; file buttons in the toolbar (2026-12-24)
- **`styleOf(finish)`** (`drawing/houseStyle.ts`) works the style out from the finish: modern, nordic, thai, cabin (`houseStyle.*`).
  Never written on a plan, so saved and drop-in plans get one too. Names in `templates.*` no longer repeat the style.
- **`DEFAULT_FINISH`**: a sample with no finish of its own now opens in it. It used to keep the last house's finish, so a
  card showing a tiled house could open black. An uploaded file still keeps the finish on screen.
- **Search in the gallery** (`PlanSearch`, `planFilter.ts`): one text box plus style, bedrooms and people. `planFacts` reads the last two
  off the plan: a bedroom is a room with a bed and no kitchen; a single bed sleeps 1, a double 2. The number of people is an
  estimate from the beds drawn, not a company rule. A plan with no beds (shop, sala, the Chaiyaphum draft) has no number.
- **Upload and download moved from the gallery to the toolbar**, by the save button (`usePlanFiles`); a small lock shows until
  signed in. On a phone they sit on the toolbar's name line. Undo/redo and zoom are side by side, so the bar got shorter;
  `toolbarSpace.ts` follows.

## Photographed surfaces in 3D (2026-12-24)
Supersedes "Textures are DRAWN IN CODE, not loaded as images" (2026-11-07) for 11 of the 15 patterns.
- **Source: Poly Haven, CC0** (free commercially, no credit required). iStock needs a purchase and Magnific's free tier a visible
  credit, so neither is used. Only add photos under a licence like CC0.
- `public/textures/<pattern>.webp` + `<pattern>-bump.webp`, made by `scripts/make-textures.py` (its header says how; the originals are
  not in git). Each photo is divided by its own average colour, so the colour the customer picks still decides the result.
- `scene3d/photoSurfaces.ts` lists the patterns and the metres one photo covers. The view opens with the code-drawn pattern
  and swaps the photo into the same texture once loaded; only patterns on screen are fetched; if one fails the drawing stays.
- Still drawn: paint, fibre cement, metal roof, concrete deck.

### Realism pass, modern two-storey house first (2026-12-24)
Supersedes parts of "3D view - realism pass" and "Sky, reflections and planting" (2026-11). Applies to every house.
- **Normal maps replace bump maps**: `<pattern>-normal.webp`. `paint`, `roofFlat` and the new `floorWood` have photos too, so only
  `fibre` and `roofMetal` are still drawn. `make-textures.py` now needs `<id>_nor.jpg` (OpenGL), not `_disp`.
- **Photographed sky** (`sky.webp`, Poly Haven CC0) is both the dome and the environment light. It is turned so its sun is at
  `SUN_DIRECTION`; change that and `SUN_AT` in the script together. The drawn gradient stays as fallback and at night.
- **Tone mapping is `NeutralToneMapping`**: r3f's default (ACES) greyed white walls. Fog fades the lawn into the horizon.
- **`Foliage.tsx`**: trees, shrubs and grass are instanced cards with a drawn leaf cluster. The card material overrides
  `normal_fragment_begin`, so check it when three.js is upgraded. All of it goes with "แสดงต้นไม้รอบบ้าน".
- Floors are timber, tiled in the garage and in rooms NAMED as a bathroom (`isBathroom`, since 2026-12-27; it went by the toilet standing there, so placing one relaid the whole floor). A box's UVs are scaled per face.
- The roof rests on the walls' outer face; from the centreline the wall came up through the slope as a pale stripe.
- The camera opens just under the eaves, further back on an upright screen.
- Measured on an AMD 5300M: 60 fps at 1440x900, about 45 on a retina screen (47 before). Images for one house: about 1.7 MB.
- Testing when the Browser pane is not on screen: it draws no frames, so drive a separate headless Chrome instead.

## Looking and decorating are separate (2026-12-24)
- **With no menu open `/design` only looks**: 2D drags pan, 3D orbits; no handles, hover marks, context menu, Delete, undo or
  "เพิ่มชั้น". Zoom, storeys, day/night, roof off, save and choosing a sample still work. It opens this way, dock shut
  (`cg:designer-dock-open` is no longer read).
- **The "ตกแต่ง" menu is the only way in** (the owner's call; a separate ดู/ตกแต่ง toggle was tried and removed): its name or any
  category. "เสร็จ", the open category again, or Escape goes back. "สรุปราคา" is reading, so it does not edit.
  State: `editing` + `dockOpen` in `DesignerPage`.
- A category arms nothing until a tile is picked (except on an empty sheet, which starts drawing walls).
- On a phone the menu folds once a tile is picked, still decorating; its bar then reads "ตกแต่ง · เสร็จ".
- **Hover mark while decorating**: four corner brackets round a piece (2D and 3D), a coloured wall, a ring on a corner. Selected
  adds a light fill. In 3D a piece behind a wall is not picked up; one behind glass is.
- Furniture on any storey can be dragged in 3D (was: only the storey being edited); the drag makes its storey the active one.

## Modern garden, things that open, and products on furniture (2026-12-24)
- **Garden**: dock tab "สวน" (pool, terrace, hedge, shrubs, trees, garden lights, fence) plus outdoor sets, solar, AC, 6-seat table, island, rug, lamp.
  Models in `scene3d/Garden.tsx`. Ground pieces and `yard: gravel | lawn` use the stencil buffer so a pool cuts whatever lies under it.
- **Dusk** joins day and night (`night: true, dusk: true`). `modern-two-storey-10x9` was redone after the owner's four photos.
- **Taking the roof off no longer moves the camera** (supersedes the 2026-11-07 cutaway); "กลับมุมเริ่มต้น" does.
- **Things open on a press in 3D**, looking or decorating (`scene3d/interact.ts`, `Moving.tsx`): doors, windows, sliders, garage, curtains, wardrobe,
  fridge, TV, lamps, fire pit, barbecue. The state is the visitor's, never saved, and starts again with another plan.
- **Furniture shows what the shop sells** (`ui/PieceCard.tsx`, `catalog/forFixture.ts`), only while looking: photo, price and a link in a new tab.
  Matched by words in the product's Thai name within furniture/electronics, so name a new product "โซฟา ..." and it appears on every sofa.
  No match offers "สอบถามสินค้านี้" (contact form, filled in). Never invent a price. Since 24 Dec nearly every piece in the
  modern house has a product.
- **Gallery cards are pictures of the 3D house**: `public/plans/previews/<id>.webp` from `node scripts/make-plan-previews.mjs [id...]` (dev server
  running). Run it again after changing a sample or the look of the scene. A saved plan or a missing picture shows the drawn thumbnail.
- Measured with the computer idle: 60 fps at 1440x900, about the same as before. A busy computer halves it, so check `uptime` first.

### Decorating in 3D, and 3D first (2026-12-24)
- **"ตกแต่ง" has เฟอร์นิเจอร์, สวน and บันได in 3D too** (`scene3d/Placer.tsx`). Pick a piece, it follows the pointer, a press sets it down, and the
  menu then lets go of it (2D keeps it armed). It lands on the top storey on show; garden things on the ground, panels on the roof.
- A piece for indoors takes the roof off and raises the camera to look in. "เสร็จ" puts the roof back; the camera stays.
- A press on a piece while decorating offers turn and remove, plus open/shut if it has that. Walls, doors and windows are still drawn in 2D only.
- **Picking a plan (sample, saved, uploaded) or opening `/design/<id>` shows 3D first.** A bare `/design` still opens the 2D sheet, to draw on.

### Walls, doors and windows edited in 3D (2026-12-24)
Supersedes "walls, doors and windows are still drawn in 2D only": only DRAWING a new wall is.
- **"ผนัง/สี" in 3D has ทั้งหลัง and ทีละผนัง** (the separate "ทาสีผนัง" tab is 2D only now). Whole house writes `options` and clears
  what was painted on that side; it also has an inside colour. One wall: pick, then press walls; the side pressed is the side painted, and
  from outside a straight wall is painted as one (`wallRun`). Undo covers both: `looks` in `DesignerPage` remembers the house finish per history step.
- **Press a wall while decorating** for colour, move, remove; a door or window for move, remove, open/shut. "Move" must be chosen first, so turning
  the house by dragging on it never shifts a wall. "ประตู/หน้าต่าง" places new ones in 3D (`freeOffset` finds room or says there is none).
- `src/drawing/wallEdit.ts` has the rules: moving a wall takes its whole straight run, neighbours stretch, openings stay put, and it stops where
  something would no longer fit. Each storey moves on its own. `scene3d/slide.ts` reads the drag on screen, in 10 cm steps.
- Walls between rooms are painted, not clad, on both sides by default. The scene keeps its centre while a house is edited (`anchor`).

## Only the modern two-storey house is left (2026-12-24)
(A second sample, the Japanese house, was added later the same day: see below.)
The owner's call: they are making new plans, and each one is to be a product with a price to press on. Overrides every mention above
of the other samples, the two drop-in plans, and "all five published houses".
- **Removed**: nine templates, both drop-in plans and their pictures (in git before this date). `modern-two-storey-10x9` stays.
- **Six pieces it does not use are `retired`** (the L sofa and the island came back, see below) in `FIXTURE_CATALOG`: out of the menu and its search, but still drawn, because saved plans have them.
- **Ten products are hidden, not deleted** (`published` off in the back office): the four small houses, chest freezer, washing machine,
  microwave, rice cooker, kettle, electric car (the washing machine is back, see "Pieces of the modern house"). They are out of `catalog/products.ts` too, which is what shows before Supabase answers.
- **A new sample house needs**: an entry in `templates.ts`, its picture (`make-plan-previews`), and a house product whose slug is its id.
- An old link to a removed sample (`/design/t/studio-6x4`) goes to `/design`.
- **New covers for bed, wardrobe, kitchen, fridge and air-con** (live, 24 Dec) in place of the drawings, which stay as second photos. The first
  three are CC0 stock photos, the other two are shots of our own 3D model. None shows the shop's goods, so each description ends
  "(ภาพประกอบ สินค้าจริงอาจต่างจากนี้)": remove that when a real photo goes in.
- The budget article lost its "see a sample house in 3D" button; that house is gone.
- **Photos for the 21 products that had none (2026-12-24, live data, no code)**: 7 from our own jobs, 8 public-domain (CC0), 2 from our 3D model,
  4 drawn by us (LED tubes, UPS, rack fan). All but `demolition-work` say "(ภาพประกอบ สินค้าจริงอาจต่างจากนี้)". Replace with real shop photos when there are any.

## The modern house is furnished indoors (2026-12-24)
- After a furnished floor plan the owner sent. **Walls, doors and stairs did not move**: the front follows the owner's photos. So one bathroom
  downstairs, not two, six dining chairs, not eight, and no walk-in rooms: the wardrobes stand in the bedrooms.
- New pieces, in the menus too: `armchair`, `counter` (sink run with nothing on the wall, for under a window), `desk` (with its chair), `shelf`,
  `closet` (open, hanging clothes), `vanity` (with mirror), `bathtub`. Models in `scene3d/Interior.tsx`.
- Beds, sofas and bedside tables were remodelled, and the shared colours went from blue and dark orange to cream and light oak. This changes every
  plan, saved ones too.
- Dining chairs and island stools are counted from the width (`seatsAlong`, `stoolsAlong`), the same in 2D and 3D.

## The owner's rules for houses and furniture (2026-12-24)
The full SOP is a Claude doc of the owner's (link in Claude's project memory). In short:
- Every sample house has a product page, and every piece of furniture or appliance in it has a product. Never an invented price or photo.
- Every house states its style, storeys, bedrooms, bathrooms and how many people it suits.
- Every new model also goes to the private repo `JitrudeeDongdee/model-library` (`.glb`, name, size in metres, picture), and is looked for there first.
  The website cannot load from it yet (tuna CG-26), so its code stays in `src/scene3d` too.
- Every new piece goes in the decorate menu (model picture, Thai and English names, search words) and can be placed, moved, turned and removed.
- **Gallery cards** show bedrooms, bathrooms, storeys, people and size, and typed search finds them ("2 ห้องน้ำ"). `planFacts` counts a bathroom per storey as the
  larger of rooms with a bath or shower and rooms with a toilet, so a bath beside its own WC is one. No bathroom or storey pickers yet.
- **Open on 24 Dec**: no real shop prices for the pieces yet (estimates only).
- **Pieces and products (2026-12-24)**: all 30 kinds of furniture, bathroom fittings, terrace furniture and appliances in the modern house open a card that
  links to their product, pressed one by one in 3D. The longest word of `WORDS` found in a product's Thai name decides its pieces, in both directions, so
  an outdoor sofa is no longer offered on the indoor one. Pieces that should share a product (kitchen, counter, island) must list the same word.
- Pool, planting, garden lights, paving, fence, stairs and balconies open no card: the owner has not said whether they are for sale.

## Pieces for the Japanese house (2026-12-24)
- Five new pieces, in the menus of every house: `tatami`, `floorTable` (low table with cushions), `shoeCabinet`, `washer`, `deckBench` (low timber deck with a
  slatted back, for the garden). Models in `scene3d/Japanese.tsx`; the deck is in `Garden.tsx`. The shoe cabinet and washing machine open on a press.
- `tatamiMats` lays the mats for 2D and 3D alike; 2.7 x 2.7 m is the traditional four and a half. Tatami is ground cover, so furniture stands on it.
- None has a product in the shop yet, so their cards offer an enquiry. The washing machine product is still hidden (`published` off).

## Japanese two-storey sample, crossing gables (2026-12-24)
The second sample house, after two pictures the owner sent (a front photo, and a sheet with the back, side and both floors).
- **`japanese-two-storey-10x8`**: 10 x 8.5 m, 84.6 + 73.2 m2, 2 bedrooms, 2 bathrooms, 2 tatami rooms, 4 people (counted from the beds). No size
  was given, so it is scaled off the front door. The sheet's rear view and floor plan disagree about the back; the rear view was followed.
- **Bathroom downstairs (2026-12-31, the owner's ask)**: the bathroom and laundry are one room of the same size as before, zoned after a plan the owner sent (the idea only): two
  basins against a low wall with an open shower behind it, the bath under the window, the toilet in its own corner room, the washing machine by the door. The product page still has the old estimate.
- **Bathroom upstairs**: the same order in 3.6 x 2.4 m, no laundry: door, toilet's own room, basins on the low wall with the shower behind, bath across from it. One window more, so the estimate
  is 3,059,210, on the product page too.
- **New pieces**, in the menus too: `vanityScreen` (two basins and the low wall) and `showerOpen` (no glass). A new kind of shower or bath also goes in `planFacts` and `houseRooms`.
- **`frosted`** on an opening, for wet rooms: a glass door in a slim metal frame (in the doors menu), or a window with frosted glass and no curtain.
- **Not copied**: the company sign in the photo. The photo looks like another company's, so do not use it as a product cover without the owner's word.
- **Japanese pieces in the sample**: mats and a low table in both tatami rooms, shoe cabinet in the hall, washer in the washroom, slatted deck at the front.
- **Roof `crossGable`** (`drawing/crossRoof.ts`): two gables at a right angle, each trimmed where the other stands higher, so the valley is exact. An L-shaped
  top storey (`notchOf`) is roofed as an L; a plain rectangle gets a smaller front gable. It is in the roof menu. Pitched roofs are now lined underneath.
- **Floors follow the outline** when a storey is not a box (`outlines`); a storey below that reaches further is a paved terrace. Boxes are cut as before.
- **Openings gained** `sill`, `raked` (a window running up into the gable) and `timber` (a timber door leaf). **`Spec.finishes`** paints walls of a sample.
- **New pieces** in the "house" part of the furniture menu: `balconyWood`, `canopy`, `veranda`, `skylight` (`Attached` and `Skylight` in `scene3d/Balcony.tsx`).
- Style `japanese`, read from the `crossGable` roof; also a style in the 3D menu. Not in the price: the four pieces above.
- Fixed on the way: a downloaded plan lost the paint on its walls (`planFile.ts`).
- **Product page (24 Dec, live data)**: same slug, added by `scripts/add-japanese-house.mjs`. 3,061,210 THB "(ราคาประเมิน)", the designer's standard-grade
  total on the placeholder rates, at the owner's request. Six pictures of our own 3D model. The page shows only the cover, like every product.

## Timber house with a loft, and the `loft` roof (2026-12-25)
The third sample house, after two pictures the owner sent (a front photo, and a sheet with the back, a side and both floors).
- **`timber-loft-7x9`**: 7.5 x 9.5 m, 71.3 m2 down + 39.4 m2 on the loft (at floor level, including under the slope), 1 bedroom, 1 bathroom, 2 people. No
  size was given, so it is scaled off the back door. The sheet's rear view is the mirror of its own floor plan; the plan was followed.
- **Roof `loft`**: a gable with the top storey inside it. Outer walls upstairs stop at `KNEE_HEIGHT` (0.3 m); the end walls are drawn by `LoftGables`, with
  windows cut out of them; windows in the low side walls are left out. With one storey it is a plain gable. `buildBuilding3D` therefore takes the roof.
- Its style reads นอร์ดิก: `styleOf` gives `nordic` for the `loft` roof (the owner's choice). "กระท่อมไม้" stays in the 3D style menu.
- `scene3d/Loft.tsx`: end walls, beams, rail round the open part and the stairs, stove pipe, chimney. The rail and beams are derived, never stored.
- The menu offers `loft` only where it works (`takesLoft`: two storeys, the top one a single rectangular room), always with a steep pitch.
- **New**: wall finish `woodUpright` (the lap photo turned a quarter), pieces `deck` (garden) and `chimney` (house). A stove's flue lines up when the chimney
  is 0.13 m behind the stove's middle.
- **Live since 25 Dec** (PR #138), with its product page `timber-loft-7x9`: 2,099,790 THB "(ราคาประเมิน)" on the placeholder rates, six pictures of our own
  model, added by `scripts/add-timber-house.mjs`. The owner has not said they may use the reference photo, so it is not the cover.

## Tropical house with a pool, our own design (2026-12-25)
The fourth sample house. The owner sent three pictures of another company's plan and then said we have no right to it
("ไม่มี ออกแบบเอง"), so only the general style was kept: hipped roof, deep eaves, cream render with timber, black frames, pool. Do not use those pictures, or build from them.
- **`tropical-pool-14x13`**: 13.8 x 13.4 m, 132.8 + 108.4 m2, 4 bedrooms (one downstairs, for parents), 4 bathrooms (one is a WC in the washroom), 8 people.
  A long house with its stairs in a bay beside the front door, a one-storey living room running out by the pool with an open terrace on its roof, and a roofed veranda in the bend.
  The pool is on the private side; the way in and parking for two are on the other.
  It uses eight of the new tropical pieces (palms, flowers, pendants, media wall, lit shelf, round tables, bench, dressing table) and the side table.
  Three dogs in front of the living room, in this house only, by the owner's word: `dogRunning` on the lawn (keep its 3 x 2 m loop clear), `dogPlaying` and a sitting `dogBlack` on the paving.
- **Live since 25 Dec** (PR #140), with its product page.
- **Product page**: `scripts/add-tropical-house.mjs`, 4,570,610 THB "(ราคาประเมิน)" on the placeholder rates. The cover was generated from a picture of our model, so its text says the
  real house may differ; it has no dogs in it. The other six pictures are the model.
- **A `hip` roof now follows the outline** (`drawing/hipRoof.ts`) when the top storey is not a box: one hip per largest rectangle, each trimmed where another stands higher.
  A balcony deeper than 1.2 m is roofed over, unless it stands on the storey below. A box is roofed as before; `gable`, `shed` and `flat` still ignore the outline.
- With a hip, `gableColor` colours the eaves and their timber lining. New style `tropical`: a hip with black frames. New piece `balconyRail` (black railings, menu "house").
- **Fixed for every house**: in the bend of an L or a U the outside of a wall is found from the outline (`outwardOf`), not from the middle of the plan. Two porch walls of the
  Japanese house wore their timber on the inside.

## Bathroom pieces remodelled (2026-12-24)
- Toilet, basin, vanity, bathtub and shower are in `scene3d/Bathroom.tsx`, in every plan, saved ones too. Sizes and plan symbols did not change.
- China and the tub are curved: `Loft` skins a stack of outlines (`Ring`), up the outside, over the rim and down the inside. `eased` rounds a profile.
- A press lifts the toilet lid and opens the shower door. New shared finishes in `Palette`: `chrome`, `stone`, `bath`; the mirror is paler, as it mirrored the lawn.
- Costs 82 more draw calls in the modern house (1,231 to 1,313); the frame rate measured the same.

## Kitchen pieces remodelled (2026-12-25)
- Kitchen run, sink counter and island are in `scene3d/Kitchen.tsx`, in every plan, saved ones too. Sizes did not change. The run now has a gas hob,
  an oven (a press drops its door), a hood, tiles, wall units and a real sink bowl.
- `kitchenRun` in `drawing/fixtures.ts` says where hob, drawers and sink stand, for 2D and 3D alike.
- `Boxes` merges a row of doors, tiles or bars into one mesh. Costs 108 more draw calls in the modern house (1,247 to 1,355); still 60 fps.

## Stove, logs, pictures, deck chair, low bookcase (2026-12-25)
- Asked for with the timber loft house, but they are in the menus of every house: `woodStove` (0.9 x 0.9, a press lights it, on at night), `firewood` (0.6 x 0.35, more logs when wider), `wallArt`
  (1.2 x 0.1, more frames when wider) `deckChair` (0.65 x 0.8, garden) and `lowShelf` (1.2 x 0.35, 0.96 high). Models in `scene3d/Timber.tsx`, the bookcase is `Shelf` with `low`.
- New models also go to the private repo `model-library` as .glb (the owner's rule); the website still draws its own from code.
- The stove's flue stops at the ceiling, 2.7 m above its floor. A house with a loft or an open roof has to carry it on from there.
- **Pictures hang themselves** (`drawing/hanging.ts`): within 0.75 m of a wall one goes flat against its face, 1.55 m up; turning it sends it to the wall
  it looks at. `wallArt` is the only kind that does this. Set by hand in a sample, it needs its own position and rotation.
- None has a product in the shop yet, so their cards offer an enquiry.

## Looking inside, room by room (2026-12-25)
- **"ภายนอก / ภายใน"** in the 3D view card. Inside lists every room by storey; pressing one flies the camera there, looking down at about 50 degrees from
  the side its furniture faces. The storey buttons go to the first room of that storey, and "ภายนอก" goes back to the view it was entered from.
- **Nothing is written to the plan or the finishes**: the roof is off and the storeys above are left out only while inside (`insideAt` in
  `DesignerPage`). It is kept as a spot in the room, so moving a wall does not lose the room.
- **What hides the room is taken away as the view turns** (`scene3d/inside.ts`): its own walls, walls between rooms, and furniture of the next room, each
  when it covers more than 6% of the floor. A thing cut away no longer takes presses.
- **What is taken away leaves its foot (2026-12-31)**, only while inside (`scene3d/Edges.tsx`): a wall a 12 cm strip in its own finish, a door a low sill between two stubs of its
  frame, glass down to the floor the foot of its frame. Outer walls on the ground floor have the plinth, so there only the doors are marked. An `edge` stands where its piece of wall
  does and `Cutaway` gives both the same answer, so there is always one or the other. Edges take no presses. "ถอดหลังคา" from outside is unchanged.
- **"ตกแต่ง" starts from the room**: furniture opens on its pieces and "ผนัง/สี" gains "ทั้งห้องนี้", which paints that room's side only.
  Placing something for the garden or roof, or changing the roof, goes back outside.
- On narrow screens the rooms are one swipeable line with ชั้น 1 / ชั้น 2 buttons in front (2026-12-31): the line holds one storey, and a storey button goes to its first room.
- Rooms are named by the plan's labels (`ui/houseRooms.ts`), so a new sample needs one on every room; without it the button reads "ห้อง 3".
- Not built: standing in the room at eye level.

## Pieces for the tropical house, and trees that can be moved again (2026-12-25)
- Asked for with the two-storey tropical house, but in the menus of every house. Models in `scene3d/Tropical.tsx`; the two plants in `Foliage.tsx`.
  `palm` (2.4 x 2.4, 5 m tall), `flowerClump` (0.9), `roundTables` (1.3 x 0.9), `sideTable` (0.45), `litShelf` (2.4 x 0.4, 2.4 high), `mediaWall` (3.2 x 0.4, 2.6 high),
  `closetIsland` (1.2 x 0.6), `bench` (1.3 x 0.45), `pendant` (1.2 x 0.3), `dressingTable` (1.1 x 0.85), `ovalTub` (1.7 x 0.8), `officeChair` (0.65).
- `pendant` hangs from 2.7 m with its globes at about 1.7 m: put it on the same spot as a table or an island. More globes when wider (`lampsAlong`). Dashed in the plan.
- A press turns on `pendant`, `litShelf` and `mediaWall` (on by themselves at night) and opens a drawer of `closetIsland`.
- `ovalTub` counts as a bath wherever `bathtub` does (`planFacts`, `houseRooms`, tiled floors). A new kind of bath has to be added in all three.
- `roundTables` shows the shop's coffee table and `ovalTub` its bathtub; the others have no product, so their cards offer an enquiry.
- **Fixed**: no tree, shrub or bed could be pressed or dragged in 3D. The block that catches the pointer was a hidden mesh, which `isBehind` takes for something cut away. It is now
  a shown mesh with a hidden material.

## Dogs, sitting and at play (2026-12-25)
- `dogBrown`, `dogBlack`, `dogSpotted`: one kind per coat, so saved plans and files keep which is which. Each has its own ears, tail, build and size (0.55 to 0.67 m tall with the ears).
- In the "outdoor" part of the garden menu, so they stand on the ground, paving and balconies. Not `garden`: any piece of that group turns the house's automatic garden off.
- Not for sale: no words in `forFixture.ts`, so no card. A press pets one: it tilts its head and wags for 2.6 s; with reduced motion only the head changes.
- `dogRunning` runs round the inside of its own footprint (3 x 2 m by default; the size is the loop, not the dog), so keep that area clear of the pool and trees. A press stops it and lets it go again.
  `dogPlaying` is down in front with its tail up. The sitting ones wag now and then.
- Everything holds still while decorating, for a piece not set down, and with reduced motion (`still`, `calm`).
- `scene3d/Dogs.tsx` melts rounded shapes into one skin (a distance field), the way to make anything alive. Built once per coat and shared.

## The price menu: bare or furnished, piece by piece (2026-12-27)
- The dock's "สรุปราคา" is now "ราคา" (`ui/HousePrice.tsx`, rules in `ui/houseItems.ts`): one total, บ้านเปล่า | พร้อมเฟอร์, "เลือกเอง", "ขอราคา". Areas and grade are folded away.
- Choosing a piece flies the camera to it, centred in the part of the drawing no menu covers (`clearArea` in `panelFit.ts`, a view offset in `Orbit`). Leaving it goes back to
  the view before. On a phone the toolbar is hidden meanwhile.
- What is left out disappears from the 3D house (`asWished`). It is kept in `wishes` in `DesignerPage`, never in the plan: not saved with a plan, and the 2D sheet still shows everything.
- **Changing to another** lists the products matching the piece and their variants. A colour word in the Thai name ("โซฟาดำ") recolours the model (`DrawFixture.tint`). No product has variants yet,
  so the choice is hidden until some are added in the back office.
- Kitchen run, counter and island count as one set, and so do the roof panels. Pieces without a price are counted, not guessed. Bathroom fittings count as furniture: the owner has not said otherwise.
- "ขอราคา" stores the house as asked for, with `estimate.furniture` = {count, price, unpriced}, or null for a bare one. Not tried against the live database.

## Prices on the plan cards (2026-12-28)
- Each card in the plan gallery shows the house's estimate with nothing in it (`estimateHouse` in `pricing/house.ts`), at the grade the price menu is on, so card and menu agree. Still the placeholder rates.

## Small house with a porch, from one photo (2026-12-31)
The fifth sample house and the first of one storey, after a photo the owner sent of a house seen from the front only.
- **`small-porch-4x6`**: 4.3 x 6 m, 25.8 m2, 1 bedroom, 1 bathroom, 2 people. The width is scaled off the door; the depth, the back, the sides and the rooms are our own.
- **New for every house**: roof pitch `slight` (6 degrees), wall finish `plank` (smooth painted boards, drawn in code), piece `porch` (menu "house"; railed at both ends and along
  the front, with the way in a little right of the middle: `porchRails`), door flags `double` (two leaves in frosted glass, 120 cm in the menu) and `glazed` (one wide leaf with two
  tall panes, as in the photo; hung on the other jamb from other doors, and only in the sample, not the menu). A `shed` roof has a strip of its metal over the white boards.
- **Two-colour walls**: `WallFinish.lowerColor` colours the outside up to `DADO_HEIGHT` (1.4 m, measured off the photo). Only a sample sets it; painting that wall another colour removes it, and undo brings it back.
- **Rooms, reworked the same day**: walls and openings did not move (the bedroom window grew to 1.32 m, a sliding pair, after the drawn picture of the back). No door opens onto a piece, the sofa faces the TV, the fridge stands clear of the hob, and the bedroom has an open
  `closet`, because a wardrobe's doors would hit the bed.
- The photo also seems to show dark posts at the two front corners of the walls; the owner chose to leave them out (31 Dec).
- `timber` on a window gives it a slim timber frame and no projecting sill.
- Its product page is below. Porch, door and roof are not in the estimate beyond the usual rates.

## Two more in the same knock-down style (2026-12-31)
The owner liked `small-porch-4x6` and asked for two more like it. Both are our own design, one storey.
- **`small-porch-8x6`**: 7.8 x 6 m, 46.8 m2, 2 bedrooms, 1 bathroom, 4 people. Long side to the front, dark green shed roof, cream over sage, porch on the living room's half only.
- **`small-porch-4x9`**: 4 x 9 m, 36 m2, 1 bedroom, 1 bathroom, a study (`rooms.work`), 2 people. Short side to the front, low charcoal gable, white over sand, a porch 2.2 m deep.
- **A `porch` under a plain gable whose ridge runs its way gets a gable of its own** (`PorchGable`), stepped down under the house's; under any other roof it is still a lean-to.
- A metal gable over `plank` walls has the coloured edge the shed roof has. Other gables are unchanged.
- In the 2D plan, a room whose middle lies outside it (an L) is named at its label's point.
- In a template, a partition's direction decides which way its doors open: write it the other way round to turn them.

### Their product pages, and the sofa side table (2026-12-31, live data)
- `scripts/add-small-porch-houses.mjs` adds the pages of all three houses; `add-house-pieces.mjs` has the new `sofa-side-table`, the only piece in them that had no product.
  Both are dry runs until `--write`; written on the owner's word the same day.
- Four pictures of our own model per house: front, back, night, plan. The back leaves out the trees that hid the house, the plan leaves out the garden.
- Price: "สอบถามราคา", the owner's choice (31 Dec). `--estimate` would show the standard-grade estimate instead.

## Redoing a whole room (2026-12-31)
- **"จัดห้องใหม่"** (view card while inside a room, and at the head of the furniture menu in 3D): living, dining, bedroom, study or reading corner. Each tile is the room itself as it
  would be laid out; pressing again tries another way round (up to 3), "เอาของออก" empties it. One undo step each. No AI: the owner agreed to this as step one, typing to an AI is step two (tuna CG-49).
- `drawing/roomSets.ts` works layouts out for the room as it stands, nothing is stored: clear of door swings, tall pieces off windows, and every door, stair and kitchen front still
  reachable on foot. A large room gets a second and third group; a room with a kitchen always gets a table if one fits. Under a `loft` roof it also asks `loftHeadroom`.
- Kitchen, fridge, island, washer, stove, tatami, stairs and bathroom fittings stay (`STAYS`). A new kind that is plumbed or built in has to be added there, and a new kind used in a set needs its height in `HEIGHT`.
- Only pieces the shop has a product for are used. The room's name follows the set, except a name the customer typed and halls.
- Not for bathrooms, the garage or rooms under 4 m2. 3D only. On a phone the menu folds after a pick.

## A raised house brings its porch, steps and porch furniture along (2026-12-31)
Supersedes "steps are built from the doors" and "piers on a grid" (2026-11-13).
- `drawing/raised.ts`: porch, veranda and ground-floor balconies go up with the house (`isPlatform`), and so does whatever stands on them. Everything else outside stays on the ground.
- Steps start at the front of the porch, between its railings, or at the door when there is no porch. Doors side by side share one flight. Wide flights narrow or shift to miss garden pieces.
- Slab and piers follow the ground floor's outline (they used its box, which filled the bend of an L). A raised garage gets a ramp.
- Placing a piece in 3D lands on a raised porch too. A new kind that is built onto the house belongs in `isBalcony`.

## Customers send a photo of a house (2026-12-31, trial)
- **"ส่งรูปบ้าน"** beside the plan gallery's title (its own icon when the gallery is shut) opens `ui/HouseRequestDialog.tsx`: 1 to 3 photos, rooms, size, budget, note, name, phone, LINE.
  Nothing is built on the spot: the team makes each house by hand, and the form says so.
- **Queue at `/admin/house-requests`**: photos, status (รอทำ, กำลังทำ, เสร็จแล้ว, ไม่ทำ), link to the finished house, delete. New ones are counted on the dashboard. No e-mail or LINE notice yet.
- `src/houseRequests/`: table `house_requests` and the PRIVATE bucket `house-requests` (migration `20261231120000`). Anyone may insert, only staff may read, through links that last an hour.
  Photos are redrawn at 1600 px as JPEG before sending, which drops the location a camera writes in them.
- ⚠️ **Run the migration before merging**: without it every request fails (the form then shows our phone number).
- **A dev server keeps requests in the browser** (IndexedDB) and says so, since `.env.local` points at the live project. `VITE_HOUSE_REQUESTS=live` uses the real tables.
- No limit on how many requests one visitor sends, and photos of a request that failed halfway stay in the bucket.

## Pictures of the houses always match the model (2026-12-31)
- Browsers keep a picture for 4 hours, so a retaken one went on showing the old house. `previewOf` (`drawing/previews.ts`) puts a hash of the picture in its address;
  `make-plan-previews.mjs` writes `previewVersions.json`. Never write the path of a preview by hand. The modern house's, from 24 Dec, was retaken.

## Turn or slide in 3D, and moving with the keys (2026-12-31)
- The toolbar in 3D has a switch: a drag turns round the house (as before), or slides the picture left, right, up and down. The right button, or two fingers, does the other one.
  It could only be slid with the right button before, and nothing said so. Sliding stops at the ground and at twice the size of the house.
- Arrow keys and WASD (`ui/useMoveKeys.ts`) move the plan, and in 3D the camera over the ground. Read by key position, so they work with the Thai layout; not while typing or in a menu.

## Doors by material (2026-12-31)
- Nine hinged doors in the doors menu: teak, oak, timber slats, white painted, uPVC with louvres, grey steel, aluminium with clear glass, smoked glass, fluted glass. `DrawOpening.leaf`
  (`DOOR_LEAVES` in `types.ts`), models in `scene3d/MaterialDoor.tsx`, colours in `doorFinish.ts`, menu pictures in `ui/DoorPicture.tsx`. No `leaf`: the door follows the house's frames, as before.
- With a door picked, a press on a hinged door already there changes it and keeps its size and place (`changeDoor`), in 3D and on the plan. Sliding and garage doors are left alone.
- Every door still costs the same in the estimate; there are no real prices per material.
- Fixed: a frosted door placed on the plan came out as a plain one.

## The decorate menu can be resized on narrow screens (2026-12-31)
- Below 720px it is still docked at the bottom, but its top edge can be pulled; from 600px up also its left edge and that corner (`src/ui/DockFrame.tsx`). Arrow keys on the grip do
  the same, a double-click puts the size back. No grips while it is folded or expanded.
- `fit` keeps it, and the toolbar it pushes along, inside the drawing and off the view card. On a short phone that leaves little room to grow (6 px at 320x568).
- Remembered in `cg:designer-dock-size`, apart for phones and 600-719px. The chosen size is kept and only what is shown is cut down, so it comes back when the window grows.
- The starting size is cut down the same way: on short screens it used to cover the view card, or run off the top.

## Clipped text on the phone home page (2026-12-23)
- **Hero `h1` is no longer clamped.** The clamp's short `maxHeight` cut the lower vowels off the last line ("เพชรบูรณ์"), and `-webkit-line-clamp: 2` dropped the end of longer titles. The copy is fixed and four lines still fit the shortest banner.
- **Service strip labels** show in full at 320-430px in both languages: narrower gutters on `xs`, `min(10px, 2.65vw)` type, three lines allowed for "Knock-down houses". The active card's thicker frame is an inset shadow, so it takes no width from the label.

## Opening a page: no blank, no spinner, photos from blurred to sharp (2026-12-24)
The owner's report: every page opens slowly. Measured on the live site (slow 4G, 4x CPU), the static HTML was there in under
a second but was not what people saw. Still `createRoot`, not hydration.
- **The static pages themselves opened on a spinner.** Above 12.8 kB React writes the Suspense fallback in place and hides the
  page for a script to move. `progressiveChunkSize: Infinity` in `entry-server.tsx`; `prerender.mjs` now fails on that markup.
- **The app waits until it can draw the whole page** (`main.tsx`): the page's code (`routing/lazyPage.tsx`) and the content the
  page was built from (`assets/2/site-<hash>.json`, `boot/snapshot.ts`, 3 s limit, then the bundled seed). Before, it showed a
  spinner, then the seed's old products and prices, then the real ones. A new public route goes in `App.tsx` with `lazyPage`,
  and in `pageFile()` in `prerender.mjs` if it is prerendered.
- **Blurred previews**: a 16px WebP of each cover (about 120 characters) made at build time with `sharp`, in the HTML and the
  snapshot (`ui/imageMemory.ts`, `SmartImage preview`). A photo uploaded since the last deploy shows the grey shimmer.
- `boot/handover.ts` keeps loaded photos, running downloads and the scroll position when the app takes over.
- Large photos use `photoSrcSet` everywhere, the gallery strip uses the 400px copies (it loaded originals), and a carousel
  loads only the next slide. Other pages' code is fetched once a page has settled.
- `/assets/*` is cached for a year (`functions/_middleware.ts`). `/design`, sign-in and admin show a logo until the app starts.
- Same test server, before and after: layout shift 0.40-0.80 to 0 on home, about, products and portfolio; portfolio photos
  sharp at about 4 s instead of 6 to 6.7 s; first paint of `/portfolio` 0.74 s instead of 1.06 s (mean of 4).
- Left: about 345 kB of scripts per page, and the home hero is sharp at about 7 s on slow 4G (blurred from 1.1 s).

## Current state
**Article covers + diagrams + navbar link + a shareable 3D sample — branch `claude/articles-visuals-nav-3d`, opened as a PR for a human to merge (2026-12-14).** On top of the three new articles: each knock-down-house article now carries a real cover photo and one hand-drawn theme-aware bilingual SVG diagram; `/articles` is in the header nav; and the budget article links to a built-in 3D sample house (`/design/t/budget-1bed-6x4`) that opens for logged-out readers. All article-schema additions are append-only/optional. See the "Article covers, hand-drawn diagrams…" section above for details and verification (build + lint exit 0; browser-verified in light/dark and logged-out).

**Three knock-down-house SEO articles added 2026-12-14** (merged to `main` as **PR #84**, `7f3917e`): `knockdown-house-budget-50000`, `knockdown-house-heat`, `knockdown-house-lifespan` — appended to `src/content/articles.json` only (no code), targeting real Search Console queries. See the Articles section above for details and verification (build + lint exit 0; all 6 articles prerender and are in the sitemap).

Phases 1, 2, 2.5 and the first half of Phase 3 are live on `main` — the Supabase schema/RLS/repositories, the catalog Storage bucket and the dev-only Facebook import merged via **PR #7** (`origin/main` tip `540c3b1`).

Current work sits on branch **`feat/tdd-catalog-and-admin`**, eight commits on top of `main`: the About page rewrite + work rail, the appliance/materials product line with its drawing pipeline, `--kind community` in the importer, starred-first portfolio ordering, and two admin/portfolio bug fixes (a lone update's photos, and uploading without a post link). Per NEVER MERGE a human opens and merges the PR.

**Home UI refinements + default-service change — branch `feat/auth-reset-password` (2026-10-06).** On top of the password-reset landing commit, a batch of home-page UX changes (opened as a PR for a human to merge):
- **Default service line is now `contracting`, not `house`.** `/`, `/home`, `/home/` 301→`/home/contracting` (`public/_redirects`), `App.tsx` `<Navigate>`, JSON-LD `url`, and the generic "go home" targets across LoginPage / ProfilePage / AdminGuard / AdminLoginPage / NotFoundPage. (The house line still lives at `/home/house`.)
- **FeaturedSection no longer special-cases house.** The `isHouseish` branch (iso-thumbnail "models" from `PLAN_TEMPLATES`) is gone — every line, house included, shows the same catalog-product grid; `FEATURED_IDS`/`models`/`RATE` removed. Cards are flex-column with the price pinned to the bottom (`mt:auto`) so prices align across a row, and the **short description was removed** (name + price only).
- **Prices show bare** (no "เริ่มต้น" prefix) in the home hero + featured grid (`priceLabel` in `HomePage`); "สอบถามราคา" still stands in for a null price.
- **PortfolioSection cards are per-card carousels** (`WorkCard.images: string[]` via `projectImagePaths`), reusing `ImageCarousel` like the hero. `ImageCarousel` gained a **`rounded` prop** (card-top images pass `rounded={false}`) and now **loops seamlessly forward**: a clone of the first slide is appended and the scroll jumps back to the real first slide on `scrollend` (with a 700 ms fallback), so it only ever scrolls one direction instead of snapping backward to wrap.
- **`SmartImage` shows a per-image loading skeleton** (shimmer until `onLoad`, then fade in; cached images detected via a ref so they don't stay faded out). Featured/Portfolio/Community grids also show **card skeletons while the catalogue is loading** (`CardSkeleton`/`CardSkeletonGrid` in `shared.tsx`; the image slot is an aspect-ratio box so it reserves the picture height — a bare `Skeleton` with `aspectRatio` collapses, see MEMORY.md).
- **ServicesSection** shows the small 2-line service label under each icon on every width (was desktop-only), matching `FloatingServiceBar`. **StatsSection** is 4-in-a-row on mobile too (was 2×2) with a top margin.
- **ServiceAreaSection leads with the map** (enlarged to 380/520, non-interactive, with an "เปิดใน Google Maps" button that deep-links to the Maps app). The **address sits in a small card overlaid on the map near the pin** (top-left), with a **copy-to-clipboard icon rendered inline at the end of the address** (`mkt.serviceArea.copy`/`copied`) so it stays attached to the text when it wraps. The **district paragraph stays as real body text below the map** (small/muted) — it is the only text carrying "เพชรบูรณ์" + the district keywords the local-SEO work relies on, and an overlay card is fine for SEO (crawlers read real text wherever it's positioned) but too small for the full list.
- **PortfolioSection carousel image slot is square (1:1)** on every width; `CardSkeleton`/`CardSkeletonGrid` take a `ratio` prop so the loading skeleton matches (square for portfolio, 16/9→4/3 elsewhere).
- Card grid gaps tightened `2 → 1.5`.
- ~~**Image delivery is still upload-time downscale only**~~ — superseded 2026-10-07: a 400px thumbnail is now written next to every upload and used by every card-sized slot (see the Storage section). There is still **no per-slot resize / WebP transform on serve**; Supabase Storage image transformations (`getPublicUrl(path,{transform})`) remain a paid-plan feature, so the sizes are the two fixed ones (1600px and 400px).

**Custom domain `thaidongdee.com` (bought on Cloudflare, 2026-10-07).** Canonical is now the apex `https://thaidongdee.com`; the static JSON-LD `url`/`logo`/`image` in `index.html` point there. Remaining steps are dashboard/DNS, NOT code:
- **Cloudflare Pages** → project → Custom domains → add `thaidongdee.com` (+ `www`, redirect www→apex). DNS is auto since the domain is on Cloudflare.
- **Pages env vars (Production)**: set `SITE_URL` **and** `VITE_SITE_URL` = `https://thaidongdee.com` → sitemap/robots/og:url and auth-email links switch to the real domain (until then they fall back to `CF_PAGES_URL` = pages.dev). Redeploy once.
- **Supabase** → Auth → URL Configuration: Site URL + add `https://thaidongdee.com/**` to Redirect URLs (keep pages.dev until cutover).
- **Email deliverability (the point of the domain):** Brevo → authenticate `thaidongdee.com` (add its DKIM/SPF/CNAME records to Cloudflare DNS) + add a **DMARC** TXT record; set Supabase SMTP sender to `no-reply@thaidongdee.com`. This is what moves mail out of spam.
- **Sender logo (BIMI)** needs DMARC at enforcement + an SVG logo + `default._bimi` TXT — a later phase, after DMARC is live.
- **SEO cutover**: the exact production host `thai-dd.pages.dev` 301-redirects to `thaidongdee.com` via **`functions/_middleware.ts`** (a Cloudflare Redirect Rule can't target `*.pages.dev` — that's Cloudflare's zone, not ours — so the redirect must come from the Pages app). It matches ONLY the exact prod host, so preview deployments keep working. ⚠️ Connect the custom domain to Pages BEFORE this is live, or pages.dev would redirect to a domain that isn't serving yet. Then add a Search Console property for `thaidongdee.com` (verify by DNS TXT).

### Hero is now an image-led banner — `src/pages/home/HeroBanner.tsx` (2026-10-08)
`/home/:service` opened with a two-column text block (`HeroSection`) and a picture beside it. For a
contractor the photos ARE the pitch, so the hero is a **photo slideshow with the copy set over it**:
eyebrow + headline, nothing else. **Full-bleed on a phone** (side margins waste the little width there
is) and **contained from `md`** — the same `maxWidth: 1180` + `px: 3` as `Wrap`, with rounded corners —
so the page keeps one left edge all the way down. ⚠️ The wrapper clips the corners, so `ImageCarousel`
is passed `rounded={false}`: two radii leave pale slivers at each corner.

- **`HeroSection` is kept, not deleted.** The two read differently (words-first vs work-first) and
  `HomePage` swaps between them in one place; the comment there lists exactly what to restore
  (`heroPlan`, `ctaTo`, and the fuller prop list), since both were removed as unused.
- **Reuses `ImageCarousel`** rather than a second slideshow — the scroll-snap track, forward-only loop
  and auto-advance already work there. Full-size images, not thumbnails: the slot is up to 600px tall.
- **No CTAs on the banner** (removed after review). With them gone the whole overlay stays
  `pointerEvents: none`, so the carousel underneath keeps its drag, arrows and dots with nothing to
  work around.
- **Two scrims, not one.** One gradient is not enough on a bright photo, and the slideshow changes the
  photo every 5.5s, so it must read on the brightest image in the set rather than an average one: a
  bottom-up wash (`0.92 → 0.75 → 0.35 → 0.08`) under the copy plus a left-to-right one
  (`0.60 → 0.30 → 0`) so the headline keeps its backing where the picture is pale.
- ⚠️ **Desktop height is capped against the viewport, not a flat number**:
  `min(540px, calc(100vh - 230px))` at `md`, `min(600px, …)` at `lg`; phones stay 320/380. The headline
  sits at the BOTTOM of the banner under ~230px of header + service strip, so a tall flat number **pushed
  the `h1` off a 768px-tall laptop entirely** — measured at 700px, it ended at y=889. The height was then
  tuned down by eye over several rounds to 540/600. The cap depends only on the
  viewport, so switching service lines still never changes the height (the reason `HERO_HEIGHT` was
  fixed in the first place).
- **The headline is still the page's `h1`** — the local-search phrase lives there and the
  "รับเหมา เพชรบูรณ์" work depends on it.
- **`HeroTrustStrip`** carries the three selling points below the banner rather than dropping them: they
  are real content from the `mkt.service.*` group. **Three columns at every width, phones included** —
  the type steps down (12.5/11.5px on `xs`) instead of the columns stacking, so it stays one glanceable
  row rather than three more things to scroll past.
- With no photos for a line, a flat category panel stands in, so the copy never lands on white.

**Home/marketing UI pass — branch `feat/marketing-home` (uncommitted working changes as of 2026-10-05).** `HomePage` was split into per-section components under `src/pages/home/` (`HeroSection`, `ServicesSection`, `FeaturedSection`, `PortfolioSection`, `CommunitySection`, `StatsSection`, `shared.tsx`). Changes this pass:
- **HeroSection** — mobile hierarchy is name/heading → image → buttons (via a `display:contents` wrapper whose children carry their own `order`; desktop keeps the plain 2-col block, so its stacking is unchanged). Primary/secondary CTAs sit on one row and split the width (`flex:1`) on mobile; both move to the bottom of the left column on desktop; the secondary button has a solid white fill (`background.paper`) over the grid hero. Long labels truncate with an ellipsis on one line (`ELLIPSIS` const + `minWidth:0`) instead of wrapping. Mobile top padding reduced (`pt:{xs:1.5}`). The best-seller **card/carousel fills the full section height on desktop** — the grid uses `alignItems:stretch`, the card is a flex column, and the media is absolutely positioned so its intrinsic image height can't inflate the auto grid track (see MEMORY.md). Chips (ขายดี / category) are overlaid on the image's top-left, not in the card frame.
- **`src/ui/ImageCarousel.tsx`** — the hero carousel's track is a native horizontal scroll-snap container, so it moves by trackpad/wheel/drag as well as arrows/dots/auto-advance; the active dot and auto-advance read the live scroll position.
- **FeaturedSection + PortfolioSection** now show **4 cards per row on desktop** (`repeat(4,1fr)`); `FEATURED_IDS` carries 4 house models, `catProducts` slices to 4, PortfolioSection `PAGE` = 8 (4×2). FeaturedSection product images are flatter on mobile (`CatalogImage` gained a responsive `ratio`, passed `16/9` on xs).
- **`src/pages/home/FloatingServiceBar.tsx`** (new) — a floating bottom category switcher mounted by `HomePage`: on screen whenever the strip at the top of the page is not, whichever way the page is scrolled (until 2026-12-23 it hid on scroll-down). Icons + 2-line-clamped labels; full-width bottom-nav on phones, compact centred bar on desktop. An `IntersectionObserver` on `#services` decides it, and the footer gets extra bottom padding on `/home*` (`FLOATING_BAR_CLEARANCE`) so the bar never covers its last lines.
- **Header account menu** — `src/ui/AccountMenu.tsx` (new): a signed-in user shows a profile **avatar** in `SiteHeader` (the locally-saved photo, else the name/email initial), not the raw email. Clicking it opens: display name + email, **ตั้งค่าโปรไฟล์** (→ `/account`), **เข้าสู่หน้าผู้ดูแล** (only when `isStaff`), theme preference, and sign-out. The standalone theme gear shows only when signed out (theme lives in the account menu when signed in). The header's **Admin/back-office link was removed** (both toolbar and mobile drawer) per request — admins reach the back office from this menu instead; `/admin` is still reachable by URL and guarded by `AdminGuard`.
- **Profile settings page** — `src/pages/ProfilePage.tsx` at **`/account`** (under MarketingLayout; signed-out → `/login?next=/account`). Editable **display name, avatar (upload → center-cropped/downscaled to a 256px JPEG data-URL), address**; email is read-only (from auth); phone + Google/Facebook/LINE linking are shown but disabled (no backend yet). Persisted per-user in `localStorage` via `src/account/profileStore.ts` (same swappable pattern as leads/price-config; a `PROFILE_EVENT` lets the header avatar refresh live). A migration + storage bucket would replace the local store later.
- **Login page** (`src/pages/LoginPage.tsx`): added a **ลืมรหัสผ่าน?** link (calls `resetPassword` → `supabase.auth.resetPasswordForEmail`, new on `AuthProvider`) and **disabled** Google/Facebook/**LINE** social buttons (placeholders until the OAuth providers are configured). The staff→back-office hint was removed. ⚠️ A full password-reset LANDING page (handling the recovery token on `/login`) is still TODO; the request-reset half is wired.
- **Auth e-mail redirect** — sign-up confirmation + password-reset links now use `siteUrl()` (`src/supabase/client.ts`) = `VITE_SITE_URL` when set, else `window.location.origin` — so a sign-up started on a local dev server still points people at the real site, not `localhost`. Added `VITE_SITE_URL` to `.env.example`; must also be on Supabase's redirect allow-list. ⚠️ **Bilingual auth e-mails are a Supabase dashboard change, not code** — edit Auth → Email Templates to include TH + EN in the one template.
- SEO: per-route title/description via `src/seo/useSeo.ts` on products/portfolio/about/contact; `/portfolio` page size is 9.

**Done in Phase 3 so far:** 3.1 schema, 3.2 RLS, 3.3 repositories (`SupabaseProduct/ProjectRepository` + seed fallback + `CatalogProvider` — marketing pages no longer import `PRODUCTS`/`PROJECTS` directly), catalog Storage bucket + `imageUrl()`. **Still pending:** 3.4 real Supabase Auth (still the localStorage mock), the full admin UI (only the dev-only portfolio import exists — products/pricing/leads screens + `AdminGuard` + staff-auth gate not built), and 3.6 RLS verification against the live API.

Verification for the pushed branch: `tsc -b` clean, `oxlint` warnings-only (pre-existing fast-refresh `only-export-components`), rebased onto `origin/main` with no conflicts, `/home/contracting` + `/products?category=contracting` render with no console errors.

**Modern two-storey house product (2026-12-24):** `modern-two-storey-10x9` (house, published), added through
`/admin/products` from the designer sample of the same id. Areas in the specs come from `findRooms` (86.5 + 89.5 m2, garage
included). Cover: the owner's reference picture the sample was modelled on (they confirmed the right to use it). Five more: 3D front
by day, front at dusk, the back, and both floor plans, taken from the uncommitted garden
version of the sample. Price 3,365,370 THB, labelled "(ราคาประเมิน)": the designer's
standard-grade total, so it rests on the placeholder rates in `pricing/config.ts` and does not follow them when they change.
The product page shows only the cover.

**From a house product to its 3D model (2026-12-24):** a house whose slug is a designer sample's id (`PLAN_TEMPLATES`; all five published
houses today) gets `src/catalog/HouseModelCard.tsx` under its photo, linking to `/design/t/<id>`, and its "ปรับแบบนี้" button goes there too.
No match: no card, and the button opens an empty `/design`. The card's picture is `public/plans/previews/<id>.webp`, so a new sample needs
`make-plan-previews` run. On `/design/t/<id>` the plan gallery starts shut, so nothing covers the house.

**From any product to a house it stands in (2026-12-24):** furniture and electronics whose Thai name matches a piece (`WORDS` in
`catalog/forFixture.ts`, longest match wins) get "ดู…ในบ้านตัวอย่าง" listing every sample house that has the piece (`housesWith`, `HousesWithPiece`): a choice of pictures, or the
single card above if there is one house. No house, no card. All of these cards open the model in a new tab. Six products today: bed, wardrobe, kitchen, fridge, air-con, solar.
The link is `/design/t/<id>?show=<kind>`: the camera opens in front of the first piece of that kind, marked, with the roof off and the
storeys above it left out if it is indoors; it swings aside if an inside wall would hide the piece. Reset goes to the usual view of the house. The piece is our model, not the product, and the card says so.

**Solar kit product (2026-10-08):** `solar-on-grid-kit` (electronics, quote-only, published) was added straight
into Supabase from the Page's only product post (cg9723, 2 Oct 2022). Specs copy the post's kit sizes
(1.6–10 kW) and its monthly figures, read as **baht of electricity a month** at 5 sun-hours/day (the post
writes only "1200-1500/ด", so the unit is an interpretation). The post's 60-month installment and 5-year
inverter-warranty promo were deliberately left off as 2022 terms. The cover is the post's rooftop-panel photo
(960×540), not its promo banner, which carries an old LINE ID. Until the next build the page is served by the
SPA, not prerendered, and is missing from the sitemap.

**Pieces of the modern house as products (2026-12-24, live data):** `scripts/add-house-pieces.mjs` added 21 (published), and
`scripts/set-estimated-prices.mjs` filled 24 empty prices at the owner's request. They are rounded from homepro.co.th that day, **not the
shop's own**, so they read "ขึ้นไป (ราคาประเมิน)" with a "ราคานี้สำหรับ" row. Drop both once a real price goes in. Still without a price:
built-in kitchen and wardrobe, solar, services and rentals. The same day the Japanese house's `tatami`, `floor-table`, `shoe-cabinet` and
`wooden-deck` were added and `washing-machine` was published again; the floor table and the deck have no price. The details box is hidden on a product with no specs.

**Catalog content as of 2026-09-07:** 21 products and ~20 portfolio projects plus 9 community items, all imported from the owner's Facebook posts through `import-from-post.mjs`.

⚠️ **Two content caveats that need a human pass before launch.** (1) Facebook publishes no post date, so **year and province were defaulted to 2568 / เพชรบูรณ์ on roughly ten rows** — the site is currently displaying guessed values as fact. (2) Many captions are jokes, complaints, recruitment notices or donation appeals rather than descriptions of the work, so the descriptions on those rows were **written from the photo** rather than taken from the post; two captions were rejected outright as unusable on a company site. The source link is always kept, so the original text is one click away.

The app is a working bilingual, themed, MUI house-design tool with 2D editing, 3D massing, pricing, lead capture, a plan gallery with import/export, a marketing site (Home/Products/Portfolio/About/Contact, per-service home pages), and a visual login page. Next concrete steps: (1) open + merge the `feat/supabase-catalog-admin` PR, (2) **Phase 3.4/3.5** — real Supabase Auth + the production admin UI behind `AdminGuard` (move the dev import handlers to a `supabase/functions/import-post` Edge Function gated on staff role), (3) real pricing rates, (4) finish the remaining Chaiyaphum floor plans traced from the `.skp`, (5) per-route meta/OG via prerender/SSG.
