import { isMessage, type CommandName, type Message } from '../src/extension';
import { reconcileContentScripts } from '../src/registration';
import { watchConfig } from '../src/storage';

const COMMANDS: readonly string[] = ['open-switcher', 'toggle-latch'] satisfies CommandName[];

export default defineBackground(() => {
  browser.action.onClicked.addListener(() => {
    void browser.runtime.openOptionsPage();
  });

  // Content scripts cannot open the options page themselves.
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (isMessage(message) && message.type === 'open-options') void browser.runtime.openOptionsPage();
  });

  // Keyboard shortcuts go to the content script of the active tab.
  browser.commands.onCommand.addListener((command, tab) => {
    if (!COMMANDS.includes(command)) return;
    void (async () => {
      const tabId = tab?.id ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id;
      if (tabId === undefined) return;
      const message: Message = { type: 'command', command: command as CommandName };
      // Tabs without a latch have no listener; that is fine.
      await browser.tabs.sendMessage(tabId, message).catch(() => {});
    })();
  });

  // Content scripts for domains outside the manifest's host permissions (ADR step 8).
  browser.runtime.onInstalled.addListener(() => void reconcileContentScripts());
  browser.runtime.onStartup.addListener(() => void reconcileContentScripts());
  browser.permissions.onAdded.addListener(() => void reconcileContentScripts());
  browser.permissions.onRemoved.addListener(() => void reconcileContentScripts());
  watchConfig(() => void reconcileContentScripts());
});
