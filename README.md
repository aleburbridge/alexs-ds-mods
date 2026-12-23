# 🇪🇸 Alex's DS mods

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Features

- “Log to Dreaming Spanish” button on YouTube
- Theater mode on the Dreaming Spanish video player (with a `T` shortcut)
- Total input time and time to the next level in hours + minutes
- Calendar input time in hours + minutes (instead of just minutes 🙄)
- Separate calendar blocks with more space for watch times
- Badge progress bars, counts and challenge goals
- Completed series by level, with guides and episode counts 
- Series suggestions ranked by time left (on the badges page)
- Automatic Violentmonkey updates from GitHub

## Screenshots

### Overall progression

<table>
  <tr>
    <th>Before</th>
    <th>After</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/progress-before.png" width="373" alt="Total input time of 125 hrs and 25 hrs to level 3"></td>
    <td valign="top"><img src="docs/screenshots/progress-after.png" width="373" alt="Total input time of 125h 32m and 24h 28m to level 3"></td>
  </tr>
</table>

### Activity calendar

<table>
  <tr>
    <th>Before</th>
    <th>After</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/calendar-before.png" width="360" alt="Connected calendar days with watch time in minutes, including 115m on December 1"></td>
    <td valign="top"><img src="docs/screenshots/calendar-after.png" width="386" alt="Separate calendar days with watch time in hours and minutes, including 1h 55m on December 1"></td>
  </tr>
</table>

### Badges page

<table>
  <tr>
    <th>Before</th>
    <th>After</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/badges-before.png" width="414" alt="Original badges page showing series, countries, teachers, and challenges"></td>
    <td valign="top"><img src="docs/screenshots/badges-after.png" width="333" alt="Badges page with progress bars, counts, completion marks, and challenge goals"></td>
  </tr>
</table>

### Beginner series

<table>
  <tr>
    <th>Before</th>
    <th>After</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/series-before.png" width="373" alt="Finding Your Feet badge confirming completion of ten Beginner series"></td>
    <td valign="top"><img src="docs/screenshots/series.png" width="373" alt="Finding Your Feet badge with a full 10/10 progress bar and a list of completed Beginner series with episode counts"></td>
  </tr>
</table>

### Theater mode

![Dreaming Spanish video in the wider player with the Exit theater button below](docs/screenshots/theater-mode.png)

### YouTube logging

<p align="center">
  <img src="docs/screenshots/youtube.svg" width="749" alt="Log to Dreaming Spanish button and duration menu outlined in yellow below a YouTube video">
</p>

## Setup

### Chrome

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/oxhouse-ds-mod-chrome.zip) and extract it.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

### Firefox

1. [Download the source ZIP](https://github.com/aleburbridge/alexs-ds-mods/archive/refs/heads/main.zip) and extract it.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

Firefox removes [temporary add-ons](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) when you restart it. Repeat step 2 to load the extension again.

### 🐵 Violentmonkey (Firefox - saves you from reloading the extension on every startup)

1. Install [Violentmonkey](https://violentmonkey.github.io/get-it/).
2. Open the [Dreaming tracker](https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/tracker.user.js) and optionally the [YouTube logger](https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js). Click **Install** or **Reinstall** for each script. If you used a ZIP or localhost, close any tracking tabs and use these links once to switch.
3. Close the installer tabs. In **Violentmonkey → Settings → Check for script updates**, select **Daily**. Under **Installed scripts**, click **Update all scripts** (the circular arrow) once to run the first check. Reload open Dreaming or YouTube pages after an update.
4. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). For YouTube logging, select **Use this Dreaming account** in the Violentmonkey menu on that tab and reload YouTube.

GitHub Actions publishes the scripts when their source changes on `main`. To build them locally, run `python3 build.py --userscripts`. For ZIP import, run `python3 build.py` or `python3 build.py --with-logger`.

## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.
