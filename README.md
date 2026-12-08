# Env Latch

A Firefox extension that shows which environment a page belongs to and lets you jump to another env or service.

It reads the hostname (for example `argocd.dev.myproject.example.com`), shows a small coloured latch at the top centre of the page, and draws a frame around the page on dangerous stages such as prod. Click the latch to switch env or service.

Design decisions and the work plan are in [`docs/adr/0001-env-latch.md`](docs/adr/0001-env-latch.md).

## Install (temporary add-on)

The extension is not signed or listed; load it locally.

```sh
nvm use            # Node 24 (WXT 0.21 needs Node >= 22)
npm install
npm run build      # -> out/firefox-mv3
```

In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `out/firefox-mv3/manifest.json`. Temporary add-ons are removed when Firefox quits. Load the folder again after a restart; your config stays as long as the add-on id doesn't change.

Then click the toolbar button to open the options. Click **Edit**, add a URL rule for your domain (e.g. `{service}.{stage}.{project}.example.com`), add your envs and services, and **Save**. Firefox asks for access to that domain; the latch only appears on domains you granted.

## Using it

- **Latch.** Shows the label (default `{stage}`) in the stage colour. Grey means the stage is not in your config.
- **Switcher.** Click the latch. Type to filter, use ↑ ↓ to select, Enter to go. Ctrl/Cmd+Enter, Ctrl/Cmd-click or middle-click opens a new tab. An env switch keeps the path, query and hash; a service switch goes to `/`.
- **Unknown env.** The switcher offers "Add … to config".
- **Move it.** Drag the latch sideways along the top edge. The position is saved per service.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+E` | Open the switcher |
| `Alt+Shift+L` | Show or hide the latch in this tab (until reload) |

Change them in `about:addons` → ⚙ → **Manage Extension Shortcuts**.

## Config

Everything is edited on the options page. The stored format, which is also the export format, is:

```json
{
  "version": 1,
  "rules": [{ "id": "default", "hostTemplate": "{service}.{stage}.{project}.example.com" }],
  "stages": [
    { "name": "dev", "color": "#16a34a", "frame": false },
    { "name": "test", "color": "#f59e0b", "frame": false },
    { "name": "prod", "color": "#dc2626", "frame": true }
  ],
  "envs": [{ "stage": "dev", "project": "myproject" }],
  "services": ["argocd", "grafana"],
  "labelTemplate": "{stage}",
  "collapsedStyle": "label"
}
```

| Field | Meaning |
|---|---|
| `rules` | Host templates, tried in order; the first match wins. `{stage}`, `{project}` and `{service}` each match one part of the host name. Optional `defaults` fills parts the template lacks, e.g. `{ "hostTemplate": "grafana.example.com", "defaults": { "stage": "prod", "service": "grafana" } }`. |
| `stages` | Colour (`#rrggbb`) and whether to draw the page frame. Envs inherit them. |
| `envs` | Stage + project pairs listed under ENVS in the switcher, in this order. |
| `services` | One list for all envs, listed under SERVICES. |
| `labelTemplate` | Latch text. Placeholders as above; anything else is shown as typed. |
| `collapsedStyle` | `"label"` (small pill) or `"strip"` (colour-only strip, label on hover). |

### Site access

No domain is built in. Each rule needs access to its domain: **Save** asks for it, and the **Site access** section shows what is granted, with **Grant access** for inactive rules and **Remove access** for domains no rule uses any more. Access is requested for the domain after the last placeholder, so `{service}.{stage}.example.com` asks for `*.example.com`.

### Sharing a config

**Export…** downloads `env-latch-config.json`. Someone else uses **Import…**, checks the result and clicks **Save**. Invalid files are rejected with the reason. Latch positions, site access and the sync setting are per browser and are not exported.

### Sync

Turn on **Sync** in the options to keep the config in Firefox Sync, so it's the same on every device signed in to your Firefox account. If Sync already holds a different config, you're asked which one to keep. Turning sync off copies the synced config back to this device.

## Development

```sh
npm run check          # tsc
npm test               # vitest
npm run build          # Firefox build in out/firefox-mv3
npm run build:chrome   # compile check only; Chrome is not shipped in v1
npx wxt build -b firefox --mode development   # dev build in out/firefox-mv3-dev
npm run fixture        # local test pages on :5555
```

The dev build also runs on `*.localhost` with a built-in rule `{service}.{stage}.{project}.localhost`, so the fixture works at `http://argocd.dev.myproject.localhost:5555/apps/foo?x=1`. Load `out/firefox-mv3-dev/manifest.json` as a temporary add-on and click **Reload** in `about:debugging` after each rebuild.

`npm run dev` needs `web-ext` (`npm install -D web-ext`) and a `web-ext.config.ts` (git-ignored) that points to your Firefox binary.

### CI and releases

`.github/workflows/build.yml` runs `check`, `test` and `zip` on every push to `main`, every pull request and on manual dispatch. The run's **Artifacts** section holds `env-latch-<version>-firefox`, which contains the extension zip and the sources zip. Load the extension zip in `about:debugging` like the build folder above.

To release, bump `version` in `package.json`, then tag and push: `git tag v0.2.0 && git push origin v0.2.0`. The tag must match the version. This creates a GitHub release with the zips attached. If the repo secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` are set (an API key from addons.mozilla.org → Developer Hub → Manage API Keys), the release also gets a Mozilla-signed `.xpi` (unlisted channel), which installs permanently in regular Firefox. Each version can be signed only once.

Code layout: pure logic with unit tests in `src/core`, storage in `src/storage.ts`, the in-page UI in `src/ui`, entrypoints in `entrypoints/`.
