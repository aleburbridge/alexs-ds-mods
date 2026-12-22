(() => {
  "use strict";
  if (window.top !== window || location.origin !== "https://app.dreaming.com" ||
      document.getElementById("dsp-theater-style")) return;

  const key = "dsp-theater";
  const desktop = matchMedia("(min-width: 768px)");
  const style = document.createElement("style");
  style.id = "dsp-theater-style";
  style.textContent = `
    .dsp-theater-button {
      display:inline-flex; align-items:center; justify-content:center; gap:8px;
      margin-right:0; min-height:40px; padding:0 14px; border:0; border-radius:10px;
      background:var(--color-contrast-10, #8882); color:var(--color-contrast-100, inherit);
      cursor:pointer; font:500 14px/1.25 "Readex Pro", sans-serif; white-space:nowrap;
    }
    .dsp-theater-button:hover {background:var(--color-contrast-20, #8884)}
    .dsp-theater-button:focus-visible {outline:2px solid var(--color-focus, #ff9301); outline-offset:2px}
    .dsp-theater-button::before {
      content:""; width:20px; height:12px; box-sizing:border-box;
      border:2px solid currentColor; border-radius:2px;
    }
    .dsp-theater-button[aria-pressed=true]::before {box-shadow:inset 0 -3px currentColor}
    .ds-video-section__header > .dsp-theater-button {margin-bottom:12px}
    .ds-video-section__actions:has(.dsp-theater-button) {flex-wrap:wrap}

    /* Leave the media node and its fullscreen target in Dreaming's own player. */
    @media (min-width:768px) {
      body:has(.ds-watch-page.dsp-wide) [class*="_sidebarArea_"] {display:none}
      body:has(.ds-watch-page.dsp-wide) [class*="_topNavbarArea_"] {left:0}
      body:has(.ds-watch-page.dsp-wide) [class*="_contentArea_"] {padding-left:0}
      .ds-watch-page.dsp-wide {
        width:100%; max-width:none; padding:0 0 24px; max-height:none; overflow:visible;
      }
      .dsp-wide .ds-watch-page__sections {max-height:none; overflow:visible}
      .dsp-wide .ds-video-section__embed {background:black}
      .dsp-wide .ds-video-section__player:not(:fullscreen) {
        margin-inline:auto;
        max-width:calc((100dvh - var(--app-header-height, 56px) - 76px) * 16 / 9);
      }
      .dsp-wide .ds-video-section__player[style*="2 / 1"]:not(:fullscreen) {
        max-width:calc((100dvh - var(--app-header-height, 56px) - 76px) * 2);
      }
      .dsp-wide .ds-video-section__player:fullscreen {width:100%; height:100%}
    }
    @media (min-width:768px) and (max-width:991.98px) {
      .ds-watch-page.dsp-wide {
        --app-header-height:calc(var(--app-header-height-mobile, 56px) + var(--bottom-navbar-height-mobile, 64px));
      }
    }
    @media (min-width:1200px) {
      .dsp-wide .ds-watch-page__sections {
        display:grid; grid-template-columns:minmax(0, 1fr) auto;
        grid-template-rows:auto auto 1fr; gap:16px 24px; align-content:start;
      }
      .dsp-wide .ds-video-section, .dsp-wide .ds-video-section__card-video,
      .dsp-wide .ds-video-section__card-video-content {display:contents}
      .dsp-wide .ds-video-section__embed {grid-column:1 / -1; grid-row:1}
      .dsp-wide .ds-video-section__information,
      .dsp-wide .ds-video-section__card-comments {grid-column:1; align-self:start; min-width:0}
      .dsp-wide .ds-video-section__information {padding-top:0}
      .dsp-wide .ds-playlist-section {
        grid-column:2; grid-row:2 / 4; width:340px; min-height:480px; margin-right:24px;
      }
    }
  `;
  document.head.append(style);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "dsp-theater-button";
  button.setAttribute("aria-label", "Theater mode");
  button.setAttribute("aria-keyshortcuts", "t");
  let enabled = false;
  try { enabled = localStorage.getItem(key) === "1"; } catch { /* Session only. */ }

  let page;
  function refresh() {
    const watch = desktop.matches && /^\/spanish\/watch\/?$/.test(location.pathname);
    const player = watch && document.querySelector(".ds-watch-page .ds-video-section__player");
    const next = player && player.closest(".ds-watch-page");
    const header = next && next.querySelector(".ds-video-section__header");
    if (page && (page !== next || !header)) page.classList.remove("dsp-wide");
    if (!header) {
      if (button.parentNode) button.remove();
      page = null;
      return;
    }
    page = next;
    const host = header.querySelector(".ds-video-section__actions") || header;
    if (button.parentNode !== host) host.prepend(button);
    page.classList.toggle("dsp-wide", enabled);
    if (button.getAttribute("aria-pressed") !== String(enabled)) {
      button.setAttribute("aria-pressed", String(enabled));
      button.textContent = enabled ? "Exit theater" : "Theater mode";
      button.title = button.textContent + " (T)";
    }
  }

  function toggle() {
    if (!page?.isConnected || document.fullscreenElement) return;
    enabled = !enabled;
    try { localStorage.setItem(key, enabled ? "1" : "0"); } catch { /* Session only. */ }
    refresh();
    window.scrollTo({top:0, behavior:"instant"});
  }

  button.addEventListener("click", toggle);
  document.addEventListener("keydown", event => {
    if (!button.isConnected || event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== "t" ||
        event.target.isContentEditable || event.target.closest?.("input, textarea, select, [role=textbox]") ||
        document.querySelector('dialog[open], [aria-modal="true"]')) return;
    toggle();
  });
  let queued = false;
  function schedule() {
    if (queued || (!page && !location.pathname.startsWith("/spanish/watch"))) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; refresh(); });
  }
  desktop.addEventListener("change", schedule);
  window.addEventListener("popstate", schedule);
  new MutationObserver(schedule).observe(document.body, {childList:true, subtree:true});
  refresh();
})();
