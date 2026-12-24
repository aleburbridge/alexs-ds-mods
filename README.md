<img width="902" height="351" alt="image" src="https://github.com/user-attachments/assets/e9ef8cf5-f214-4b7d-9f71-c4acfe8e2612" />

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Features

- Text-only Spanish input and goal beside YouTube titles (`17:30 / 30m`)
- Daily progress without logging setup, with a “Sync DS” link before the first sync
- Text-only “Log to Dreaming Spanish” button with an editable duration
- YouTube logging without opening a tab, with automatic sync on your next Dreaming visit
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

### YouTube logging

<p align="center">
  <img src="docs/screenshots/youtube-progress.png" width="640" alt="YouTube title with 17:30 of a 30-minute goal and a text-only Log to Dreaming Spanish button">
</p>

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

### Series view in Badges

<p align="center">
  <img src="docs/screenshots/series-before.png" width="49%" align="top" alt="Locked In the Flow badge with a goal of 10 Intermediate series">
  <img src="docs/screenshots/series.png" width="49%" align="top" alt="In the Flow badge showing 8 of 10 Intermediate series completed and suggestions ranked by time left">
</p>

### Theater mode

![Dreaming Spanish video in the wider player with the Exit theater button below](docs/screenshots/theater-mode.png)

## Setup

You don't need to clone the whole repo, just [alexs-ds-mods.zip (Firefox)](https://github.com/aleburbridge/alexs-ds-mods/raw/refs/heads/main/alexs-ds-mods.zip) or [alexs-ds-mods-chrome.zip (Chrome)](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip)

Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) in the same browser profile. The YouTube badge uses your Spanish goal and Dreaming’s 4 a.m. local reset.

Visit Dreaming to sync today’s progress. The tools check your totals while you use Dreaming and store the latest reading locally. With Dreaming closed, they show that reading until the daily reset. Hover over the YouTube badge to see when it synced.

If YouTube shows **Sync DS**, click it to open Dreaming and sync today’s input. You only need to connect an account to log videos. Click the duration or **Edit** to adjust the time. Watching YouTube alone won’t add time.

Click **Log to Dreaming Spanish** to save through an open Dreaming page. If Dreaming is closed, the button shows **Queued**. The video title, URL, duration and original date stay local until you open Dreaming with the connected account. The button changes to **Logged** after Dreaming confirms the save. Only **Find my ID** may briefly open a background Dreaming tab.

### Chrome

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip) and extract it.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

### Firefox

1. In [Violentmonkey](https://violentmonkey.github.io/get-it/), go to **Settings → Import ZIP** and select `alexs-ds-mods.zip`.
2. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. For YouTube logging, click Violentmonkey on Dreaming, select **Use this Dreaming account** and reload any open YouTube tabs.
   
## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.
