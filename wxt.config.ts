import { defineConfig } from 'wxt';

// See docs/adr/0001-env-latch.md for the reasoning behind these settings.
export default defineConfig({
  outDir: 'out',
  manifestVersion: 3,
  manifest: ({ mode }) => ({
    name: 'Env Latch',
    permissions: ['storage', 'scripting'],
    // No domain is granted at install: each rule's domain is requested from the options page.
    // `*.localhost` is for the local test fixture and only exists in dev builds.
    host_permissions: mode === 'development' ? ['*://*.localhost/*'] : [],
    optional_host_permissions: ['*://*/*'],
    action: { default_title: 'Env Latch options' },
    // Users can rebind these in Firefox under Add-ons → ⚙ → Manage Extension Shortcuts.
    commands: {
      'open-switcher': {
        suggested_key: { default: 'Alt+Shift+E' },
        description: 'Open the env switcher',
      },
      'toggle-latch': {
        suggested_key: { default: 'Alt+Shift+L' },
        description: 'Show or hide the latch in this tab',
      },
    },
    browser_specific_settings: {
      gecko: {
        id: 'env-latch@meta-ops.local',
        // The extension sends no data anywhere; Firefox requires this to be declared.
        data_collection_permissions: { required: ['none'] },
      },
    },
  }),
});
