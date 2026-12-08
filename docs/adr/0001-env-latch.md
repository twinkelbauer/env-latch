# ADR 0001 — Env Latch: architecture and implementation plan

- **Status:** Accepted. Code complete for steps 1–10; steps 4–10 wait for a manual check in Firefox.
- **Date:** 2026-12-07

This file is both the decision record and the work list. Read "How to work on this" before picking up a step.

## Context

DevOps work happens in many browser tabs on the same tools (ArgoCD, Grafana, …) across several environments, and nothing on the page says reliably whether a tab is prod. The environment is already in the hostname:

```
$SERVICE.$STAGE.$PROJECT.example.com      e.g. argocd.dev.shop.example.com
```

Env Latch is a Firefox extension that reads the hostname, shows a small coloured latch at the top centre of the page, and lets the user click it to jump to another env or service.

## Product goals

1. **Always know the env.** Every matching page shows a latch at the top centre with a label built from a user-defined template (default `{stage}`), coloured by stage.
2. **Prod is unmistakable.** Stages flagged as dangerous also get a coloured frame around the viewport.
3. **Switch in one or two actions.** Click the latch or press a shortcut, pick an env or a service, land there.
4. **User-configurable.** URL rules, stages, envs, services and the label template are edited in an options page and can be exported and imported as JSON.
5. **Least privilege.** The extension runs only on configured domains.
6. **Chrome-ready.** Only Firefox is tested and shipped in v1, but no Firefox-only API is used.

### Non-goals for v1

- Blocking or confirming actions on prod.
- Auto-learning envs from browsing history.
- A latch inside iframes (top frame only).
- Tab-title prefix or toolbar badge.
- Store listing or signing (the extension is loaded locally).
- A shipped Chrome build.
- ESLint and Prettier: `tsc --noEmit` is the only static check until more people contribute.

## Decisions

| Topic | Decision |
|---|---|
| URL matching | Configurable host templates; no rule ships by default |
| Latch label | User-defined template with `{stage}`, `{project}`, `{service}`; default `{stage}` |
| Resting latch | Small pill that still shows the label; enlarges on hover. `collapsedStyle: 'strip'` reduces it to a colour-only strip |
| Switcher scope | Stage, project and service |
| Env list | Manual: an ordered list of envs (stage + project) plus one global list of services |
| Colour and frame | Defined per stage; envs inherit |
| Unknown env | Latch in neutral grey; menu offers "Add this env to config" |
| Navigation | Same tab. Env switch keeps path, query and hash; service switch goes to `/`. Ctrl/Cmd-click, middle-click and Ctrl/Cmd+Enter open a new tab |
| Menu layout | Filter box, ENVS section, SERVICES section, Options link |
| Latch controls | Hover expand, click-away close, drag along the top edge (position per service) |
| Shortcuts | `Alt+Shift+E` opens the switcher; `Alt+Shift+L` hides or shows the latch in the tab until reload |
| Options page | Read-only until Edit. Edits go to a draft; Save is enabled only when the draft is valid. Import and Reset load into the draft |
| Permissions | No host permission at install. Each rule's domain is requested on Save; a denied rule stays saved and is shown as inactive |
| Content script | Registered at runtime for each granted rule domain. Dev builds also declare it statically for `*.localhost` |
| Storage | `storage.local` by default; a toggle moves the config to `storage.sync` and asks which config to keep if both exist |
| Stack | TypeScript, WXT 0.21, Manifest V3, Vitest. No UI framework: plain TypeScript and DOM |
| Distribution | Local: temporary add-on from `out/firefox-mv3` (or `npm run dev` once `web-ext` is installed) |

## Architecture

```
entrypoints/
  background.ts          toolbar click and "open options" message -> options page;
                         forwards shortcuts to the active tab; reconciles extra-domain scripts
  latch.content.ts       top frame, document_start; mounts latch, frame and menu in a shadow root
  options/
    main.ts              editors, draft, Edit/Save/Cancel, import/export
    access.ts            Site access section (grant / remove host permissions)
    sync.ts              Sync section (toggle, "which config to keep")
src/core/                pure logic: no browser APIs, no wxt imports, unit tested
  config.ts              types, DEFAULT_CONFIG, validate(), migrate()
  rules.ts               host template -> regex; matchHost(hostname, rules)
  urls.ts                buildTargetUrl(currentUrl, rule, target, { keepPath })
  label.ts               renderLabel(template, match)
  color.ts               readableTextColor(background)
  view.ts                latchView(), addEnvToConfig()
  menu.ts                buildMenu(), matchesFilter()
  drag.ts                isDrag(), clampOffset(), offsetKey()
  domains.ts             matchPatternFor(), ruleAccess(), extraPatterns(), planRegistration()
src/storage.ts           config load/save/watch (local or sync), sync toggle, latch offsets
src/registration.ts      registers the latch script on granted extra domains
src/extension.ts         BUILT_IN_DOMAINS, message types
src/ui/                  latch.ts, menu.ts, frame.ts, styles.ts; options/ editors and DOM helpers
```

