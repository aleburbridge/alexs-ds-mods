// Run after python3 build.py --userscripts. Simulate Violentmonkey storage and Dreaming tabs.
const assert = require("node:assert/strict");
const { webcrypto, createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../dist/userscripts/logger.user.js"), "utf8");
const values = new Map();
const posts = [];
const tabs = new Set();
const account = "a".repeat(24);
let signedIn = account, seconds = 1050, lost = false;
let lock = Promise.resolve();
let now = new Date(2026, 11, 23, 12);

function openTab(url) {
  const location = new URL(url);
  const tab = {listeners: new Map(), close() { tabs.delete(tab); }};
  tabs.add(tab);
  const context = {
    location, crypto: webcrypto, TextEncoder, AbortSignal, setInterval() {},
    Date: class extends Date { constructor() { super(now); } static now() { return now.getTime(); } },
    navigator: {locks: {request(name, callback) { return lock = lock.then(callback); }}},
    window: {addEventListener() {}},
    localStorage: {getItem() {
      assert.equal(location.origin, "https://app.dreaming.com");
      return signedIn && "mock-session";
    }},
    document: {readyState: "loading", addEventListener(event, callback) {
      if (event === "visibilitychange") tab.update = callback;
    }},
    alert() {},
    GM_registerMenuCommand(label, callback) { tab.connect = callback; },
    GM_addValueChangeListener(key, callback) { tab.listeners.set(key, callback); },
    GM_getValue: key => values.get(key),
    GM_setValue(key, value) {
      values.set(key, value);
      for (const other of tabs) other.listeners.get(key)?.();
    },
    GM_listValues: () => [...values.keys()],
    GM_deleteValue: key => values.delete(key),
    async fetch(target, options) {
      assert.equal(location.origin, "https://app.dreaming.com");
      assert.equal(new URL(target).origin, location.origin);
      assert.equal(options.headers.Authorization, "Bearer mock-session");
      if (new URL(target).pathname === "/api/user" && !options.method) {
        return {ok: true, json: async () => ({user: {userId: signedIn, dailyGoals: {es: 1800}}})};
      }
      if (new URL(target).pathname === "/api/dayWatchedTime" && !options.method) {
        return {ok: true, json: async () => ({dayWatchedTime: {timeSeconds: seconds}})};
      }
      assert.equal(target, "https://app.dreaming.com/api/externalTime?language=es");
      assert.equal(options.method, "POST");
      posts.push(JSON.parse(options.body));
      if (lost) throw Error("Lost response");
      seconds += posts.at(-1).timeSeconds;
      return {ok: true, status: 204};
    }
  };
  vm.runInNewContext(source.replace("function mount() {", "globalThis.send = handle; function mount() {"), context);
  tab.send = context.send;
  return tab;
}

async function test() {
  assert(!source.includes("GM_openInTab"));
  const video = {action: "log", videoId: "sampleVideo", seconds: 300, title: "Example"};
  const url = "https://www.youtube.com/watch?v=" + video.videoId;
  const dreaming = "https://app.dreaming.com/spanish/progress";
  const progress = {action: "watchProgress", videoId: video.videoId, cachedOnly: true};
  const yt = openTab(url);
  assert.equal(await yt.send(progress), "unsynced");
  assert.equal((await yt.send(video)).status, "connect");
  const ds = openTab(dreaming);
  await ds.update();
  assert.equal((await yt.send(progress)).seconds, 1050);
  assert.equal((await yt.send(progress)).goal, 1800);
  assert.equal(values.has("account"), false);
  assert.equal((await yt.send(video)).status, "connect");
  assert.equal(posts.length, 0);
  await ds.connect();
  assert.equal(values.get("account"), createHash("sha256").update(account).digest("hex"));
  assert.equal((await yt.send(progress)).seconds, 1050);
  ds.close();

  assert.equal((await yt.send(video)).status, "queued");
  yt.close();
  const {send} = openTab(url);
  assert.equal((await send({...video, action: "status"})).status, "queued");
  assert.equal((await send({...video, seconds: 60})).seconds, 300);
  assert.equal(posts.length, 0);

  signedIn = "b".repeat(24);
  const first = openTab(dreaming);
  await first.update();
  assert.equal(await send(progress), "account");
  signedIn = null;
  await first.update();
  assert.equal(await send(progress), "signin");
  assert.equal(posts.length, 0);

  signedIn = account;
  const second = openTab(dreaming);
  await Promise.all([first.update(), second.update()]);
  assert.equal((await send(video)).status, "saved");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].timeSeconds, 300);
  assert.equal(posts[0].externalVideoUrl, url);
  assert.equal((await send(progress)).seconds, 1350);

  const other = {...video, videoId: "otherVideo1"};
  lost = true;
  await send(other);
  await lock;
  assert.equal((await send({...other, action:"status"})).status, "uncertain");
  lost = false;
  await send({...other, seconds: 60});
  await lock;
  assert.deepEqual(posts[1], posts[2]);
  assert.equal(posts.length, 3);

  first.close();
  second.close();
  await send({...video, videoId: "lastVideo12"});
  now = new Date(2026, 11, 24, 12);
  openTab(url);
  await openTab(dreaming).update();
  assert.equal(posts.length, 4);
  assert.equal(posts[3].date, "2026-12-23");
  assert(!JSON.stringify([...values]).includes("mock-session"));
  console.log("PASS no new tabs, queued and immediate saves, account checks, duplicate prevention, retry and overnight sync");
}

test().catch(error => { console.error(error); process.exitCode = 1; });
