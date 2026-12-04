import type { NuclearPlugin, NuclearPluginAPI } from '@nuclearplayer/plugin-sdk';

const plugin: NuclearPlugin = {
  onEnable(api: NuclearPluginAPI) {
    api.Logger.info('Hello from the Sonarium community example');
  },

  onDisable() {
    // Nothing to clean up.
  },
};

export default plugin;
