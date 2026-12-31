// Run after python3 build.py --userscripts with the Playwright setup from chrome.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");

const source = fs.readFileSync(path.join(__dirname, "../dist/userscripts/logger.user.js"), "utf8");
const dreaming = "https://app.dreaming.com";

async function test() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => route.fulfill({contentType: "text/html", body: `
      <p data-testid="daily-goal-minutes">89/120 min</p>
      <div class="ds-watch-page"><div class="ds-video-section__header"></div>
        <div class="ds-video-section__player"></div></div>
      <div id="below"><h1>Example</h1><div id="top-level-buttons-computed"><span>Like</span></div></div>`}));
    await page.addInitScript({content: `
      const values = new Map(); window.commands = [];
      const GM_getValue = key => values.get(key);
      const GM_setValue = (key, value) => values.set(key, value);
      const GM_listValues = () => [...values.keys()];
      const GM_deleteValue = key => values.delete(key);
      const GM_addValueChangeListener = () => {};
      const GM_registerMenuCommand = label => window.commands.push(label);
      ${source}
    `});
    await page.goto(dreaming + "/spanish/watch");
    await page.getByText("1h 29m / 2h", {exact:true}).waitFor();
    await page.getByRole("button", {name:"Theater mode"}).click();
    await page.locator(".ds-watch-page.dsp-wide").waitFor();
    assert.deepEqual(await page.evaluate(() => window.commands), ["Use this Dreaming account"]);
    assert.equal(await page.locator("#dreaming-spanish-logger").count(), 0);

    await page.goto("https://www.youtube.com/watch?v=sampleVideo");
    await page.locator("#dreaming-spanish-logger").waitFor();
    assert.equal(await page.locator("#dsp-tracker-style, #dsp-theater-style").count(), 0);
    await page.route("https://www.patreon.com/**", route => route.fulfill({contentType: "text/html", body: `
      <main><iframe tabindex="-1" src="https://www.youtube-nocookie.com/embed/sampleVideo?autoplay=1"></iframe>
      <h1>Video post</h1></main>`}));
    await page.goto("https://www.patreon.com/Example/posts/embedded-video-123456789?collection=123");
    await page.locator("h1 + #dreaming-spanish-logger").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS combined userscript at document-start, daily goal, theater and YouTube controls");
  } finally {
    await browser.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
