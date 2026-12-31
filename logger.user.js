// ==UserScript==
// @name         Log to Dreaming Spanish
// @namespace    local.dreaming.spanish
// @version      2.0.1.16
// @updateURL    https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @downloadURL  https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @description  Track progress, view badges, use theater mode and log YouTube and Patreon videos to Dreaming Spanish.
// @match        https://www.youtube.com/*
// @match        https://www.patreon.com/*
// @match        https://app.dreaming.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// ==/UserScript==

(() => {
"use strict";

// Read Dreaming's persisted React Query snapshot. Its schema is private to
// the app, so an unfamiliar layout or unavailable database is a cache miss.
const dreamingCache = (() => {
  const name = "react_query_offline_db";
  const minute = 60000;
  let pending;

  async function read() {
    if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
    // Opening a missing database would create it. Also abort an upgrade if
    // the site deleted its database between enumeration and open.
    if (!(await indexedDB.databases()).some(db => db.name === name && db.version === 1)) return;
    return new Promise(resolve => {
      const request = indexedDB.open(name);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = request.onblocked = () => resolve();
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (db.version !== 1 || !db.objectStoreNames.contains("queries")) return resolve();
          const tx = db.transaction("queries", "readonly");
          const rows = tx.objectStore("queries").getAll(undefined, 2);
          tx.onabort = () => resolve();
          tx.oncomplete = () => resolve(rows.result.length === 1 ? rows.result[0] : undefined);
        } catch {
          resolve();
        } finally {
          db.close();
        }
      };
    });
  }

  // Use the same session ID field as Dreaming only to reject unrelated
  // display data. Never use a token claim or cached row to authorize a write.
  function sessionId(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) return;
      const {id, exp} = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (exp != null && (!Number.isFinite(exp) || exp * 1000 <= Date.now())) return;
      if (/^[a-f\d]{24}$/i.test(id)) return id;
    } catch { /* Unknown session format. */ }
  }

  const number = value => Number.isFinite(value) && value >= 0;
  const dictionary = value => value && typeof value === "object" && !Array.isArray(value);

  function snapshot(row, token) {
    if (row?.buster !== "v8" || !Array.isArray(row.state?.queries)) return;
    const queries = new Map();
    for (const item of row.state.queries) {
      if (!Array.isArray(item?.queryKey)) continue;
      const key = JSON.stringify(item.queryKey);
      queries.set(key, queries.has(key) ? null : item.state);
    }
    function get(key, age, since = 0) {
      const state = queries.get(JSON.stringify(key));
      if (state?.status !== "success" || state.isInvalidated || state.isFetching || state.isPaused ||
          (state.fetchStatus && state.fetchStatus !== "idle") || state.error ||
          token !== localStorage.getItem("token")) return;
      const time = state.dataUpdatedAt;
      if (!number(time) || !time || time > Date.now() || Date.now() - time >= age || time < since) return;
      return {data: state.data, time};
    }

    // The owner labels the other queries. Even when the goal is stale,
    // a live profile lookup can confirm the owner of a newer day record.
    const owner = get(["userState"], Infinity);
    const id = owner?.data?.userId;
    const session = sessionId(token);
    function matches(userId) {
      return !!id && id === userId && (!session || session === id);
    }

    function user(purpose, since = 0) {
      if (!session || !matches(session) || owner.time < since || Date.now() - owner.time >= 5 * minute) return;
      const u = owner.data;
      if (u.username != null && typeof u.username !== "string") return;
      if (purpose === "progress") {
        if (Date.now() - owner.time >= minute || !number(u.cumulativeWatchTimes?.es) ||
            !dictionary(u.externalTimeSummary) ||
            (u.externalTimeSummary.es != null && !number(u.externalTimeSummary.es.timeSeconds))) return;
      } else if (purpose === "goal" && !number(u.dailyGoals?.es)) return;
      return {time: owner.time, data: {
        userId: id, username: u.username, dailyGoals: {es: u.dailyGoals?.es},
        cumulativeWatchTimes: {es: u.cumulativeWatchTimes?.es},
        externalTimeSummary: {es: {timeSeconds: u.externalTimeSummary?.es?.timeSeconds}}
      }};
    }

    function day(userId, date, since) {
      if (!matches(userId)) return;
      const single = get(["dayWatchedTimeState", date, "es"], minute, since);
      const all = get(["dayWatchedTimesState", "es"], minute, since);
      const daily = Array.isArray(all?.data) && all.data.find(item => item?.date === date);
      const valid = item => item?.date === date && number(item.timeSeconds) &&
        (!item.userId || item.userId === userId) && (!item.language || item.language === "es");
      if (valid(single?.data) && valid(daily) && single.data.timeSeconds !== daily.timeSeconds) return;
      if (valid(single?.data)) return single;
      if (valid(daily)) return {data: daily, time: all.time};
    }

    function profile(userId, route, since, visible = []) {
      if (!matches(userId)) return;
      const keys = new Set([userId, route]);
      if (typeof owner.data.username === "string") {
        keys.add(owner.data.username);
        keys.add("@" + owner.data.username);
      }
      for (const key of keys) {
        if (!key) continue;
        const hit = get(["userProfileState", key, "es"], minute, since);
        const badges = hit?.data?.achievements;
        if (hit?.data?.userId === userId && Array.isArray(badges) && badges.length &&
            badges.every(b => b?.slug && typeof b.type === "string" && b.type) &&
            visible.every(slug => badges.some(b => b.slug === slug))) return hit;
      }
    }

    function history(userId, since) {
      if (!matches(userId)) return;
      const hit = get(["watchedVideosState", "es"], 5 * minute, since);
      const marker = get(["watchedVideosSyncedAtState", "es"], 5 * minute);
      // Only the merged dictionary has a sync baseline. An incremental
      // response by itself cannot establish which series were completed.
      if (!dictionary(hit?.data) || !marker?.data || marker.time > hit.time) return;
      const stamp = marker.data;
      if (!number(stamp) && typeof stamp !== "string") return;
      let syncedAt = /^\d+$/.test(stamp) ? Number(stamp) : Date.parse(stamp);
      if (syncedAt < 1e12) syncedAt *= 1000;
      if (!number(syncedAt) || Math.abs(Date.now() - syncedAt) >= 5 * minute) return;
      const watchedVideos = [];
      for (const [key, record] of Object.entries(hit.data)) {
        if (record?.videoId !== key || typeof record.watched !== "boolean" ||
            (record.userId && record.userId !== userId) || (record.language && record.language !== "es") ||
            (record.watchPosition != null && !number(record.watchPosition))) return;
        watchedVideos.push(record);
      }
      if (!watchedVideos.length && owner.data.cumulativeWatchTimes?.es !== 0) return;
      return {time: hit.time, data: {full: true, watchedVideos}};
    }

    function catalog() {
      const hit = get(["videosState", "es"], 30 * minute);
      const data = hit?.data;
      if (!Array.isArray(data?.videos) || !data.videos.length ||
          !data.videos.every(v => v?._id && number(v.duration) && Array.isArray(v.guides) &&
            (!v.language || v.language === "es")) ||
          !dictionary(data.guidesDictionary)) return;
      const guides = Object.values(data.guidesDictionary);
      if (!guides.length || !guides.every(g => typeof g?.name === "string" &&
          (g.country == null || typeof g.country === "string"))) return;
      const publication = data.nextPublicationTime;
      if (publication && !(Date.parse(publication) > Date.now())) return;
      return {time: hit.time, data: {videos: data.videos, guides, nextPublicationTime: publication}};
    }

    function series(userId) {
      if (!matches(userId)) return;
      const hit = get(["seriesState", "es"], 30 * minute);
      const list = hit?.data?.series;
      if (!Array.isArray(list) || !list.length || !list.every(s => s?._id && typeof s.title === "string" &&
          s.title && number(s.numberOfEpisodes) && (!s.language || s.language === "es"))) return;
      return {time: hit.time, data: {series: list}};
    }
    return {user, day, profile, history, catalog, series};
  }

  return async function open(token) {
    if (!token || location.origin !== "https://app.dreaming.com") return;
    try {
      if (typeof indexedDB === "undefined") return;
      if (!pending) {
        const task = pending = Promise.race([
          read(), new Promise(resolve => setTimeout(resolve, 1000))
        ]).catch(() => undefined);
        // Share one large structured clone across simultaneous page consumers.
        setTimeout(() => { if (pending === task) pending = null; }, 1000);
      }
      const row = await pending;
      if (token === localStorage.getItem("token")) return snapshot(row, token);
    } catch { /* Fall through to the normal request. */ }
  };
})();

// Only the Dreaming tab holds the token and profile, in memory. Concurrent
// consumers can join a lookup, but a new log batch requires a fresh identity.
let dreamingProfile;
function dreamingUser(token, maxAge = 5000) {
  const zone = -new Date().getTimezoneOffset() / 60;
  const cached = dreamingProfile;
  if (cached?.token === token && cached.zone === zone &&
      (cached.pending || Date.now() - cached.time < maxAge)) return cached.promise;

  const entry = dreamingProfile = {token, zone, pending: true};
  entry.promise = dreamingRead("/api/user?timezone=" + zone, token).then(({user}) => {
    if (!user?.userId || token !== localStorage.getItem("token")) throw Error("Session changed");
    entry.pending = false;
    entry.time = Date.now();
    entry.goal = user.dailyGoals?.es ?? 0;
    return {
      userId: user.userId, username: user.username, dailyGoals: {es: user.dailyGoals?.es},
      cumulativeWatchTimes: {es: user.cumulativeWatchTimes?.es},
      externalTimeSummary: {es: {timeSeconds: user.externalTimeSummary?.es?.timeSeconds}}
    };
  }).catch(error => {
    if (dreamingProfile === entry) dreamingProfile = null;
    throw error;
  });
  return entry.promise;
}

function retryAfter(response) {
  const delay = response.headers?.get("Retry-After");
  const until = /^\d+$/.test(delay) ? Date.now() + Number(delay) * 1000 : Date.parse(delay);
  return Number.isFinite(until) && until > Date.now() ? until : Date.now() + 60000;
}

async function dreamingRead(path, token) {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin || !token) throw Error("Not signed in");
  const response = await fetch(origin + path, {
    headers: {Authorization: "Bearer " + token},
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const error = Error("Dreaming data unavailable");
    error.status = response.status;
    if (response.status === 429) error.retryAt = retryAfter(response);
    throw error;
  }
  return response.json();
}

function studyDay() {
  const now = new Date();
  if (now.getHours() < 4) now.setDate(now.getDate() - 1);
  return now;
}

