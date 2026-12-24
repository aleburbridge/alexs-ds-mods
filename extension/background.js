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

// Injected only for an explicit lookup from the extension settings.
async function lookupOnDreaming() {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin) return "unavailable";
  const token = localStorage.getItem("token");
  if (!token) return "signin";
  const zone = -new Date().getTimezoneOffset() / 60;
  const profile = await fetch(origin + "/api/user?timezone=" + zone, {
    headers: {Authorization: "Bearer " + token},
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if ([401, 403].includes(profile.status)) return "signin";
  if (!profile.ok) return "unavailable";
  const id = (await profile.json())?.user?.userId;
  return /^[a-f0-9]{24}$/i.test(id) ? {userId: id.toLowerCase()} : "unavailable";
}

async function handle(message) {
  const {account} = await api.storage.local.get("account");
  if (message.action === "watchProgress") {
    if (!account) return "setup";
    return loadProgress(account, message.cachedOnly);
  }
  if (!account || message.action === "setup") {
    if (message.action !== "status") await openSettings();
    return {status: "setup"};
  }
  return logger.handle(message, account);
}

function routeMessage(message, sender) {
  if (sender.id !== api.runtime.id) return;
  if (sender.url === api.runtime.getURL("options.html")) {
    if (message?.action === "lookup") return lookupAccount(lookupOnDreaming);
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
      !["status", "log", "setup", "watchProgress"].includes(message?.action) ||
      !/^[A-Za-z0-9_-]{11}$/.test(message.videoId)) return;
  const url = new URL(sender.tab.url || sender.url);
  if (url.origin !== "https://www.youtube.com" || url.pathname !== "/watch" ||
      url.searchParams.get("v") !== message.videoId) return;
  return handle(message);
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
