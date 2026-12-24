"use strict";
const api = globalThis.browser ?? globalThis.chrome;
const temporaryTabs = new Set();

async function findDreamingTab() {
  const tabs = await api.tabs.query({url: "https://app.dreaming.com/*"});
  return tabs.find(t => !temporaryTabs.has(t.id) && !t.discarded && !t.incognito && t.status === "complete");
}

async function requestSync(tabId, action) {
  try {
    return await api.tabs.sendMessage(tabId, {action});
  } catch {
    // A tab opened before installation has no listener. Start the same
    // coordinator there so lookup, progress and queued logs still work.
    await api.scripting.executeScript({
      target: {tabId}, files: ["cache.js", "daily.js", "logs.js", "sync.js"]
    });
    return api.tabs.sendMessage(tabId, {action});
  }
}

async function loadProgress(account, cachedOnly = false) {
  const {today} = await api.storage.local.get("today");
  const cached = currentProgress(today, account);
  if (cachedOnly || Date.now() - cached?.checkedAt < 60000) return cached;
  const tab = await findDreamingTab();
  if (!tab) return cached;
  try {
    await requestSync(tab.id, "refresh");
    return currentProgress((await api.storage.local.get("today")).today, account);
  } catch {
    return cached;
  }
}

// Only an explicit account lookup from Settings can create a temporary tab.
async function lookupAccount() {
  const url = "https://app.dreaming.com/spanish/progress/time-outside";
  const existing = await findDreamingTab();
  let tab = existing;
  try {
    if (!tab) {
      tab = await api.tabs.create({url, active: false});
      temporaryTabs.add(tab.id);
      const deadline = Date.now() + 12000;
      do {
        await new Promise(resolve => setTimeout(resolve, 120));
        tab = await api.tabs.get(tab.id);
      } while (tab.status !== "complete" && Date.now() < deadline);
    }
    if (!tab.url?.startsWith("https://app.dreaming.com/")) return "signin";
    return await requestSync(tab.id, "lookup");
  } catch {
    return "unavailable";
  } finally {
    // Never close an existing Dreaming tab or a tab the user has taken over.
    if (!existing && tab) {
      try {
        const current = await api.tabs.get(tab.id);
        if (!current.active && current.url === url) await api.tabs.remove(tab.id);
      } catch { /* Already closed. */ }
      temporaryTabs.delete(tab.id);
    }
  }
}