async function readProgress(token, user, account, cache, since) {
  const now = studyDay();
  const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")].join("-");
  const hit = cache?.day(user.userId, date, since);
  const daily = hit ? {dayWatchedTime: hit.data} :
    await dreamingRead("/api/dayWatchedTime?date=" + date + "&language=es", token);
  if (!daily || daily.error || token !== localStorage.getItem("token")) return "unavailable";
  // Dreaming omits the record on days without any input.
  const seconds = daily.dayWatchedTime == null ? 0 : daily.dayWatchedTime.timeSeconds;
  const goal = user.dailyGoals?.es ?? 0;
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(goal) || goal < 0)
    return "unavailable";
  return {seconds, goal, account, day: now.toDateString(), checkedAt: hit?.time ?? Date.now()};
}

// Never substitute yesterday's totals or a different account's input.
function currentProgress(record, expected) {
  if (typeof record === "string") return record;
  if (record?.day !== studyDay().toDateString()) return "unsynced";
  if (expected && record.account !== expected) return "account";
  const {seconds, goal, checkedAt} = record;
  return {seconds, goal, checkedAt};
}

function watchDreaming(logger) {
  let token = localStorage.getItem("token");
  let day = studyDay().toDateString();
  let dirtyAt = 0;
  function update(options = {}) {
    const next = localStorage.getItem("token");
    const today = studyDay().toDateString();
    if (next !== token || today !== day) {
      token = next;
      day = today;
      dreamingProfile = null;
      if (options.mode !== "connect") options = {mode: "start"};
    }
    const changedAt = dirtyAt;
    dirtyAt = 0;
    return logger.sync({...options, changedAt});
  }
  // Pause, navigating away and hiding the tab often happen together.
  document.addEventListener("timeupdate", () => { dirtyAt = Date.now(); }, true);
  document.addEventListener("pause", () => update({maxAge: 3000}), true);
  document.addEventListener("visibilitychange", () => update({maxAge: dirtyAt ? 3000 : 60000}));
  window.addEventListener("storage", event => {
    if (event.key === "token" || event.key === null) update();
  });
  window.addEventListener("online", () => update());
  // Resource timing also sees saves by an embedded player. No interception
  // of page requests, response bodies or credentials is needed.
  if (typeof PerformanceObserver !== "undefined") {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.name.startsWith(location.origin + "/api/")) continue;
        const url = new URL(entry.name);
        if ((url.pathname === "/api/watchedVideo" && !url.search) ||
            (url.pathname === "/api/externalTime" && url.searchParams.get("language") === "es"))
          dirtyAt = Date.now();
        if (url.pathname === "/api/setDailyGoal") {
          dreamingProfile = null;
          update({mode: "goal"});
        }
      }
    }).observe({type: "resource"});
  }
  setInterval(() => {
    if (localStorage.getItem("token") !== token || studyDay().toDateString() !== day ||
        (dirtyAt && !document.hidden)) return update({maxAge: 3000});
    return logger.retry();
  }, 60000);
  // A restored or newly opened Dreaming tab can start hidden.
  update({mode: "start"});
  return update;
}

// Shared by the extension and Violentmonkey. Only Dreaming consumes the queue.
function createLogger(store) {
  const busy = new Map();

  function localDay() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")].join("-");
  }

  async function digest(text) {
    const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
  }

  function receipt(record) {
    if (record?.saved) return {status: "saved", seconds: record.seconds};
    if (record?.pending) return {
      status: record.queued ? "queued" : "uncertain", seconds: record.pending.timeSeconds, locked: true
    };
    return {status: record?.error || "ready"};
  }

  async function enqueue(key, account, date, message, externalVideoUrl) {
    const previous = await store.get(key);
    if (previous?.saved || previous?.queued) return receipt(previous);
    const entry = previous?.pending || {
      id: String(Date.now()) + Array.from(crypto.getRandomValues(new Uint8Array(7)),
        n => n.toString(16).padStart(2, "0")).join(""),
      timeSeconds: message.seconds,
      description: message.title.trim(),
      type: "watching",
      date, today: date,
      idempotencyKey: await digest("ds-user-script/" + key),
      externalVideoUrl
    };
    await store.set(key, {queued: true, account, pending: entry});
    return receipt(await store.get(key));
  }

  async function handle(message, account, externalVideoUrl) {
    const date = localDay();
    const key = "log/" + date + "/" + await digest(account + "/" + message.videoId);
    if (busy.has(key)) return busy.get(key);
    if (message.action === "status") return receipt(await store.get(key));
    if (message.action !== "log" || !Number.isSafeInteger(message.seconds) || message.seconds < 1 ||
        typeof message.title !== "string" || !message.title.trim() || message.title.length > 512)
      return {status: "invalid"};
    const pending = enqueue(key, account, date, message, externalVideoUrl).finally(() => busy.delete(key));
    busy.set(key, pending);
    return pending;
  }

  async function submit(token, entry) {
    try {
      const response = await fetch("https://app.dreaming.com/api/externalTime?language=es", {
        headers: {Authorization: "Bearer " + token}, method: "POST", body: JSON.stringify(entry),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
      });
      if ([401, 403].includes(response.status)) return "signin";
      if ([400, 422].includes(response.status)) return "invalid";
      if (response.status === 429) return {retryAt: retryAfter(response)};
      if (!response.ok) return "uncertain";
      if (response.status !== 204) {
        const data = await response.json();
        if (data?.error || data?.success === false) return "uncertain";
      }
      return "saved";
    } catch {
      return "uncertain";
    }
  }

  async function queued(account) {
    const entries = [];
    if (account) {
      for (const key of await store.keys()) {
        if (!key.startsWith("log/")) continue;
        const record = await store.get(key);
        if (record?.queued && record.account === account) entries.push([key, record.pending]);
      }
    }
    return entries;
  }

  async function drain(entries, token, account) {
    let saved = false;
    for (const [key, entry] of entries) {
      // The verified identity is valid only for this batch and this session.
      if (await store.get("account") !== account || localStorage.getItem("token") !== token) break;
      const status = await submit(token, entry);
      if (status === "saved") {
        await store.set(key, {saved: true, seconds: entry.timeSeconds});
        // The app did not make this POST, so its persisted totals may lag.
        await store.set("lastLogAt", Date.now());
        saved = true;
      } else if (status === "invalid") {
        await store.set(key, {error: status});
      } else if (status === "uncertain") {
        // Require an explicit retry with the same idempotency key after a lost response.
        await store.set(key, {pending: entry});
      } else {
        if (status.retryAt) {
          await store.set("retryAt", status.retryAt);
          return "limited";
        }
        break;
      }
    }
    return saved;
  }

  // Serialize both snapshots and writes. A waiting tab must recheck storage
  // after acquiring the lock, including any cooldown set by the previous tab.
  async function synchronize({mode, changedAt, maxAge = 60000}, requestedAt) {
    const retryAt = await store.get("retryAt");
    if (mode === "retry" && !retryAt) return;
    const token = localStorage.getItem("token");
    if (!token) {
      if (retryAt) await store.remove("retryAt");
      await store.set("today", "signin");
      return "signin";
    }
    if (retryAt > Date.now()) {
      if (mode === "start" && dreamingProfile?.token !== token) await store.set("today", "unavailable");
      return;
    }
    if (retryAt) await store.remove("retryAt");
    const linked = await store.get("account");
    const entries = await queued(linked);
    const today = await store.get("today");
    const checkedAt = currentProgress(today)?.checkedAt;
    const explicit = mode === "lookup" || mode === "connect";
    const fresh = checkedAt > requestedAt || (mode !== "start" && mode !== "goal" &&
      (Date.now() - checkedAt < maxAge || (changedAt && checkedAt >= changedAt)));
    if (!entries.length && mode === "flush" && !retryAt) return;
    if (fresh && !explicit && !retryAt && (!entries.length || today.account !== linked)) return;

    let user, snapshot;
    try {
      // A cached goal is enough for playback updates, never for writes.
      const goalChanged = checkedAt > dreamingProfile?.time && today.goal !== dreamingProfile.goal;
      const verify = entries.length || explicit || goalChanged || mode === "goal";
      const cache = entries.length || explicit ? null : await dreamingCache(token);
      if (mode === "goal") await store.set("lastGoalAt", Date.now());
      const goal = verify ? null : cache?.user("goal", await store.get("lastGoalAt"));
      user = goal?.data ?? await dreamingUser(token, verify ? 0 : mode === "start" ? 5000 : 5 * 60000);
      const account = await digest(user.userId.toLowerCase());
      const saved = account === linked && await drain(entries, token, account);
      if (saved) dreamingProfile = null; // Overall input changed.
      if (saved === "limited") return;
      if (token !== localStorage.getItem("token")) return "unavailable";
      if (mode !== "flush" || saved || retryAt) {
        const since = Math.max(changedAt || 0, await store.get("lastLogAt") || 0,
          today?.account === account ? checkedAt || 0 : 0);
        snapshot = await readProgress(token, user, account, cache, since);
        if (token === localStorage.getItem("token")) await store.set("today", snapshot);
      }
    } catch (error) {
      if (token !== localStorage.getItem("token")) return "unavailable";
      const failed = [401, 403].includes(error.status) ? "signin" : "unavailable";
      if (failed !== "signin") await store.set("retryAt", error.retryAt || Date.now() + 60000);
      if (token === localStorage.getItem("token")) await store.set("today", failed);
      if (!user) return failed;
    }
    if (mode === "lookup" && token === localStorage.getItem("token") && /^[a-f0-9]{24}$/i.test(user.userId))
      return {userId: user.userId.toLowerCase()};
    return snapshot;
  }

  function sync(options = {}) {
    if (location.origin !== "https://app.dreaming.com") return;
    const requestedAt = Date.now();
    return navigator.locks.request("alexs-ds-mods/logs", () => synchronize(options, requestedAt));
  }

  function flush() { return sync({mode: "flush"}); }
  async function retry() {
    if (await store.get("retryAt") <= Date.now()) return sync({mode: "retry"});
  }

  async function prune() {
    const today = "log/" + localDay() + "/";
    for (const key of await store.keys()) {
      if (key.startsWith("log/") && !key.startsWith(today) && !(await store.get(key))?.queued)
        await store.remove(key);
    }
  }

  return {handle, sync, flush, retry, prune};
}

function createExtensionLogger(api) {
  const storage = api.storage.local;
  return createLogger({
    get: async key => (await storage.get(key))[key],
    keys: () => storage.getKeys(),
    set: (key, value) => storage.set({[key]: value}),
    remove: key => storage.remove(key)
  });
}

// Use the same identity in the page, the message handler and the daily receipt.
// Never include query parameters from Patreon email links in a log entry.
function videoPage(url) {
  if (url.origin === "https://www.youtube.com" && url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return {id, url: url.origin + "/watch?v=" + id};
  }
  if (url.origin === "https://www.patreon.com") {
    const post = url.pathname.match(/^\/(?:(?:cw\/)?[^/]+\/)?posts\/(?:[^/]+-)?(\d+)\/?$/);
    if (post) return {id: "patreon:" + post[1], url: url.origin + url.pathname};
  }
}

