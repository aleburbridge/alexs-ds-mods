// Use the same identity in the page, the message handler and the daily receipt.
// Never include query parameters from Patreon email links in a log entry.
function videoPage(url) {
  if (url.origin === "https://www.youtube.com" && url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return {id, url: url.origin + "/watch?v=" + id};
  }
  if (url.origin === "https://www.patreon.com") {
    const post = url.pathname.match(/^\/(?:(?:cw\/)?[^/]+\/)?posts\/(?:[^/]+-)?(\d+)\/?$/);
    if (post) return {id: "patreon:" + post[1], url: url.origin + url.pathname};
  }
}
