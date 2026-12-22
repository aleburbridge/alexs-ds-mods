// Exercise the userscript's two tabs with shared in-memory storage and a fake API.
const assert = require("node:assert/strict");
const { webcrypto, createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../userscripts/Log to Dreaming Spanish.user.js"), "utf8");
const values = new Map();
const posts = [];
let signedIn = "a".repeat(24);
let connect;

function openTab(url) {
  const context = {
    location: new URL(url),
    crypto: webcrypto, TextEncoder, AbortSignal, setTimeout,
    localStorage: { getItem: () => signedIn && "mock-session" },
    document: { readyState: "loading", addEventListener() {} },
    alert() {},
    GM_registerMenuCommand(label, callback) { connect = callback; },
    GM_getValue: key => values.get(key),
    GM_setValue: (key, value) => values.set(key, value),
    GM_listValues: () => [...values.keys()],
    GM_deleteValue: key => values.delete(key),
    GM_openInTab(target) { openTab(target); return { close() {} }; },
    async fetch(target, options) {
      if (new URL(target).pathname === "/api/user" && !options.method) {
        return { ok: true, status: 200, json: async () => ({ user: { userId: signedIn } }) };
      }
      posts.push({ target, method: options.method, entry: JSON.parse(options.body) });
      return { ok: true, status: 204 };
    }
  };
  // Call the same handler the YouTube button uses, without rendering the page.
  vm.runInNewContext(source.replace("function mount() {", "globalThis.send = sendMessage; function mount() {"), context);
  return context.send;
}

async function test() {
  const video = { action: "log", videoId: "sampleVideo", seconds: 300, title: "Example" };
  const send = openTab("https://www.youtube.com/watch?v=" + video.videoId);
  assert.equal((await send(video)).status, "setup");
  openTab("https://app.dreaming.com/spanish/progress");
  await connect();
  assert.deepEqual([...values.keys()], ["account"]);
  assert.equal(values.get("account"), createHash("sha256").update(signedIn).digest("hex"));
  assert.equal(posts.length, 0);

  signedIn = "b".repeat(24);
  assert.equal((await send(video)).status, "account");
  signedIn = null;
  assert.equal((await send(video)).status, "signin");
  assert.equal(posts.length, 0);

  signedIn = "a".repeat(24);
  assert.equal((await send(video)).status, "saved");
  assert.equal((await send(video)).status, "saved");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].target, "https://app.dreaming.com/api/externalTime?language=es");
  assert.equal(posts[0].method, "POST");
  assert.equal(posts[0].entry.timeSeconds, video.seconds);
  console.log("PASS local setup, account checks, logging and duplicate prevention");
}

test().catch(error => { console.error(error); process.exitCode = 1; });
