# Dreaming Spanish tools

Browser tools for [Dreaming Spanish](https://app.dreaming.com/spanish/progress) that show progress toward badges, expand the video player, and let you log YouTube videos as outside watching time.

**Unofficial project.** I built these tools as a free, non-commercial hobby project simply to make Dreaming Spanish easier and more enjoyable to use. I’m sharing them in case other learners find them useful. I receive nothing in return.

This project is independent of Dreaming Languages, Inc. and YouTube. Neither company endorses or supports it.

## Setup

On GitHub, select **Code → Download ZIP** and extract the archive, or clone this repository. Choose one installation method to avoid duplicate controls.

### Violentmonkey

1. Install [Violentmonkey](https://violentmonkey.github.io/get-it/) and [Python 3](https://www.python.org/downloads/). No extra Python packages are needed.
2. Open a terminal in the folder containing `build.py` and run **one** command.
   - **Dreaming only** — `python3 build.py`
   - **Dreaming and YouTube** — `python3 build.py --with-logger`

   On Windows, use `py` if `python3` isn't recognized.
3. Click the Violentmonkey toolbar icon and choose **Open Dashboard → Settings → Import from zip**. Select the new `oxhouse-ds-mod.zip` next to `build.py` without extracting it.
4. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) and reload the page. Check that **Total input time** shows hours and minutes.
5. **For YouTube logging**, open the Violentmonkey menu on the signed-in Dreaming tab and select **Use this Dreaming account**. Reload any open YouTube tabs.

<details>
<summary><strong>Alternative setup for Firefox 142 or later</strong></summary>

This [temporary add-on](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) includes all features and needs no build step. Firefox removes it when you restart the browser.

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. Sign in to [Dreaming](https://app.dreaming.com/spanish/progress) in the same Firefox profile and reload the page.
4. For YouTube logging, click the extension’s toolbar icon, then **Find my ID → Save user ID**. Reload any open YouTube tabs.

</details>

## Features

- **Achievement progress** — See how close you are to unlocking series, teacher, and country badges on your profile.
- **Series suggestions** — Open a series badge to see episode counts, guides, and links to unfinished series, sorted by estimated time left.
- **Time by teacher** — Search by name or filter by estimated watch time. Open **Fluent in People** to see who’s closest to one hour and who’s already there.
- **Progress calendar** — Read daily activity and total Spanish input in hours and minutes, like `2h 5m`. The total includes outside time.
- **Theater mode** — Press **T** or click **Theater mode** below a video to toggle the wider player. It works in windows at least 768 pixels wide and remembers your choice.
- **YouTube logging** — Use the arrow next to **Log to Dreaming Spanish** to choose the exact length, current playback position, or a custom duration. Click the log button to save it.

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
    <th>Before (unlocked badge)</th>
    <th>After (sample progress)</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/series-before.png" width="387" alt="Finding Your Feet badge confirming completion of ten Beginner series"></td>
    <td valign="top"><img src="docs/screenshots/series.png" width="360" alt="Beginner series badge showing six of ten series complete and the shortest series to finish"></td>
  </tr>
</table>

### Theater mode

![Dreaming Spanish video in the wider player with the Exit theater button below](docs/screenshots/theater-mode.png)

### YouTube logging

<p align="center">
  <img src="docs/screenshots/youtube.svg" width="749" alt="Log to Dreaming Spanish button and duration menu outlined in yellow below a YouTube video">
</p>
