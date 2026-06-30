# Refactoring Helper Boundaries

This document records helper boundaries introduced during the 2026-06-13 W12 follow-up.

## Public Env Helper

`lib/env.ts` exposes `getRequiredPublicEnv(name, value)`.

- Use it only for public client-safe env values, normally `NEXT_PUBLIC_*`.
- Do not use it for server secrets.
- Runtime behavior is intentionally fail-fast when a required public env value is missing.

## CMS Utility Helper

`lib/cmsUtils.ts` exposes narrow helpers for CMS/public-page rendering:

- `getErrorMessage` converts unknown errors to displayable fallback messages.
- `isCmsRecord` checks unknown CMS payloads before field access.
- `getLocalizedField` keeps localized public CMS field lookup in one place.
- `resolveCmsAssetUrl` resolves backend-relative CMS media paths against the configured API origin.
- `resolveCmsHtmlAssetUrls` resolves media/link attributes inside CMS HTML without mutating stored CMS payloads.

These helpers are not domain entities or DTOs. They are view/integration boundary utilities.

## CMS Image Wrapper

`components/cms/CmsImage.tsx` wraps `next/image` with `unoptimized`.

- It is used to remove direct `<img>` lint debt in CMS/public image surfaces.
- It does not tighten or change `next.config` remote image domains.
- Remote domain allowlisting remains deferred until the actual CMS image host list is confirmed.

## Legacy Simulation Parameter Helper

`lib/legacySimulationParams.ts` defines the legacy simulation parameter and request body boundary used by `SimulationPage`.

- It preserves the existing legacy backend wire shape.
- It parses assistant-provided unknown parameter payloads into partial view parameters.
- It does not change the legacy endpoint, WebSocket URL, or response contract.
