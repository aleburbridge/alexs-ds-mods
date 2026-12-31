// After python3 build.py --chrome, run npm install --no-save --package-lock=false playwright,
// npx playwright install chromium, then node tests/chrome.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const extension = path.resolve(__dirname, "../dist/chrome");
const userId = "a".repeat(24);
const session = "mock." + Buffer.from(JSON.stringify({id:userId})).toString("base64url") + ".session";
const dreaming = "https://app.dreaming.com";
const video = "https://www.youtube.com/watch?v=sampleVideo";
const patreon = "https://www.patreon.com/Example/posts/spanish-video-123456789";
const responses = {
  "/api/user": {user: {userId, cumulativeWatchTimes: {es: 3720}, dailyGoals: {es: 7200, fr: 1200}}},
  "/api/dayWatchedTime": {dayWatchedTime: {timeSeconds: 5371}},
  "/api/userProfile": {userId, achievements: [{slug: "beginner", type: "SERIES_BEGINNER"}]},
  "/videos/prod/es.json": {videos: [{_id: "episode", seriesId: 1, level: "beginner", duration: 60}]},
  "/api/watchedVideo": {full: true, watchedVideos: [{videoId: "episode", watched: true}]},
  "/api/series": {series: [{_id: 1, level: "beginner", numberOfEpisodes: 1}]}
};

// A silent, two-second WAV gives the real media element a duration.
function audio() {
  const data = Buffer.alloc(16000 + 44, 128);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  Buffer.from("1000000001000100401f0000401f000001000800", "hex").copy(data, 16);
  data.write("data", 36);
  data.writeUInt32LE(data.length - 44, 40);
  return data;
}

