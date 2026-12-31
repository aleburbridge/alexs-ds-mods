<img width="902" height="351" alt="image" src="https://github.com/user-attachments/assets/e9ef8cf5-f214-4b7d-9f71-c4acfe8e2612" />

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Features

- Log videos to Dreaming Spanish directly from Youtube/Patreon with an embedded button
- Enter time watched for YouTube videos embedded in Patreon posts
- Daily Spanish input goal visible on YouTube and Patreon
- Dreaming’s top bar shows time watched and the daily goal in hours and minutes
- Theater mode on the Dreaming Spanish video player (with a `T` shortcut)
- Improved calendar view counts input time in hours (not minutes)
- Improved progress bar view shows hours and minutes to next level (instead of just hours)
- Badge progress bars, counts and challenge goals
- Completed series by level, with guides and episode counts 
- Series suggestions ranked by time left (on the badges page)
- One Violentmonkey script for all features, with automatic updates from GitHub

## Screenshots

### YouTube logging

<p align="center">
  <img src="docs/screenshots/youtube.svg" width="960" alt="YouTube video with the Log to DS button outlined in yellow next to Like">
</p>

### Patreon logging

For YouTube embeds, click **Set time** below the post title, enter the time watched as `mm:ss` or `h:mm:ss`, then click **Set time** and **Log to Dreaming Spanish**.

<p align="center">
  <img src="docs/screenshots/patreon.svg" width="828" alt="Patreon video post with the Log to Dreaming Spanish button outlined in yellow and set to 16:00">
</p>

### Overall progression

<table>
  <thead>
    <tr>
      <th>Before</th>
      <th>After</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><img src="docs/screenshots/progress-before.png" width="373" alt="Total input time of 149 hrs and 1 hr to level 3"></td>
      <td valign="top"><img src="docs/screenshots/progress-after.png" width="373" alt="Total input time of 149h 25m and 35m to level 3"></td>
    </tr>
  </tbody>
</table>

### Activity calendar

<table>
  <thead>
    <tr>
      <th>Before</th>
      <th>After</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><img src="docs/screenshots/calendar-before.png" width="360" alt="Connected calendar days with watch time in minutes, including 115m on December 1"></td>
      <td valign="top"><img src="docs/screenshots/calendar-after.png" width="386" alt="Separate calendar days showing 2h on December 9, 35m on December 10 and 0m on December 11"></td>
    </tr>
  </tbody>
</table>

### Badges page

<table>
  <thead>
    <tr>
      <th>Before</th>
      <th>After</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><img src="docs/screenshots/badges-before.png" width="414" alt="Original badges page showing series, countries, teachers, and challenges"></td>
      <td valign="top"><img src="docs/screenshots/badges-after.png" width="333" alt="Badges page with progress bars, counts, completion marks, and challenge goals"></td>
    </tr>
  </tbody>
</table>

### Series view in Badges

<table>
  <thead>
    <tr>
      <th>Before</th>
      <th>After</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><img src="docs/screenshots/series-before.png" width="373" alt="Locked In the Flow badge with a goal of 10 Intermediate series"></td>
      <td valign="top"><img src="docs/screenshots/series.png" width="373" alt="In the Flow badge showing 8 of 10 Intermediate series completed and suggestions ranked by time left"></td>
    </tr>
  </tbody>
</table>

### Theater mode

![Dreaming Spanish video in the wider player with the Exit theater button below](docs/screenshots/theater-mode.png)

## Setup

You don't need to clone the whole repo, just [alexs-ds-mods.zip (Firefox)](https://github.com/aleburbridge/alexs-ds-mods/raw/refs/heads/main/alexs-ds-mods.zip) or [alexs-ds-mods-chrome.zip (Chrome)](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip)

### Chrome

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/alexs-ds-mods-chrome.zip) and extract it.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). To log videos, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube or Patreon tabs.

### Firefox

**Upgrading from two scripts?** Update **Log to Dreaming Spanish** to version 2 or later in Violentmonkey, then disable **Dreaming Spanish Achievement Progress** and reload your tabs. Keeping the existing logger preserves your linked account and queued videos.

1. Install [Violentmonkey](https://violentmonkey.github.io/get-it/) and [Log to Dreaming Spanish](https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js), or import `alexs-ds-mods.zip` under **Settings → Import ZIP**.
2. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. To log videos, click Violentmonkey on Dreaming, select **Use this Dreaming account** and reload any open YouTube or Patreon tabs.
   
## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc., YouTube and Patreon. None of these companies endorse or support it.
