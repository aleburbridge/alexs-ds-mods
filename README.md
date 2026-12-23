# 🇪🇸 Alex's DS mods

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Features

- “Log to Dreaming Spanish” button on YouTube
- Theater mode on the Dreaming Spanish video player (with a `T` shortcut)
- Compact times for total input, time to the next level and calendar days (`35m`, `2h`, `1h 55m`)
- `0m` on calendar days without input
- Separate calendar blocks with more space for watch times
- Badge progress bars, counts and challenge goals
- Completed series by level, with guides and episode counts 
- Series suggestions ranked by time left (on the badges page)
- One ZIP for both Violentmonkey scripts
- Automatic Violentmonkey updates from GitHub

## Screenshots

Each pair shows the original view on the left and the mod on the right.

### Overall progression

<p align="center">
  <img src="docs/screenshots/progress-before.png" width="49%" align="top" alt="Total input time of 149 hrs and 1 hr to level 3">
  <img src="docs/screenshots/progress-after.png" width="49%" align="top" alt="Total input time of 149h 25m and 35m to level 3">
</p>

### Activity calendar

<p align="center">
  <img src="docs/screenshots/calendar-before.png" width="47%" align="top" alt="Connected calendar days with watch time in minutes, including 115m on December 1">
  <img src="docs/screenshots/calendar-after.png" width="51%" align="top" alt="Separate calendar days showing 2h on December 9, 35m on December 10 and 0m on December 11">
</p>

### Badges page

<p align="center">
  <img src="docs/screenshots/badges-before.png" width="54%" align="top" alt="Original badges page showing series, countries, teachers, and challenges">
  <img src="docs/screenshots/badges-after.png" width="44%" align="top" alt="Badges page with progress bars, counts, completion marks, and challenge goals">
</p>

### Intermediate series

<p align="center">
  <img src="docs/screenshots/series-before.png" width="49%" align="top" alt="Locked In the Flow badge with a goal of 10 Intermediate series">
  <img src="docs/screenshots/series.png" width="49%" align="top" alt="In the Flow badge showing 8 of 10 Intermediate series completed and suggestions ranked by time left">
</p>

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

### 🐵 Violentmonkey (For Firefox, ignore the Firefox instructions above & just do this if you don't want to reload the extension on every restart)

In [Violentmonkey](https://violentmonkey.github.io/get-it/), go to **Settings → Import ZIP** and select `alexs-ds-mods.zip`.

## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.
