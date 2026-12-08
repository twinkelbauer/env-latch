import type { Config, Rule } from '../src/core/config';
import { offsetKey } from '../src/core/drag';
import { matchHost, type Match } from '../src/core/rules';
import { addEnvToConfig, latchView } from '../src/core/view';
import { isMessage, type Message } from '../src/extension';
import { getLatchOffset, loadConfig, saveConfig, setLatchOffset, watchConfig } from '../src/storage';
import { createFrame } from '../src/ui/frame';
import { createLatch } from '../src/ui/latch';
import { createMenu } from '../src/ui/menu';
import { LATCH_CSS } from '../src/ui/styles';

// Release builds declare no static match: the background registers this script at runtime
// for each rule domain the user granted (src/registration.ts). Dev builds also run it
// statically on `*.localhost`, for the local test fixture.
const matches = import.meta.env.DEV ? ['*://*.localhost/*'] : [];

// Dev builds also get a rule for the fixture hosts. It is added at runtime and never saved.
const DEV_RULES: Rule[] = import.meta.env.DEV
  ? [{ id: 'dev-localhost', hostTemplate: '{service}.{stage}.{project}.localhost' }]
  : [];

function matchPage(config: Config): Match | null {
  return matchHost(location.hostname, [...config.rules, ...DEV_RULES]);
}

export default defineContentScript({
  matches,
  registration: import.meta.env.DEV ? 'manifest' : 'runtime',
  runAt: 'document_start',
  allFrames: false,
  async main(ctx) {
    let config = await loadConfig();
    let match = matchPage(config);
    // Set while the UI is mounted; keyboard commands go through it.
    let controls: { openSwitcher(): void; toggleHidden(): void } | undefined;

    const ui = await createShadowRootUi(ctx, {
      name: 'env-latch',
      position: 'inline',
      anchor: () => document.documentElement,
      append: 'last',
      css: LATCH_CSS,
      isolateEvents: true,
      onMount(container, _shadow, host) {
        // Hidden with the toggle-latch shortcut, for this tab until reload. Kept apart from
        // the other reasons to hide (no match, fullscreen), which render() recomputes.
        let hiddenByUser = false;
        // Which offset is loaded; it is per service, so it changes only if the matched service does.
        let loadedOffsetKey: string | undefined;

        const frame = createFrame(container);
        const latch = createLatch(container, {
          onClick: () => menu.toggle(),
          onDragEnd(offset) {
            if (match) void setLatchOffset(offsetKey(match), offset);
          },
        });
        const menu = createMenu({
          latch,
          host,
          state: () => ({ config, match: match! }),
          async addEnv() {
            if (match) await saveConfig(addEnvToConfig(config, match));
          },
          openOptions() {
            void browser.runtime.sendMessage({ type: 'open-options' } satisfies Message);
          },
        });

        const loadOffset = (m: Match) => {
          const key = offsetKey(m);
          if (key === loadedOffsetKey) return;
          loadedOffsetKey = key;
          void getLatchOffset(key).then((x) => {
            if (key === loadedOffsetKey) latch.setOffset(x ?? 0);
          });
        };

        const render = () => {
          host.hidden = match === null || hiddenByUser || document.fullscreenElement !== null;
          if (!match || hiddenByUser) {
            menu.close();
            if (!match) return;
          }
          loadOffset(match);
          const view = latchView(config, match);
          latch.update(view);
          frame.update(view.frame);
          menu.refresh();
        };

        controls = {
          openSwitcher() {
            if (!match) return;
            if (hiddenByUser) {
              hiddenByUser = false;
              render();
            }
            menu.open();
          },
          toggleHidden() {
            hiddenByUser = !hiddenByUser;
            render();
          },
        };

        const onFullscreen = () => render();
        document.addEventListener('fullscreenchange', onFullscreen);
        const unwatch = watchConfig((next) => {
          config = next;
          match = matchPage(config);
          render();
        });
        render();
        return () => {
          controls = undefined;
          unwatch();
          latch.destroy();
          document.removeEventListener('fullscreenchange', onFullscreen);
        };
      },
      onRemove(cleanup) {
        cleanup?.();
      },
    });

    const onMessage = (message: unknown) => {
      if (!isMessage(message) || message.type !== 'command') return;
      if (message.command === 'open-switcher') controls?.openSwitcher();
      else if (message.command === 'toggle-latch') controls?.toggleHidden();
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onMessage));

    if (match) ui.mount();
    else {
      // No rule matches this host: mount only if a later config change makes it match.
      const unwatch = watchConfig((next) => {
        const nextMatch = matchPage(next);
        if (nextMatch) {
          unwatch();
          config = next;
          match = nextMatch;
          ui.mount();
        }
      });
      ctx.onInvalidated(unwatch);
    }
  },
});