### Config model

```ts
type Part = 'stage' | 'project' | 'service';

interface Config {
  version: 1;
  rules: { id: string; hostTemplate: string; defaults?: Partial<Record<Part, string>> }[];
  stages: { name: string; color: string; frame: boolean }[];
  envs: { stage: string; project: string }[];
  services: string[];
  labelTemplate: string;                 // default "{stage}"
  collapsedStyle: 'label' | 'strip';     // default "label"
}
```

- Shipped defaults: no rules; stages `dev` (green), `test` (amber), `prod` (red, `frame: true`); empty `envs` and `services`.
- `defaults` on a rule supplies parts the host template lacks (e.g. a fixed host that is always prod).
- `validate()` throws a `ConfigError` whose message starts with the failing path (`stages[2].name: …`); the options page marks fields by that path. It also rejects unknown placeholders, scheme/port/path in host templates and duplicate ids, stages, envs and services, and it lower-cases host templates and colours.
- Device state lives in `storage.local` outside `Config`, so it is never exported or synced: latch offsets (`local:latchOffsets`) and the sync flag (`local:useSync`). Host permissions are per browser too.

### Mechanics

- **Matching.** Each `{placeholder}` matches exactly one DNS label (`[^.]+`); the rest of the template is literal. Rules are tried in order and the first match wins. The port is ignored for matching and kept when building URLs.
- **Target URLs.** Built from the rule that matched the current page, with the chosen parts substituted. Menu items are real `<a href>` elements, so Ctrl/Cmd/middle-click work without extra code. Envs whose stage or project is not a placeholder in the matched template are listed only when they equal the current value.
- **Isolation.** UI is mounted with WXT's `createShadowRootUi` on `<html>` (`position: 'inline'`) and positions itself with `position: fixed`. The frame uses `pointer-events: none`. Both are hidden in `@media print` and while an element is fullscreen.
- **Live updates.** Content scripts, the background and the options page watch storage and re-render without a reload. `watchConfig` watches both storage areas and the sync flag, so it follows a toggle.
- **Drag.** A press that moves less than 4 px is a click. The stored offset is what the user dragged to; it is clamped to the viewport only for display, so it returns when the window grows. Pages whose rule has no `{service}` store the offset under `rule:<id>`.
- **Extra domains.** A template's match pattern wildcards everything up to its last placeholder (`{service}.{stage}.example.com` → `*://*.example.com/*`); a template with no fixed domain gets no pattern and stays inactive. The background registers `content-scripts/latch.js` with id `env-latch-extra:<host>` for each granted pattern, and drops the rest, on install, startup, config change and permission change. Runs are queued so they cannot race. `permissions.request` runs synchronously in the Save or Grant click handler.
- **Sync.** Turning sync on copies the local config to `storage.sync`, or keeps the synced one if the user chooses it (falling back to local if it is invalid). Turning it off copies the synced config back. Data is written before the flag flips, and the local copy stays as a backup. The toggle is disabled in Edit mode.

## How to work on this

- Use Node 24: `nvm use` in the repo root (WXT 0.21 needs Node ≥ 22; the machine default is 18).
- Before ticking a step, all three must pass: `npm run check`, `npm test`, `npm run build`.
- Tick the task boxes and the step's "Done" box here, update the status line at the top, and commit once per step.
- A step's "Done" box is ticked only after its "Done when" check has passed in Firefox.
- If you deviate from a decision above, update the decision and add a dated line to the change log saying what and why.
- `web-ext.config.ts` is git-ignored because it holds a machine-specific Firefox path.

## Steps

Steps 1–6 are the minimum that delivers goals 1–4 on one domain. Steps 7–9 were requested but are optional for a usable extension. Step 10 is the release gate.

### Step 1 — Scaffold