async function test() {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", executablePath: process.env.CHROME_PATH,
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension]
  });
  context.setDefaultTimeout(6000);
  try {
    const posts = [];
    const reads = [];
    function count(path) { return reads.filter(read => read === path).length; }
    await context.route("https://**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.url() === video || request.url() === "https://www.youtube.com/watch?v=otherVideo1") return route.fulfill({contentType: "text/html", body: `
        <div id="player"><video preload="metadata" src="/sample.wav"></video></div>
        <div id="below"><h1><span>Sample</span></h1><div id="top-level-buttons-computed"><span>Like</span></div></div>`});
      if (url.origin === "https://www.patreon.com" && url.pathname !== "/sample.wav") {
        return route.fulfill({contentType: "text/html", body: `
          <main>
            <div id="player"><button tabindex="-1" aria-label="Play"></button><span>44:25 / 44:33</span></div>
            <h1>Spanish video</h1>
            <section><h3>Related post</h3><video preload="metadata" src="/sample.wav"></video></section>
          </main>`});
      }
      if (url.href === "https://www.youtube.com/sample.wav" || url.href === "https://www.patreon.com/sample.wav") {
        return route.fulfill({contentType: "audio/wav", body: audio()});
      }
      if (url.origin !== dreaming) return route.abort();
      if (responses[url.pathname]) {
        reads.push(url.pathname);
        return route.fulfill({json: responses[url.pathname]});
      }
      if (url.pathname === "/api/externalTime" && request.method() === "POST") {
        posts.push(request.postDataJSON());
        responses["/api/dayWatchedTime"].dayWatchedTime.timeSeconds += posts.at(-1).timeSeconds;
        return route.fulfill({status: 204});
      }
      return route.fulfill({contentType: "text/html", body: `
        <script>localStorage.setItem("token", "${session}")</script>
        <p data-testid="daily-goal-minutes" aria-hidden="true"></p>
        <script>
          document.querySelector('[data-testid="daily-goal-minutes"]').append("89", "/", "120", " min");
        </script>
        <div data-testid="your-activity-card">
          <div data-testid="your-activity-calendar">
            <div role="gridcell"><div role="button"><span>1<span>120m</span></span></div></div>
            <div role="gridcell"><div role="button"><span>2</span></div></div>
            <div role="gridcell"><div role="button" data-disabled><span>3</span></div></div>
          </div>
        </div>
        <div data-testid="overall-progression-card">
          <p data-testid="total-input-time">1 hr</p>
          <div class="ds-overall-progression-card__info">
            <p class="ds-overall-progression-card__info-label--sm">0 hr</p>
            <p class="ds-overall-progression-card__info-label--sm">50 hrs</p>
          </div>
          <div class="ds-overall-progression-card__projection-card-bottom">
            <p>Hours to level 2</p>
            <p class="ds-overall-progression-card__projection-card-label-4">49 hrs</p>
          </div>
        </div>
        <a class="ds-profile-achievements-group-card__item" href="/spanish/user/me/achievements/beginner"></a>
        <div class="ds-watch-page"><div class="ds-video-section__header"></div>
          <div class="ds-video-section__player"></div></div>`});
    });

    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const options = await context.newPage();
    await options.goto(new URL("options.html", worker.url()).href);
    const yt = await context.newPage();
    await yt.bringToFront();
    await yt.goto(video);
    // The logger uses a closed shadow root. Check what Chrome exposes to
    // screen readers and use keyboard input to activate the first button.
    const client = await context.newCDPSession(yt);
    async function waitForControl(role, name) {
      const deadline = Date.now() + 6000;
      do {
        const {nodes} = await client.send("Accessibility.getFullAXTree");
        if (nodes.some(n => n.role.value === role && n.name?.value.startsWith(name) &&
            !n.properties?.some(p => p.name === "disabled" && p.value.value))) return;
        await delay(50);
      } while (Date.now() < deadline);
      assert.fail("Missing control: " + name);
    }
    await waitForControl("link", "Sync DS");
    assert.equal(await yt.locator("h1").textContent(), "Sample");
    const ds = await context.newPage();
    await ds.goto(dreaming + "/spanish/progress");
    await ds.getByText("1h 2m").waitFor();
    const dailyGoal = ds.getByTestId("daily-goal-minutes");
    await ds.getByText("1h 29m / 2h", {exact:true}).waitFor();
    await yt.bringToFront();
    await waitForControl("status", "Dreaming Spanish today · 89m of 120m");
    await waitForControl("button", "Set up Dreaming Spanish");
    assert.equal(posts.length, 0);
    await ds.bringToFront();
    await ds.getByText("48h 58m").waitFor();
    await ds.getByText("2h", {exact:true}).waitFor();
    const days = ds.getByTestId("your-activity-calendar").locator('[role="button"] > span');
    assert.deepEqual(await days.evaluateAll(spans =>
      spans.map(day => getComputedStyle(day, "::after").content)), ["none", '"0m"', "none"]);
    assert.equal(count("/api/user"), 1, "The daily badge and Progress should share a profile");
    assert.equal(count("/api/dayWatchedTime"), 1);
    // Dreaming can redraw just the projection without replacing the total.
    await ds.getByText("48h 58m").evaluate(el => el.firstChild.data = "49 hrs");
    await ds.getByText("48h 58m").waitFor();
    assert.equal(count("/api/user"), 1, "A React redraw should reuse the profile");
    await ds.evaluate(() => {
      history.pushState({}, "", "/spanish/watch");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await ds.getByText("1 hr", {exact:true}).waitFor();
    await ds.getByText("49 hrs").waitFor();
    // The header stays mounted during navigation and React updates one number at a time.
    await dailyGoal.evaluate(el => el.firstChild.data = "125");
    await ds.getByText("2h 5m / 2h", {exact:true}).waitFor();
    await dailyGoal.evaluate(el => el.childNodes[2].data = "135");
    await ds.getByText("2h 5m / 2h 15m", {exact:true}).waitFor();
    await dailyGoal.evaluate(el => el.textContent = "0/45 min");
    await ds.getByText("0m / 45m", {exact:true}).waitFor();
    await ds.goto(dreaming + "/spanish/user/me/achievements");
    await ds.locator(".dsp-meter").getByText("1 / 10").waitFor();
    assert.equal(count("/api/user"), 2);
    async function revisitBadges(expected) {
      await ds.evaluate(() => {
        history.pushState({}, "", "/spanish/watch");
        dispatchEvent(new PopStateEvent("popstate"));
      });
      await ds.locator(".dsp-meter").waitFor({state: "detached"});
      await ds.evaluate(() => {
        history.back();
      });
      await ds.locator(".dsp-meter").getByText(expected).waitFor();
    }
    await revisitBadges("1 / 10");
    assert.equal(count("/api/watchedVideo"), 1);
    assert.equal(count("/api/userProfile"), 1);
    responses["/api/watchedVideo"].watchedVideos[0].watched = false;
    await ds.evaluate(() => document.dispatchEvent(new Event("pause")));
    await revisitBadges("0 / 10");
    assert.equal(count("/api/watchedVideo"), 2);
    assert.equal(count("/api/series"), 1);
    assert.equal(count("/videos/prod/es.json"), 1);
    await ds.goto(dreaming + "/spanish/watch");
    await ds.getByRole("button", {name: "Theater mode"}).click();
    await ds.locator(".ds-watch-page.dsp-wide").waitFor();

    responses["/api/user"].user.dailyGoals.es = 1800;
    responses["/api/dayWatchedTime"] = {dayWatchedTime: {timeSeconds: 1079}};
    await options.bringToFront();
    await options.locator("#lookup").click();
    await options.getByText(/ID found/).waitFor();
    assert.equal(await options.locator("#userId").inputValue(), userId);
    await options.locator("#save").click();
    await options.locator("#connected").waitFor();
    assert.equal(posts.length, 0);
    // Queue while Dreaming is closed, then sync on the next normal visit.
    await ds.close();

    let opened = 0;
    context.on("page", () => opened++);
    await yt.bringToFront();
    await yt.goto(video);
    await waitForControl("button", "Log to Dreaming Spanish · 0:02");
    await waitForControl("status", "Dreaming Spanish today · 17m of 30m");
    const badge = yt.locator("h1 > #dreaming-spanish-progress:first-child");
    await badge.waitFor();
    assert.equal(await yt.locator("h1").textContent(), "Sample");
    assert.equal(posts.length, 0);
    await yt.locator("h1").evaluate(el => el.textContent = "Sample");
    await badge.waitFor();
    assert.equal(opened, 0, "Viewing progress must not open any tabs");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("link", "Queued 0:02");
    await yt.reload();
    await waitForControl("link", "Queued 0:02");
    await waitForControl("status", "Dreaming Spanish today · 17m of 30m");
    assert.equal(posts.length, 0);
    assert.equal(opened, 0, "Logging must not open any tabs");
    const reopened = await context.newPage();
    await reopened.goto(dreaming + "/spanish/progress");
    await reopened.bringToFront();
    await waitForControl("link", "Logged 0:02");
    await yt.bringToFront();
    await waitForControl("status", "Dreaming Spanish today · 18m of 30m");
    assert.equal(posts[0].description, "Sample");
    assert.equal(opened, 1, "Only the manually opened Dreaming tab exists");
    responses["/api/dayWatchedTime"].dayWatchedTime.timeSeconds = 3659;
    await reopened.bringToFront();
    await reopened.reload();
    await yt.bringToFront();
    await waitForControl("status", "Dreaming Spanish today · 60m of 30m");
    await yt.reload();
    await waitForControl("link", "Logged 0:02");
    await waitForControl("status", "Dreaming Spanish today · 60m of 30m");
    await yt.evaluate(() => {
      history.pushState({}, "", "/");
      document.dispatchEvent(new Event("yt-navigate-finish"));
    });
    await badge.waitFor({state: "detached"});
    delete responses["/api/user"].user.dailyGoals.es;
    await reopened.bringToFront();
    await reopened.reload();
    await yt.bringToFront();
    await yt.goto(video);
    await waitForControl("status", "Dreaming Spanish today · 60m · No daily goal set");
    assert.equal(posts.length, 1);
    assert.equal(posts[0].timeSeconds, 2);
    assert.equal(posts[0].externalVideoUrl, video);
    // With Dreaming already open the entry syncs straight away in that tab.
    await yt.goto("https://www.youtube.com/watch?v=otherVideo1");
    await waitForControl("button", "Log to Dreaming Spanish · 0:02");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("link", "Logged 0:02");
    await waitForControl("status", "Dreaming Spanish today · 61m · No daily goal set");
    assert.equal(posts.length, 2);

    await yt.goto(patreon + "?token=private-link&utm_source=email#comments");
    const logger = yt.locator("h1 + #dreaming-spanish-logger");
    await logger.waitFor();
    await waitForControl("status", "Dreaming Spanish today · 61m");
    await waitForControl("button", "Log to Dreaming Spanish · 44:00");
    assert.equal(posts.length, 2);
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("button", "Exact length · 44:33");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("button", "Log to Dreaming Spanish · 44:25");
    await yt.keyboard.press("Enter");
    await waitForControl("link", "Logged 44:25");
    assert.equal(posts.length, 3);
    assert.equal(posts[2].description, "Spanish video");
    assert.equal(posts[2].externalVideoUrl, patreon);
    assert.equal(posts[2].timeSeconds, 2665);
    await yt.goto("https://www.patreon.com/posts/123456789");
    await waitForControl("link", "Logged 44:25");
    await yt.evaluate(() => {
      history.pushState({}, "", "/Example/posts/new-post-987654321");
      document.querySelector("#player").innerHTML = '<video preload="metadata" src="/sample.wav"></video>';
    });
    await waitForControl("button", "Log to Dreaming Spanish · 0:02");
    await yt.locator("#player").evaluate(el => el.remove());
    await logger.waitFor({state: "detached"});
    await yt.goto("https://www.patreon.com/Example/posts");
    assert.equal(await logger.count(), 0);
    assert.equal(posts.length, 3);
    assert.equal(opened, 1);
    // Populate the site's origin in the page world. Test the packaged
    // content scripts against real IndexedDB across full document loads.
    await reopened.bringToFront();
    assert.equal(await reopened.evaluate(async () =>
      (await indexedDB.databases()).some(db => db.name === "react_query_offline_db")), false);
    async function seedCache(partial = false) {
      await reopened.evaluate(({userId, partial}) => new Promise((resolve,reject) => {
        const now = Date.now();
        const date = new Date(now);
        if (date.getHours() < 4) date.setDate(date.getDate()-1);
        const day = [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),
          String(date.getDate()).padStart(2,"0")].join("-");
        const queries = [];
        function add(queryKey,data,age = 0) {
          queries.push({queryKey,state:{data,status:"success",dataUpdatedAt:now-age}});
        }
        add(["userState"], {userId, cumulativeWatchTimes:{es:7200}, dailyGoals:{es:3600},
          externalTimeSummary:{es:{timeSeconds:300}}});
        add(["dayWatchedTimeState", day, "es"], {date:day,timeSeconds:1234}, partial ? 61000 : 0);
        add(["userProfileState",userId,"es"], {userId,achievements:[{slug:"beginner",type:"SERIES_BEGINNER"}]});
        add(["videosState","es"], {videos:[{_id:"episode",duration:60,seriesId:1,level:"beginner",guides:["Ana"]}],
          guidesDictionary:{Ana:{name:"Ana",country:"Spain"}}});
        add(["seriesState","es"], {series:[{_id:1,title:"Sample",level:"beginner",numberOfEpisodes:1}]});
        add(["watchedVideosState","es"], {episode:{videoId:"episode",watched:true}});
        if (!partial) add(["watchedVideosSyncedAtState","es"], new Date(now).toISOString());
        const request = indexedDB.open("react_query_offline_db",1);
        request.onupgradeneeded = () => request.result.createObjectStore("queries",{autoIncrement:true});
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("queries","readwrite");
          tx.objectStore("queries").put({buster:"v8",_id:1,timestamp:now,state:{queries}},1);
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
      }), {userId,partial});
    }
    async function waitForSeconds(seconds) {
      const deadline = Date.now() + 6000;
      do {
        const actual = await options.evaluate(async () => (await chrome.storage.local.get("today")).today?.seconds);
        if (actual === seconds) return;
        await delay(25);
      } while (Date.now() < deadline);
      assert.fail("Missing synced total: " + seconds);
    }
    await seedCache();
    reads.length = 0;
    await reopened.goto(dreaming + "/spanish/progress");
    await reopened.getByText("2h 5m").waitFor();
    await waitForSeconds(1234);
    await reopened.goto(dreaming + "/spanish/user/me/achievements");
    await reopened.locator(".dsp-meter").getByText("1 / 10").waitFor();
    assert.deepEqual(reads, [], "Warm native cache should cover progress and badges");
    await seedCache(true);
    await reopened.reload();
    await reopened.locator(".dsp-meter").getByText("0 / 10").waitFor();
    await waitForSeconds(responses["/api/dayWatchedTime"].dayWatchedTime.timeSeconds);
    assert.deepEqual(reads.sort(), ["/api/dayWatchedTime","/api/watchedVideo"]);
    // A fresh native snapshot must never authorize a write or overwrite
    // its server-confirmed result, even if the tab reloads right away.
    await seedCache();
    reads.length = 0;
    const loggedSeconds = responses["/api/dayWatchedTime"].dayWatchedTime.timeSeconds + 42;
    await options.evaluate(async () => {
      const {account} = await chrome.storage.local.get("account");
      await chrome.storage.local.set({"log/cache-test":{account,queued:true,pending:{timeSeconds:42}}});
    });
    await waitForSeconds(loggedSeconds);
    assert.equal(posts.length,4);
    assert.deepEqual(reads,["/api/user","/api/dayWatchedTime"]);
    await options.evaluate(() => chrome.storage.local.remove("today"));
    await reopened.goto(dreaming + "/spanish/progress");
    await reopened.getByText("1h 2m").waitFor();
    await waitForSeconds(loggedSeconds);
    assert.equal(count("/api/dayWatchedTime"), 2);
    // Cross-origin YouTube players on Patreon have no clock in the post DOM.
    await yt.bringToFront();
    const embeddedPost = "https://www.patreon.com/Example/posts/embedded-video-987654321";
    await yt.goto(embeddedPost + "?collection=123");
    await yt.evaluate(() => {
      const frame = document.createElement("iframe");
      frame.tabIndex = -1;
      frame.src = "https://www.youtube-nocookie.com/embed/sampleVideo?autoplay=1";
      document.querySelector("#player").replaceWith(frame);
    });
    await waitForControl("button", "Log to Dreaming Spanish · Set time");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("textbox", "Duration in minutes");
    await yt.keyboard.type("0:00");
    await yt.keyboard.press("Enter");
    for (let i = 0; i < 4; i++) await yt.keyboard.press("Backspace");
    await yt.keyboard.type("1:04:33");
    await yt.keyboard.press("Enter");
    await waitForControl("button", "Log to Dreaming Spanish · 1:04:33");
    assert.equal(posts.length, 4);
    await yt.keyboard.press("Enter");
    await waitForControl("link", "Logged 1:04:33");
    assert.equal(posts.length, 5);
    assert.equal(posts[4].timeSeconds, 3873);
    assert.equal(posts[4].externalVideoUrl, embeddedPost);
    await yt.evaluate(() => document.querySelector("main").append(document.querySelector("iframe")));
    await logger.waitFor({state:"detached"});
    console.log("PASS Patreon YouTube embeds, manual duration and related video exclusion");
    console.log("PASS native IndexedDB reuse and selective API fallbacks");
    console.log("PASS Chrome progress, badges, theater mode, account setup and tab-free YouTube and Patreon logging");
  } finally {
    await context.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
