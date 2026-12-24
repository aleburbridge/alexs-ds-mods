<img width="902" height="351" alt="image" src="https://github.com/user-attachments/assets/e9ef8cf5-f214-4b7d-9f71-c4acfe8e2612" />

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Features

- Daily Spanish input and goal on YouTube and Patreon
- Daily progress without logging setup, with a “Sync DS” link before the first sync
- Shared progress updates across tabs without polling while idle
- Progress and badges reuse fresh data already saved by Dreaming
- Log videos to Dreaming Spanish with an editable duration
- Log Patreon video posts without saving private link parameters
- Queue videos without opening a tab and sync on your next Dreaming visit
- Theater mode on the Dreaming Spanish video player (with a `T` shortcut)
- Badge progress bars, counts and challenge goals
- Completed series by level, with guides and episode counts 
- Series suggestions ranked by time left (on the badges page)
- Automatic Violentmonkey updates from GitHub

## Screenshots

### YouTube logging

<p align="center">
  <img src="docs/screenshots/youtube.svg" width="960" alt="YouTube video with the Log to DS button outlined in yellow next to Like">
</p>

### Patreon logging

<p align="center">
  <img src="docs/screenshots/patreon.svg" width="828" alt="Patreon video post with the Log to Dreaming Spanish button outlined in yellow and set to 16:00">
</p>

### Overall progression

<h4 align="center">
  <img src="docs/screenshots/before.svg" width="49%" height="24" alt="Before">
  <img src="docs/screenshots/after.svg" width="49%" height="24" alt="After">
</h4>

<p align="center">
  <img src="docs/screenshots/progress-before.png" width="49%" align="top" alt="Total input time of 149 hrs and 1 hr to level 3">
  <img src="docs/screenshots/progress-after.png" width="49%" align="top" alt="Total input time of 149h 25m and 35m to level 3">
</p>

### Activity calendar

<h4 align="center">
  <img src="docs/screenshots/before.svg" width="47%" height="24" alt="Before">
  <img src="docs/screenshots/after.svg" width="51%" height="24" alt="After">
</h4>

<p align="center">
  <img src="docs/screenshots/calendar-before.png" width="47%" align="top" alt="Connected calendar days with watch time in minutes, including 115m on December 1">
  <img src="docs/screenshots/calendar-after.png" width="51%" align="top" alt="Separate calendar days showing 2h on December 9, 35m on December 10 and 0m on December 11">
</p>

### Badges page

<h4 align="center">
  <img src="docs/screenshots/before.svg" width="54%" height="24" alt="Before">
  <img src="docs/screenshots/after.svg" width="44%" height="24" alt="After">
</h4>

<p align="center">
  <img src="docs/screenshots/badges-before.png" width="54%" align="top" alt="Original badges page showing series, countries, teachers, and challenges">
  <img src="docs/screenshots/badges-after.png" width="44%" align="top" alt="Badges page with progress bars, counts, completion marks, and challenge goals">
</p>

### Series view in Badges

<h4 align="center">
  <img src="docs/screenshots/before.svg" width="49%" height="24" alt="Before">
  <img src="docs/screenshots/after.svg" width="49%" height="24" alt="After">
</h4>

<p align="center">
  <img src="docs/screenshots/series-before.png" width="49%" align="top" alt="Locked In the Flow badge with a goal of 10 Intermediate series">
  <img src="docs/screenshots/series.png" width="49%" align="top" alt="In the Flow badge showing 8 of 10 Intermediate series completed and suggestions ranked by time left">
</p>

### Theater mode

![Dreaming Spanish video in the wider player with the Exit theater button below](docs/screenshots/theater-mode.png)

## Setup

You don't need to clone the whole repo, just [alexs-ds-mods.zip (Firefox)](https://github.com/aleburbridge/alexs-ds-mods/raw/refs/heads/main/alexs-ds-mods.zip) or [alexs-ds-mods-chrome.zip (Chrome)](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip)

Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) in the same browser profile. The progress badge uses your Spanish goal and Dreaming’s 4 a.m. local reset.

Visit Dreaming to sync today’s progress. The tools check your totals during playback and after logging, then share the latest reading across tabs. With Dreaming closed, they show that reading until the daily reset. Hover over the progress badge to see when it synced.

The tools read Dreaming’s local cache without modifying it. Missing, outdated or incomplete data is fetched from Dreaming as needed. Logging always verifies the signed-in account and refreshes the daily total after saving.

If the badge shows **Sync DS**, click it to open Dreaming and sync today’s input. You only need to connect an account to log videos. Watching a video alone won’t add time.

On YouTube, look next to Like. On Patreon, open an individual video post and look below the title. Click the duration or **Edit** to choose the exact length, the current position or a custom time.

Click **Log to Dreaming Spanish** to save through an open Dreaming page. If Dreaming is closed, the button shows **Queued**. The video title, URL, duration and original date stay local until you open Dreaming with the connected account. The button changes to **Logged** after Dreaming confirms the save. Only **Find my ID** may briefly open a background Dreaming tab.

### Chrome

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip) and extract it.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). To log videos, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube or Patreon tabs.

### Firefox

1. In [Violentmonkey](https://violentmonkey.github.io/get-it/), go to **Settings → Import ZIP** and select `alexs-ds-mods.zip`.
2. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. To log videos, click Violentmonkey on Dreaming, select **Use this Dreaming account** and reload any open YouTube or Patreon tabs.
   
## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc., YouTube and Patreon. None of these companies endorse or support it.
