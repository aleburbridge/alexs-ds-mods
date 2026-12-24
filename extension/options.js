"use strict";
const api = globalThis.browser ?? globalThis.chrome;
const byId = id => document.getElementById(id);
const input = byId("userId");
const feedback = byId("feedback");
const form = document.querySelector("form");

function notice(text, error = false) {
  feedback.textContent = text;
  feedback.classList.toggle("error", error);
  input.setAttribute("aria-invalid", String(error && input.value.length > 0));
}

function busy(value) {
  for (const el of form.elements) el.disabled = value;
}

async function showSettings(edit = false) {
  const {account, ending} = await api.storage.local.get(["account", "ending"]);
  const configured = !!account && !edit;
  byId("setup").hidden = configured;
  byId("connected").hidden = !configured;
  byId("cancel").hidden = !account;
  input.value = "";
  notice("");
  if (configured) {
    byId("savedId").textContent = "Use the Dreaming account with the ID ending in " + ending + ".";
    byId("connected").querySelector("h1").focus();
  } else {
    input.focus();
  }
}

input.addEventListener("input", () => notice(""));
byId("lookup").onclick = async () => {
  busy(true);
  notice("Looking up the account signed in to Dreaming…");
  try {
    const result = await api.runtime.sendMessage({action: "lookup"});
    if (result?.userId) {
      input.value = result.userId;
      notice("ID found. Select Save user ID to use this account.");
    } else if (result === "signin") {
      notice("Sign in to Dreaming in this browser profile, then try again.", true);
    } else {
      notice("Couldn’t find your ID. Check your connection or use the manual steps below.", true);
    }
  } catch {
    notice("Couldn’t reach Dreaming. You can still enter your ID manually.", true);
  } finally {
    busy(false);
    input.focus();
  }
};

form.onsubmit = async event => {
  event.preventDefault();
  const userId = input.value.trim().toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(userId)) {
    notice("Enter the 24-character ID using 0–9 and A–F, or choose Find my ID.", true);
    input.focus();
    return;
  }
  busy(true);
  try {
    const result = await api.runtime.sendMessage({action: "configure", userId});
    if (result?.status !== "configured") throw new Error("Settings not saved");
    await showSettings();
  } catch {
    notice("Couldn’t save the ID. Please try again.", true);
  } finally {
    busy(false);
  }
};
byId("change").onclick = () => showSettings(true);
byId("cancel").onclick = () => showSettings();
byId("forget").onclick = async () => {
  await api.storage.local.remove(["account", "ending", "today"]);
  await showSettings();
};
showSettings();
