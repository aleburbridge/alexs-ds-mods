(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  if (location.origin !== "https://app.dreaming.com" || api.extension.inIncognitoContext) return;
  dreamingCache.lastLogAt = async () => (await api.storage.local.get("lastLogAt")).lastLogAt;
  const logger = createExtensionLogger(api);
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.account || Object.entries(changes).some(
      ([key, change]) => key.startsWith("log/") && change.newValue?.queued
    ))) logger.flush();
  });
  const update = watchDreaming(logger);
  api.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== api.runtime.id || !["refresh", "lookup"].includes(message?.action)) return;
    const task = message.action === "lookup" ? logger.sync({mode: "lookup"}) : update();
    task.then(result => respond(result ?? "ok"), () => respond("unavailable"));
    return true;
  });
})();
