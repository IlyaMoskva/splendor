# Splendor — Claude Code project rules

## Commands

- `npm run dev` — Vite dev server with HMR
- `npm run build` — production build
- `npm run test` — Vitest, run once
- `npm run test:watch` — Vitest watch mode
- `npx tsc --noEmit` — type-check the whole project (no emit)

Run `npm run test && npx tsc --noEmit` before considering any change done.

## Architecture invariant

Strict 4-layer separation, top-down dependencies only:

```
ui/  →  store/  →  ai/, core/
                    ai/  →  core/
```

- `core/` is pure: no React, no Zustand, no network, no DOM. `GameState` is plain JSON-safe data (no class instances, no `Map`/`Set`). Mutations only via `apply(state, action, playerId)` returning a new state.
- `ai/` depends only on `core/`. Bots use the same `apply` to simulate moves.
- `store/` wraps `core` for React; it owns UI-only sub-state (chip selection, returning-chips, choosing-noble phases).
- `ui/` consumes `store/` and never imports `core/reducer` directly.

If a rule change belongs in `core/`, it must come with a unit test in `core/__tests__/`. If a UI flow could send an illegal action to the reducer, the fix goes in `store/` (intercept before `apply`), not in `ui/`.

## Conventions

- TypeScript strict mode is on. No `any`. Prefer `unknown` + narrowing.
- Comments in code are in **English**. UI strings are in English too.
- React: functional components, hooks. No class components.
- No browser storage APIs in core or store (`localStorage`, `sessionStorage`) — state lives in memory only.
- Action types are a discriminated union on `kind`. Exhaustive `switch` everywhere; no default branch.
- New actions: add to `Action` union in `types.ts`, handle in `reducer.ts`, generate in `ai/moves.ts`, describe in `store/gameStore.ts` (`describeAction`), test in `core/__tests__/`.

## Game rules reference

Authoritative rules are encoded in `src/core/reducer.ts` and tested in `src/core/__tests__/reducer.test.ts`. When in doubt about a Splendor rule, read the test; if the rule is unclear, ask before changing the reducer.

The reducer never trusts the action. Illegal moves return `{ ok: false, error }`. Never throw from `apply`.

## Things not to do

- Do not mutate state. Always return new objects/arrays from helpers and the reducer.
- Do not handle multi-noble qualification or 10-chip overflow in `ui/` — those are store-level routing concerns (see existing `choosing-noble` and `returning-chips` phases).
- Do not add network or storage code without first asking; this is in the roadmap but not Phase 4 yet.
- Do not regenerate card data in `core/data.ts` from memory — it matches the official base game and is referenced by tests.

## Workflow

- Phases are tracked in `CHANGELOG.md`. New work goes under `## [Unreleased]`.
- When fixing a bug surfaced by play-testing, add a regression test in the appropriate `__tests__/` folder before or alongside the fix.
- After any change to `src/core/` or `src/store/`, run the full test suite.