- [x] `git init`, `.gitignore`, `.nvmrc` (24)
- [x] `package.json` with scripts `dev`, `build`, `build:chrome`, `zip`, `check`, `test`, `fixture`
- [x] `wxt.config.ts`: MV3, permissions `storage` + `scripting`, no install-time host permission (dev: `*://*.localhost/*`), optional host permissions, toolbar action, gecko id, data-collection declaration (`none`), build output in `out/`
- [x] Entrypoints: `background.ts`, `latch.content.ts`, `options/`
- [x] `vitest.config.ts` with the WXT plugin
- [x] `*.localhost` content-script match and host permission in dev builds only

**Done when** `npm run check`, `npm test`, `npm run build` and `npm run build:chrome` succeed.
- [x] Done — 2026-12-07

### Step 2 — Core logic

Tests first. Nothing in `src/core` may import from `wxt` or use `browser`.

- [x] `config.ts`, `rules.ts`, `urls.ts`, `label.ts` as in the architecture above
- [x] Tests cover: an example host; non-matching hosts and wrong label counts; rule order; rule `defaults`; ports; env vs service switch paths; label templates with unknown placeholders; regex metacharacters in templates; invalid configs

**Done when** all tests pass.
- [x] Done — 2026-12-07

### Step 3 — Storage

- [x] `loadConfig()` (defaults when empty or invalid, runs `migrate`), `saveConfig(config)` (runs `validate`), `watchConfig(callback)`
- [x] `getLatchOffset(key)`, `setLatchOffset(key, x)`
- [x] Tests with `fakeBrowser`: round trip, defaults on empty, watcher fires on save, invalid stored data falls back without throwing

**Done when** tests pass.
- [x] Done — 2026-12-07

### Step 4 — Latch and frame

- [x] Local fixture (`npm run fixture`, port 5555, any path) opened through `*.localhost` hosts; dev-only rule `{service}.{stage}.{project}.localhost` added at runtime
- [x] Content script loads the config, matches `location.hostname`, does nothing when there is no match
- [x] Pill at top centre: label from `renderLabel`, stage colour, readable text colour; neutral grey for unknown stages
- [x] Viewport frame when the stage has `frame: true`
- [x] Hover enlarges the pill; `collapsedStyle: 'strip'` honoured
- [x] Hidden in print and in fullscreen; re-renders on config change

**Done when**, on the fixture, `argocd.dev.shop.localhost`, `…test…` and `…prod…` show the right label and colour, only prod has a frame, and `example.localhost` shows nothing.
- [ ] Done — needs the Firefox check

### Step 5 — Switcher menu

- [x] Click on the latch opens the menu with the filter focused
- [x] ENVS: every configured env, linking to the current service there, path kept. SERVICES: every service in the current env, path `/`
- [x] Current env and service ticked; env rows have a stage-colour dot
- [x] Typing filters both sections; arrows move the selection; Enter follows the selected or first match
- [x] Esc and click-away close the menu
- [x] Sections are omitted when the matched template lacks the relevant placeholder
- [x] Unknown env: "Add this env to config" (adds the stage in neutral colour if missing)
- [x] Options link opens the options page via the background

**Done when** every row of the Navigation decision is reproducible on the fixture by mouse and by keyboard only.
- [ ] Done — needs the Firefox check

### Step 6 — Options page

- [x] Editors: stages, envs (reorderable), services, rules with fixed parts, label template with live preview, collapsed style
- [x] Inline validation using `validate`; nothing invalid is saved
- [x] Export to a JSON file; import with validation and a readable error
- [x] Open tabs update without a reload

**Done when** a config exported, wiped (Reset to defaults + Save) and re-imported gives identical behaviour on the fixture.
- [ ] Done — needs the Firefox check

### Step 7 — Drag and shortcuts (optional)

- [x] Drag the latch along the top edge; a 4 px threshold separates drag from click
- [x] Persist the offset per service; clamp to the viewport on resize
- [x] `commands` in the manifest: `open-switcher`, `toggle-latch`
- [x] Background forwards commands to the active tab

**Done when** the offset survives a reload and differs between two services, and both commands work and appear in Firefox's "Manage Extension Shortcuts".
- [ ] Done — needs the Firefox check

### Step 8 — Extra domains (optional)

- [x] Saving a rule for a domain outside the built-in ones calls `permissions.request` from the click handler
- [x] A denied request leaves the rule saved but inactive, with "Grant access" in the Site access section
- [x] Background reconciles registered content scripts on install, startup, config change and permission change
- [x] Removing a rule unregisters its script; Site access offers to remove the unused permission

