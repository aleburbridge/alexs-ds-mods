const logger = createLogger({
  get: key => GM_getValue(key),
  keys: () => GM_listValues(),
  remove: key => GM_deleteValue(key),
  set(key, value) {
    GM_setValue(key, value);
    // Violentmonkey listeners subscribe to exact keys. Notify other tabs
    // without copying any account or video details into the notification.
    if (key.startsWith("log/")) GM_setValue(value.queued ? "enqueue" : "receipt", crypto.randomUUID());
  }
});

if (location.origin === "https://app.dreaming.com") {
  let sync;
  function startSync() {
    if (sync || !GM_getValue("account")) return;
    sync = watchDreaming(async today => {
      GM_setValue("today", today);
      if (today.account) await logger.flush();
    });
    GM_addValueChangeListener("refresh", sync);
    GM_addValueChangeListener("enqueue", logger.flush);
    if (document.hidden) logger.flush();
  }
  startSync();
  GM_addValueChangeListener("account", startSync);
  GM_registerMenuCommand("Use this Dreaming account", async () => {
    const today = await readProgress();
    if (!today.account) {
      alert("Couldn’t read your Dreaming account. Sign in and try again.");
      return;
    }
    GM_setValue("today", today);
    GM_setValue("account", today.account);
    startSync();
    await sync();
    alert("Dreaming account connected.");
  });
  return;
}
if (location.origin !== "https://www.youtube.com") return;

async function handle(message) {
  const account = GM_getValue("account");
  if (message.action === "watchProgress") {
    if (!account) return "setup";
    const cached = currentProgress(GM_getValue("today"), account);
    if (!message.cachedOnly && (!cached?.checkedAt || Date.now() - cached.checkedAt >= 60000))
      GM_setValue("refresh", Date.now());
    return cached;
  }
  if (!account) return {status: message.action === "status" ? "ready" : "connect"};
  return logger.handle(message, account);
}

logger.prune().catch(() => {});
function mount() {
  mountYouTube(handle, (refresh, progressChanged, receiptChanged) => {
    GM_addValueChangeListener("account", refresh);
    GM_addValueChangeListener("today", progressChanged);
    GM_addValueChangeListener("receipt", receiptChanged);
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
else mount();
})();
