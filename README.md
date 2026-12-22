# 🇪🇸 Alex's DS mods

Quality of life improvements for [Dreaming Spanish](https://app.dreaming.com/spanish/progress)

## Setup

### Chrome

1. [Download the Chrome ZIP](https://github.com/aleburbridge/alexs-ds-mods/releases/latest/download/oxhouse-ds-mod-chrome.zip) and extract it into a folder you’ll keep. No Python needed.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the extracted folder containing `manifest.json`.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress). For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

To build from source, run `python3 build.py --chrome` and load `dist/chrome`.

### Firefox

1. [Download the source ZIP](https://github.com/aleburbridge/alexs-ds-mods/archive/refs/heads/main.zip) and extract it.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. For YouTube logging, click the extension icon, select **Find my ID → Save user ID** and reload any open YouTube tabs.

Firefox removes [temporary add-ons](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) when you restart it. Repeat step 2 to load the extension again.

### Violentmonkey (Firefox - saves you from reloading the extension on every startup)

1. Install [Violentmonkey](https://violentmonkey.github.io/get-it/) and [Python 3](https://www.python.org/downloads/). No extra Python packages are needed.
2. Open a terminal in the folder containing `build.py` and run **one** command.
   - **Dreaming only** — `python3 build.py`
   - **Dreaming and YouTube** — `python3 build.py --with-logger`

   On Windows, use `py` if `python3` isn't recognized.
3. Click the Violentmonkey toolbar icon and choose **Open Dashboard → Settings → Import from zip**. Select the new `oxhouse-ds-mod.zip` next to `build.py` without extracting it.
4. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. Check that **Total input time** shows hours and minutes.
5. **For YouTube logging**, open the Violentmonkey menu on the signed-in Dreaming tab and select **Use this Dreaming account**. Reload any open YouTube tabs.

## Features

- “Log to Dreaming Spanish” button on YouTube
- Log the full video, current timestamp or custom duration
- Video title and link saved with each entry
- Account checks and same-day duplicate prevention
- Logged time with a link to your progress
- Theater mode with a `T` shortcut and saved preference
- Total input and calendar times in hours and minutes
- Badge progress bars, counts and challenge goals
- Completed series by level, with guides and episode counts
- Series suggestions ranked by time left
- Estimated watch time by country and teacher
- Teacher search and watch time filters
- Teachers closest to one hour, with minutes left

## Screenshots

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

## Disclaimer

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.