**Done when** a rule for a second test domain (e.g. `*.localtest.me`, which resolves to 127.0.0.1) shows the latch after access is granted, and removing the rule removes it.
- [ ] Done — needs the Firefox check

### Step 9 — Sync toggle (optional)

- [x] Toggle in options; flag in `storage.local`
- [x] On: copy the local config to `storage.sync`; if sync holds a different config, ask which one to keep
- [x] Off: copy the synced config back to local
- [x] `loadConfig`, `saveConfig` and `watchConfig` honour the flag; tests extended

**Done when** toggling on and off never loses the config, verified by test (passing) and by hand.
- [ ] Done — needs the check by hand

### Step 10 — Hardening and docs

- [ ] Real ArgoCD and Grafana pages: strict CSP, SPA navigation, Grafana kiosk mode, overlap with page headers
- [x] `npm run build:chrome` compiles
- [x] `README.md`: install as a temporary add-on, config format, shortcuts, sharing a config, sync
- [ ] The full verification checklist below passes

**Done when** the checklist passes in full.
- [ ] Done

## Verification checklist

Load the dev build (`npx wxt build -b firefox --mode development`, then `out/firefox-mv3-dev/manifest.json` as a temporary add-on), run `npm run fixture` and open `http://argocd.dev.shop.localhost:5555/apps/foo?x=1`.

1. [ ] dev, test and prod hosts show the correct label and colour; only prod has the frame.
2. [ ] An unknown env shows grey and can be added from the menu.
3. [ ] Env switch keeps `/apps/foo?x=1`; service switch lands on `/`.
4. [ ] Cmd-click and middle-click open a new tab.
5. [ ] Filter plus Enter navigates without the mouse.
6. [ ] Changing a stage colour in options updates open tabs immediately.
7. [ ] Export, wipe, import restores everything.
8. [ ] A non-configured site has no injected script (check in devtools).
9. [ ] Drag position persists per service; both shortcuts work.
10. [ ] A rule for an extra domain works after granting access and stops after removal.
11. [ ] Sync on and off keeps the config intact.
12. [ ] Items 1, 3 and 5 repeated on real ArgoCD and Grafana pages.

## Open points

- `web-ext` is not a dev dependency yet, so `npm run dev` cannot launch Firefox (at `/Applications/Firefox.app`, set in `web-ext.config.ts`). Until it is installed, load the build through `about:debugging`.
- Firefox may reject `registerContentScripts` with the default `persistAcrossSessions`. If it does, set it to `false` in `src/registration.ts`; reconciliation on startup covers it.
- Firefox MV3 lets users revoke the manifest's own host permissions. The Site access section does not show that case.
- The gecko id `env-latch@meta-ops.local` is a placeholder; it must not change once people use sync.

## Change log

- 2026-12-07 — ADR created; steps 1–3 completed.
- 2026-12-07 — Steps 4–6 implemented. `*://*.localhost/*` added to dev `host_permissions` up front rather than after testing. Additions beyond the plan: stricter `validate`, `readableTextColor`, pure `view.ts` and `menu.ts`, Ctrl/Cmd+Enter in the menu, renaming a stage renames it in envs, unsaved edits survive an outside config change.
- 2026-12-07 — Build output moved from `.output/` to `out/`. Options page made read-only until Edit; envs made reorderable, and the switcher follows that order.
- 2026-12-07 — Steps 7–9 implemented; README written. Choices the plan left open: the `toggle-latch` key (`Alt+Shift+L`), offsets keyed by `rule:<id>` when there is no service, the sync conflict prompt shown inline. Deviation: "Grant access" and "Remove access" live in a Site access section outside the form, because the locked form's disabled `<fieldset>` would disable them; the rules editor shows an "Inactive" note per rule instead.
- 2026-12-07 — ADR cleaned up: decisions and architecture brought in line with the code, design details moved from the change log into Mechanics, stale open points removed.
- 2026-12-08 — No built-in domain, so the repo can be public. `DEFAULT_CONFIG` ships without rules, release builds have no install-time host permission, and the content script is registered at runtime only (`registration: 'runtime'`); dev builds keep `*.localhost` static. `BUILT_IN_DOMAINS` is empty outside dev. A stored config from an older build keeps its rule, which then shows as inactive until access is granted.
