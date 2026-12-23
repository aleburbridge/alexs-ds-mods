// After python3 build.py --chrome, run npm install --no-save --package-lock=false playwright,
// npx playwright install chromium, then node tests/chrome.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const extension = path.resolve(__dirname, "../dist/chrome");
const userId = "a".repeat(24);
const dreaming = "https://app.dreaming.com";
const video = "https://www.youtube.com/watch?v=sampleVideo";
const responses = {
  "/api/user": {user: {userId, cumulativeWatchTimes: {es: 3720}}},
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
    await context.route("https://**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.url() === video) return route.fulfill({contentType: "text/html", body: `
        <div id="player"><video preload="metadata" src="/sample.wav"></video></div>
        <div id="below"><h1>Sample</h1><div id="top-level-buttons-computed"><span>Like</span></div></div>`});
      if (url.href === "https://www.youtube.com/sample.wav") {
        return route.fulfill({contentType: "audio/wav", body: audio()});
      }
      if (url.origin !== dreaming) return route.abort();
      if (responses[url.pathname]) return route.fulfill({json: responses[url.pathname]});
      if (url.pathname === "/api/externalTime" && request.method() === "POST") {
        posts.push(request.postDataJSON());
        return route.fulfill({status: 204});
      }
      return route.fulfill({contentType: "text/html", body: `
        <script>localStorage.setItem("token", "test-session")</script>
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
    const ds = await context.newPage();
    await ds.goto(dreaming + "/spanish/progress");
    await ds.getByText("1h 2m").waitFor();
    await ds.getByText("48h 58m").waitFor();
    await ds.getByText("2h", {exact:true}).waitFor();
    const days = ds.getByTestId("your-activity-calendar").locator('[role="button"] > span');
    assert.deepEqual(await days.evaluateAll(spans =>
      spans.map(day => getComputedStyle(day, "::after").content)), ["none", '"0m"', "none"]);
    // Dreaming can redraw just the projection without replacing the total.
    await ds.getByText("48h 58m").evaluate(el => el.firstChild.data = "49 hrs");
    await ds.getByText("48h 58m").waitFor();
    await ds.evaluate(() => {
      history.pushState({}, "", "/spanish/watch");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await ds.getByText("1 hr", {exact:true}).waitFor();
    await ds.getByText("49 hrs").waitFor();
    await ds.goto(dreaming + "/spanish/user/me/achievements");
    await ds.locator(".dsp-meter").getByText("1 / 10").waitFor();
    await ds.goto(dreaming + "/spanish/watch");
    await ds.getByRole("button", {name: "Theater mode"}).click();
    await ds.locator(".ds-watch-page.dsp-wide").waitFor();

    await options.bringToFront();
    await options.locator("#lookup").click();
    await options.getByText(/ID found/).waitFor();
    assert.equal(await options.locator("#userId").inputValue(), userId);
    await options.locator("#save").click();
    await options.locator("#connected").waitFor();
    assert.equal(posts.length, 0);
    // Logging must also work when the worker needs to open its own Dreaming tab.
    await ds.close();

    const yt = await context.newPage();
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
    await waitForControl("button", "Log to Dreaming Spanish · 0:02");
    await yt.keyboard.press("Tab");
    await yt.keyboard.press("Enter");
    await waitForControl("link", "Logged 0:02");
    await yt.reload();
    await waitForControl("link", "Logged 0:02");
    assert.equal(posts.length, 1);
    assert.equal(posts[0].timeSeconds, 2);
    assert.equal(posts[0].externalVideoUrl, video);
    console.log("PASS Chrome progress, badges, theater mode, account setup, logging and saved state after reload");
  } finally {
    await context.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
