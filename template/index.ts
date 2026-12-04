import type { NuclearPlugin, NuclearPluginAPI } from '@nuclearplayer/plugin-sdk';

const plugin: NuclearPlugin = {
  onEnable(api: NuclearPluginAPI) {
    api.Logger.info('My Plugin enabled');
    // Register a provider, view, dashboard, playlist source or widget here.
    // Use api.Http.fetch for network requests; raw fetch is rejected by CI.
  },

  onDisable(api: NuclearPluginAPI) {
    api.Logger.info('My Plugin disabled');
    // Unregister anything registered in onEnable.
  },
};

export default plugin;