function mountVideoLogger(sendMessage, onChanges) {
  "use strict";
  const patreon = location.origin === "https://www.patreon.com";
  const progress = "https://app.dreaming.com/spanish/progress/time-outside";
  const errors = {
    connect: "On app.dreaming.com, open Violentmonkey and select “Use this Dreaming account”. Then reload this page.",
    account: "A different Dreaming account is signed in. Switch accounts and try again.",
    signin: "Sign in to Dreaming in this browser profile, then try again.",
    unavailable: "Couldn’t reach Dreaming. Check your connection and site permissions.",
    uncertain: "Save unconfirmed. Check your log or retry the same entry.",
    invalid: "Dreaming couldn’t accept this entry. Check the duration.",
    limit: "Dreaming is busy. Try again in a few minutes."
  };

  const host = document.createElement("div");
  host.id = "dreaming-spanish-logger";
  host.style.cssText = "display:inline-flex;align-items:center;flex:none;margin-inline-end:8px;vertical-align:middle";
  const root = host.attachShadow({mode: "closed"});
  function make(tag, parent, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  make("style", root, `
    :host{--ink:#202124;--muted:#545454;--light:#f2f2f2;--hover:#dedede;
      --accent:#a52d1e;--accent-hover:#8d2316;--ok:#186748;--ok-bg:#e0f4e9}
    :host([data-dark]){--ink:#f8f8f8;--muted:#d3d3d3;--light:#292929;--hover:#414141;
      --accent:#b73525;--accent-hover:#a12a1e;--ok:#99e4bf;--ok-bg:#153e30}
    *{box-sizing:border-box;font:500 14px/1.35 Roboto,Arial,sans-serif;color:var(--ink)}
    [hidden]{display:none!important}
    .row,.pill,.editor,button,a{display:flex;align-items:center}
    .editor{flex-wrap:wrap;gap:8px}
    .row button,.row a{min-height:var(--height,40px)}
    :host(:not([data-size="full"])) .pill button{padding:0 10px}
    :host([data-size="tiny"]) .pill button,:host([data-size="tiny"]) .done{padding:0 7px}
    .pill .duration{font-variant-numeric:tabular-nums}
    .pill button:disabled{opacity:.78}
    .panel{position:fixed;inset:auto;margin:0;width:min(272px,calc(100vw - 20px));
      background:white;padding:14px;color:var(--ink);border:1px solid #8884;
      border-radius:16px;box-shadow:0 4px 24px #0003;white-space:normal}
    :host([data-dark]) .panel{background:#202020}
    .panel .heading{display:block;margin-bottom:10px;font-weight:600}
    .panel a{width:max-content;margin-top:10px}
    .panel .editor button:not(:last-of-type){width:100%}
    .panel .editor input{flex:1}
    .panel .editor span:empty{display:none}
    .pill{border-radius:22px;background:var(--accent);width:max-content}
    .pill:has(button:hover){background:var(--accent-hover)}
    button,a{border:none;cursor:pointer;background:none;text-decoration:none;gap:8px;
      border-radius:20px;min-height:36px;padding:0 14px;white-space:nowrap}
    .pill button,.pill span{color:white}
    .pill button:disabled{cursor:default}
    .pill button+button{position:relative;font-variant-numeric:tabular-nums;padding-left:13px}
    .pill button+button:before{position:absolute;left:0;content:"";height:17px;width:1px;background:#fff6}
    button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #3e9ffc;outline-offset:2px}
    .editor button,a{background:var(--light);font-size:13px;min-height:32px}
    .editor button:hover,a:hover{background:var(--hover)}
    .editor button:disabled{opacity:.55;cursor:default}
    .editor input{width:96px;padding:6px 8px;text-align:center;background:var(--light);
      border:1px solid var(--muted);border-radius:9px;font-variant-numeric:tabular-nums}
    .editor span,.message{font-size:13px;color:var(--muted)}
    .done{color:var(--ok);background:var(--ok-bg);min-height:36px;font-size:14px}
    .done:hover{text-decoration:underline}
    .done.queued,.done.queued:hover{background:var(--light);color:var(--ink)}
  `);
  const row = make("div", root);
  row.className = "row";
  if (patreon) {
    host.style.cssText = "display:flex;align-items:center;margin-block:12px";
    row.style.cssText = "flex-wrap:wrap;row-gap:8px";
  }
  const pill = make("div", row);
  pill.className = "pill";
  const log = make("button", pill);
  const label = make("span", log, "Log to Dreaming Spanish");
  const edit = make("button", pill);
  edit.title = "Change time to log";
  const duration = make("span", edit);
  duration.className = "duration";
  const link = make("a", row);
  link.href = progress;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const panel = make("div", root);
  panel.className = "panel";
  panel.popover = "manual";
  const heading = make("span", panel);
  heading.className = "heading";
  const message = make("div", panel);
  message.className = "message";
  message.setAttribute("role", "status");
  const help = make("a", panel, "Open Dreaming");
  help.href = progress;
  help.target = "_blank";
  help.rel = "noopener noreferrer";
  const editor = make("div", panel);
  editor.className = "editor";
  const full = make("button", editor, "Full video");
  const position = make("button", editor, "To current position");
  const input = make("input", editor);
  input.setAttribute("aria-label", "Duration in minutes and seconds or hours, minutes and seconds");
  input.placeholder = "mm:ss";
  input.maxLength = 10;
  const apply = make("button", editor, "Set time");
  const hint = make("span", editor);
  hint.setAttribute("role", "status");
  let state;
  function format(s) {
    const pad = n => String(n).padStart(2, "0");
    return (s >= 3600 ? Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60)
      : Math.floor(s / 60)) + ":" + pad(s % 60);
  }
  function parseTime(value) {
    return /^(?:\d{1,4}:[0-5]\d|\d{1,3}:[0-5]\d:[0-5]\d)$/.test(value)
      ? value.split(":").reduce((n, s) => n * 60 + Number(s), 0) : 0;
  }

  // Keep the badge out of the title's textContent, which is sent when logging.
  const badge = document.createElement("span");
  badge.id = "dreaming-spanish-progress";
  badge.style.cssText = "display:inline-block;vertical-align:middle;margin-inline-end:7px;line-height:0";
  const badgeRoot = badge.attachShadow({mode: "closed"});
  make("style", badgeRoot, `
    .today{display:inline-block;padding:4px 9px;border-radius:20px;background:#fff2db;color:#533821;
      direction:ltr;white-space:nowrap;font:600 12px/14px Roboto,Arial,sans-serif;
      font-variant-numeric:tabular-nums;letter-spacing:normal}
    :host([data-dark]) .today{background:#462e21;color:#ffead1}
    .today.complete{background:#e0f4e9;color:#18583e}
    :host([data-dark]) .today.complete{background:#153e30;color:#bef3d6}
    a.today{text-decoration:none}
    a.today:hover{text-decoration:underline}
    a.today:focus-visible{outline:2px solid #3e9ffc;outline-offset:2px}
  `);
  const today = make("span", badgeRoot);
  today.className = "today";
  today.setAttribute("role", "status");
  const syncLink = document.createElement("a");
  syncLink.className = "today";
  syncLink.href = "https://app.dreaming.com/spanish/progress";
  syncLink.target = "_blank";
  syncLink.rel = "noopener noreferrer";

  let daily;
  function showBadge(title) {
    if (!title || !daily.loaded) return badge.remove();
    badge.toggleAttribute("data-dark", host.hasAttribute("data-dark"));
    const target = patreon ? row : title;
    if (target.firstChild !== badge) target.prepend(badge);
  }
  function setProgress(result) {
    daily.pending = null;
    const {seconds, goal} = result || {};
    daily.loaded = true;
    if (!Number.isFinite(seconds) || !Number.isFinite(goal)) {
      syncLink.textContent = result === "signin" ? "Sign in to DS" :
        result === "account" ? "Switch DS account" : "Sync DS";
      syncLink.title = result === "account" ? "Sign in to the Dreaming account connected for logging" :
        "Open Dreaming Spanish to sync today’s input and goal";
      if (!syncLink.parentNode) today.replaceWith(syncLink);
      return showBadge(metadata()?.titleNode);
    }
    if (!today.parentNode) syncLink.replaceWith(today);
    const elapsed = Math.floor(seconds / 60) + "m";
    const target = Math.ceil(goal / 60) + "m";
    today.textContent = elapsed + (goal ? " / " + target : "");
    today.title = "Dreaming Spanish today · " + elapsed + (goal ? " of " + target : " · No daily goal set");
    today.setAttribute("aria-label", today.title);
    if (result.checkedAt) today.title += " · Synced " + new Date(result.checkedAt).toLocaleTimeString();
    today.classList.toggle("complete", goal > 0 && seconds >= goal);
    showBadge(metadata()?.titleNode);
  }
  function refreshBadge(data, cachedOnly = false) {
    const now = new Date();
    if (now.getHours() < 4) now.setDate(now.getDate() - 1);
    const day = now.toDateString();
    if (daily?.day !== day) daily = {day};
    showBadge(data?.titleNode);
    if (!data?.titleNode || document.hidden) {
      daily.videoId = null;
      return;
    }
    // Re-read the local snapshot on navigation or tab return.
    if (daily.videoId === data.id) return;
    daily.videoId = data.id;
    if (daily.pending) return;
    const request = daily.pending = sendMessage({action: "watchProgress", videoId: data.id, cachedOnly});
    request.catch(() => null).then(result => {
      if (daily.pending === request) setProgress(result);
    });
  }

  function placePanel() {
    if (!panel.matches(":popover-open")) return;
    const rect = host.getBoundingClientRect();
    const x = Math.min(rect.left, window.innerWidth - panel.offsetWidth - 14);
    const y = rect.bottom + panel.offsetHeight + 16 < window.innerHeight
      ? rect.bottom + 8 : rect.top - panel.offsetHeight - 8;
    panel.style.left = Math.max(8, x) + "px";
    panel.style.top = Math.max(8, y) + "px";
  }
  function openPanel() {
    if (!host.isConnected) return;
    if (!panel.matches(":popover-open")) panel.showPopover();
    placePanel();
  }
  function closeEditor() {
    if (panel.matches(":popover-open")) panel.hidePopover();
    editor.hidden = true;
    edit.setAttribute("aria-expanded", "false");
    hint.textContent = "";
  }
  function defaultSeconds(length) {
    // Match Dreaming’s whole-minute form, retaining seconds for short videos.
    return Math.floor(length / 60) * 60 || length;
  }
  // Fit into the gap left by YouTube's native actions without hiding Like or Share.
  let menu;
  const resize = new ResizeObserver(fit);
  function youtubeRoom() {
    const native = host.nextElementSibling;
    const height = native?.getBoundingClientRect().height;
    host.style.setProperty("--height", (height >= 32 && height <= 44 ? height : 40) + "px");
    const toolbar = host.parentElement;
    const renderer = toolbar.closest("ytd-menu-renderer");
    const widthOf = el => {
      const style = getComputedStyle(el);
      const width = el.getBoundingClientRect().width;
      return width ? width + (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0) : 0;
    };
    const siblings = [...toolbar.children].filter(el => el !== host);
    if (renderer) siblings.push(...[...renderer.children].filter(el => el !== toolbar && !el.contains(toolbar)));
    return menu.clientWidth - siblings.reduce((sum, el) => sum + widthOf(el), 0) - 8;
  }
  function fit() {
    if (!host.isConnected || !state) return;
    const room = patreon ? host.clientWidth - badge.offsetWidth - 8 : youtubeRoom();
    const setup = state.status === "setup";
    const text = setup ? "Set up Dreaming Spanish" : state.status === "sending" ? "Logging…" : state.locked ? "Retry Dreaming Spanish" : "Log to Dreaming Spanish";
    const seconds = state.custom || defaultSeconds(state.length);
    const time = seconds ? format(seconds) : "Set time";
    const extra = time.length > 5 ? 20 : 0;
    const size = room >= 265 + extra ? "full" : room >= 145 + extra ? "short" : "tiny";
    host.dataset.size = size;
    const compact = setup ? "Set up" : state.status === "sending" ? "Logging…" : state.locked ? "Retry" : "Log";
    label.textContent = size === "full" ? text : size === "short" && compact === "Log" ? "Log to DS" : compact;
    duration.textContent = size === "tiny" ? "Edit" : time;
    log.setAttribute("aria-label", setup ? text : text + " · " + time);
    const receipt = state.status === "queued" ? "Queued" : "Logged";
    link.textContent = size === "tiny" ? receipt : receipt + " " + time;
    placePanel();
  }
  function render() {
    const {status, locked, length, custom, reason} = state;
    const seconds = custom || defaultSeconds(length);
    const queued = status === "queued";
    const done = queued || status === "saved";
    const waiting = status === "checking" || status === "sending";
    const error = errors[status];
    pill.hidden = done;
    const setup = status === "setup";
    log.disabled = waiting || (!setup && !!reason);

    log.title = setup ? "Set up Dreaming Spanish" : reason ||
      (seconds ? "Log " + format(seconds) + " to Dreaming Spanish today" : "Enter time watched");
    edit.hidden = setup || (!seconds && length !== null) || locked || waiting;
    full.hidden = position.hidden = length === null;
    if (length) full.textContent = "Exact length · " + format(length);
    edit.setAttribute("aria-label", seconds ? "Change time to log, currently " + format(seconds) : "Set time to log");
    link.hidden = !done;
    link.className = queued ? "done queued" : "done";
    link.title = queued ? "Queued " + format(seconds) + " · Syncs when you open Dreaming Spanish with your connected account" :
      "Logged " + format(seconds) + " to Dreaming Spanish · Open progress";
    link.setAttribute("aria-label", link.title);
    message.textContent = done || waiting ? "" : error || reason || "";
    if (done || waiting || reason || locked || error) closeEditor();
    fit();
    if (error) {
      heading.textContent = "Dreaming Spanish";
      help.hidden = false;
      openPanel();
    }
  }

  function youtubeMetadata(id) {
    const watch = document.querySelector("ytd-watch-flexy:not([hidden])") || document;
    const current = watch.getAttribute?.("video-id");
    if (current && current !== id) return;
    const below = watch.querySelector("#below") || watch.querySelector("#primary-inner");
    if (!below) return;
    const info = below.querySelector("ytd-watch-metadata") || below;
    const titleNode = info.querySelector("h1");
    const title = (titleNode?.textContent || "").trim();
    const player = watch.querySelector("#movie_player");
    const video = player?.querySelector("video.html5-main-video, video.video-stream") ||
      watch.querySelector("#player video");
    const ad = player?.matches(".ad-showing,.ad-interrupting");
    const live = player?.classList.contains("ytp-live") || video?.duration === Infinity;
    const length = Number.isFinite(video?.duration) ? Math.round(video.duration) : 0;
    const reason = ad ? "Available after the ad." : live ? "Available after the livestream ends." :
      !title || !length ? "Waiting for video details…" : "";
    const toolbar = info.querySelector("#top-level-buttons-computed");
    const before = toolbar?.querySelector("segmented-like-dislike-button-view-model, ytd-segmented-like-dislike-button-renderer")
      || toolbar?.querySelector(":scope > :not(#dreaming-spanish-logger)");
    return {id, titleNode, title, length, reason, parent: before?.parentNode, before, video};
  }

  function patreonMetadata(id) {
    const titleNode = document.querySelector("main h1, #main-content h1") ||
      document.querySelector('h1, [role="heading"][aria-level="1"]');
    const title = titleNode?.textContent.trim();
    if (!title) return;
    // The post player precedes the heading. Ignore related videos further down.
    const precedesTitle = el => el.compareDocumentPosition(titleNode) & Node.DOCUMENT_POSITION_FOLLOWING;
    let video = [...document.querySelectorAll("video, mux-player")].filter(precedesTitle).at(-1);
    if (!video?.duration) {
      // Some players only expose the elapsed / total clock in their controls.
      const controls = document.querySelectorAll('[aria-label="Play" i], [aria-label="Pause" i], [title="Play" i], [title="Pause" i]');
      let group = [...controls].filter(precedesTitle).at(-1)?.parentElement;
      while (group && !group.contains(titleNode)) {
        const clock = group.textContent.match(/(\d+(?::\d\d){1,2})\s*\/\s*(\d+(?::\d\d){1,2})/);
        if (clock && parseTime(clock[2])) {
          video = {currentTime: parseTime(clock[1]), duration: parseTime(clock[2])};
          break;
        }
        group = group.parentElement;
      }
    }
    if (!video) {
      // A cross-origin YouTube player doesn't expose its clock to Patreon.
      // Only offer manual entry for the post's player, never related videos.
      const embed = [...document.querySelectorAll("iframe[src]")].some(frame =>
        precedesTitle(frame) && /^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/[\w-]{11}(?:[/?#]|$)/.test(frame.src));
      if (embed) return {id, titleNode, title, length: null, reason: ""};
      return;
    }
    const length = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
    const reason = video.duration === Infinity ? "Available after the livestream ends." :
      !length ? "Waiting for video details…" : "";
    return {id, titleNode, title, length, reason, video};
  }

  function metadata() {
    const page = videoPage(new URL(location.href));
    if (page) return patreon ? patreonMetadata(page.id) : youtubeMetadata(page.id);
  }

  async function refresh() {
    host.toggleAttribute("data-dark", patreon ? matchMedia("(prefers-color-scheme: dark)").matches :
      document.documentElement.hasAttribute("dark"));
    const data = metadata();
    refreshBadge(data);
    if (!data || (!patreon && !data.before)) {
      resize.disconnect();
      menu = null;
      host.remove();
      state = null;
      return;
    }
    const {id, parent, before, length, reason} = data;
    if (patreon && data.titleNode.nextSibling !== host) {
      data.titleNode.after(host);
      resize.disconnect();
      resize.observe(host);
      resize.observe(badge);
      fit();
    } else if (!patreon && (host.parentNode !== parent || host.nextSibling !== before)) {
      parent.insertBefore(host, before);
      resize.disconnect();
      menu = parent.closest("#menu") || parent.closest("#actions") || parent.parentElement;
      resize.observe(menu);
      resize.observe(before);
      fit();
    }
    const day = new Date().toDateString();
    if (!state || state.id !== id || state.day !== day) {
      closeEditor();
      const request = state = {id, day, status: "checking", length, reason};
      render();
      try {
        const result = await sendMessage({action: "status", videoId: id});
        if (request !== state) return;
        Object.assign(state, result || {status: "ready"}, {custom: result?.seconds});
      } catch {
        if (request !== state) return;
        state.status = "unavailable";
      }
      render();
    } else if (state.length !== length || state.reason !== reason) {
      state.length = length;
      state.reason = reason;
      if (!state.locked && !reason && length !== null && state.custom > length && state.status !== "saved") state.custom = 0;
      render();
    }
  }
  async function receiptChanged() {
    const request = state;
    if (request?.status !== "queued") return;
    const result = await sendMessage({action: "status", videoId: request.id}).catch(() => null);
    if (state !== request || !result || result.status === "queued") return;
    Object.assign(state, result, {locked: result.locked, custom: result.seconds});
    render();
  }
  function setTime(seconds) {
    if (!Number.isInteger(seconds) || seconds < 1 || (state.length !== null && seconds > state.length)) {
      hint.textContent = state.length === null ? "Enter time watched (mm:ss or h:mm:ss)." :
        "Enter 0:01 to " + format(state.length) + " (mm:ss or h:mm:ss).";
      return;
    }
    state.custom = seconds;
    closeEditor();
    render();
    log.focus();
  }
  edit.onclick = () => {
    if (!editor.hidden) return closeEditor();
    const seconds = state.custom || defaultSeconds(state.length);
    heading.textContent = state.length === null ? "Enter time watched" : "Dreaming Spanish · " + format(seconds);
    help.hidden = true;
    message.textContent = "";
    editor.hidden = false;
    edit.setAttribute("aria-expanded", "true");
    input.value = seconds ? format(seconds) : "";
    position.disabled = !(metadata()?.video?.currentTime >= 0.5);
    openPanel();
    if (state.length === null) input.focus();
  };
  document.addEventListener("pointerdown", e => {
    if (e.target !== host && panel.matches(":popover-open")) closeEditor();
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel.matches(":popover-open")) closeEditor();
  }, true);
  window.addEventListener("scroll", placePanel, {passive:true});
  window.addEventListener("resize", placePanel);
  full.onclick = () => setTime(state.length);
  position.onclick = () => setTime(Math.round(metadata()?.video?.currentTime || 0));
  apply.onclick = () => setTime(parseTime(input.value.trim()));
  root.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Escape") { closeEditor(); edit.focus(); }
    if (event.key === "Enter" && event.target === input) {
      // setTime focuses Log. Don't let this same key press activate it.
      event.preventDefault();
      apply.click();
    }
  });
  log.onclick = async event => {
    if (!event.isTrusted || !host.isConnected || log.disabled || !state || state.status === "saved" || state.status === "queued") return;
    if (state.status === "setup") {
      await sendMessage({action: "setup", videoId: state.id});
      return;
    }
    const data = metadata();
    if (data?.id !== state.id || data.reason || state.day !== new Date().toDateString() ||
        data.length !== state.length || (data.length !== null && state.custom > data.length)) return refresh();
    if (data.length === null && !state.custom) return edit.click();
    const request = state;
    state.status = "sending";
    render();
    try {
      const result = await sendMessage({action: "log", videoId: data.id,
        title: data.title, seconds: state.custom || defaultSeconds(data.length)});
      if (state !== request) return;
      state.status = result?.status || "unavailable";
      state.locked = result?.locked;
      if (result?.seconds) state.custom = result.seconds;
    } catch {
      if (state !== request) return;
      state.status = "uncertain";
      state.locked = true;
    }
    render();
    // A fast save may have finished before the enqueue response arrived.
    if (state.status === "queued") receiptChanged();
  };
  for (const event of ["yt-navigate-finish", "yt-page-data-updated", "loadedmetadata", "durationchange", "visibilitychange"]) {
    document.addEventListener(event, refresh, true);
  }
  // Re-check receipts for the new account without reloading the video tab.
  onChanges?.(() => {
    daily = null;
    state = null;
    refresh();
  }, () => {
    daily.videoId = daily.pending = null;
    refreshBadge(metadata(), true);
  }, receiptChanged);
  // Sites can replace the player or heading without navigating.
  setInterval(refresh, 1500);
  refresh();
}

