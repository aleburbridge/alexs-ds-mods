"use strict";
const logger = createExtensionLogger(api);

async function openSettings() {
  try {
    await api.runtime.openOptionsPage();
  } catch {
    await api.tabs.create({url: api.runtime.getURL("options.html")});
  }
}

api.action.onClicked.addListener(openSettings);
api.runtime.onInstalled.addListener(async ({reason}) => {
  if (reason === "install" || (reason === "update" && !(await api.storage.local.get("account")).account)) {
    await openSettings();
  }
});

async function digest(text) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
}

async function handle(message, videoUrl) {
  const {account} = await api.storage.local.get("account");
  if (message.action === "watchProgress") return loadProgress(account, message.cachedOnly);
  if (!account || message.action === "setup") {
    if (message.action !== "status") await openSettings();
    return {status: "setup"};
  }
  return logger.handle(message, account, videoUrl);
}

function routeMessage(message, sender) {
  if (sender.id !== api.runtime.id) return;
  if (sender.url === api.runtime.getURL("options.html")) {
    if (message?.action === "lookup") return lookupAccount();
    if (message?.action === "configure" && typeof message.userId === "string" &&
        /^[a-f0-9]{24}$/.test(message.userId)) {
      return digest(message.userId).then(async account => {
        await api.storage.local.set({account, ending: message.userId.slice(-4)});
        return {status: "configured"};
      });
    }
    return;
  }
  if (!sender.tab || sender.frameId !== 0 || sender.tab.incognito ||
      !["status", "log", "setup", "watchProgress"].includes(message?.action)) return;
  const page = videoPage(new URL(sender.tab.url || sender.url));
  if (!page || page.id !== message.videoId) return;
  return handle(message, page.url);
}

// Keep the channel open on Chrome versions without Promise-based listeners.
api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const pending = routeMessage(message, sender);
  if (!pending) return;
  pending.then(sendResponse, () => sendResponse(
    message.action === "log" ? {status: "uncertain", locked: true} : {status: "unavailable"}
  ));
  return true;
});

logger.prune().catch(() => {});
