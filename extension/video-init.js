(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  mountVideoLogger(message => api.runtime.sendMessage(message), (refresh, progressChanged, receiptChanged) => {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.account && changes.account.oldValue !== changes.account.newValue)
        refresh();
      else if (area === "local" && changes.today) progressChanged();
      if (area === "local" && Object.keys(changes).some(key => key.startsWith("log/"))) receiptChanged();
    });
  });
})();