function mountDreaming() {
(() => {
  "use strict";
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin || window.top !== window) return;
  const badge = 'a.ds-profile-achievements-group-card__item';
  const popup = '.ds-profile-achievement-modal__content';
  const levels = {superbeginner: 5, beginner: 10, intermediate: 10, advanced: 10};
  const hour = 3600;
  const sum = (map, key, seconds) => map.set(key, (map.get(key) || 0) + seconds);
  const countryKey = name => name.toUpperCase().replaceAll(" ", "_");

  function summarize(catalog, history, metadata) {
    // A response to an incremental sync cannot establish a total.
    if (!catalog?.videos?.length || !Array.isArray(history?.watchedVideos) ||
        history.full === false) throw new Error("Incomplete watch history");
    const records = new Map(history.watchedVideos.map(r => [r.videoId, r]));
    const countries = new Map(), teachers = new Map(), groups = new Map();
    const guides = new Map((catalog.guides || []).map(g => [g.name, g.country]));
    const info = new Map((metadata?.series || []).map(s => [s._id, s]));
    const seen = new Set(), now = Date.now();
    for (const v of catalog.videos) {
      if (!v._id || seen.has(v._id) || (v.language && v.language !== "es") ||
          Date.parse(v.publishedAt) > now) continue;
      seen.add(v._id);
      const record = records.get(v._id);
      const watched = record?.watched === true;
      const duration = Math.max(0, v.duration - (v.endCutout || 0));
      const seconds = Math.max(0, Math.min(duration, watched ? duration : Number(record?.watchPosition) || 0));
      const names = new Set(v.guides || []);
      for (const name of names) sum(teachers, name, seconds || 0);
      if (seconds > 0) {
        const represented = new Set();
        for (const name of names) {
          if (guides.get(name)) represented.add(countryKey(guides.get(name)));
        }
        for (const country of represented) sum(countries, country, seconds);
      }
      const id = v.seriesId;
      if (!id) continue;
      if (!groups.has(id)) groups.set(id, {
        id, levels: new Set(), guides: new Map(), episodes: 0, done: 0, started: false, remaining: 0
      });
      const group = groups.get(id);
      group.levels.add(v.level);
      for (const name of names) {
        if (typeof name === "string" && name.trim()) sum(group.guides, name.trim(), 1);
      }
      group.episodes++;
      if (watched || seconds > 0) group.started = true;
      if (watched) group.done++;
      else {
        // A missing runtime must never make a series look quicker to finish.
        group.remaining += Number.isFinite(duration) && duration > 0
          ? duration - seconds : Infinity;
      }
    }
    const series = [];
    for (const group of groups.values()) {
      const meta = info.get(group.id);
      if (meta && (meta.publishedAt === null || Date.parse(meta.publishedAt) > now)) continue;
      const level = meta?.level || (group.levels.size === 1 && [...group.levels][0]);
      if (!Object.hasOwn(levels, level)) continue;
      const total = Math.max(group.episodes, Number(meta?.numberOfEpisodes) || 0);
      // List regular hosts first, including guides from episodes not yet watched.
      const names = [...group.guides].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, "es"))
        .map(([name]) => name);
      series.push({level, id: group.id, title: meta?.title, done: group.done,
        guides: names, started: group.started, remaining: group.remaining,
        total, available: group.episodes, complete: group.done === total});
    }
    return {teachers, countries, series, hasGuides: guides.size > 0,
      hasMetadata: info.size > 0};
  }

  function suggestions(series) {
    const available = series.filter(s => s.title && !s.complete && s.total === s.available);
    return available.sort((a,b) => a.remaining - b.remaining || Number(b.started) - Number(a.started) ||
      (a.total - a.done) - (b.total - b.done) || a.title.localeCompare(b.title, "es"));
  }

  function timeLeft(seconds) {
    if (!Number.isFinite(seconds)) return "Time unknown";
    if (seconds === 0) return "Check watch status";
    // Rank by seconds, then round up for a compact display.
    return durationLabel(seconds < 60 ? Math.ceil(seconds) : Math.ceil(seconds / 60) * 60) + " left";
  }

  function describe(a, stats, earnedTeachers) {
    const earned = !!a.achievedAt;
    function goal(value, target, unit, note, extra = {}) {
      const count = earned ? target : value;
      const reached = count >= target;
      const text = unit === "hours" && !earned
        ? "≈" + Math.floor(count * 60) + " / " + target * 60 + " min"
        : (extra.estimate && !earned ? "≈" : "") + count + " / " + target +
          (unit === "hours" ? " h" : "");
      const status = earned ? "Unlocked" : reached ? "Dreaming still shows this as locked" :
        (target - count) + " more " + (target - count === 1 && unit !== "series" ? unit.replace(/s$/, "") : unit);
      return {earned, text, ratio: Math.min(1, count / target), note, status, unit, ...extra};
    }
    const level = a.type.replace(/^SERIES_/, "").toLowerCase();
    if (a.type.startsWith("SERIES_") && Object.hasOwn(levels, level)) {
      const target = Number(a.options?.amount) ||
        Number(a.description?.match(/entirety of (\d+)/i)?.[1]) || levels[level];
      if (stats || earned) {
        const list = stats?.series.filter(s => s.level === level) || [];
        const count = list.filter(s => s.complete).length;
        const note = earned ? "Dreaming awarded this badge." :
          stats.hasMetadata ? "Counts series with every episode marked watched." :
            "Estimate from published episodes. Series details are unavailable.";
        const caption = a.caption || level[0].toUpperCase() + level.slice(1);
        const instruction = "Finish " + target + " " + caption + " series to unlock this badge.";
        return goal(count, target, "series", note, {list, estimate: !stats?.hasMetadata, instruction});
      }
    }
    if (a.type === "GUIDES_ENCOUNTERED" && a.options?.amount && (stats || earned)) {
      const teachers = [...(stats?.teachers || [])].map(([name, seconds]) => {
        const watched = Math.floor(seconds);
        return {name, watched, left: Math.max(0, hour - watched),
          group: watched >= hour ? "done" : watched ? "started" : "new"};
      });
      const order = {started:0, done:1, new:2};
      teachers.sort((a,b) => order[a.group] - order[b.group] ||
        b.watched - a.watched || a.name.localeCompare(b.name, "es"));
      const watchedTeachers = teachers.filter(t => t.group === "done");
      const count = Math.max(earnedTeachers, watchedTeachers.length);
      if (a.slug === "fluent-in-people") {
        // Teachers are already sorted by descending watch time, with newcomers last.
        const closest = teachers.filter(t => t.left > 0);
        return goal(count, a.options.amount, "teachers", earned ? "Estimated watch time with each teacher." :
          "Estimated from playback positions and completed videos. Replays and shared lessons may affect the total.",
          {estimate: true, closest, watchedTeachers});
      }
      const note = teachers.length
        ? "Times are estimates. Shared videos count for each teacher. Replays may be missing."
        : "Teacher times are unavailable. Reload the profile to try again.";
      const instruction = "Watch at least one hour with each of " + a.options.amount + " teachers.";
      return goal(count, a.options.amount, "teachers", note, {estimate:true, teachers, instruction});
    }
    if (a.type.startsWith("COUNTRY_") && (earned || stats?.hasGuides)) {
      const seconds = stats?.countries.get(a.type.slice(8)) || 0;
      const result = goal(seconds / 3600, 3, "hours", earned ? "Three hours of input reached." :
        "Estimated from playback positions and completed videos. Replays may be missing.");
      if (!earned && seconds < 10800) result.status = Math.ceil((10800 - seconds) / 60) + " min left";
      return result;
    }
    if (earned) return {text: "Complete", earned, note: "Unlocked on Dreaming."};
    if (a.type === "CHALLENGE_HOW_TO_LEARN") {
      const series = stats?.series.find(s => /^how to learn a language$/i.test(s.title));
      if (series) return goal(series.done, series.total, "episodes", "Episodes marked watched.");
    }
    if (a.type === "CHALLENGE_BACKGROUND" || a.type === "CHALLENGE_OFFLINE_USAGE") {
      return {text: a.type === "CHALLENGE_BACKGROUND" ? "Goal 3 h" : "Goal 5 videos",
        note: "Dreaming doesn’t share partial mobile activity on the web."};
    }
    if (/^(SERIES_|COUNTRY_|GUIDES_|CHALLENGE_HOW_TO_LEARN)/.test(a.type))
      return {text: "Unavailable", note: "Full progress data is unavailable. Reload the profile to try again."};
    return {text: "Locked", note: "Dreaming reports unlock status only."};
  }

  function durationLabel(seconds) {
    const h = Math.floor(seconds / hour), m = Math.floor(seconds % hour / 60), s = seconds % 60;
    return [h && h + "h", m && m + "m", s && s + "s"].filter(Boolean).join(" ") || "0m";
  }

  // Use the same Spanish-only totals as Dreaming's Overall progression card.
  function progressTimes(user, target) {
    const platform = user?.cumulativeWatchTimes?.es;
    const outside = user?.externalTimeSummary?.es?.timeSeconds;
    if (platform == null && outside == null) return null;
    const seconds = (platform ?? 0) + (outside ?? 0);
    if (!Number.isFinite(seconds) || seconds < 0) return null;
    // Subtract completed minutes so even one second left shows as 1m.
    const minutes = Math.floor(seconds / 60);
    const hours = /^(\d+)\s*hrs?$/.exec(target?.trim());
    const left = hours && Number(hours[1]) * 60 - minutes;
    return {total: compactTime(minutes), remaining: left > 0 ? compactTime(left) : null};
  }

  function compactTime(minutes) {
    return durationLabel(minutes * 60);
  }

  // React updates the watched and goal numbers independently. Keep its text
  // nodes in place and only convert bare numbers, leaving "1h 5m" intact.
  function formatDailyGoal(label) {
    for (const node of label.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.data.replace(/\b\d+\b/g, value => compactTime(Number(value)))
        .replace(/\s*\/\s*/, " / ").replace(/ min$/, "");
      if (node.data !== text) node.data = text;
    }
  }

  // React can replace either time independently. Restore only text we still own.
  function trackTime(element) {
    const original = element?.textContent;
    let label;
    return {
      changed(node) {
        return element !== node || element?.textContent !== (label ?? original);
      },
      show(text) {
        if (!text || !element?.isConnected || element.textContent !== original) return;
        label = text;
        element.textContent = label;
        element.classList.add("dsp-total");
      },
      restore() {
        if (!element) return;
        if (element.textContent === label) element.textContent = original;
        element.classList.remove("dsp-total");
      }
    };
  }

  // Preserve the date, streak styling, goal state and original screen reader label.
  function formatCalendar() {
    const calendar = document.querySelector('[data-testid="your-activity-calendar"]');
    if (!calendar) return;
    for (const label of calendar.querySelectorAll('[role="gridcell"] span > span')) {
      const node = label.firstChild;
      if (node?.nodeType !== Node.TEXT_NODE) continue;
      // React may update only the number when reusing a day. Keep its separate
      // "m" node in place, even when the formatted time ends in hours.
      const unit = node.nextSibling;
      if (unit && (unit.nodeType !== Node.TEXT_NODE || !/^m?$/.test(unit.data))) continue;
      const match = (unit ? /^(\d+)$/ : /^(\d+)m$/).exec(node.data);
      if (!match) continue;
      label.classList.add("dsp-day-time");
      const text = compactTime(Number(match[1]));
      if (label.textContent === text) continue;
      node.data = text;
      if (unit?.data) unit.data = "";
    }
  }

  const css = `
    .ds-your-activity-card__block:has([data-testid="your-activity-calendar"]) {flex-grow:1.2}
    [data-testid="your-activity-calendar"] {container-type:inline-size; --calendar-row-gap:10px}
    [data-testid="your-activity-calendar"] [role="gridcell"] {vertical-align:top}
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"] {
      width:min(56px, calc(100% - 4px));
    }
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"] > span {
      width:100%; height:auto; min-height:48px; padding:7px 0; gap:3px;
    }
    /* Hide the streak connectors so each day stands on its own. */
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"] > span::before,
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"] > span::after {
      content:none;
    }
    /* Dreaming omits the time span on days without activity. Skip future dates. */
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"]:not([data-disabled]) > span:not(:has(> span))::after {
      content:"0m";
    }
    [data-testid="your-activity-calendar"] .dsp-day-time,
    [data-testid="your-activity-calendar"] [role="gridcell"] [role="button"] > span::after {
      font-size:clamp(9px, 3cqw, 11px); line-height:13px;
      font-variant-numeric:tabular-nums; text-align:center;
    }
    @container (width < 288px) {
      [data-testid="your-activity-calendar"] .dsp-day-time {width:min-content; font-size:10px}
    }
    .ds-overall-progression-card__info:has(.dsp-total),
    .ds-overall-progression-card__projection-card-bottom:has(.dsp-total) {flex-wrap:wrap;gap:4px 12px}
    .ds-overall-progression-card .dsp-total {font-weight:600;white-space:nowrap}
    .dsp-meter,.dsp-detail,.dsp-error {
      color:var(--color-font,#272d37); font:500 12px/1.4 "Readex Pro",sans-serif;
      font-variant-numeric:tabular-nums; text-align:center;
    }
    .dsp-meter {display:flex;flex-direction:column;align-items:center;gap:6px;
      margin-top:8px;white-space:nowrap;font-size:13px}
    .dsp-meter.dsp-action {font-size:11px;color:var(--color-contrast-80,#66737f)}
    .dsp-track {display:block;width:76px;height:5px;border-radius:10px;
      background:var(--color-contrast-20,#eef2f6);overflow:hidden}
    .dsp-track>span {display:block;height:100%;border-radius:inherit;background:var(--color-primary,#ff9301)}
    .dsp-done .dsp-track>span {background:var(--color-success,#00c374)}
    .dsp-check {color:#00875a;font-weight:700;margin-right:4px}
    [data-theme=dark] .dsp-check {color:#46df9e}
    .ds-profile-achievement-modal__content:has(.dsp-detail) {gap:16px}
    .ds-profile-achievement-modal__description:has(+ .dsp-detail .dsp-instruction) {display:none}
    .dsp-instruction {text-align:center;font-size:14px;font-weight:400;margin-bottom:8px}
    .ds-profile-achievement-modal__content:has(.dsp-detail) .ds-profile-achievement-modal__icon {
      width:clamp(82px,17vh,156px);height:auto}
    .dsp-detail {width:100%;max-width:340px;display:grid;gap:8px;text-align:left;min-width:0}
    .dsp-detail .dsp-track {width:100%;height:7px}
    .dsp-head,.dsp-row {display:flex;align-items:center;justify-content:space-between;gap:10px}
    .dsp-head {font-size:13px}
    .dsp-head strong {font-size:16px;white-space:nowrap}
    .dsp-note,.dsp-row>span:last-child {color:var(--color-contrast-80,#66737f);font-weight:400}
    .dsp-row>span:last-child {white-space:nowrap}
    .dsp-row {padding:6px 0;color:inherit}
    .dsp-row>span:first-child {min-width:0;overflow-wrap:anywhere}
    .dsp-group {border-top:1px solid var(--color-contrast-20,#eef2f6);padding-top:9px}
    .dsp-group summary {cursor:pointer;font-weight:600}
    .dsp-list {max-height:115px;overflow:auto;margin-top:4px}
    .dsp-list:has(.dsp-time) {max-height:190px}
    .dsp-list.dsp-expanded {max-height:clamp(196px,34vh,340px);overscroll-behavior:contain;
      scrollbar-width:thin;padding-right:6px}
    .dsp-group .dsp-more {display:flex;align-items:center;justify-content:center;gap:9px;
      width:100%;margin:6px 0 2px;padding:8px;border-radius:8px;border:0;
      background:var(--color-contrast-20,#eef2f6);color:inherit;font:inherit;font-weight:600;cursor:pointer}
    .dsp-more::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;
      transform:translateY(-2px) rotate(45deg)}
    .dsp-more[aria-expanded=true]::after {transform:translateY(2px) rotate(225deg)}
    .dsp-group .dsp-more:hover {background:var(--color-contrast-40,#d5dde5)}
    .dsp-group .dsp-more:focus-visible {outline:2px solid var(--color-primary,#ff9301)}
    .ds-profile-achievement-modal__content:has(.dsp-more) .ds-profile-achievement-modal__icon {
      width:clamp(60px,12vh,110px)}
    .dsp-row .dsp-episodes {display:block;color:var(--color-contrast-80,#66737f);
      font-size:11px;font-weight:400;margin-top:2px}
    .dsp-row .dsp-title {text-decoration:underline;text-underline-offset:3px}
    .dsp-row .dsp-guides {color:var(--color-contrast-80,#66737f);font-weight:400}
    .dsp-row>span.dsp-time:last-child {color:var(--color-font,#272d37);font-weight:600}
    .ds-profile-achievement-modal__content:has(.dsp-roster) {gap:12px}
    .ds-profile-achievement-modal__content:has(.dsp-roster) .ds-profile-achievement-modal__icon {
      width:clamp(52px,10vh,88px)}
    .dsp-detail:has(.dsp-roster) {grid-template-columns:minmax(0,1fr)}
    .dsp-roster {min-width:0}
    .dsp-tools {display:flex;gap:6px;margin-bottom:6px}
    .dsp-tools input,.dsp-tools select {min-width:0;font:inherit;color:inherit;
      background:var(--color-background,#fff);border:1px solid var(--color-contrast-40,#d5dde5);
      border-radius:8px;padding:7px 8px}
    .dsp-tools input {flex:1;width:0}
    .dsp-tools select {max-width:50%;cursor:pointer}
    .dsp-scroll {max-height:clamp(150px,32vh,300px);overflow:auto;overscroll-behavior:contain;
      scrollbar-width:thin}
    .dsp-scroll table {width:100%;border-collapse:separate;border-spacing:0;
      font:inherit;color:inherit;text-align:right}
    .dsp-scroll th,.dsp-scroll td {padding:9px 4px;text-align:right;vertical-align:middle;
      font-weight:400;border-bottom:1px solid var(--color-contrast-20,#eef2f6)}
    .dsp-scroll th:first-child {text-align:left;overflow-wrap:anywhere;padding-left:0;font-weight:500}
    .dsp-scroll td {white-space:nowrap}
    .dsp-scroll thead th {position:sticky;top:0;z-index:1;color:var(--color-contrast-80,#66737f);
      background:var(--color-background,#fff);white-space:nowrap;font-weight:500}
    .dsp-scroll th:last-child,.dsp-scroll td:last-child {padding-right:2px}
    .dsp-scroll .dsp-track {width:100%;height:4px;margin-top:5px}
    .dsp-scroll .dsp-track>span {background:var(--color-primary,#ff9301)}
    .dsp-scroll .dsp-done .dsp-track>span {background:var(--color-success,#00c374)}
    .dsp-scroll .dsp-done td:last-child {color:#00754e;font-weight:600}
    [data-theme=dark] .dsp-scroll .dsp-done td:last-child {color:#46df9e}
    .dsp-scroll tr[hidden] {display:none}
    .dsp-empty {text-align:center;padding:16px 0}
    .dsp-tools :focus-visible,.dsp-scroll:focus-visible {outline:2px solid var(--color-primary,#ff9301);
      outline-offset:-2px}
    .dsp-error {margin:0 12px 12px}
    .dsp-error button {font:inherit;color:inherit;text-decoration:underline;cursor:pointer}
    @media(max-width:575.98px){${badge}:has(.dsp-meter){min-width:84px}}
  `;
  function make(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function bar(p) {
    const track = make("span", "dsp-track");
    const fill = make("span", "");
    fill.style.width = (100 * p.ratio) + "%";
    track.append(fill);
    track.setAttribute("aria-hidden", "true");
    return track;
  }
  function meter(p) {
    const el = make("span", "dsp-meter" + (p.earned ? " dsp-done" : ""));
    const label = make("span", "", p.text);
    if (p.earned) label.prepend(make("span", "dsp-check", "✓"));
    el.append(label);
    if (p.ratio != null) el.append(bar(p));
    else el.classList.add("dsp-action");
    return el;
  }
  function rows(parent, title, items, expanded, previewCount = items.length, listId = "") {
    if (!items.length) return;
    const group = make("details", "dsp-group");
    group.open = expanded;
    const list = make("div", "dsp-list");
    function addRow({name, guides, value, id, time}) {
      const row = make(id ? "a" : "div", "dsp-row");
      if (id) row.href = origin + "/spanish/series?id=" + encodeURIComponent(id);
      const label = make("span", "");
      label.append(make("span", id ? "dsp-title" : "", name));
      if (guides?.length) label.append(" · ", make("span", "dsp-guides", guides.join(", ")));
      if (time) label.append(make("span", "dsp-episodes", value));
      row.append(label, make("span", time ? "dsp-time" : "", time || value));
      list.append(row);
    }
    items.slice(0, previewCount).forEach(addRow);
    group.append(make("summary", "", title), list);
    if (items.length > previewCount) {
      list.id = listId;
      const toggle = make("button", "dsp-more", "Show more");
      toggle.type = "button";
      toggle.setAttribute("aria-controls", list.id);
      toggle.setAttribute("aria-expanded", "false");
      toggle.addEventListener("click", event => {
        const showAll = list.classList.toggle("dsp-expanded");
        if (showAll) {
          items.slice(previewCount).forEach(addRow);
          if (!items[0].id) {
            list.tabIndex = 0;
            list.setAttribute("role", "region");
            list.setAttribute("aria-label", title);
          }
        } else {
          while (list.childElementCount > previewCount) list.lastElementChild.remove();
          list.removeAttribute("tabindex");
          list.removeAttribute("role");
          list.removeAttribute("aria-label");
          list.scrollTop = 0;
        }
        toggle.textContent = showAll ? "Show less" : "Show more";
        toggle.setAttribute("aria-expanded", String(showAll));
        if (showAll && event.detail === 0) (items[0].id ? list.children[previewCount] : list).focus();
      });
      group.append(toggle);
    }
    parent.append(group);
  }
  function teacherRoster(teachers) {
    const roster = make("div", "dsp-roster");
    const tools = make("div", "dsp-tools");
    const search = make("input", "");
    search.type = "search";
    search.placeholder = "Find a teacher";
    search.setAttribute("aria-label", "Find a teacher");
    const filter = make("select", "");
    filter.setAttribute("aria-label", "Filter by time watched");
    for (const [key, title] of [["all","All"], ["started","In progress"],
      ["done","Reached 1h"], ["new","Not started"]]) {
      const count = teachers.filter(t => key === "all" || t.group === key).length;
      const option = make("option", "", title + " (" + count + ")");
      option.value = key;
      filter.append(option);
    }
    tools.append(search, filter);
    const scroll = make("div", "dsp-scroll");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", "Estimated time per teacher");
    const table = make("table", "");
    const header = table.createTHead().insertRow();
    for (const title of ["Teacher", "Watched", "Left to 1h"]) {
      const cell = make("th", "", title);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    const normalize = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    const entries = teachers.map(t => {
      const row = body.insertRow();
      if (!t.left) row.className = "dsp-done";
      const name = make("th", "", t.name);
      name.scope = "row";
      name.append(bar({ratio:Math.min(1, t.watched / hour)}));
      row.append(name, make("td", "", durationLabel(t.watched)),
        make("td", "", t.left ? durationLabel(t.left) : "✓ Done"));
      return {row, name:normalize(t.name), group:t.group};
    });
    const empty = make("div", "dsp-empty", "No matching teachers");
    empty.hidden = true;
    empty.setAttribute("role", "status");
    function applyFilter() {
      const query = normalize(search.value.trim());
      let visible = 0;
      for (const {row, name, group} of entries) {
        row.hidden = !name.includes(query) || (filter.value !== "all" && filter.value !== group);
        if (!row.hidden) visible++;
      }
      empty.hidden = visible > 0;
      scroll.scrollTop = 0;
    }
    search.addEventListener("input", applyFilter);
    filter.addEventListener("change", applyFilter);
    scroll.append(table, empty);
    roster.append(tools, scroll);
    return roster;
  }
  function detail(p) {
    const box = make("section", "dsp-detail" + (p.earned ? " dsp-done" : ""));
    box.setAttribute("aria-label", "Achievement progress");
    if (!p.earned && p.instruction) box.append(make("div", "dsp-instruction", p.instruction));
    if (p.ratio != null) {
      const head = make("div", "dsp-head");
      head.append(make("strong", "", p.text), make("span", "", p.status));
      box.append(head, bar(p));
    }
    if (p.teachers?.length) box.append(teacherRoster(p.teachers));
    box.append(make("div", "dsp-note", p.note));
    if (p.closest?.length) {
      rows(box, "Closest to one hour", p.closest.map(t =>
        ({name:t.name, value:Math.ceil(t.left / 60) + " min left"})), !p.earned, 3, "dsp-teacher-suggestions");
    }
    if (p.watchedTeachers?.length) {
      rows(box, "Already watched (" + p.watchedTeachers.length + ")", p.watchedTeachers.map(t =>
        ({name:t.name, value:durationLabel(Math.floor(t.watched / 60) * 60)})), p.earned);
    }
    if (p.list) {
      const named = p.list.filter(s => s.title);
      const format = s => ({name:s.title, id:s.id, guides:s.guides,
        value:(s.started ? "" : "Not started · ") + s.done + " / " + s.total + " ep."});
      if (!p.earned) {
        const next = suggestions(named);
        rows(box, "Closest to finishing (" + next.length + ")",
          next.map(s => ({...format(s), time:timeLeft(s.remaining)})), true, 3, "dsp-series-suggestions");
      }
      const done = named.filter(s => s.complete).sort((a,b) => a.title.localeCompare(b.title));
      rows(box, "Completed series (" + done.length + ")", done.map(format), p.earned);
    }
    return box;
  }

  let current, queued = false;
  function clear() {
    current?.controller.abort();
    if (current?.total) {
      current.observer.disconnect();
      current.total.restore();
      current.remaining.restore();
    }
    current = null;
    for (const el of document.querySelectorAll(".dsp-meter,.dsp-detail,.dsp-error")) {
      const link = el.closest(badge);
      if (link?.getAttribute("aria-describedby") === el.id) link.removeAttribute("aria-describedby");
      el.remove();
    }
  }
  function render() {
    const {items, error, partial} = current;
    const card = document.querySelector(".ds-profile-achievements-group-card");
    if ((error || partial) && card && !card.querySelector(".dsp-error")) {
      const msg = make("div", "dsp-error", error ? "Couldn’t load achievement progress. " :
        "Couldn’t load full watch history. ");
      const retry = make("button", "", "Retry");
      retry.type = "button";
      retry.addEventListener("click", () => { clear(); schedule(); });
      msg.append(retry);
      card.append(msg);
    }
    if (!items) return;
    for (const link of document.querySelectorAll(badge)) {
      const slug = link.pathname.split("/").filter(Boolean).pop();
      const p = items.get(slug);
      const old = link.querySelector(".dsp-meter");
      if (old?.dataset.slug === slug) continue;
      old?.remove();
      if (!p) continue;
      const el = meter(p);
      el.dataset.slug = slug;
      el.id = "dsp-" + slug;
      if (!link.hasAttribute("aria-describedby")) link.setAttribute("aria-describedby", el.id);
      link.append(el);
    }
    const modal = document.querySelector(popup);
    if (!modal) return;
    const slug = location.pathname.split("/").filter(Boolean).pop();
    const p = items.get(slug);
    const old = modal.querySelector(".dsp-detail");
    if (old?.dataset.slug === slug) return;
    old?.remove();
    const desc = modal.querySelector(".ds-profile-achievement-modal__description");
    if (p && desc && (p.ratio != null || !p.earned)) {
      const el = detail(p);
      el.dataset.slug = slug;
      desc.after(el);
    }
  }
  // Retain successful reads across React remounts and in-page navigation.
  // Never persist the library, profile or watch history to disk.
  let cache, historyChangedAt = 0, totalsChangedAt = 0;
  const historyPath = "/api/watchedVideo?language=es";
  const seriesPath = "/api/series?language=es&includeUnpublished=true";
  const catalogPath = "/videos/prod/es.json";

  async function load(state, token) {
    const {controller, id} = state;
    if (cache?.token !== token) cache = {token, reads: new Map()};
    const {reads} = cache;
    const native = await dreamingCache(token);
    if (state !== current || token !== localStorage.getItem("token")) {
      if (state === current) { clear(); schedule(); }
      return;
    }
    async function read(path, lifetime, fromPage, auth = true) {
      const hit = reads.get(path);
      if (hit && Date.now() - hit.time < lifetime &&
          !(path === catalogPath && Date.parse(hit.data.nextPublicationTime) <= Date.now())) return hit.data;
      const cached = fromPage?.();
      if (cached) {
        reads.set(path, cached);
        return cached.data;
      }
      const response = await fetch(origin + path, {
        headers: auth ? {Authorization:"Bearer " + token} : {},
        cache: auth ? "no-store" : "default", redirect:"error",
        signal:AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
      });
      if (!response.ok) throw new Error("Dreaming data unavailable");
      const data = await response.json();
      if (lifetime && !controller.signal.aborted) reads.set(path, {time: Date.now(), data});
      return data;
    }
    try {
      const hit = reads.get("user");
      let cached = native?.user(state.total ? "progress" : "identity", state.total ? totalsChangedAt : 0);
      // A direct log can leave the app's cumulative total behind, even across reloads.
      if (cached && state.total && cached.time <= await dreamingCache.lastLogAt?.()) cached = null;
      let user = hit && Date.now() - hit.time < 5000 ? hit.data : cached?.data;
      if (user && id && id !== "me" && id !== user.userId && !user.username) user = null;
      if (!user) {
        user = await dreamingUser(token);
        if (state !== current || token !== localStorage.getItem("token")) return;
        reads.set("user", {time: Date.now(), data: user});
      }
      if (state.total) {
        const times = progressTimes(user, state.target);
        if (times && state === current && token === localStorage.getItem("token")) {
          state.total.show(times.total);
          state.remaining.show(times.remaining);
        }
        return;
      }
      if (!user?.userId || (id !== "me" && id !== user.userId &&
          id.toLowerCase() !== user.username?.toLowerCase())) return;
      const query = new URLSearchParams({id:id === "me" ? user.userId : id, language:"es"});
      const profile = await read("/api/userProfile?" + query, 60000,
        () => native?.profile(user.userId, id, historyChangedAt,
          [...document.querySelectorAll(badge)].map(link => link.pathname.split("/").filter(Boolean).pop())));
      if (user.userId !== profile.userId || !Array.isArray(profile.achievements)) return;
      let stats;
      try {
        // Omitting "since" requests the full library, including older completions.
        const data = await Promise.all([
          read(catalogPath, 30 * 60000, () => native?.catalog(), false),
          read(historyPath, 5 * 60000, () => native?.history(user.userId, historyChangedAt)),
          read(seriesPath, 30 * 60000, () => native?.series(user.userId)).catch(() => null)
        ]);
        stats = summarize(...data);
      } catch {
        // Retry must not reuse malformed or incremental responses.
        reads.delete(historyPath);
        reads.delete(catalogPath);
        reads.delete(seriesPath);
        state.partial = true;
      }
      const earnedTeachers = Math.max(0, ...profile.achievements
        .filter(a => a.type === "GUIDES_ENCOUNTERED" && a.achievedAt)
        .map(a => Number(a.options?.amount) || 0));
      state.items = new Map(profile.achievements.filter(a => a.slug && a.type)
        .map(a => [a.slug, describe(a, stats, earnedTeachers)]));
    } catch {
      state.error = true;
    } finally {
      if (state === current) {
        if (token !== localStorage.getItem("token")) clear();
        schedule();
      }
    }
  }
  const goalObserver = new MutationObserver(schedule);
  function update() {
    queued = false;
    goalObserver.disconnect();
    for (const label of document.querySelectorAll('[data-testid="daily-goal-minutes"]')) {
      formatDailyGoal(label);
      goalObserver.observe(label, {characterData:true, subtree:true});
    }
    const progress = /^\/spanish\/progress\/?$/.test(location.pathname);
    if (progress) formatCalendar();
    const total = progress ? document.querySelector('[data-testid="total-input-time"]') : null;
    const card = total?.closest('[data-testid="overall-progression-card"]');
    const remaining = card?.querySelector(".ds-overall-progression-card__projection-card-label-4");
    const target = card?.querySelector(".ds-overall-progression-card__info-label--sm:last-child")?.textContent;
    if (current?.total && (current.total.changed(total) || current.remaining.changed(remaining) ||
        current.target !== target)) clear();
    if (total) {
      if (current && !current.total) clear();
      if (!current) {
        const token = localStorage.getItem("token");
        if (!token) return;
        const observer = new MutationObserver(schedule);
        observer.observe(card || total, {characterData:true, subtree:true, childList:true});
        const activity = document.querySelector('[data-testid="your-activity-card"]');
        if (activity) observer.observe(activity, {characterData:true, subtree:true});
        current = {total:trackTime(total), remaining:trackTime(remaining), target, observer,
          controller:new AbortController(), time:Date.now()};
        load(current, token);
      }
      return;
    }
    const match = /^\/spanish\/user\/([^/]+)(?:\/achievements(?:\/[^/]+)*)?\/?$/.exec(location.pathname);
    let id;
    try { id = match && decodeURIComponent(match[1]).replace(/^@/, ""); } catch { return; }
    if (current && (current.id !== id || !document.querySelector(badge))) clear();
    if (!id || !document.querySelector(badge)) return;
    if (!current) {
      const token = localStorage.getItem("token");
      if (!token) return;
      current = {id, controller:new AbortController(), time:Date.now()};
      load(current, token);
    }
    render();
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }
  if (document.getElementById("dsp-tracker-style")) return;
  const style = make("style", "", css);
  style.id = "dsp-tracker-style";
  document.head.append(style);
  new MutationObserver(schedule).observe(document.body, {childList:true, subtree:true});
  window.addEventListener("popstate", schedule);
  function invalidateHistory() {
    historyChangedAt = totalsChangedAt = Date.now();
    if (!cache) return;
    // Replace the map so an older in-flight read cannot repopulate it.
    cache.reads = new Map([...cache.reads].filter(([key]) => key === catalogPath || key === seriesPath));
    if (current) current.time = 0;
  }
  // A watch in another tab changes the same account's badges. Exchange
  // only an invalidation notice, never profile or playback data.
  const activity = typeof BroadcastChannel === "function" && new BroadcastChannel("alexs-ds-mods/activity");
  if (activity) activity.onmessage = invalidateHistory;
  function watched() {
    invalidateHistory();
    if (activity) activity.postMessage("watched");
  }
  document.addEventListener("pause", watched, true);
  if (typeof PerformanceObserver !== "undefined") {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        // Dreaming reads history with a language query and saves playback
        // to the bare endpoint. Don't invalidate on our own GET.
        if (entry.name === origin + "/api/watchedVideo") watched();
        if (entry.name === origin + "/api/externalTime?language=es") {
          totalsChangedAt = Date.now();
          cache?.reads.delete("user");
        }
      }
    }).observe({type: "resource"});
  }
  window.addEventListener("storage", event => {
    if (event.key === "token" || event.key === null) { cache = null; clear(); schedule(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && current && Date.now() - current.time > (current.total ? 5000 : 60000)) {
      clear();
      schedule();
    }
  });
  schedule();
})();

