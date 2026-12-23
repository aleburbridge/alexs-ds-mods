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
- One ZIP for both Violentmonkey scripts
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

### Intermediate series

<table>
  <tr>
    <th>Before</th>
    <th>After</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/series-before.png" width="373" alt="Locked In the Flow badge with a goal of 10 Intermediate series"></td>
    <td valign="top"><img src="docs/screenshots/series.png" width="373" alt="In the Flow badge showing 8 of 10 Intermediate series completed and suggestions ranked by time left"></td>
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

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip) and extract it.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

### Firefox

1. [Download the source ZIP](https://github.com/aleburbridge/alexs-ds-mods/archive/refs/heads/main.zip) and extract it.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

Firefox removes [temporary add-ons](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) when you restart it. Repeat step 2 to load the extension again.

### 🐵 Violentmonkey (Firefox)

In [Violentmonkey](https://violentmonkey.github.io/get-it/), go to **Settings → Import ZIP** and select `alexs-ds-mods.zip`.

## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.
