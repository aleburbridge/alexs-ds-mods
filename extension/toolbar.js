"use strict";
const api = globalThis.browser ?? globalThis.chrome;
const temporaryTabs = new Set();

async function findDreamingTab() {
  const tabs = await api.tabs.query({url: "https://app.dreaming.com/*"});
  return tabs.find(t => !temporaryTabs.has(t.id) && !t.discarded && !t.incognito && t.status === "complete");
}

async function refreshProgress(tabId, account) {
  const [result] = await api.scripting.executeScript({target: {tabId}, func: readProgress});
  const today = result?.result || "unavailable";
  await api.storage.local.set({today});
  return currentProgress(today, account);
}

async function loadProgress(account, cachedOnly = false) {
  const {today} = await api.storage.local.get("today");
  const cached = currentProgress(today, account);
  if (cachedOnly || (account && Date.now() - cached?.checkedAt < 60000)) return cached;
  const tab = await findDreamingTab();
  return tab ? refreshProgress(tab.id, account) : cached;
}

// Only an explicit account lookup from Settings can create a temporary tab.
async function lookupAccount(func) {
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
    const [result] = await api.scripting.executeScript({target: {tabId: tab.id}, func});
    if (result?.result?.userId) await refreshProgress(tab.id).catch(() => {});
    return result?.result || "unavailable";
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
