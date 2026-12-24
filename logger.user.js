// ==UserScript==
// @name         Log to Dreaming Spanish
// @namespace    local.dreaming.spanish
// @version      1.6.0.8
// @updateURL    https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @downloadURL  https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @description  See today’s Spanish input and log videos on YouTube and Patreon.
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

// Runs only on Dreaming. Keep the session and profile there and identify the totals by an account fingerprint.
async function readProgress() {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin) return "unavailable";
  try {
    const token = localStorage.getItem("token");
    if (!token) return "signin";
    const options = {
      headers: {Authorization: "Bearer " + token},
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
    };

    // Dreaming starts a new study day at 4 a.m. local time.
    const now = new Date();
    const zone = -now.getTimezoneOffset() / 60;
    if (now.getHours() < 4) now.setDate(now.getDate() - 1);
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
    const responses = await Promise.all([
      fetch(origin + "/api/user?timezone=" + zone, options),
      fetch(origin + "/api/dayWatchedTime?date=" + date + "&language=es", options)
    ]);
    if (responses.some(r => r.status === 401 || r.status === 403)) return "signin";
    if (responses.some(r => !r.ok)) return "unavailable";
    const [{user}, daily] = await Promise.all(responses.map(r => r.json()));
    if (!user?.userId || !daily || daily.error || token !== localStorage.getItem("token"))
      return "unavailable";
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(user.userId.toLowerCase()));
    const account = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");

    // Dreaming omits the record on days without any input.
    const seconds = daily.dayWatchedTime == null ? 0 : daily.dayWatchedTime.timeSeconds;
    const goal = user.dailyGoals?.es ?? 0;
    if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(goal) || goal < 0)
      return "unavailable";
    return {seconds, goal, account, day: now.toDateString(), checkedAt: Date.now()};
  } catch {
    return "unavailable";
  }
}

// Never substitute yesterday's totals or a different account's input.
function currentProgress(record, expected) {
  if (typeof record === "string") return record;
  const now = new Date();
  if (now.getHours() < 4) now.setDate(now.getDate() - 1);
  if (record?.day !== now.toDateString()) return "unsynced";
  if (expected && record.account !== expected) return "account";
  const {seconds, goal, checkedAt} = record;
  return {seconds, goal, checkedAt};
}

