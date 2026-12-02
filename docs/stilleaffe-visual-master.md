# StilleAffe — Visual Master

## Design thesis

**Field notes, not a light show.** A deep mineral-green/charcoal canvas, matte glass surfaces, warm brass for goals, and soft aqua for live activity. Säljdata stays more legible than the decoration. The CSS layer is deliberately dependency-free and follows the existing route/component architecture.

### Three product signatures

1. **Northmark (the SA seal):** a compact interlocked S/A monogram with one small brass registration point; the StilleAffe wordmark carries the full name.
2. **The measuring rule:** quiet 10% progress ticks; brass denotes targets, aqua denotes current activity, and mint is reserved for reached goals. The target is a reference, not another competing glow.
3. **Field glass:** one low-contrast mineral surface with a restrained specular edge. Navigation gets a slim active rail; the dashboard gets one asymmetric instrument edge. Avoid nested panels and hover motion that obscure rows of data.

The dashboard hierarchy is deliberately **today → month → team**. Its briefing is a compact three-point ledger; the goal panel, trend chart, and personal/lead seller panel form one aligned month zone. Manager/seller copy is role-aware, including the trend-chart title.

## Shared visual rules

- Color roles: mineral ink (`--bg`), matte glass (`--panel`), warm brass (`--gold`) for targets, muted aqua (`--aqua`) for active/live states, green (`--mint`) only for positive outcomes, and accessible red for issues.
- Type: Plus Jakarta Sans for interface copy and existing JetBrains Mono/tabular numerals for numeric data; short uppercase kickers are secondary metadata, not body text.
- Spacing: shared page gutters and gaps; minimum 34px pointer targets, calm 150ms hover/focus transitions, visible focus rings, and a reduced-motion override.
- Surfaces: opaque enough for contrast, backdrop blur only on the shell/dialog surfaces, no perpetual shader, particles, or page-wide animation.
- Responsive behavior: dashboard KPI hierarchy collapses before text gets cramped, analysis tabs scroll rather than wrap into awkward fragments, history tables remain horizontally scrollable, the mobile shell keeps a reachable dock, and topbar status collapses to a discreet indicator.
- No sales logic or authorization rules are changed by the visual layer.

## Inspiration and implementation review

Reviewed upstream GitHub sources on 2026-11-29; no visual library was installed.

- [React Bits](https://github.com/DavidHDev/react-bits): inspected the `SpotlightCard`, `GlassSurface`, `SpecularButton`, `TiltedCard`, `DarkVeil`, and `Aurora` source families. The current upstream license is **MIT + Commons Clause** (not plain MIT): embedding code in an application is permitted, but redistributing/selling the components themselves is restricted; substantial copied portions must retain notices. `SpotlightCard` and `TiltedCard` use pointer tracking and animation frames; `GlassSurface` and `SpecularButton` contain custom WebGL paths; `DarkVeil`/`Aurora` add a continuously rendered shader/animated backdrop. Those effects are poor fits for a sales workspace and were not copied. Existing `SpotlightSurface`/tilt primitives cover the useful interaction patterns; the new skin keeps them quiet and functional.
- [React Three Fiber](https://github.com/pmndrs/react-three-fiber): MIT. The current v9 line targets React 19 (`react >=19 <19.4`); the app uses React 18.3.1. Fiber 8.18 supports React 18, but would still add a renderer dependency without improving metric comprehension. No new R3F package was added.
- [React Three Examples](https://github.com/pmndrs/react-three-examples): MIT companion gallery, not a component library. Its README describes a WebGPU-first Fiber v10 / React 19.2 app whose examples own their own Canvas. The gallery demonstrates rendering techniques, not low-cost dashboard UI. It is not used as an application dependency. The existing Swedish jersey selector remains lazy-loaded and can fall back without WebGL; the global background stays static CSS.
- [Aceternity UI](https://github.com/aceternity): the official GitHub organization did not expose a public component-source repository or license for the UI gallery during this review (the visible public repos were unrelated boilerplate/plugin projects). Search results included third-party ports/packages; their provenance is not a substitute for a license from the upstream author. No Aceternity code/package was copied or installed.

### Performance and motion

No R3F/WebGL background, particles, or new client bundle was introduced. The only existing 3D surface is the login jersey selector, loaded dynamically with a non-WebGL fallback. CSS effects are static or short, property-limited transitions; `prefers-reduced-motion` disables transitions/animation and the site backdrop. User-selected quiet motion remains supported by the app provider.
