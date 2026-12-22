# Dreaming Spanish tools

Track achievements on your own [Dreaming](https://app.dreaming.com/spanish/progress) profile and log YouTube videos as outside watching time. Choose either Violentmonkey or the Firefox extension to avoid duplicate controls.

## Features

- **Series badges** show progress toward each goal. Expand **Closest to finishing** to see series ranked by estimated time left, including ones you haven't started. Each row includes the guides when available.
- **Fluent in People** shows time watched per teacher. Use **Show more** under **Closest to one hour** to see everyone below an hour, ordered by time remaining. **Already watched** groups teachers at or above an hour.
- **Progress** shows Spanish input in hours and minutes, including outside time.
- **YouTube** adds a log button with an adjustable duration. It sends an entry to Dreaming only when you choose to log a video.

Teacher times are estimates based on Dreaming's video history. Shared videos count for each guide, and replays may be missing. Outside time does not count toward individual teachers or series.

## Violentmonkey

1. Run `python3 build.py` from this folder using Python 3. No additional packages are required.
2. In the Violentmonkey dashboard, import `dist/IMPORT-IN-VIOLENTMONKEY-Dreaming-Spanish.zip`. For the tracker alone, install `dist/Dreaming Spanish Achievement Progress.user.js` instead.
3. Reload Dreaming. For YouTube logging, sign in to Dreaming, open the Violentmonkey menu on that tab and select **Use this Dreaming account**. Reload any open YouTube tabs.

Repeat step 3 to change the account used for logging. The logger opens a temporary Dreaming tab to verify the signed-in account and submit the entry.

## Firefox extension

For local testing in Firefox 142 or later, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `extension/manifest.json`. Sign in to Dreaming, then select **Find my ID** and **Save user ID** in the extension settings. Temporary add-ons are removed on restart.

The build also produces `dist/DreamingSpanish.zip`, an unsigned Firefox package.

## Privacy

Account setup happens locally. The logger stores a fingerprint of the selected account in browser storage. The Firefox extension also keeps the last four characters for display. Both check the active account before submitting a video title, URL, date and duration to Dreaming. Session tokens stay on the Dreaming origin.

The logger keeps local daily receipts to avoid duplicates. Pending requests may include video details until resolved or cleaned up. Keep browser backups, network captures and local configuration out of Git.

## Tests

Run with Node.js 20 or newer. The tests use synthetic data and make no live requests.

```sh
node tests/tracker.cjs
node tests/logger.cjs
```
