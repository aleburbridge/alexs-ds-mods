// ==UserScript==
// @name         Log to Dreaming Spanish
// @namespace    local.dreaming.spanish
// @version      2.0.1
// @updateURL    https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @downloadURL  https://raw.githubusercontent.com/aleburbridge/alexs-ds-mods/refs/heads/codex/userscripts/logger.user.js
// @description  Track progress, view badges, use theater mode and log YouTube and Patreon videos to Dreaming Spanish.
// @match        https://www.youtube.com/*
// @match        https://www.patreon.com/*
// @match        https://app.dreaming.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// ==/UserScript==

(() => {
"use strict";
