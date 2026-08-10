# Handoff: CMSL Cluster (Phase-Field Input File Generator)

## Overview

Add a new page to the CMSL lab site (`PFM-simulation/pfm-FE`, branch `박사님-GUI-붙이기`) that hosts the
Phase-Field Model Input File Generator — the standalone Flask app currently living in
`webgui_deploy/`. The tool is reachable from the top navigation under **PFM Tools → CMSL Cluster**.

The uploaded Flask app has its own visual language (plain `static/css/style.css`, no relation to the
site). This handoff re-skins it onto the site's existing PFM workbench conventions — the `--pfm-*`
token set in `app/globals.css` and the panel/tab patterns in
`components/simulation/workbench/*.module.css` — while keeping the app's structure and information
architecture unchanged.

Three screens are covered: the generator, the login screen, and the whitelist admin screen.

## About the Design Files

`CMSL Cluster.dc.html` in this bundle is a **design reference created in HTML**. It is a prototype
showing the intended look and behavior. It is **not production code to copy**: it is a single
self-contained file with inline styles and its own tiny rendering runtime, and it has no
relationship to the Next.js app's component model.

The task is to **recreate this design inside `pfm-FE`'s existing environment** — Next.js App Router,
TypeScript, Tailwind, shadcn/ui (`components/ui/*`), `lucide-react` icons, the `useLanguage()`
translation provider — using those established patterns. Read the HTML for exact values (colors,
sizes, copy, field lists, conditional logic); write idiomatic React.

Open it in a browser to interact with it. The dark bar at the very top is scaffolding for the
review, not part of the product — it switches between the three screens. Drop it when implementing;
in the real app those are three routes / auth states.

## Fidelity

**High-fidelity.** Colors, typography, spacing, radii, control heights and interaction states are
final and are all taken from tokens that already exist in the repo. Recreate the UI faithfully using
the codebase's existing libraries. Where a shadcn primitive already covers a control (`Tabs`,
`Select`, `Checkbox`, `Input`, `Textarea`, `Button`, `DropdownMenu`, `Dialog`), use it and match the
token values below rather than hand-rolling.

Only the *content* of a few surfaces is placeholder: the calculation log text, the phase list, the
batch case list, the machine list, the admin user rows, and the TOTP QR block. Those come from the
backend at runtime.

---

## Navigation change

`components/layout/Navigation.tsx` — the `simulation` nav item currently has two sub-items. Add a
third:

```ts
{
  key: 'simulation',
  label: t('nav.simulation.tools'),        // 'PFM Tools'
  subItems: [
    { key: 'simulation2', path: '/simulation2',   label: t('nav.simulation.chat') },
    { key: 'dev-login',   path: '/pfm_chat/login', label: t('nav.login') },
    { key: 'cmsl-cluster', path: '/cmsl-cluster', label: t('nav.simulation.cluster') },
  ],
},
```

Add the translation key to both blocks in `components/providers/LanguageProvider.tsx`:

```ts
'nav.simulation.cluster': 'CMSL Cluster',   // en and ko — the product name is not translated
```

`MobileNavigation.tsx` mirrors the same list; add it there too.

The mock renders the dropdown in its open state so you can see the placement — CMSL Cluster is the
third and last item, and it gets the active treatment (`bg-primary/5`, `text-primary`,
`font-semibold`) when it is the current page. The existing sub-item styling
(`min-h-11 w-full px-4 py-3 text-left text-sm font-medium hover:bg-primary/5 hover:text-primary`) is
unchanged otherwise.

The site header itself is unchanged. Note that `Header.tsx` currently sets its compact
`pfm-workbench-header` variant only for `/simulation2`; decide whether `/cmsl-cluster` should also
get the compact header (the mock uses the **standard** 64–80px header, not the compact one).

---

## Screens / Views

### 1. Generator — `/cmsl-cluster`

**Purpose.** Build a Fortran free-format `KEY=VALUE` input file for the phase-field solver through a
tabbed form, watch the generated file update live on the right, then save it locally or to a remote
HPC host, or fan it out into a parameter-sweep batch.

**Layout.** Below the site header, a page container (`max-width: 1680px`, padding `18px 24px 26px`)
holds one shell:

- Shell: `border: 1px solid var(--pfm-border)`, `border-radius: var(--pfm-radius-shell)` (16px),
  `background: var(--pfm-surface-subtle)`, `box-shadow: var(--pfm-shadow-shell)`,
  `overflow: hidden`, fixed `height: 900px`, `display: flex; flex-direction: column`.
- Row 1 — app header, `height: 52px`, `padding: 0 16px`, white, bottom hairline.
- Row 2 — menu bar, `height: 38px`, `padding: 0 10px`, white, bottom hairline.
- Row 3 — body, `flex: 1; min-height: 0`,
  `display: grid; grid-template-columns: minmax(0,1fr) 540px`.