(() => {
  "use strict";
  if (window.top !== window || location.origin !== "https://app.dreaming.com" ||
      document.getElementById("dsp-theater-style")) return;

  const key = "dsp-theater";
  const desktop = matchMedia("(min-width: 768px)");
  const style = document.createElement("style");
  style.id = "dsp-theater-style";
  style.textContent = `
    .dsp-theater-button {
      display:inline-flex; align-items:center; justify-content:center; gap:8px;
      margin-right:0; min-height:40px; padding:0 14px; border:0; border-radius:10px;
      background:var(--color-contrast-10, #8882); color:var(--color-contrast-100, inherit);
      cursor:pointer; font:500 14px/1.25 "Readex Pro", sans-serif; white-space:nowrap;
    }
    .dsp-theater-button:hover {background:var(--color-contrast-20, #8884)}
    .dsp-theater-button:focus-visible {outline:2px solid var(--color-focus, #ff9301); outline-offset:2px}
    .dsp-theater-button::before {
      content:""; width:20px; height:12px; box-sizing:border-box;
      border:2px solid currentColor; border-radius:2px;
    }
    .dsp-theater-button[aria-pressed=true]::before {box-shadow:inset 0 -3px currentColor}
    .ds-video-section__header > .dsp-theater-button {margin-bottom:12px}
    .ds-video-section__actions:has(.dsp-theater-button) {flex-wrap:wrap}

    /* Leave the media node and its fullscreen target in Dreaming's own player. */
    @media (min-width:768px) {
      body:has(.ds-watch-page.dsp-wide) [class*="_sidebarArea_"] {display:none}
      body:has(.ds-watch-page.dsp-wide) [class*="_topNavbarArea_"] {left:0}
      body:has(.ds-watch-page.dsp-wide) [class*="_contentArea_"] {padding-left:0}
      .ds-watch-page.dsp-wide {
        width:100%; max-width:none; padding:0 0 24px; max-height:none; overflow:visible;
      }
      .dsp-wide .ds-watch-page__sections {max-height:none; overflow:visible}
      .dsp-wide .ds-video-section__embed {background:black}
      .dsp-wide .ds-video-section__player:not(:fullscreen) {
        margin-inline:auto;
        max-width:calc((100dvh - var(--app-header-height, 56px) - 76px) * 16 / 9);
      }
      .dsp-wide .ds-video-section__player[style*="2 / 1"]:not(:fullscreen) {
        max-width:calc((100dvh - var(--app-header-height, 56px) - 76px) * 2);
      }
      .dsp-wide .ds-video-section__player:fullscreen {width:100%; height:100%}
    }
    @media (min-width:768px) and (max-width:991.98px) {
      .ds-watch-page.dsp-wide {
        --app-header-height:calc(var(--app-header-height-mobile, 56px) + var(--bottom-navbar-height-mobile, 64px));
      }
    }
    @media (min-width:1200px) {
      .dsp-wide .ds-watch-page__sections {
        display:grid; grid-template-columns:minmax(0, 1fr) auto;
        grid-template-rows:auto auto 1fr; gap:16px 24px; align-content:start;
      }
      .dsp-wide .ds-video-section, .dsp-wide .ds-video-section__card-video,
      .dsp-wide .ds-video-section__card-video-content {display:contents}
      .dsp-wide .ds-video-section__embed {grid-column:1 / -1; grid-row:1}
      .dsp-wide .ds-video-section__information,
      .dsp-wide .ds-video-section__card-comments {grid-column:1; align-self:start; min-width:0}
      .dsp-wide .ds-video-section__information {padding-top:0}
      .dsp-wide .ds-playlist-section {
        grid-column:2; grid-row:2 / 4; width:340px; min-height:480px; margin-right:24px;
      }
    }
  `;
  document.head.append(style);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "dsp-theater-button";
  button.setAttribute("aria-label", "Theater mode");
  button.setAttribute("aria-keyshortcuts", "t");
  let enabled = false;
  try { enabled = localStorage.getItem(key) === "1"; } catch { /* Session only. */ }

  let page;
  function refresh() {
    const watch = desktop.matches && /^\/spanish\/watch\/?$/.test(location.pathname);
    const player = watch && document.querySelector(".ds-watch-page .ds-video-section__player");
    const next = player && player.closest(".ds-watch-page");
    const header = next && next.querySelector(".ds-video-section__header");
    if (page && (page !== next || !header)) page.classList.remove("dsp-wide");
    if (!header) {
      if (button.parentNode) button.remove();
      page = null;
      return;
    }
    page = next;
    const host = header.querySelector(".ds-video-section__actions") || header;
    if (button.parentNode !== host) host.prepend(button);
    page.classList.toggle("dsp-wide", enabled);
    if (button.getAttribute("aria-pressed") !== String(enabled)) {
      button.setAttribute("aria-pressed", String(enabled));
      button.textContent = enabled ? "Exit theater" : "Theater mode";
      button.title = button.textContent + " (T)";
    }
  }

  function toggle() {
    if (!page?.isConnected || document.fullscreenElement) return;
    enabled = !enabled;
    try { localStorage.setItem(key, enabled ? "1" : "0"); } catch { /* Session only. */ }
    refresh();
    window.scrollTo({top:0, behavior:"instant"});
  }

  button.addEventListener("click", toggle);
  document.addEventListener("keydown", event => {
    if (!button.isConnected || event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== "t" ||
        event.target.isContentEditable || event.target.closest?.("input, textarea, select, [role=textbox]") ||
        document.querySelector('dialog[open], [aria-modal="true"]')) return;
    toggle();
  });
  let queued = false;
  function schedule() {
    if (queued || (!page && !location.pathname.startsWith("/spanish/watch"))) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; refresh(); });
  }
  desktop.addEventListener("change", schedule);
  window.addEventListener("popstate", schedule);
  new MutationObserver(schedule).observe(document.body, {childList:true, subtree:true});
  refresh();
})();

}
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
