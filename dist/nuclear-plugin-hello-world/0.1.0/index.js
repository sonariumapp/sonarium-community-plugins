// submissions/nuclear-plugin-hello-world/index.ts
var plugin = {
  onEnable(api) {
    api.Logger.info("Hello from the Sonarium community example");
  },
  onDisable() {
  }
};
var index_default = plugin;
export {
  index_default as default
};