- Row 4 — status bar, `height: 30px`, `padding: 0 14px`,
  `background: var(--pfm-surface-inset)`, top hairline.

The 900px shell with internal scrolling is deliberate: the tool is a workbench, not a document.
`h-[calc(100vh-...)]` with a sensible `min-height` is the right production equivalent.

#### Row 1 — app header

Left to right: title `Phase-Field Model Input File Generator` (14.5px / 700 / `-0.01em`), then a
pill reading `CMSL Cluster` (11px / 650, `--pfm-primary` on `--pfm-primary-soft`, radius 999px,
padding `3px 9px`).

Right side, `gap: 8px` — two status pills and two chrome buttons, all `height: 28px`,
`border-radius: 999px`, `padding: 0 11px`, 11.5px / 600:

| Pill | Idle | Active |
| --- | --- | --- |
| `TDB: <filename>` | text `--pfm-text-muted`, bg `--pfm-surface-inset`, border `--pfm-border` | text `--pfm-primary-strong`, bg + border `--pfm-primary-soft` |
| `Remote: <user>@<host>` | same idle treatment | text `--pfm-status-success`, bg + border `--pfm-status-success-soft` |

Each pill leads with a 6px `currentColor` dot. Idle copy: `No file selected` / `Not connected`.

`Admin` button (visible only when `/api/whoami` returns `is_admin`) and `Log out` button:
`border: 1px solid var(--pfm-border)`, white, `--pfm-text-muted`. Admin hovers to primary; Log out
hovers to `--pfm-status-danger`.

#### Row 2 — menu bar

Four text buttons — File, Templates, Tools, Help — `height: 26px`, `padding: 0 11px`,
`border-radius: 6px`, 12.5px / 600. Hover and open state: `--pfm-primary-soft` background,
`--pfm-primary-strong` text.

Dropdown panel: `min-width: 246px`, `border: 1px solid var(--pfm-border)`, `border-radius: 10px`,
white, `padding: 5px`, `box-shadow: var(--pfm-shadow-overlay)`, offset `5px` below the trigger.
Items: full width, `padding: 7px 10px`, `border-radius: 6px`, 12.5px / 500, hover
`--pfm-primary-soft`. Separators: 1px `--pfm-border`, `margin: 5px 8px`.

Contents (verbatim from `templates/index.html` and `static/js/main.js`):

- **File** — New from Template… / Open Input File… / Save (download) / — / Open from Remote… / Save to Remote…
- **Templates** — Save Preview as Template… / Manage User Templates… / — / then the built-in and user template list (user templates are prefixed `[*] `), each `name - description`
- **Tools** — Validate Parameters / Estimate Computational Cost
- **Help** — About

Behavior: clicking a trigger toggles that menu and closes the others; a document-level click closes
all. `DropdownMenu` from shadcn covers this.

#### Row 3, left — editor panel

Three stacked bands:

**Tab track** (`flex: 0 0 auto`, `padding: 9px 12px`, white, bottom hairline). Inside, an inset
track: `display: flex; flex-wrap: wrap; gap: 4px; padding: 3px`,
`border: 1px solid var(--pfm-border)`, `border-radius: 11px`,
`background: var(--pfm-surface-inset)`.

Tab pill: `height: 34px`, `padding: 0 11px`, `border-radius: var(--pfm-radius-control)` (8px),
12.5px / 650, `gap: 6px` between icon and label.

| State | Background | Color | Shadow |
| --- | --- | --- | --- |
| Rest | transparent | `--pfm-text-muted` | none |
| Hover | `color-mix(in srgb, var(--pfm-primary-soft) 72%, transparent)` | `--pfm-primary` | none |
| Active | `--pfm-surface` | `--pfm-primary-strong` | `0 1px 2px rgb(21 42 68 / 10%)` |

This is exactly `WorkbenchTabs.module.css`'s `.tabList` / `.tabTrigger`, with `flex-wrap` instead of
a 3–4 column grid because there are twelve tabs. Twelve tabs at 1440px wrap to two rows; that is
intended.

Tabs in order, with the icons the original used: Thermo Data 🧪, Elements ⚛️, Phases 🔷, Process 🌡️,
Domain 🔲, Phase-Field φ, Nucleation ✳, Diffusion ◉, Anisotropy ❄️, Output 📤, Batch 📦, Remote 🌐.
The original drew Nucleation and Diffusion as bespoke inline SVG (scattered nuclei; a radial hot-to-
cool gradient) — reproduce those two as SVG rather than the stand-in glyphs in the mock, and consider
replacing the emoji set with `lucide-react` at `strokeWidth={1.5}` to match the rest of the app.

**Tab content** (`flex: 1; min-height: 0; overflow-y: auto; padding: 16px`,
`display: flex; flex-direction: column; gap: 14px`). Children must be `flex: 0 0 auto` or they
compress instead of scrolling.

