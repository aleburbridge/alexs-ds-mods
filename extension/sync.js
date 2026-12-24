(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  if (api.extension.inIncognitoContext) return;
  const logger = createExtensionLogger(api);
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.account || Object.entries(changes).some(
      ([key, change]) => key.startsWith("log/") && change.newValue?.queued
    ))) logger.flush();
  });
  if (document.hidden) logger.flush();
  watchDreaming(async today => {
    await api.storage.local.set({today});
    if (today.account) await logger.flush();
  });
})();
