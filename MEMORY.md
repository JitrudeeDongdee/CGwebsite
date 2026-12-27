# CGwebsite — MEMORY

Project-specific failure log. Every entry: what happened / root cause / correct behavior.
See the LEARNING CAPTURE rule in the global CLAUDE.md — log here, not to global memory.

## Leftover template CSS broke all pointer math

**What happened**: every drag on the drawing canvas produced walls offset from where the
user actually dragged, by a constant amount.

**Root cause**: the Vite react-ts template's `index.css` still had `#root { width: 1126px;
margin: 0 auto; border-inline: 1px solid ...; }` from the default landing-page demo. That
offsets the canvas from the viewport's `(0,0)`, and all pointer-to-world coordinate math
assumed the canvas started at `(0,0)`.

**Correct behavior**: when replacing a scaffolded template's default page (`App.tsx`) with
your own full-bleed canvas app, also check `index.css`/global styles for template leftovers
— don't assume only the component file needs replacing. `getBoundingClientRect()` on the
canvas is the fast way to confirm `{left: 0, top: 0}` before debugging anything downstream.

## `e.target` on an R3F `ThreeEvent` is not the DOM element

**What happened**: `(e.target as Element).setPointerCapture(...)` inside an R3F
`onPointerDown` handler silently did nothing — the whole gesture died with no console error.

**Root cause**: React Three Fiber's synthetic pointer event doesn't guarantee `.target` is
the underlying DOM node the way a plain DOM event does. The real native event (with a real
DOM `.target`) is at `e.nativeEvent`.

**Correct behavior**: inside any R3F pointer handler, use `e.nativeEvent.target` for
anything that needs a genuine DOM `Element` (pointer capture, etc.), never `e.target`.

## Gating a native-event library's behavior through a React prop races the DOM

**What happened**: `orbitControls.enabled` was tied to `!isInteracting` (React state). A
straight vertical mouse drag sometimes rendered as a diagonal wall — the camera was
drifting mid-drag.

**Root cause**: OrbitControls attaches its own native `pointerdown`/`pointermove` listeners
directly to the canvas element, independent of React. React state updates are asynchronous
relative to native DOM events — the very first native event of a gesture can reach
OrbitControls' listener before React has re-rendered `enabled={false}` into the actual
three.js instance, so the first drag of any gesture could slip through ungated.

**Correct behavior**: when a third-party library reacts to native DOM events directly
(not through React's synthetic system), don't gate it with a React prop tied to state set
in the same event. Hold a ref to the instance and mutate `.enabled` (or equivalent)
imperatively, inside the same synchronous handler that starts the interaction you're trying
to protect. See `src/scene/CameraControls.tsx` + `DrawingCanvas.tsx`.

## Same race, inside our own interaction hook

**What happened**: dragging an existing node to move it did nothing — no wall moved, no new
wall was drawn, gesture silently dropped.

**Root cause**: `useInteraction`'s "what is the current drag mode" value lived in
`useState`. A pointerdown set it via `setDraggingNodeId(...)`, but the subsequent native
pointermove could fire — and be handled by a stale closure captured before React
re-rendered — before that state update was visible, so the closure read the old `null` and
did nothing. Same underlying class of bug as the OrbitControls one above, just entirely
within our own code this time.

**Correct behavior**: any value read inside a native-event handler that must reflect writes
made earlier in the *same* gesture belongs in a `useRef`, not `useState` — refs mutate
synchronously and every closure reads the same object, regardless of render timing. Reserve
`useState` for the parts that actually need to trigger a re-render (e.g. the visual draft
preview). See `src/scene/useInteraction.ts`.

## The browser-tool tab goes stale after HMR failures — reopen before debugging

**What happened**: after a source file briefly had a syntax error, drawing appeared
completely broken in the browser pane — pointer events reached the canvas but R3F's mesh
handlers never fired. A long hunt for a regression followed, including diffing `src/scene`
against the last known-good commit (which showed it was byte-identical).

**Root cause**: the tab was running stale modules from a failed HMR update
(`[vite] Failed to reload /src/App.tsx`). A plain reload — even a forced one — did not
recover it. Opening a brand-new tab did, immediately.

**Correct behavior**: when in-app behavior breaks right after an edit, check the console
for `[vite] Failed to reload` FIRST, and open a fresh tab before assuming a code
regression. Also: never edit source files in the middle of a multi-step UI verification —
the HMR reload resets component state mid-sequence and invalidates the run.

## Eyeballing pixel coordinates from a screenshot is unreliable

**What happened**: an extended debugging detour chasing a "node move doesn't work" bug that
didn't actually exist — the real issue was estimating the rendered node's screen position by
looking at a screenshot image and guessing a pixel number, which was wrong by a wide margin
(sometimes even outside the actual screenshot's dimensions).

**Root cause**: reading exact pixel positions off a rendered image by eye is an estimate,
not a measurement, especially past a couple hundred pixels of guessed distance.

**Correct behavior**: when a follow-up click/drag needs to land on something you rendered
via a previous, known drag input, reuse those known input coordinates directly instead of
re-estimating the result's position from a screenshot. Only fall back to visual estimation
when there's no better source of truth (e.g. content you didn't place yourself).

## Clicking "on the canvas" that actually lands on a UI panel over it

**What happened**: right-click-to-cancel appeared broken — the in-progress wall's anchor dot
survived. A round of speculative "fixes" followed (guarding pointerup by button, making
cancel unconditional) before any evidence was gathered. Nothing was actually wrong with the
feature.

**Root cause**: the test click was at a point covered by the floating MUI panel that sits on
top of the canvas, so the event never reached the R3F ground plane at all. Two things hid
this: the browser tool's coordinate space is not always 1:1 with client pixels (it was 1.6x
in one window size and 1:1 in another), and the app's overlay panels are opaque to pointer
events over a large part of the right-hand side.

**Correct behavior**: for a canvas app with floating overlays, measure the interactive region
before choosing test coordinates — `getBoundingClientRect()` on the canvas *and* on
`.MuiPaper-root` overlays, plus `innerWidth/innerHeight` to establish the tool-to-client
scale. And when a handler seems not to run, log inside it first: "the handler never fired"
and "the handler fired but did the wrong thing" look identical from a screenshot and lead to
completely different fixes.

## A fill-image inflated an auto grid track (hero card wouldn't match the left column)

**What happened**: making the hero's right-hand card stretch to the full section height on
desktop blew the whole hero up to ~912px — BOTH columns, measured. Setting
`alignItems:stretch` on the grid + a flex-column card wasn't enough.

**Root cause**: the card's media was `height:100%` inside a `flex:1` wrapper with no definite
height, so for the auto grid row's sizing the browser fell back to the image's INTRINSIC
height. That intrinsic height became the row height, and `alignItems:stretch` then stretched
the (shorter) left column up to match it — the opposite of the intent. An auto grid track
sized from its contents + a child that wants to size from the track = the image wins.

**Correct behavior**: a fill-media must not contribute its intrinsic size to the track that is
supposed to size it. Absolutely-position the media inside a `position:relative; flex:1;
min-height:0` wrapper (`position:{md:'absolute'}, inset:{md:0}`), so it contributes 0 to the
card's natural height; the row is then sized by the OTHER column, and the card stretches to it
and the media fills. Verified: grid / left / card all 450px. (`src/pages/home/HeroSection.tsx`.)

## Reordering siblings across a wrapper on mobile only — `display:contents`

**What happened**: the mobile hero needed heading → image → buttons, but the heading and
buttons live inside one left-column `<Box>` while the image card is its sibling — so plain
`order` couldn't interleave the card between them.

**Correct behavior**: give the wrapper `display:{xs:'contents', md:'block'}`. On mobile
`contents` makes the wrapper generate no box, so its children join the parent grid and each can
take its own `order` (card included); on desktop it's a normal block and the order values are
ignored, leaving the original stacking untouched. Pair with `rowGap:0` + explicit margins so
the exposed children don't pick up the grid's gap twice.

## Watching the page's scroll when the window itself doesn't scroll

**What happened**: a floating bottom bar needed to react to page scroll, but `window`/`document`
scroll never fired — MarketingLayout scrolls inside its own `overflowY:auto` container, not the
window.

**Correct behavior**: listen with `document.addEventListener('scroll', fn, true)` (CAPTURE
phase) — scroll doesn't bubble, but capture sees it from any scroller, and `e.target.scrollTop`
is the element that scrolled. Filter out horizontal rails/carousels by ignoring targets whose
`scrollHeight - clientHeight` is tiny. (`src/pages/home/FloatingServiceBar.tsx`.)

## Prerendered pages as `<route>/index.html` make Cloudflare 308-redirect every URL

**What happened**: prerendering shipped and looked correct locally, but on the deployed site every
page answered **308 → trailing slash**: `/about` → `/about/`, `/products/air-conditioner` →
`/products/air-conditioner/`. The canonical in the HTML said `/about` while the URL actually serving
it was `/about/`, so the pages contradicted themselves — the exact duplicate-content problem the
prerendering was meant to remove — and every internal link and sitemap entry cost a redirect hop.

**Root cause**: the prerenderer wrote `dist/<route>/index.html`. Cloudflare Pages treats a directory
containing `index.html` as a directory and enforces the trailing slash with a 308. Writing
`dist/<route>.html` instead is served at `/<route>` with a plain 200. A file and a directory may
share a base name, so `products.html` and `products/air-conditioner.html` coexist happily.

It was invisible locally for two reasons, both worth remembering: `vite preview` applies its own SPA
fallback *before* looking for a matching file, so every route returns `index.html` and prerendering
appears not to work at all; and the throwaway static server written to work around that modelled
"try `<path>/index.html`" without modelling the redirect Pages puts in front of it.

**Correct behavior**: prerender to `<route>.html`, never `<route>/index.html`. Check a prerendered
build with `pnpm run serve:dist` (`scripts/serve-dist.mjs`), which models Pages' asset-first rule
**including** the trailing-slash 308 — never with `pnpm run preview`. After deploying, confirm with
`curl -s -o /dev/null -w '%{http_code}' <url>` that real pages return 200 and not 308.


## A MUI `<Skeleton>` with only `aspectRatio` collapses to a thin strip

**What happened**: the loading-skeleton cards reserved space for the title lines but the
image area showed as a thin white sliver, so the card didn't "เผื่อรูป" (reserve the photo's
height) and jumped when the real image arrived.

**Root cause**: `<Skeleton variant="rectangular" sx={{ aspectRatio: '4/3', width: '100%' }} />`
has no resolved height — MUI's Skeleton needs an explicit height (or a parent that gives it
one), and `aspectRatio` alone on the Skeleton element does not produce one, so it collapses.

**Correct behavior**: reserve the box on a wrapper and let the skeleton fill it — a
`<Box sx={{ aspectRatio }}>` (same shape as `CatalogImage`) containing
`<Skeleton sx={{ width:'100%', height:'100%' }} />`. Same lesson as the hero-card fill-image
entry above: the aspect-ratio box owns the size, the media fills it.


## `curl -I` measures HEAD, and HEAD is not what the browser gets

**What happened**: while verifying thumbnails on the live site, `curl -sI` reported
`cache-control: no-cache` on every catalog image. That was written up as a real
performance problem — browsers revalidating every image on every page view — and
committed to spec.md and MEMORY.md as a measured fact. It was wrong: a GET of the same
URL returns `public, max-age=3600, stale-while-revalidate=86400` with
`cf-cache-status: HIT` and an `age` of 35 hours. Caching had been working the whole time.

**Root cause**: `curl -I` sends **HEAD**, and Supabase's Storage HEAD handler does not
carry the object's cache-control; the value is only on the GET response. Two things
turned that into a false conclusion rather than a question: the same wrong answer came
back from every object, which read as consistency rather than as a property of the
method; and the obvious follow-up — "the metadata says `public, max-age=3600`, so why
would the response disagree?" — was only asked after the claim was already written down.
Checking the stored metadata (`POST /storage/v1/object/list/<bucket>` →
`metadata.cacheControl`) is what finally split "not stored" from "not served".

**Correct behavior**: measure response headers with a GET —
`curl -s -o /dev/null -D - <url>` — and treat a HEAD result as a hint, never as proof.
When a header looks wrong, check the stored/configured value FIRST: if the two disagree,
the measurement is the suspect, not the configuration. And when a finding contradicts a
deliberate earlier decision, that is the moment to re-measure by another route before
writing it down, not after.

## (superseded) An upload's `Cache-Control` was written down as fact and never measured

**What happened**: `spec.md` stated for a month that catalog images are served with
`public, max-age=3600, stale-while-revalidate=86400`, including the reasoning for not
using `immutable`. Checking the live site while verifying thumbnails showed every
object — originals and thumbnails — actually answering `cache-control: no-cache`, so
browsers revalidate every image on every page view.

**Root cause**: the value was only ever *sent*. Nobody read a response header back.
The upload code is not wrong — a test upload passing it as an HTTP header (what
`scripts/lib/storage.mjs` does) and one passing it as the `cacheControl` form field
(what `supabase-js` does) both came back `no-cache`, so Supabase is dropping it for
reasons still unknown. The bug was in the documentation, which turned "we asked for
this" into "this is what happens", and the claim then sat unchallenged because it
sounded specific.

**Correct behavior**: a header, TTL or cache rule is only true once it has been read
back off a real response — **with a GET**, `curl -s -o /dev/null -D - <url>`. Write what
was measured and the date, and when recording an intention that has not been verified,
say "asking for" rather than stating the result. The same applies to anything else set on
one side of a network boundary and assumed on the other: content type, compression, CORS,
redirects.

⚠️ **The premise of this entry was itself a bad measurement** — see the HEAD-vs-GET entry
above. The documentation habit it argues for still holds; the specific claim that started
it did not. Kept as the example it turned out to be.


## A coordinate click on a Facebook post opened a video, and the comment was typed as shortcuts

**What happened**: while posting link comments, a click at the usual comment-box coordinates landed on a video
tile instead (the post's layout had not settled). The comment text was then "typed" into the page, Facebook
read each letter as a one-key shortcut, and it queued dialogs asking to turn single-key shortcuts on.

**Root cause**: the click was aimed by screen position on a layout that was still moving, and typing started
without confirming where focus actually was.

**Correct behavior**: find the box by its label (`find` "แสดงความคิดเห็นในชื่อ…" → click the ref), then check
`document.activeElement.getAttribute('aria-label')` before typing. Type only if focus is on the comment box.
Confirm with `document.activeElement.innerText` that the full text is there before pressing Enter. If a stray
shortcut dialog appears, navigate away rather than answering it, so no account setting changes.

## GA4 loaded but recorded nothing — `gtag` pushed an array, not `arguments`

**What happened**: the GA4 property reported zero for the whole time since tagging went live, even while the owner
was browsing the site. On the live page gtag.js was loaded and `dataLayer` held `js` / `config` / `event`, but **no
`google-analytics.com/g/collect` request was ever made**. No console error anywhere.

**Root cause**: `initGa` defined `function gtag(...args) { dataLayer.push(args) }`. A rest parameter is a plain
array; gtag.js only acts on entries that are an `arguments` object and silently skips arrays. The comment directly
above it said "must push `arguments`" — the code contradicted its own comment, and the tag loading looked like proof
that analytics worked.

**Correct behavior**: the `gtag` shim body must be `dataLayer.push(arguments)`. "The script loaded" is not
verification for analytics: check that `dataLayer` entries are `[object Arguments]` and that a
`/g/collect?...&en=page_view` request appears (`performance.getEntriesByType('resource')`), using a fake ID such as
`VITE_GA_ID=G-TEST00000` locally so the check never pollutes the real property.

## Furniture was drawn correctly and hidden by the camera angle

**What happened**: the new 3D furniture did not appear. The data was right (logged: seven
fixtures with sane positions and sizes), the component rendered, there was no console error —
and the only piece visible was the kitchen. A long hunt for a bug in the furniture code
followed.

**Root cause**: the camera. It sat at about 29° above the horizon, which is the right angle for
looking at the OUTSIDE of a house, and at 29° a 2.7 m wall hides `2.7 / tan(29°)` ≈ 4.95 m of
floor behind it — more than the depth of most of these plans. Every piece was drawn and then
hidden behind the near wall. The kitchen showed because its wall units reach 1.78 m, above the
hidden strip. So "roof off" alone does not make an interior visible; the angle is the other half
of it, and the cutaway now raises the camera to about 65°.

**Correct behavior**: when something that is provably in the scene does not appear, check what
the camera can actually see before reading the code again — the occlusion a wall of height `h`
casts at elevation `θ` is `h / tan(θ)`, and it is easy to arithmetic rather than guess. Logging
the data proved the data; it said nothing about visibility.

## A roof anchored at its overhang edge leaves the walls open

**What happened**: the shed roof rendered with the whole top of its high elevation missing — you
could see straight into the house over the wall. The same mistake, smaller, was in every other
shape: a slot a few centimetres high all the way round where the wall met the roof.

**Root cause**: two separate things, both from treating the roof as a lid rather than as a plane
resting on the walls. The slope was anchored so the OVERHANG EDGE sat at wall-top height, which
puts the roof above the wall everywhere inside that edge; and a shed's high end wall — a full
`rise` of wall, not a sliver — was never emitted at all, because the code only emitted the
triangular ends it thought of as "gables".

**Correct behavior**: set a pitched roof's slope so it passes through the top of the wall at the
WALL LINE and let the overhang hang below that, which is where a rafter sits. Then enumerate the
walls, not the roof: for each of the four wall lines, ask what the roof height is there and close
the gap. Catching this needed every roof shape tried in the browser — the default (gable) looked
fine, because its slot was hidden behind the overhang.

## `Disallow` in robots.txt is not `noindex`, and it blocks the fix

**What happened**: `/admin` and `/login` were listed as `Disallow` in robots.txt and treated as
"kept out of Google". They were not. Both answered **HTTP 200** with the SPA shell, carried no
`robots` meta and no `X-Robots-Tag`, and the only instruction Google had was one that says
"do not fetch this" — not "do not list this".

**Root cause**: the two directives were conflated. `Disallow` controls **crawling**; `noindex`
controls **indexing**. A disallowed URL that is linked from anywhere can still be indexed
URL-only, and the trap is what happens next: because the page may not be fetched, Google can
never see a `noindex` placed on it, so the listing cannot be removed. Blocking crawling makes
the remedy unreachable. It read as safe because the robots.txt line was *there* and nobody asked
what it actually promised.

**Correct behavior**: to keep a page out of the index, let it be crawled and serve
`X-Robots-Tag: noindex` (`public/_headers` on Cloudflare Pages) or a `robots` meta — never
`Disallow` alone. Use `Disallow` for crawl budget, not for privacy, and never as a substitute
for access control: on a static host the page is public either way, and the real gate is auth.
Belt-and-braces is worth it here, because the header cannot be checked from inside the app and
depends on the host reading `_headers`: `useSeo({ index: false })` in the layout covers every
guarded screen even if the header never arrives. And verify the header off the deployed site
with a GET (`curl -s -o /dev/null -D - <url>`) — `pnpm run serve:dist` does not model `_headers`,
so a local run proves nothing about it.

## A JSON round-trip silently dropped a duplicate i18n key

**What happened**: adding two keys to `src/i18n/locales/{th,en}.json` with a Python
`json.load` → `json.dumps` round-trip produced a diff that ALSO deleted a `forgotPassword` line
from each file.

**Root cause**: both files contained `"forgotPassword"` twice in the `auth` group. JSON parsers
keep the last occurrence, so the duplicate had been dead weight all along and re-serialising
collapsed it. Harmless here only because the two values were byte-identical — had they differed,
the round-trip would have silently changed a user-facing string with no sign in review.

**Correct behavior**: after editing a JSON file by parse-and-rewrite, read the whole diff, not
just the lines you meant to add — a parser normalises away anything it considers redundant.
Where duplicates might carry different values, compare the occurrences before rewriting.

## `git add -A` in a shared checkout committed another session's half-finished line

**What happened**: an SEO change (#63) was committed with `git add -A`. The obvious foreign
files were spotted in `git status` and unstaged — but `src/pages/DesignerPage.tsx` was **also
a file the SEO change legitimately edited**, so it stayed staged, and one line inside it
belonged to someone else: `scenery: true`, from 3D work in progress in another session that
adds `scenery` to `Building3DOptions` in the same change. #63 merged. `main` then failed
`tsc -b`, which is the first step of `pnpm run build`, so a production deploy would have
failed. It was invisible locally the whole time, because the other session's uncommitted
`Scene3D.tsx` — the file that declares the field — was sitting in the same working tree and
made the type check pass.

**Root cause**: two things at once. `git add -A` in a checkout that another session is
writing to, and then reviewing the staged set by FILE rather than by LINE. Checking file
names catches a foreign file; it cannot catch a foreign line inside a file you are editing
anyway. The local pass was false comfort: a working tree holding both halves of someone
else's change typechecks, while the commit carrying only one half does not.

**Correct behavior**: in a checkout that may be shared, stage by path (`git add <paths>`),
never `-A`, and **read `git diff --cached` before committing** — the diff is the only thing
that shows a line you did not write. Verify a branch in a **worktree detached at the commit**
(`git worktree add --detach <dir> <sha>`), not in the shared tree, so uncommitted files
cannot mask or invent an error; `ln -s` the repo's `node_modules` to keep it cheap. And when
`tsc` fails on a symbol you have never heard of, check `git diff`/`git status` for another
session's work before reading the code.

## A sky that renders white, then a sky that renders nothing, then a sky nobody can see

**What happened**: adding a sky to the 3D view took three wrong versions, each of which
looked like a different kind of failure. drei's `<Sky>` turned the entire viewport **white**,
house included. Replacing it with a gradient dome rendered **nothing at all** — the view
looked exactly as it had before, as if the component had never been added. Fixing that gave a
sky that was present, correct and **still invisible**: the top of the frame was ground.

**Root cause**: three unrelated causes that happened to stack.
1. drei's `<Sky>` is the Preetham atmospheric shader. Its output is scene-referred radiance
   meant to be paired with a low `toneMappingExposure` (three's own example uses 0.5); at the
   renderer's default it blows out and swamps the frame.
2. The replacement dome had `side: BackSide` **and** `scale={[-1, 1, 1]}`. Each one flips the
   winding; both together flip it back, so every face was culled. A culled mesh and an absent
   mesh are indistinguishable on screen.
3. A sphere's V is linear in polar angle, so `v = 0.5 − elevation/180`. The camera sat ~29°
   above the horizon, and the top edge of a 45° frame is then 6° **below** the horizon — the
   sky was rendered every frame and could never appear. Lowering the camera to ~15° showed
   only the top ~7° of sky, which on a physically-faithful gradient is its palest part, so it
   still read as "no sky".

**Correct behavior**: for a backdrop, prefer a gradient dome you control over an atmospheric
shader whose exposure requirements fight the rest of the scene — and make it serve as the
environment map too, so the reflection in a window cannot drift from the sky above it. Use
`BackSide` alone, never with a mirror scale. And before debugging why something is not
visible, work out whether it *can* be: the frame's top edge sits at `pitch + fov/2` above the
horizon, and the arithmetic takes a few seconds. This is the same lesson as the furniture
entry above — twice now, the bug was the camera, not the thing being rendered.

## Another session edited the same working tree, and quietly took part of this work with it

**What happened**: two i18n lines added here vanished within a minute, with no error. Later
the whole checkout turned out to be on a different branch than the one this work started on,
and the missing lines had been swept into someone else's commit on it.

**Root cause**: a second Claude session was working in the same folder. It saved
`src/i18n/locales/*.json` from its own copy, which had been read before these lines existed,
and committed the result. Nothing in git warns about this — the second write just wins, and a
`git checkout` in one session moves the branch under the other.

**Correct behavior**: in a shared checkout, treat `git status` and the current branch as
things that can change under you, not as facts established at session start — re-check them
before committing. Back the work up (`git diff > …` in the scratchpad plus a copy of any
untracked file) before stash/branch surgery, and move the work to its own branch with
`git stash push -u` + `checkout` + `pop` rather than committing onto whatever branch happens
to be checked out. When a file edit silently reverts, suspect another writer before suspecting
the edit.

## A full-height panel looked empty, because the page was scrolled

**What happened**: the catalogue dock's new expanded mode — a column down the right-hand
side, `position: absolute` with `top: 0; bottom: 0` — screenshotted as a tall white strip
with one stray icon at the top. It read as a broken layout: wrong flex direction, content
not rendering, rail collapsed.

**Root cause**: none of those. Measuring the element said `width: 480` (exactly a third of
1440), `height: 852`, with both children present and populated — and `top: -123`. The page
was scrolled down 123px, so the panel's content, which sits at ITS top, was above the
viewport and the screenshot showed the empty lower half of a correct panel.

**Correct behavior**: when a panel looks empty or absent, read its `getBoundingClientRect()`
and its children's before reading the code — the numbers separate "not rendered" from
"rendered somewhere you are not looking" in one call, and a screenshot cannot. Same lesson
as the furniture and the sky entries above: three times now the thing was drawn correctly
and the view was the problem.

## A page opened mid-deploy stayed blank: a missing JS file was answered with HTML and cached

**What happened**: right after #100 went live, `/design` rendered a white page in one browser and
stayed white after a reload. Console: "Expected a JavaScript-or-Wasm module script but the server
responded with a MIME type of text/html". Every asset fetched with `curl` was correct.

**Root cause**: `/* /index.html 200` in `public/_redirects` also catches `/assets/*`. While a deploy is
rolling out, the new HTML can name a hashed file the answering edge does not have yet, so the request
gets the SPA shell with **200** and `cache-control: max-age=14400`. The browser then keeps HTML under
that JS URL for up to 4 hours. `/version` showing the new sha does not mean every edge has it.

**Correct behavior**: a missing `/assets/*` file must answer 404 with `no-store`, which
`functions/_middleware.ts` now does, so a plain reload recovers. Still, after a deploy wait until `curl` of `/design` names the new bundle AND that bundle returns a
JavaScript content type before opening the page. To repair a stuck browser, hard-refresh, or
`fetch(<script url>, { cache: 'reload' })` and reload. That repairs one browser. The
404 does nothing for browsers that already cached the HTML, because an unchanged bundle keeps its name:
bump `build.assetsDir` in `vite.config.ts` (`assets/2` → `assets/3`) so every bundle gets a new URL.

## Prerendered pages shipped a spinner, and the text checks all passed

**What happened**: static pages were live for two months and every one opened on a spinner, or a blank screen, for seconds.
The HTML had the full text, so `curl | grep` and the SEO checks said it was fine.

**Root cause**: React's static renderer moves a Suspense boundary over 12.8 kB into a hidden `<div id="S:0">` at the end and
puts the fallback in its place. The content is in the file, not on the screen. Then the app replaced the page with its own
spinner while the route's code loaded.

**Correct behavior**: judge loading by a filmstrip on a throttled phone profile (CDP `Page.startScreencast`), not by the HTML.
Keep `progressiveChunkSize: Infinity`, and give a new public route `lazyPage`, never plain `lazy`.

## Quote requests were refused because the insert asked for its row back

**What happened**: "ส่งแพลนให้ทีมงาน" on `/design` failed for every customer since leads moved to Supabase, and the form showed nothing.

**Root cause**: `.insert(...).select()` becomes `INSERT ... RETURNING`, and Postgres then also applies the SELECT policy. `leads` is
readable by staff only, so the whole insert was refused. The comment beside it described the problem while the code did it.

**Correct behavior**: on a table the public may insert into but not read, never chain `.select()`. Test the write as `anon` and as a
signed-in user without a role, never as staff, for whom it works. A form's `catch` must show the failure.

## A browser test of the upload code went to the live database

**What happened**: a test called `uploadToBucket` with `window.fetch` replaced, so that nothing would be sent. The request went to the
live Supabase project anyway. It was refused, because nobody was signed in, so nothing was stored.

**Root cause**: two things. The dev server started from the browser pane runs in the main checkout, with its `.env.local`, not in the
worktree being tested. And the Supabase client keeps the `fetch` it had when the page loaded, so replacing it later does nothing.

**Correct behavior**: start Vite from the worktree itself with `VITE_SUPABASE_URL=http://127.0.0.1:9`, check `supabase.supabaseUrl` in the
page before calling anything that writes, and catch storage requests with `supabase.storage.fetch = ...`.