// Keep a local snapshot while the user is on Dreaming. Never store the session.
function watchDreaming(save) {
  let pending;
  function update() {
    if (!pending) pending = readProgress().then(save).finally(() => { pending = null; });
    return pending;
  }
  document.addEventListener("visibilitychange", update);
  document.addEventListener("pause", update, true);
  window.addEventListener("storage", event => {
    if (event.key === "token" || event.key === null) update();
  });
  setInterval(() => { if (!document.hidden) update(); }, 60000);
  // A restored or newly opened Dreaming tab can start hidden.
  update();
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

  async function submit(account, entry) {
    const origin = "https://app.dreaming.com";
    if (location.origin !== origin) return "unavailable";
    let posting = false;
    try {
      const token = localStorage.getItem("token");
      if (!token) return "signin";
      const options = {
        headers: {Authorization: "Bearer " + token},
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
      };
      const zone = -new Date().getTimezoneOffset() / 60;
      const profile = await fetch(origin + "/api/user?timezone=" + zone, options);
      if (!profile.ok) return "unavailable";
      const id = (await profile.json())?.user?.userId;
      if (!id || await digest(id.toLowerCase()) !== account ||
          await store.get("account") !== account || localStorage.getItem("token") !== token)
        return "account";

      posting = true;
      const response = await fetch(origin + "/api/externalTime?language=es", {
        ...options, method: "POST", body: JSON.stringify(entry)
      });
      if ([401, 403].includes(response.status)) return "signin";
      if ([400, 422].includes(response.status)) return "invalid";
      if (response.status === 429) return "limit";
      if (!response.ok) return "uncertain";
      if (response.status !== 204) {
        const data = await response.json();
        if (data?.error || data?.success === false) return "uncertain";
      }
      return "saved";
    } catch {
      return posting ? "uncertain" : "unavailable";
    }
  }

  async function drain() {
    const account = await store.get("account");
    if (!account) return;
    let saved = false;
    for (const key of await store.keys()) {
      if (!key.startsWith("log/")) continue;
      const record = await store.get(key);
      if (!record?.queued || record.account !== account) continue;
      const entry = record.pending;
      const status = await submit(account, entry);
      if (status === "saved") {
        await store.set(key, {saved: true, seconds: entry.timeSeconds});
        saved = true;
      } else if (status === "invalid") {
        await store.set(key, {error: status});
      } else if (status === "uncertain") {
        // Require an explicit retry with the same idempotency key after a lost response.
        await store.set(key, {pending: entry});
      } else {
        // Signed out, wrong account, offline or rate-limited. Try again on a later sync.
        break;
      }
    }
    if (saved) await store.set("today", await readProgress());
  }

  function flush() {
    if (location.origin !== "https://app.dreaming.com") return;
    // Multiple Dreaming tabs can be notified of the same entry.
    return navigator.locks.request("alexs-ds-mods/logs", drain);
  }

  async function prune() {
    const today = "log/" + localDay() + "/";
    for (const key of await store.keys()) {
      if (key.startsWith("log/") && !key.startsWith(today) && !(await store.get(key))?.queued)
        await store.remove(key);
    }
  }

  return {handle, flush, prune};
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
    const elapsed = format(Math.floor(seconds));
    const target = goal % 60 ? format(goal) : goal / 60 + "m";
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
    const time = format(state.custom || defaultSeconds(state.length));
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

    log.title = setup ? "Set up Dreaming Spanish" : reason || "Log " + format(seconds) + " to Dreaming Spanish today";
    edit.hidden = setup || !seconds || locked || waiting;
    full.textContent = "Exact length · " + format(length);
    edit.setAttribute("aria-label", "Change time to log, currently " + format(seconds));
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
    if (!video) return;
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
      if (!state.locked && !reason && state.custom > length && state.status !== "saved") state.custom = 0;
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
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > state.length) {
      hint.textContent = "Enter 0:01 to " + format(state.length) + " (mm:ss or h:mm:ss).";
      return;
    }
    state.custom = seconds;
    closeEditor();
    render();
    log.focus();
  }
  edit.onclick = () => {
    if (!editor.hidden) return closeEditor();
    heading.textContent = "Dreaming Spanish · " + format(state.custom || defaultSeconds(state.length));
    help.hidden = true;
    message.textContent = "";
    editor.hidden = false;
    edit.setAttribute("aria-expanded", "true");
    input.value = format(state.custom || defaultSeconds(state.length));
    position.disabled = !(metadata()?.video?.currentTime >= 0.5);
    openPanel();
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
    if (event.key === "Enter" && event.target === input) apply.click();
  });
  log.onclick = async event => {
    if (!event.isTrusted || !host.isConnected || log.disabled || !state || state.status === "saved" || state.status === "queued") return;
    if (state.status === "setup") {
      await sendMessage({action: "setup", videoId: state.id});
      return;
    }
    const data = metadata();
    if (data?.id !== state.id || data.reason || state.day !== new Date().toDateString() ||
        data.length !== state.length || state.custom > data.length) return refresh();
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
  // Progress is read-only. Only submitting log entries needs an explicitly linked account.
  const sync = watchDreaming(async today => {
    GM_setValue("today", today);
    if (today.account && today.account === GM_getValue("account")) await logger.flush();
  });
  GM_addValueChangeListener("refresh", sync);
  GM_addValueChangeListener("enqueue", logger.flush);
  GM_registerMenuCommand("Use this Dreaming account", async () => {
    const today = await readProgress();
    if (!today.account) {
      alert("Couldn’t read your Dreaming account. Sign in and try again.");
      return;
    }
    GM_setValue("today", today);
    GM_setValue("account", today.account);
    await logger.flush();
    alert("Dreaming account connected.");
  });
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
function mount() {
  mountVideoLogger(handle, (refresh, progressChanged, receiptChanged) => {
    GM_addValueChangeListener("account", refresh);
    GM_addValueChangeListener("today", progressChanged);
    GM_addValueChangeListener("receipt", receiptChanged);
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
else mount();
})();
