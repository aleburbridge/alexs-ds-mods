// Run after python3 build.py --userscripts. Simulate Violentmonkey storage and Dreaming tabs.
const assert = require("node:assert/strict");
const { webcrypto, createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../dist/userscripts/logger.user.js"), "utf8");
const values = new Map();
const posts = [];
const calls = [];
let limited = false;
let session = "mock-session", afterPost;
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
    location, URL, crypto: webcrypto, TextEncoder, AbortSignal,
    setInterval(callback) { tab.tick = callback; },
    PerformanceObserver: class {
      constructor(callback) { tab.resource = path => callback({getEntries: () => [{name: location.origin + path}]}); }
      observe() {}
    },
    Date: class extends Date { constructor() { super(now); } static now() { return now.getTime(); } },
    navigator: {locks: {request(name, callback) { return lock = lock.then(callback); }}},
    window: {addEventListener() {}},
    localStorage: {getItem() {
      assert.equal(location.origin, "https://app.dreaming.com");
      return signedIn && session;
    }},
    document: {readyState: "loading", addEventListener(event, callback) {
      if (event === "visibilitychange") tab.update = callback;
      tab[event] = callback;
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
      assert.equal(options.headers.Authorization, "Bearer " + session);
      calls.push(new URL(target).pathname);
      if (new URL(target).pathname === "/api/user" && !options.method) {
        return {ok: true, json: async () => ({user: {userId: signedIn, dailyGoals: {es: 1800}}})};
      }
      if (new URL(target).pathname === "/api/dayWatchedTime" && !options.method) {
        return {ok: true, json: async () => ({dayWatchedTime: {timeSeconds: seconds}})};
      }
      assert.equal(target, "https://app.dreaming.com/api/externalTime?language=es");
      assert.equal(options.method, "POST");
      if (limited) return {status: 429, headers: {get: () => "120"}};
      posts.push(JSON.parse(options.body));
      afterPost?.();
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
  const otherTab = openTab("https://www.youtube.com/watch?v=" + other.videoId);
  lost = true;
  await otherTab.send(other);
  await lock;
  assert.equal((await otherTab.send({...other, action:"status"})).status, "uncertain");
  lost = false;
  await otherTab.send({...other, seconds: 60});
  await lock;
  assert.deepEqual(posts[1], posts[2]);
  assert.equal(posts.length, 3);

  first.close();
  second.close();
  await openTab("https://www.youtube.com/watch?v=lastVideo12").send({...video, videoId: "lastVideo12"});
  now = new Date(2026, 11, 24, 12);
  openTab(url);
  const nextDay = openTab(dreaming);
  await nextDay.update();
  assert.equal(posts.length, 4);
  assert.equal(posts[3].date, "2026-12-23");
  nextDay.close();

  const postUrl = "https://www.patreon.com/Example/posts/spanish-video-123456789";
  const post = openTab(postUrl + "?token=private-link&post_id=987654321#comments");
  const entry = {...video, videoId: "patreon:123456789", seconds: 2673};
  assert.equal(await post.send(video), undefined);
  assert.equal(await post.send({...entry, videoId: "patreon:987654321"}), undefined);
  assert.equal((await post.send(entry)).status, "queued");
  assert(!JSON.stringify([...values]).includes("private-link"));
  const alias = openTab("https://www.patreon.com/posts/123456789");
  assert.equal((await alias.send({...entry, seconds: 60})).seconds, 2673);
  const active = openTab(dreaming);
  await active.update();
  assert.equal(posts.length, 5);
  assert.equal(posts[4].externalVideoUrl, postUrl);
  assert.equal(posts[4].timeSeconds, 2673);
  assert.equal((await alias.send(entry)).status, "saved");
  function expectCalls(...expected) {
    assert.deepEqual(calls.splice(0), expected);
  }
  const user = "/api/user", day = "/api/dayWatchedTime", save = "/api/externalTime";
  const advance = seconds => { now = new Date(+now + seconds * 1000); };
  calls.length = 0;
  for (let i = 0; i < 60; i++) {
    advance(60);
    await active.tick();
  }
  expectCalls();
  active.timeupdate();
  await active.tick();
  expectCalls(user, day);
  advance(60);
  active.resource("/api/watchedVideo");
  await active.tick();
  await active.pause();
  await active.update();
  expectCalls(day);
  active.resource("/api/setDailyGoal");
  await lock;
  expectCalls(user, day);

  const tab2 = openTab(dreaming), tab3 = openTab(dreaming);
  advance(1);
  await lock;
  expectCalls(user, day);
  advance(61);
  await alias.send({...entry, action: "watchProgress"});
  await lock;
  expectCalls(day);

  const queue = id => openTab("https://www.youtube.com/watch?v=" + id)
    .send({...video, videoId:id});
  limited = true;
  await queue("rateLimited");
  await lock;
  expectCalls(user, save);
  advance(61);
  await Promise.all([active.tick(), tab2.update(), tab3.tick()]);
  expectCalls();
  limited = false;
  advance(60);
  await Promise.all([active.tick(), tab2.tick(), tab3.tick()]);
  expectCalls(user, save, day);
  active.close();
  tab2.close();
  tab3.close();

  await queue("batchVideo1");
  await queue("batchVideo2");
  await queue("batchVideo3");
  const batch = openTab(dreaming);
  await lock;
  expectCalls(user, save, save, save, day);
  batch.close();

  await queue("switchTest1");
  await queue("switchTest2");
  afterPost = () => { session = "changed"; signedIn = "b".repeat(24); };
  const switched = openTab(dreaming);
  await lock;
  expectCalls(user, save);
  afterPost = null;
  await switched.update();
  expectCalls(user, day);
  assert.equal(await send(progress), "account");
  signedIn = account;
  session = "mock-session";
  await switched.update();
  expectCalls(user, save, day);
  now = new Date(2026, 11, 25, 3, 59);
  await switched.tick();
  expectCalls();
  advance(60);
  await switched.tick();
  expectCalls(user, day);
  assert.equal((await send(progress)).seconds, seconds);
  assert(!JSON.stringify([...values]).includes("mock-session"));
  console.log("PASS idle and playback budgets, shared refresh, Retry-After, batch writes, session change and 4 a.m. reset");
  console.log("PASS YouTube and Patreon queues, clean links, account checks, duplicate prevention, retry and overnight sync");
}

test().catch(error => { console.error(error); process.exitCode = 1; });
