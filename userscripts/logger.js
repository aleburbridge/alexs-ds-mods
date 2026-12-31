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

function whenReady(mount) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else mount();
}

if (location.origin === "https://app.dreaming.com") {
  // Progress is read-only. Only submitting log entries needs an explicitly linked account.
  const sync = watchDreaming(logger);
  dreamingCache.lastLogAt = () => GM_getValue("lastLogAt");
  GM_addValueChangeListener("refresh", () => sync());
  GM_addValueChangeListener("enqueue", logger.flush);
  GM_registerMenuCommand("Use this Dreaming account", async () => {
    const today = await sync({mode: "connect"});
    if (!today?.account || !currentProgress(today)?.checkedAt) {
      alert("Couldn’t read your Dreaming account. Sign in and try again.");
      return;
    }
    GM_setValue("account", today.account);
    await logger.flush();
    alert("Dreaming account connected.");
  });
  whenReady(mountDreaming);
  return;
}
if (!["https://www.youtube.com", "https://www.patreon.com"].includes(location.origin)) return;

async function handle(message) {
  const page = videoPage(new URL(location.href));
  if (!page || page.id !== message.videoId) return;
  const account = GM_getValue("account");
  if (message.action === "watchProgress") {
    const cached = currentProgress(GM_getValue("today"), account);
    if (!message.cachedOnly && (!cached?.checkedAt || Date.now() - cached.checkedAt >= 60000))
      GM_setValue("refresh", Date.now());
    return cached;
  }
  if (!account) return {status: message.action === "status" ? "ready" : "connect"};
  return logger.handle(message, account, page.url);
}

logger.prune().catch(() => {});
whenReady(() => {
  mountVideoLogger(handle, (refresh, progressChanged, receiptChanged) => {
    GM_addValueChangeListener("account", refresh);
    GM_addValueChangeListener("today", progressChanged);
    GM_addValueChangeListener("receipt", receiptChanged);
  });
});
})();
