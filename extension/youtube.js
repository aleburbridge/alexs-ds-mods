(() => {
  "use strict";
  const api = globalThis.browser ?? globalThis.chrome;
  const progress = "https://app.dreaming.com/spanish/progress/time-outside";
  const errors = {
    account: "A different Dreaming account is signed in. Switch accounts and try again.",
    signin: "Sign in to Dreaming in this browser profile, then try again.",
    unavailable: "Couldn’t reach Dreaming. Check your connection and site permissions.",
    uncertain: "Save unconfirmed. Check your log or retry the same entry.",
    invalid: "Dreaming couldn’t accept this entry. Check the duration.",
    limit: "Dreaming is busy. Try again in a few minutes."
  };

  const host = document.createElement("div");
  host.id = "dreaming-spanish-logger";
  host.style.cssText = "display:inline-flex;align-items:center;flex:none;margin-inline-end:8px;vertical-align:middle";
  const root = host.attachShadow({mode: "closed"});
  function make(tag, parent, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  make("style", root, `
    :host{--ink:#202124;--muted:#545454;--light:#f2f2f2;--hover:#dedede;
      --accent:#a52d1e;--accent-hover:#8d2316;--ok:#186748;--ok-bg:#e0f4e9}
    :host([data-dark]){--ink:#f8f8f8;--muted:#d3d3d3;--light:#292929;--hover:#414141;
      --accent:#b73525;--accent-hover:#a12a1e;--ok:#99e4bf;--ok-bg:#153e30}
    *{box-sizing:border-box;font:500 14px/1.35 Roboto,Arial,sans-serif;color:var(--ink)}
    [hidden]{display:none!important}
    .row,.pill,.editor,button,a{display:flex;align-items:center}
    .editor{flex-wrap:wrap;gap:8px}
    .row button,.row a{min-height:var(--height,40px)}
    :host([data-size="short"]) .pill button{padding:0 10px;gap:6px}
    :host([data-size="small"]) .pill button{padding:0 10px}
    :host([data-size="small"]) .pill button:first-child span{display:none}
    :host([data-size="tiny"]) .pill button{padding:0 9px}
    :host([data-size="tiny"]) .pill span,:host([data-size="tiny"]) .duration{display:none}
    :host([data-size="tiny"]) .done{padding:0 10px}
    .pill .duration{font-variant-numeric:tabular-nums}
    .pill button:disabled{opacity:.78}
    .panel{position:fixed;inset:auto;margin:0;width:min(272px,calc(100vw - 20px));
      background:white;padding:14px;color:var(--ink);border:1px solid #8884;
      border-radius:16px;box-shadow:0 4px 24px #0003;white-space:normal}
    :host([data-dark]) .panel{background:#202020}
    .panel .heading{display:block;margin-bottom:10px;font-weight:600}
    .panel a{width:max-content;margin-top:10px}
    .panel .editor button:not(:last-of-type){width:100%}
    .panel .editor input{flex:1}
    .panel .editor span:empty{display:none}
    .pill{border-radius:22px;background:var(--accent);width:max-content}
    .pill:has(button:hover){background:var(--accent-hover)}
    button,a{border:none;cursor:pointer;background:none;text-decoration:none;gap:8px;
      border-radius:20px;min-height:36px;padding:0 14px;white-space:nowrap}
    .pill button,.pill span{color:white}
    .pill button:disabled{cursor:default}
    .pill button+button{position:relative;font-variant-numeric:tabular-nums;padding-left:13px}
    .pill button+button:before{position:absolute;left:0;content:"";height:17px;width:1px;background:#fff6}
    .pill button+button:after{content:"";width:6px;height:6px;border:solid white;
      border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg)}
    .pill button[aria-expanded=true]:after{transform:translateY(2px) rotate(225deg)}
    button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #3e9ffc;outline-offset:2px}
    .editor button,a{background:var(--light);font-size:13px;min-height:32px}
    .editor button:hover,a:hover{background:var(--hover)}
    .editor button:disabled{opacity:.55;cursor:default}
    .editor input{width:96px;padding:6px 8px;text-align:center;background:var(--light);
      border:1px solid var(--muted);border-radius:9px;font-variant-numeric:tabular-nums}
    .editor span,.message{font-size:13px;color:var(--muted)}
    .done{color:var(--ok);background:var(--ok-bg);min-height:36px;font-size:14px}
    .done:hover{background:var(--ok-bg);text-decoration:underline}
    svg{flex:none}
  `);
  const row = make("div", root);
  row.className = "row";
  const pill = make("div", row);
  pill.className = "pill";
  const log = make("button", pill);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "19");
  svg.setAttribute("height", "19");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("fill", "#ffda86");
  path.setAttribute("fill-rule", "evenodd");
  path.setAttribute("d", "M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22 M12 3.4a8.6 8.6 0 1 0 0 17.2 8.6 8.6 0 1 0 0-17.2 M10 7.5v9l7-4.5z");
  svg.append(path);
  log.append(svg);
  const label = make("span", log, "Log to Dreaming Spanish");
  const edit = make("button", pill);
  edit.title = "Change time to log";
  const duration = make("span", edit);
  duration.className = "duration";
  const link = make("a", row);
  link.href = progress;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const panel = make("div", root);
  panel.className = "panel";
  panel.popover = "manual";
  const heading = make("span", panel);
  heading.className = "heading";
  const message = make("div", panel);
  message.className = "message";
  message.setAttribute("role", "status");
  const help = make("a", panel, "Open Dreaming ↗");
  help.href = progress;
  help.target = "_blank";
  help.rel = "noopener noreferrer";
  const editor = make("div", panel);
  editor.className = "editor";
  const full = make("button", editor, "Full video");
  const position = make("button", editor, "To current position");
  const input = make("input", editor);
  input.setAttribute("aria-label", "Duration in minutes and seconds or hours, minutes and seconds");
  input.placeholder = "mm:ss";
  input.maxLength = 10;
  const apply = make("button", editor, "Set time");
  const hint = make("span", editor);
  hint.setAttribute("role", "status");
  let state;
  function format(s) {
    const pad = n => String(n).padStart(2, "0");
    return (s >= 3600 ? Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60)
      : Math.floor(s / 60)) + ":" + pad(s % 60);
  }
  function placePanel() {
    if (!panel.matches(":popover-open")) return;
    const rect = host.getBoundingClientRect();
    const x = Math.min(rect.left, window.innerWidth - panel.offsetWidth - 14);
    const y = rect.bottom + panel.offsetHeight + 16 < window.innerHeight
      ? rect.bottom + 8 : rect.top - panel.offsetHeight - 8;
    panel.style.left = Math.max(8, x) + "px";
    panel.style.top = Math.max(8, y) + "px";
  }
  function openPanel() {
    if (!host.isConnected) return;
    if (!panel.matches(":popover-open")) panel.showPopover();
    placePanel();
  }
  function closeEditor() {
    if (panel.matches(":popover-open")) panel.hidePopover();
    editor.hidden = true;
    edit.setAttribute("aria-expanded", "false");
    hint.textContent = "";
  }
  function defaultSeconds(length) {
    // Match Dreaming’s whole-minute form, retaining seconds for short videos.
    return Math.floor(length / 60) * 60 || length;
  }
  // Fit into the gap left by YouTube's native actions without hiding Like or Share.
  let menu;
  const resize = new ResizeObserver(fit);
  function fit() {
    if (!host.isConnected || !state) return;
    const native = host.nextElementSibling;
    const height = native?.getBoundingClientRect().height;
    host.style.setProperty("--height", (height >= 32 && height <= 44 ? height : 40) + "px");
    const toolbar = host.parentElement;
    const renderer = toolbar.closest("ytd-menu-renderer");
    const widthOf = el => {
      const style = getComputedStyle(el);
      const width = el.getBoundingClientRect().width;
      return width ? width + (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0) : 0;
    };
    const siblings = [...toolbar.children].filter(el => el !== host);
    if (renderer) siblings.push(...[...renderer.children].filter(el => el !== toolbar && !el.contains(toolbar)));
    const room = menu.clientWidth - siblings.reduce((sum, el) => sum + widthOf(el), 0) - 8;
    const setup = state.status === "setup";
    const text = setup ? "Set up Dreaming Spanish" : state.status === "sending" ? "Logging…" : state.locked ? "Retry Dreaming Spanish" : "Log to Dreaming Spanish";
    const shortWidth = duration.textContent.length > 5 ? 184 : 163;
    const size = room >= 315 ? "full" : room >= shortWidth ? "short" : room >= 121 ? "small" : "tiny";
    host.dataset.size = size;
    label.textContent = size === "full" ? text : setup ? "Set up DS" : state.status === "sending" ? "Logging…" : state.locked ? "Retry" : "Log to DS";
    log.setAttribute("aria-label", setup ? text : text + " · " + duration.textContent);
    link.textContent = size === "tiny" ? "✓" : size === "small" ? "✓ " + duration.textContent :
      "✓ Logged " + duration.textContent;
    placePanel();
  }
  function render() {
    const {status, locked, length, custom, reason} = state;
    const seconds = custom || defaultSeconds(length);
    const done = status === "saved";
    const waiting = status === "checking" || status === "sending";
    const error = errors[status];
    pill.hidden = done;
    const setup = status === "setup";
    log.disabled = waiting || (!setup && !!reason);

    log.title = setup ? "Set up Dreaming Spanish" : reason || "Log " + format(seconds) + " to Dreaming Spanish today";
    edit.hidden = setup || !seconds || locked || waiting;
    duration.textContent = format(seconds);
    full.textContent = "Exact length · " + format(length);
    edit.setAttribute("aria-label", "Change time to log, currently " + format(seconds));
    link.hidden = !done;
    link.className = done ? "done" : "";
    link.title = "Logged " + format(seconds) + " to Dreaming Spanish · Open progress";
    link.setAttribute("aria-label", link.title);
    message.textContent = done || waiting ? "" : error || reason || "";
    if (done || waiting || reason || locked || error) closeEditor();
    fit();
    if (error) {
      heading.textContent = "Dreaming Spanish";
      help.hidden = false;
      openPanel();
    }
  }

  function metadata() {
    const url = new URL(location.href);
    const id = url.searchParams.get("v");
    if (url.pathname !== "/watch" || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return;
    const watch = document.querySelector("ytd-watch-flexy:not([hidden])") || document;
    const current = watch.getAttribute?.("video-id");
    if (current && current !== id) return;
    const below = watch.querySelector("#below") || watch.querySelector("#primary-inner");
    if (!below) return;
    const info = below.querySelector("ytd-watch-metadata") || below;
    const title = (info.querySelector("h1")?.textContent || "").trim();
    const player = watch.querySelector("#movie_player");
    const video = player?.querySelector("video.html5-main-video, video.video-stream") ||
      watch.querySelector("#player video");
    const ad = player?.matches(".ad-showing,.ad-interrupting");
    const live = player?.classList.contains("ytp-live") || video?.duration === Infinity;
    const length = Number.isFinite(video?.duration) ? Math.round(video.duration) : 0;
    const reason = ad ? "Available after the ad." : live ? "Available after the livestream ends." :
      !title || !length ? "Waiting for video details…" : "";
    const toolbar = info.querySelector("#top-level-buttons-computed");
    const before = toolbar?.querySelector("segmented-like-dislike-button-view-model, ytd-segmented-like-dislike-button-renderer")
      || toolbar?.querySelector(":scope > :not(#dreaming-spanish-logger)");
    if (!before) return;
    return {id, title, length, reason, parent: before.parentNode, before, video};
  }

  async function refresh() {
    host.toggleAttribute("data-dark", document.documentElement.hasAttribute("dark"));
    const data = metadata();
    if (!data) {
      resize.disconnect();
      menu = null;
      host.remove();
      state = null;
      return;
    }
    const {id, parent, before, length, reason} = data;
    if (before !== host && (host.parentNode !== parent || host.nextSibling !== before)) {
      parent.insertBefore(host, before);
      resize.disconnect();
      menu = parent.closest("#menu") || parent.closest("#actions") || parent.parentElement;
      resize.observe(menu);
      resize.observe(before);
      fit();
    }
    const day = new Date().toDateString();
    if (!state || state.id !== id || state.day !== day) {
      closeEditor();
      const request = state = {id, day, status: "checking", length, reason};
      render();
      try {
        const result = await api.runtime.sendMessage({action: "status", videoId: id});
        if (request !== state) return;
        Object.assign(state, result || {status: "ready"}, {custom: result?.seconds});
      } catch {
        if (request !== state) return;
        state.status = "unavailable";
      }
      render();
    } else if (state.length !== length || state.reason !== reason) {
      state.length = length;
      state.reason = reason;
      if (!state.locked && !reason && state.custom > length && state.status !== "saved") state.custom = 0;
      render();
    }
  }
  function setTime(seconds) {
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > state.length) {
      hint.textContent = "Enter 0:01 to " + format(state.length) + " (mm:ss or h:mm:ss).";
      return;
    }
    state.custom = seconds;
    closeEditor();
    render();
    log.focus();
  }
  edit.onclick = () => {
    if (!editor.hidden) return closeEditor();
    heading.textContent = "Dreaming Spanish · " + duration.textContent;
    help.hidden = true;
    message.textContent = "";
    editor.hidden = false;
    edit.setAttribute("aria-expanded", "true");
    input.value = format(state.custom || defaultSeconds(state.length));
    position.disabled = !(metadata()?.video?.currentTime >= 0.5);
    openPanel();
  };
  document.addEventListener("pointerdown", e => {
    if (e.target !== host && panel.matches(":popover-open")) closeEditor();
  }, true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel.matches(":popover-open")) closeEditor();
  }, true);
  window.addEventListener("scroll", placePanel, {passive:true});
  window.addEventListener("resize", placePanel);
  full.onclick = () => setTime(state.length);
  position.onclick = () => setTime(Math.round(metadata()?.video?.currentTime || 0));
  apply.onclick = () => {
    const value = input.value.trim();
    const valid = /^(?:\d{1,4}:[0-5]\d|\d{1,3}:[0-5]\d:[0-5]\d)$/.test(value);
    setTime(valid ? value.split(":").reduce((n, s) => n * 60 + Number(s), 0) : 0);
  };
  root.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Escape") { closeEditor(); edit.focus(); }
    if (event.key === "Enter" && event.target === input) apply.click();
  });
  log.onclick = async event => {
    if (!event.isTrusted || !host.isConnected || log.disabled || !state || state.status === "saved") return;
    if (state.status === "setup") {
      await api.runtime.sendMessage({action: "setup", videoId: state.id});
      return;
    }
    const data = metadata();
    if (data?.id !== state.id || data.reason || state.day !== new Date().toDateString() ||
        data.length !== state.length || state.custom > data.length) return refresh();
    const request = state;
    state.status = "sending";
    render();
    try {
      const result = await api.runtime.sendMessage({action: "log", videoId: data.id,
        title: data.title, seconds: state.custom || defaultSeconds(data.length)});
      if (state !== request) return;
      state.status = result?.status || "unavailable";
      state.locked = result?.locked;
      if (result?.seconds) state.custom = result.seconds;
    } catch {
      if (state !== request) return;
      state.status = "uncertain";
      state.locked = true;
    }
    render();
  };
  for (const event of ["yt-navigate-finish", "yt-page-data-updated", "loadedmetadata", "durationchange"]) {
    document.addEventListener(event, refresh, true);
  }
  // Re-check receipts for the new account without reloading the YouTube tab.
  api.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.account && changes.account.oldValue !== changes.account.newValue) {
      state = null;
      refresh();
    }
  });
  // YouTube can replace its metadata subtree without navigating.
  setInterval(refresh, 1500);
  refresh();
})();
