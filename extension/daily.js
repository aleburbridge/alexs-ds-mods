// Runs only on Dreaming. Keep the session and profile there and identify the totals by an account fingerprint.
async function readProgress() {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin) return "unavailable";
  try {
    const token = localStorage.getItem("token");
    if (!token) return "signin";
    const options = {
      headers: {Authorization: "Bearer " + token},
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
    };

    // Dreaming starts a new study day at 4 a.m. local time.
    const now = new Date();
    const zone = -now.getTimezoneOffset() / 60;
    if (now.getHours() < 4) now.setDate(now.getDate() - 1);
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
    const responses = await Promise.all([
      fetch(origin + "/api/user?timezone=" + zone, options),
      fetch(origin + "/api/dayWatchedTime?date=" + date + "&language=es", options)
    ]);
    if (responses.some(r => r.status === 401 || r.status === 403)) return "signin";
    if (responses.some(r => !r.ok)) return "unavailable";
    const [{user}, daily] = await Promise.all(responses.map(r => r.json()));
    if (!user?.userId || !daily || daily.error || token !== localStorage.getItem("token"))
      return "unavailable";
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(user.userId.toLowerCase()));
    const account = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");

    // Dreaming omits the record on days without any input.
    const seconds = daily.dayWatchedTime == null ? 0 : daily.dayWatchedTime.timeSeconds;
    const goal = user.dailyGoals?.es ?? 0;
    if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(goal) || goal < 0)
      return "unavailable";
    return {seconds, goal, account, day: now.toDateString(), checkedAt: Date.now()};
  } catch {
    return "unavailable";
  }
}

// Never substitute yesterday's totals or a different account's input.
function currentProgress(record, expected) {
  if (typeof record === "string") return record;
  const now = new Date();
  if (now.getHours() < 4) now.setDate(now.getDate() - 1);
  if (record?.day !== now.toDateString()) return "unsynced";
  if (expected && record.account !== expected) return "account";
  const {seconds, goal, checkedAt} = record;
  return {seconds, goal, checkedAt};
}

// Keep a local snapshot while the user is on Dreaming. Never store the session.
function watchDreaming(save) {
  let pending;
  function update() {
    if (!pending) pending = readProgress().then(save).finally(() => { pending = null; });
    return pending;
  }
  document.addEventListener("visibilitychange", update);
  document.addEventListener("pause", update, true);
  window.addEventListener("storage", event => {
    if (event.key === "token" || event.key === null) update();
  });
  setInterval(() => { if (!document.hidden) update(); }, 60000);
  // A restored or newly opened Dreaming tab can start hidden.
  update();
  return update;
}