Section card: `border: 1px solid var(--pfm-border)`,
`border-radius: var(--pfm-radius-panel)` (12px), `background: var(--pfm-surface)`,
`overflow: hidden`. Header strip: `padding: 9px 14px`, `background: var(--pfm-surface-subtle)`,
bottom hairline, title 12.5px / 700. An optional badge sits beside the title (10px / 700, uppercase,
`0.05em`, `--pfm-text-muted` on `--pfm-surface-inset`, radius 999px, `padding: 2px 8px`) — used for
`required` on Anisotropy and `optional` on the Remote jump host. Body:
`padding: 13px 14px 15px`, `display: flex; flex-direction: column; gap: 11px`.

Field row: `display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 14px`. Bottom alignment
matters — the original had a bug where a hint under one field pushed its neighbors' labels out of
line. Keep hints *below the row* when only one field in a row needs one.

Field: `display: flex; flex-direction: column; gap: 5px`, fixed width derived from the original's
`size=` attribute (`clamp(96, size * 8.6 + 26, 520)` px; buttons and checkboxes are `auto`).

| Element | Spec |
| --- | --- |
| Label | 11.5px / 600, `--pfm-text-muted`, `line-height: 1.35` |
| Text input | `height: 32px`, `padding: 0 10px`, `border: 1px solid var(--pfm-border)`, radius 8px, white, 12.5px, `font-variant-numeric: tabular-nums` |
| Disabled input | background `--pfm-surface-inset`, text `--pfm-text-muted` |
| Select | `height: 32px`, `padding: 0 8px`, same border/radius, 12.5px / 500 |
| Checkbox | wrapped in a chip: `height: 32px`, `padding: 0 11px`, same border/radius, 12.5px / 600. Off → white / `--pfm-text-muted`. On → `--pfm-primary-soft` / `--pfm-primary-strong`. Box is 14px, `accent-color: var(--pfm-primary)` |
| Segmented radio | `padding: 3px`, radius 9px, `background: var(--pfm-surface-inset)`, options `height: 26px`, `padding: 0 13px`, radius 6px, 12px / 650; selected → white + `--pfm-primary-strong` + `0 1px 2px rgb(21 42 68 / 10%)` |
| Textarea | `padding: 8px 10px`, same border/radius, mono 12px, `line-height: 1.55`, `resize: vertical` |
| Hint | 11px, `--pfm-text-muted`, `line-height: 1.45` |

Buttons (`height: 32px`, `padding: 0 13px`, radius 8px, 12.5px / 650, `white-space: nowrap`):

- Secondary — white, `--pfm-text`, `1px solid var(--pfm-border)`. Hover: border and text
  `--pfm-primary`, background `--pfm-primary-soft`.
- Primary (`.accent` in the original) — `--pfm-primary` fill, white text, no border. Hover
  `--pfm-primary-strong`.
- Danger (`.cancel-btn`) — `--pfm-status-danger-soft` fill, `--pfm-status-danger` text and border.
- Disabled — `opacity: 0.45`.

