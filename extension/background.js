"use strict";
const api = globalThis.browser ?? globalThis.chrome;

const PROGRESS = "https://app.dreaming.com/spanish/progress/time-outside";
const busy = new Map();

async function openSettings() {
  try {
    await api.runtime.openOptionsPage();
  } catch {
    await api.tabs.create({url: api.runtime.getURL("options.html")});
  }
}

api.runtime.onInstalled.addListener(async ({reason}) => {
  if (reason === "install" || (reason === "update" && !(await api.storage.local.get("account")).account)) {
    await openSettings();
  }
});
api.action.onClicked.addListener(openSettings);

function localDay() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")].join("-");
}

function randomHex(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)),
    n => n.toString(16).padStart(2, "0")).join("");
}

async function digest(text) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
}

// Runs in the extension's isolated world in a Dreaming tab. Authorization stays on
// that origin. Do not return the session, the profile or raw API responses.
async function onDreaming(expected, entry) {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin) return "unavailable";
  let posting = false;
  try {
    const token = localStorage.getItem("token");
    if (!token) return "signin";
    const options = {
      headers: {Authorization: "Bearer " + token},
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000)
    };
    const zone = -new Date().getTimezoneOffset() / 60;
    const profile = await fetch(origin + "/api/user?timezone=" + zone, options);
    if ([401, 403].includes(profile.status)) return "signin";
    if (!profile.ok) return "unavailable";
    const id = (await profile.json())?.user?.userId;
    if (typeof id !== "string") return "unavailable";
    // An explicit lookup from the extension's own settings page is read-only.
    if (entry === null) {
      return /^[a-f0-9]{24}$/i.test(id) ? {userId: id.toLowerCase()} : "unavailable";
    }
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id.toLowerCase()));
    const fingerprint = Array.from(new Uint8Array(hash),
      x => x.toString(16).padStart(2, "0")).join("");
    if (fingerprint !== expected) return "account";

    posting = true;
    const response = await fetch(origin + "/api/externalTime?language=es", {
      ...options, method: "POST", body: JSON.stringify(entry)
    });
    if ([401, 403].includes(response.status)) return "signin";
    if (!response.ok) {
      if ([400, 422].includes(response.status)) return "invalid";
      if (response.status === 429) return "limit";
      return "uncertain";
    }
    if (response.status !== 204) {
      const data = await response.json();
      if (data?.error || data?.success === false) return "uncertain";
    }
    return "saved";
  } catch {
    return posting ? "uncertain" : "unavailable";
  }
}

async function requestDreaming(account, entry) {
  const tabs = await api.tabs.query({url: "https://app.dreaming.com/*"});
  const existing = tabs.find(t => !t.discarded && !t.incognito && t.status === "complete");
  let tab = existing;
  let dispatched = false;
  try {
    if (!tab) {
      tab = await api.tabs.create({url: PROGRESS, active: false});
      const deadline = Date.now() + 12000;
      do {
        await new Promise(resolve => setTimeout(resolve, 120));
        tab = await api.tabs.get(tab.id);
      } while (tab.status !== "complete" && Date.now() < deadline);
    }
    if (!tab.url?.startsWith("https://app.dreaming.com/")) return "signin";
    dispatched = true;
    const [result] = await api.scripting.executeScript({
      target: {tabId: tab.id}, func: onDreaming, args: [account, entry]
    });
    return result?.result || (entry ? "uncertain" : "unavailable");
  } catch {
    return dispatched && entry ? "uncertain" : "unavailable";
  } finally {
    // Never close an existing Dreaming tab or a tab the user has taken over.
    if (!existing && tab) {
      try {
        const current = await api.tabs.get(tab.id);
        if (!current.active && current.url === PROGRESS) await api.tabs.remove(tab.id);
      } catch { /* Already closed. */ }
    }
  }
}

async function save(key, date, message, account) {
  const store = api.storage.local;
  const previous = (await store.get(key))[key];
  if (previous?.saved) return {status: "saved", seconds: previous.seconds};
  // Retain the same request on a lost response, including across page reloads.
  const entry = previous?.pending || {
    id: String(Date.now()) + randomHex(7),
    timeSeconds: message.seconds,
    description: message.title.trim(),
    type: "watching",
    date, today: date,
    idempotencyKey: randomHex(32),
    externalVideoUrl: "https://www.youtube.com/watch?v=" + message.videoId
  };
  await store.set({[key]: {pending: entry}});
  const status = await requestDreaming(account, entry);
  if (status === "saved") {
    await store.set({[key]: {saved: true, seconds: entry.timeSeconds}});
  } else if (status !== "uncertain" && !previous?.pending) {
    await store.remove(key);
  }
  return {status, seconds: entry.timeSeconds, locked: status === "uncertain" || !!previous?.pending};
}

async function handle(message) {
  const {account} = await api.storage.local.get("account");
  if (!account || message.action === "setup") {
    if (message.action !== "status") await openSettings();
    return {status: "setup"};
  }
  const date = localDay();
  const key = "log/" + date + "/" + await digest(account + "/" + message.videoId);
  if (busy.has(key)) return busy.get(key);
  if (message.action === "status") {
    const record = (await api.storage.local.get(key))[key];
    if (record?.saved) return {status: "saved", seconds: record.seconds};
    if (record?.pending) return {status: "uncertain", seconds: record.pending.timeSeconds, locked: true};
    return {status: "ready"};
  }
  if (!Number.isSafeInteger(message.seconds) || message.seconds < 1 ||
      typeof message.title !== "string" || !message.title.trim() || message.title.length > 512) {
    return {status: "invalid"};
  }
  const pending = save(key, date, message, account).finally(() => busy.delete(key));
  busy.set(key, pending);
  return pending;
}

function routeMessage(message, sender) {
  if (sender.id !== api.runtime.id) return;
  if (sender.url === api.runtime.getURL("options.html")) {
    if (message?.action === "lookup") return requestDreaming(null, null);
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
      !["status", "log", "setup"].includes(message?.action) ||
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

// Keep local receipts for the current calendar day only.
async function prune() {
  const keys = await api.storage.local.getKeys();
  const today = "log/" + localDay() + "/";
  await api.storage.local.remove(keys.filter(k => k.startsWith("log/") && !k.startsWith(today)));
}
prune().catch(() => {});