Toned callouts (the original's `.hint.accent-*`): `padding: 8px 10px`, `border-radius: 7px`, 11.5px,
`line-height: 1.55`, with a leading bold glyph.

| Tone | Background | Text | Glyph |
| --- | --- | --- | --- |
| info | `--pfm-status-info-soft` | `--pfm-status-info` | `i` |
| ok | `--pfm-status-success-soft` | `--pfm-status-success` | `✓` |
| warn | `--pfm-status-warning-soft` | `--pfm-status-warning` | `!` |
| danger | `--pfm-status-danger-soft` | `--pfm-status-danger` | `✗` |
| muted | none, no padding | `--pfm-text-muted` | none |

List box (`.listbox`, `.case-preview-list`): `border: 1px solid var(--pfm-border)`, radius 8px,
`background: var(--pfm-surface-subtle)`, `padding: 4px`, `max-height: 190px`, scroll. Rows:
`padding: 7px 9px`, radius 6px, 12px, selected → `--pfm-primary-soft`. A row can carry a leading
badge (9.5px / 800, `0.05em`, radius 4px — `REMOTE` uses `--pfm-primary` on `--pfm-primary-soft`,
`LOCAL`/`other` uses `--pfm-text-muted` on `--pfm-surface-inset`) and a trailing 11px muted meta
string.

Log block (`.results-text`): `<pre>`, `max-height: 170px`, scroll, `padding: 10px 12px`,
`border: 1px solid var(--pfm-border)`, radius 8px, `background: var(--pfm-surface-inset)`, mono
11.5px, `line-height: 1.6`, `--pfm-text-muted`, `white-space: pre-wrap`.

Chart slot: `height: 190px`, `border: 1px dashed var(--pfm-border-strong)`, radius 8px,
`background: var(--pfm-surface-subtle)`, centered icon + caption. The real chart is drawn by
`static/js/chart.js` from `/api/thermo/plot`; use whatever charting the app already has, or port
that module.

**Action bar** (`flex: 0 0 auto`, `padding: 10px 14px`, white, top hairline, `gap: 8px`). Buttons are
`height: 34px`. Update Preview / Validate / Reset to Template are secondary; **Save to File** is
primary and pushed right with `margin-left: auto` (`padding: 0 18px`, 12.5px / 700).

#### Row 3, right — preview panel

`border-left: 1px solid var(--pfm-border)`, white, `540px` wide.

Header: `height: 44px`, `padding: 0 12px`, `background: var(--pfm-surface-subtle)`, bottom hairline.
Title `Preview` (12.5px / 700), then `AA_PFM_input.TXT` in 11px mono `--pfm-text-muted`. Right side:
three small buttons — `Open Input File…`, `Save as Template…`, `Copy` — `height: 26px`,
`padding: 0 10px`, radius 6px, 11.5px / 600, muted, hover to primary. `Open from Remote…` appears as
a fourth only while a remote session is connected.

Body: `flex: 1; overflow: auto; padding: 12px 14px`, mono 11.5px, `line-height: 1.62`. One block per
line, each `white-space: pre` (the leading indentation is significant). Do not put `white-space: pre`
on the scroll container — markup whitespace then renders as blank lines.

Line colouring, ported from `renderPreview()` in `main.js`:

| Line kind | Test | Style |
| --- | --- | --- |
| Section rule | trimmed matches `/^!\s*[=-]+\s*$/` | `--pfm-primary` at `opacity: 0.5` |
| Comment | starts with `!` | `--pfm-text-muted` |
| Key/value | contains `=` | key `--pfm-primary-strong` / 700; `=` muted; value `--pfm-text`; trailing `!…` comment muted at `opacity: 0.75` |
| Other | — | `--pfm-text` |

The preview panel is also a drop target: dropping a `.TXT` file loads it (same path as
File → Open Input File…). The original adds a `.drag-over` class on dragenter — give it a
`--pfm-primary` dashed outline and a `--pfm-primary-soft` wash.

#### Row 4 — status bar

`height: 30px`, `padding: 0 14px`, `background: var(--pfm-surface-inset)`, top hairline, 11.5px
`--pfm-text-muted`. A 6px `--pfm-status-success` dot, then the current status message (`Ready` at
rest). Right-aligned, in mono: `IMORI × JMORI × KMORI = N pts · BCTYPE`. That summary is an addition
of this design, not in the original — it is the one number people re-check constantly. Drop it if
you disagree.

---

### 2. Login — `/cmsl-cluster/login`

Centered on
`radial-gradient(circle at 50% 30%, hsl(209 84% 40% / 8%), transparent 42%), var(--pfm-canvas)`,
`padding: 70px 24px`.

Card: `width: 392px`, `border: 1px solid var(--pfm-border)`,
`border-radius: var(--pfm-radius-shell)`, white, `box-shadow: var(--pfm-shadow-shell)`,
`padding: 32px 30px 28px`.

Header: `cmsl_logo.svg` at `height: 34px`, then two stacked lines — `Sign in` (14.5px / 700) and
`Phase-Field Input File Generator` (11.5px `--pfm-text-muted`). `margin-bottom: 22px`.

Three fields, `gap: 13px`, each label 11.5px / 600 muted above a `height: 38px` input
(`padding: 0 12px`, `border: 1px solid var(--pfm-border)`, radius 8px, 13.5px):

1. `Username` — `autocomplete="username"`, autofocus
2. `Password` — `type="password"`, `autocomplete="current-password"`
3. `Authenticator code` — `inputmode="numeric"`, `pattern="[0-9]*"`, `maxlength="6"`,
   `autocomplete="one-time-code"`; styled mono 17px / 600 with `letter-spacing: 0.36em`

Submit: full width, `height: 42px`, `--pfm-primary` fill, white, 14px / 700, radius 8px,
`margin-top: 6px`. Hover `--pfm-primary-strong`.

Error (server-rendered on failed POST): `padding: 9px 11px`, radius 7px,
`background: var(--pfm-status-danger-soft)`, `color: var(--pfm-status-danger)`, 11.5px, leading `!`.

Footnote, 11px muted, `line-height: 1.6`: *Whitelisted accounts only — there is no self sign-up.
Login is rate limited to 5 attempts per minute per IP.*

The original is a plain `<form method="post" action="/login">` with server-side rate limiting. Keep
the real submit a form POST; the mock's client-side check is only so the prototype navigates.

---

### 3. Admin — `/cmsl-cluster/admin`

`max-width: 880px`, centered, `gap: 18px`.

Page header: `Whitelist admin` (20px / 750 / `-0.015em`), then right-aligned `← Back to app` and
`Log out` (`height: 32px`, secondary; Log out hovers danger).

**Users card.** Section card treatment. Header strip `Users` (13px / 700). Column header row:
`grid-template-columns: 1.3fr 1fr 2.3fr`, `padding: 9px 16px`, 11px / 700 uppercase `0.04em` muted —
Username / Idle timeout / Actions. Data rows: same grid, `padding: 10px 16px`, bottom hairline.

- Username 13px / 600. `admin` badge: 10px / 700, `--pfm-primary` on `--pfm-primary-soft`, radius
  999px, `padding: 2px 8px`. `(you)` in 11px muted.
- Timeout: 12.5px muted, tabular numerals — `120 min` when custom, `60 min (default)` otherwise.
- Actions: wrapping row of `height: 27px` buttons, `padding: 0 10px`, radius 6px, 11.5px / 600 —
  Make/Revoke admin, Reset password, Reset 2FA, Set timeout, and **Remove** in the danger treatment.

Footnote, 11.5px muted: *Idle timeout = how long a signed-in session stays valid with no activity
before it's forced to log in again.*

**Add user card.** Same card treatment, form column `max-width: 420px`, `gap: 12px`. Three inputs
(`height: 36px`) — Username, Password (`minlength=8`), Confirm password — then a checkbox row
*Grant admin (can manage other users)* (15px box, `accent-color: var(--pfm-primary)`), then a
primary `Create user` button (`height: 36px`, `padding: 0 18px`), left-aligned.

**TOTP panel.** Hidden until a user is created or 2FA is reset. `border-top: 1px dashed
var(--pfm-border-strong)`, `background: var(--pfm-surface-subtle)`, `padding: 16px`. Copy: *User
created. Have them scan this QR with an authenticator app (Google Authenticator, Authy, 1Password,
etc):* Then a 150px framed QR (`border: 1px solid var(--pfm-border)`, radius 8px, white) beside a
column holding `Manual entry secret`, the secret in a mono `<code>` chip (`padding: 8px 11px`,
`border: 1px solid var(--pfm-border)`, radius 6px, white, `letter-spacing: 0.08em`), and a secondary
`Done` button.

The QR in the mock is a hand-drawn decorative SVG. In production render
`data.qr_data_uri` from `POST /api/admin/users` into an `<img>`.

---

## Tab contents

Every field below exists in the mock and is ported one-for-one from
`static/js/tabs_basic.js`, `tabs_advanced.js`, `thermo.js`, `batch.js`, `remote.js`. Labels are
verbatim. Defaults come from `defaultState()` in `static/js/state.js` — read that file for the full
initial state; the mock uses the same values with a few fields pre-filled to make the screens read.

### Thermo Data
Database Status (selected TDB + Load TDB File… / Clear / Clean TDB File, plus Browse Remote TDB… when
connected) · Database / Calculation Log · Equilibrium Calculation — System Definition (Apply to
Elements Tab →, elements list, per-solute wt%, pressure) · Temperature Settings (min/max + → Copy to
Process Tab, point T) · Calculation Actions (Calculate Point Equilibrium, Plot Phase Fractions vs T,
List Stable Phases, Apply to Phases Tab →, Cancel + busy spinner) · Phase Selection for Plotting
(stable auto-checked, others unchecked; Select All / Deselect All) · Phase Fraction Graph.

All computation is server-side (Flask + pycalphad). Calls run through a shared `AbortController` so
Cancel aborts the client wait and `POST /api/thermo/cancel` stops the server loop; the busy label
lives in state so it survives tab switches.

### Elements
`nABT` (read-only, derived) · elements CSV (hint `e.g. AL, SI, MG`) · Initial Composition — first
element is the solvent, shown as `Solvent: AL (balance)`, then one row per remaining element,
`<EL> (wt %)` with a trailing `(WF<i>)` hint · Matrix Molar Volume — `VM_Al (m^3/mol)`, disabled
until the `Advanced (uncheck to unlock)` checkbox is cleared.

### Phases
`nPHAT` (read-only, derived) · phases textarea · Matrix phase · one row per phase with
`PH<i>: <name>`, Grains (`NG<i>`, default 1), Cycles (`CYCLE<i>`, default 1).

### Process
Temperature Conditions — TUNDER, COOLRATE, TEMGRADX/Y/Z, a checkbox gating the temperature-profile
block (file basename, format, unit, plus `3_R Radius` for `TIME_TEMP_3_R` or `TEMGRAD` for
`TIME_TEMP`) · Simulation Start Temperature (TSTART + advanced lock) · Thermodynamics (ITMIN, ITMAX,
NSPA, LSTAR) · Latent Heat Effects (switch, mode, factor; hint `Mode: _ZERO / _ALLSOLID / phase
name`).

Unchecking the profile toggle must remember the last-typed filename so re-checking restores it.

### Domain
Grid Dimensions (IMORI, JMORI, KMORI, DXL) · MPI Partitioning (NPX/NPY/NPZ + live
`Total MPI processes: N`, which also writes `batchNp`) · Boundary Conditions (BCTYPE, 8 options).

### Phase-Field
Interface Parameters (WIDTHINT, CNOISE1, TIFACTOR, AAA2 + advanced lock) · Interface Energy
(SIGMASL, SIGMASS, then `SIGMASL_PH<i>` per phase, blank = default) · Orientations (BUNGE / XYZ) ·
Anti-trapping Current Control per phase (blank / ON / OFF).

### Nucleation
Nucleus Parameters (IRAD, default ban radius) · four optional per-phase override blocks, each behind
an `Enable per-phase override` checkbox that auto-checks if a loaded file already set any entry —
Ban Radius (skips PH1), NPERIOD (skips PH1), CRITDF (skips PH1), Nucleation Steps from File (all
phases) · Nucleation Control defaults (NPERIOD, CRITDF) · Nucleation Positions (IWALL/JWALL/KWALL) ·
Termination Control · Heterogeneous Nucleation (switch; plane, spacing, position shift, radius,
critdf factor — written only when the switch is ON).

### Diffusion
IDIAG · Diffusivity from File · Diffusion Slowdown (switch, trigger phase, trigger mode, trigger
p-fraction, factor).

### Anisotropy
Crystal Symmetry per Phase — `NFOLD_PH<i>` per phase, one of
`0 (isotropic)`, `2 (2-fold)`, `4 (cubic)`, `6 (hexagonal)`, `100 (plate)`, `111 (octahedral)`,
`999 (Custom)`. The set of codes in use drives the next two sections:

| Code | Strength fields | Mobility field |
| --- | --- | --- |
| 2 | EPS2 | BMMMU2 |
| 4 | EPS4 | BMMMU4 |
| 6 | EPS6, PPG, QQG | BMMMU6 |
| 100 | EPS100, CUSP100 | BMMMU100 |
| 111 | EPS111, CUSP111 | BMMMU111 |
| 999 | ANISOTROPY_FNAME | MOB_ANISO_FNAME, ANISO_999_MOB_ORDER |

GBMOB always shows. With no non-isotropic code selected the strength section shows only
*Select a non-isotropic NFOLD above to reveal strength parameters.* Basic Materials Properties holds
VM_Zn and the note *VM_Al is set on the Elements tab.*

### Output
Output Intervals (M_BASIC, M_GRAPHIC, M_MEMORY, M_PERF) · Output Formats — VTK and RAW checkboxes,
each revealing its own block (VTK: data list, length unit, time unit, float format, debug flag;
RAW: data list); PPM EBSD Images is **disabled unless Rotation Notation = BUNGE**, and when disabled
it force-unchecks itself and shows the warning *PPM output requires Rotation Notation = BUNGE
(Phase-Field tab).* When enabled it reveals EBSD view direction, PPM image data, GB misorientation
threshold · Performance Monitoring (perf monitor, display mode).

### Batch
Heading *Batch Case Generation* + *Generate multiple simulation cases with parameter variations.* ·
Base Configuration (echoes elements and phase count) · Parameter Variations (list, Add / Remove
Selected / Clear All, Full Space vs Axis-wise with per-variation reference selectors in axis mode,
the two explanatory hints) · Output Settings (base dir, batch name, Local/HPC, read-only MPI process
count synced from Domain, and in HPC mode a `machine:cores` textarea with Save Preset / Load Preset /
View Resource Allocation / Check Cluster Load; executable folder with a live `main.exe` /
`tdb-reader.exe` presence check) · External Data Files (list with LOCAL/REMOTE badges; Add Files… /
Remove Selected / Browse Remote…) · Preview (case count, blue under 100, orange above) · Preview
Cases / Generate Batch / Load Existing Batch… · Run (MPI availability banner, Run All, Cleanup All,
and a per-case row with state, Run, Cancel, Cleanup, View Log, Refresh, Browse).

Two behaviors worth keeping: **Cleanup is arm-then-confirm**, not a `confirm()` — first click starts
a 3s countdown with the button disabled, then it becomes `Confirm Cleanup?` for 8s before reverting.
And running cases are polled every 4s while any case is running.

### Remote
Heading *Remote Connection* + the explanation about jump hosts and default SSH agent keys · Jump Host
(gateway) — badge `optional`, gated by a checkbox, then host/port/user, password, and an opt-in key
file · Target Host (HPC, behind the gateway) — same shape, always shown · Remote Environment
(collapsible; auto-expands after a successful connect) — Python interpreter + Auto-detect, project
root + Browse Remote… + validation and favorites, working directory · Status (Connect / Disconnect) ·
Connection Log.

The remote file browser is a modal used from several tabs: breadcrumb path, `.. (up)`, `Project
Root`, entry list with 📁/📄, and either `Select this folder`, `Add Selected` (multi-select), or
click-to-pick. Style it as a shadcn `Dialog` on the section-card treatment.

---

## Interactions & Behavior

- **Live preview.** Every input change regenerates the whole file text and re-renders the right
  panel. The generator is a pure function of state — port `generateInputFileContent()` from
  `static/js/generator.js` verbatim; it emits the exact byte format the Fortran reader expects, and
  the conditional emissions (`AAA2` only when unlocked, the latent-heat block only when ON, per-phase
  overrides only when non-blank, `VM_*` only when set, the NFOLD-dependent EPS/BMMMU lines) are
  load-bearing. The mock reproduces it as-is.
- **Derived fields.** `nABT` from the elements list; `nPHAT` from the phases list; total MPI
  processes from NPX·NPY·NPZ, which also sets the batch MPI count.
- **Cross-tab writes.** Thermo Data can push elements + composition to Elements, the temperature
  range to Process, and the stable phase list to Phases, switching tabs as it does.
- **Advanced locks.** VM_Al, TSTART and AAA2 each pair a disabled input with a checked
  `Advanced (uncheck to unlock)` box; unchecking enables the input *and* starts emitting the key.
- **Loading a file or template** resets the dynamic dicts and several scalars first — see
  `resetDynamicDicts()`. Without it, a file that omits `LATENT_HEAT_SWITCH` inherits the previous
  file's value.
- **Keyboard.** Ctrl/Cmd+S saves, Ctrl/Cmd+O opens.
- **Idle logout.** `static/js/idle_logout.js` runs on every authenticated page; the timeout is
  per-user and set from the admin screen.
- **Transitions.** `var(--pfm-transition)` = `180ms cubic-bezier(0.2, 0.8, 0.2, 1)` on color and
  background only. Respect `prefers-reduced-motion` — `globals.css` already clamps durations.
- **Focus.** `:focus-visible { outline: 2px solid var(--pfm-primary); outline-offset: 1px }` on
  every control. Never leave the browser default.
- **Touch.** Under `@media (pointer: coarse)` the workbench raises controls to
  `var(--pfm-touch-target)` (44px). Follow the same pattern here.
- **Responsive.** The mock is designed at ≥1400px and sets a hard `min-width: 1400px`, which is a
  prototype convenience, not a spec. Below ~1100px the two-pane split should stack — preview
  collapsing to a toggleable sheet is the obvious move, and `visualizationSplitLayout.ts` in the repo
  already solves the same problem for the VTK viewer. Confirm the intended breakpoint behavior with
  the designer before building it.

## State Management

The Flask app keeps a single flat client state object (`static/js/state.js`) plus a per-user
server-side session (`SESSIONS` in `app.py`) holding the loaded TDB and the live SSH connection.

For the React port:

- **Form state** — one object mirroring `defaultState()`. It is large (~120 keys) and almost every
  key is a string, because the values are written verbatim into the file. Keep them as strings;
  parsing to numbers and back is how formatting drifts. A `useReducer` or a small Zustand store beats
  120 `useState` calls. The repo already has `usePfmParameterDraftStore.ts` as a precedent.
- **Dict-shaped state** — `composition`, `grains`, `cycles`, `banRadiusPhase`, `nperiodPhase`,
  `critdfPhase`, `nuclStepsFnamePhase`, `sigmaslPhase`, `antitrappingPhase`, `nfoldPhase`. Keyed by
  `PH<i>` except `nfoldPhase`, which is keyed by phase *name*.
- **UI-only state** — active tab, open menu, the four per-phase-override toggles, the temperature
  profile toggle, the Remote Environment collapse, the thermo busy label, arm-countdown state per
  Cleanup button.
- **Server state** — TDB status, thermo results, batch case list and run status, remote connection
  and browse results. These are polled or request/response; use TanStack Query, which the app already
  has (`app/providers.tsx`, `useNodeMonitoringQueries.ts`).
- **Single-worker constraint.** Per `webgui_deploy/README.md`, the backend must run
  `--workers 1 --worker-class gthread --threads 8`: per-user TDB and SSH state live in one process's
  memory. If this is folded into the main API server, that constraint travels with it. This is the
  single most important thing to settle before implementation.

## Design Tokens

All already defined in `app/globals.css` — do not introduce new ones.

| Token | Value |
| --- | --- |
| `--pfm-canvas` | `hsl(210 38% 95%)` |
| `--pfm-surface` | `hsl(0 0% 100%)` |
| `--pfm-surface-subtle` | `hsl(216 45% 98%)` |
| `--pfm-surface-inset` | `hsl(210 42% 95%)` |
| `--pfm-border` | `hsl(211 30% 89%)` |
| `--pfm-border-strong` | `hsl(212 26% 80%)` |
| `--pfm-text` | `hsl(216 49% 15%)` |
| `--pfm-text-muted` | `hsl(212 14% 43%)` |
| `--pfm-primary` | `hsl(209 91% 32%)` |
| `--pfm-primary-strong` | `hsl(209 92% 24%)` |
| `--pfm-primary-soft` | `hsl(210 71% 95%)` |
| `--pfm-status-success` / `-soft` | `hsl(160 67% 26%)` / `hsl(154 44% 94%)` |
| `--pfm-status-warning` / `-soft` | `hsl(36 87% 32%)` / `hsl(43 100% 93%)` |
| `--pfm-status-danger` / `-soft` | `hsl(355 51% 47%)` / `hsl(356 100% 97%)` |
| `--pfm-status-info` / `-soft` | `hsl(209 84% 40%)` / `hsl(209 76% 95%)` |
| `--pfm-radius-shell` / `-panel` / `-control` | 16px / 12px / 8px |
| `--pfm-shadow-shell` | `0 18px 48px -32px rgb(21 42 68 / 32%)` |
| `--pfm-shadow-overlay` | `0 20px 56px -24px rgb(15 31 51 / 42%)` |
| `--pfm-control-height` / `--pfm-touch-target` | 36px / 44px |
| `--pfm-transition` | `180ms cubic-bezier(0.2, 0.8, 0.2, 1)` |

The site header uses the shadcn layer instead: `--primary` `hsl(214 100% 27%)`, `--border`
`hsl(220 13% 90%)`, `--foreground` `hsl(220 10% 20%)`. That is intentional — the header belongs to
the site, the shell belongs to the workbench.

**Type.** `--pfm-font-sans` = `Pretendard, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI",
sans-serif`. Note that `globals.css` sets `body { @apply font-presentation }` (Freesentation),
whose `unicode-range` is Latin-only, so Korean falls through to Pretendard. The mock uses Pretendard
throughout; if you mount inside the normal body you will inherit Freesentation for Latin — check
whether that is wanted here. Mono is `JetBrains Mono, Fira Code, Consolas, Monaco, monospace`,
matching `.font-mono` in `globals.css`.

Sizes in use: 20 / 16 / 14.5 / 14 / 13.5 / 13 / 12.5 / 12 / 11.5 / 11 / 10 px. Weights: 500 / 600 /
650 / 700 / 750 / 800.

**Spacing.** 4 / 5 / 6 / 8 / 9 / 10 / 11 / 12 / 13 / 14 / 16 / 18 / 22 / 24 / 26 / 32 px.

## Localization

The site's `useLanguage()` / `t()` provider is the mechanism; the header's globe button toggles it.
In the mock, translated: nav labels, section titles, screen chrome, buttons, status messages,
explanatory hints. **Not** translated: Fortran parameter labels and keys (`IMORI`, `TUNDER`,
`SIGMASL`, `NFOLD_PH1`, …) and enum values (`PERIODIC`, `BUNGE`, `TIME_TEMP_TEMPGRAD`). Those are
identifiers in the generated file — translating them would break the mapping between what the form
says and what the file contains. Confirm this with the lab before shipping, but it is the right
default.

Korean strings for section titles are in the mock's logic class — search for `tr(` and take the
second argument. Move them into `LanguageProvider.tsx` under a `cluster.*` key namespace.

## Assets

- `cmsl_logo.svg` — included in `assets/`, copied from `public/cmsl_logo.svg` on
  `PFM-simulation/pfm-FE@박사님-GUI-붙이기`. Already in the repo; reference it as
  `/cmsl_logo.svg` via `next/image`, matching `Header.tsx` (`h-10 w-auto sm:h-12`, no container,
  no background fill).
- Tab icons — the mock uses emoji placeholders. Replace with `lucide-react` at `strokeWidth={1.5}`,
  or port the two bespoke SVGs (Nucleation, Diffusion) from `static/js/main.js`.
- No other images. The QR code is generated server-side.

## Files

In this bundle:

- `CMSL Cluster.dc.html` — the design reference. Open in a browser; it is self-contained apart from
  two CDN font links. The top dark bar switches screens.
- `assets/cmsl_logo.svg` — the real logo.

In the repo, read these for the source of truth:

- `webgui_deploy/templates/index.html`, `login.html`, `admin.html` — original markup and IDs
- `webgui_deploy/static/js/state.js` — the full default state
- `webgui_deploy/static/js/generator.js` — the file writer; port verbatim
- `webgui_deploy/static/js/parser.js` — the reader, for File → Open
- `webgui_deploy/static/js/tabs_basic.js`, `tabs_advanced.js`, `thermo.js`, `batch.js`, `remote.js`,
  `validate.js` — every field, every conditional
- `webgui_deploy/app.py` — the API surface the UI calls
- `webgui_deploy/README.md` — deployment, the single-worker constraint, whitelist and 2FA
- `app/globals.css` — the `--pfm-*` tokens
- `components/simulation/workbench/WorkbenchTabs.module.css`, `WorkbenchView.module.css` — the tab
  and panel patterns this design follows
- `components/layout/Navigation.tsx`, `MobileNavigation.tsx`,
  `components/providers/LanguageProvider.tsx` — the nav change
