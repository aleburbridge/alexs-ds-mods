// Only the Dreaming tab holds the token and profile, in memory. Concurrent
// consumers can join a lookup, but a new log batch requires a fresh identity.
let dreamingProfile;
function dreamingUser(token, maxAge = 5000) {
  const zone = -new Date().getTimezoneOffset() / 60;
  const cached = dreamingProfile;
  if (cached?.token === token && cached.zone === zone &&
      (cached.pending || Date.now() - cached.time < maxAge)) return cached.promise;

  const entry = dreamingProfile = {token, zone, pending: true};
  entry.promise = dreamingRead("/api/user?timezone=" + zone, token).then(({user}) => {
    if (!user?.userId || token !== localStorage.getItem("token")) throw Error("Session changed");
    entry.pending = false;
    entry.time = Date.now();
    entry.goal = user.dailyGoals?.es ?? 0;
    return {
      userId: user.userId, username: user.username, dailyGoals: {es: user.dailyGoals?.es},
      cumulativeWatchTimes: {es: user.cumulativeWatchTimes?.es},
      externalTimeSummary: {es: {timeSeconds: user.externalTimeSummary?.es?.timeSeconds}}
    };
  }).catch(error => {
    if (dreamingProfile === entry) dreamingProfile = null;
    throw error;
  });
  return entry.promise;
}

function retryAfter(response) {
  const delay = response.headers?.get("Retry-After");
  const until = /^\d+$/.test(delay) ? Date.now() + Number(delay) * 1000 : Date.parse(delay);
  return Number.isFinite(until) && until > Date.now() ? until : Date.now() + 60000;
}

async function dreamingRead(path, token) {
  const origin = "https://app.dreaming.com";
  if (location.origin !== origin || !token) throw Error("Not signed in");
  const response = await fetch(origin + path, {
    headers: {Authorization: "Bearer " + token},
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    const error = Error("Dreaming data unavailable");
    error.status = response.status;
    if (response.status === 429) error.retryAt = retryAfter(response);
    throw error;
  }
  return response.json();
}

function studyDay() {
  const now = new Date();
  if (now.getHours() < 4) now.setDate(now.getDate() - 1);
  return now;
}

async function readProgress(token, user, account, cache, since) {
  const now = studyDay();
  const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")].join("-");
  const hit = cache?.day(user.userId, date, since);
  const daily = hit ? {dayWatchedTime: hit.data} :
    await dreamingRead("/api/dayWatchedTime?date=" + date + "&language=es", token);
  if (!daily || daily.error || token !== localStorage.getItem("token")) return "unavailable";
  // Dreaming omits the record on days without any input.
  const seconds = daily.dayWatchedTime == null ? 0 : daily.dayWatchedTime.timeSeconds;
  const goal = user.dailyGoals?.es ?? 0;
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(goal) || goal < 0)
    return "unavailable";
  return {seconds, goal, account, day: now.toDateString(), checkedAt: hit?.time ?? Date.now()};
}

// Never substitute yesterday's totals or a different account's input.
function currentProgress(record, expected) {
  if (typeof record === "string") return record;
  if (record?.day !== studyDay().toDateString()) return "unsynced";
  if (expected && record.account !== expected) return "account";
  const {seconds, goal, checkedAt} = record;
  return {seconds, goal, checkedAt};
}

function watchDreaming(logger) {
  let token = localStorage.getItem("token");
  let day = studyDay().toDateString();
  let dirtyAt = 0;
  function update(options = {}) {
    const next = localStorage.getItem("token");
    const today = studyDay().toDateString();
    if (next !== token || today !== day) {
      token = next;
      day = today;
      dreamingProfile = null;
      if (options.mode !== "connect") options = {mode: "start"};
    }
    const changedAt = dirtyAt;
    dirtyAt = 0;
    return logger.sync({...options, changedAt});
  }
  // Pause, navigating away and hiding the tab often happen together.
  document.addEventListener("timeupdate", () => { dirtyAt = Date.now(); }, true);
  document.addEventListener("pause", () => update({maxAge: 3000}), true);
  document.addEventListener("visibilitychange", () => update({maxAge: dirtyAt ? 3000 : 60000}));
  window.addEventListener("storage", event => {
    if (event.key === "token" || event.key === null) update();
  });
  window.addEventListener("online", () => update());
  // Resource timing also sees saves by an embedded player. No interception
  // of page requests, response bodies or credentials is needed.
  if (typeof PerformanceObserver !== "undefined") {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.name.startsWith(location.origin + "/api/")) continue;
        const url = new URL(entry.name);
        if ((url.pathname === "/api/watchedVideo" && !url.search) ||
            (url.pathname === "/api/externalTime" && url.searchParams.get("language") === "es"))
          dirtyAt = Date.now();
        if (url.pathname === "/api/setDailyGoal") {
          dreamingProfile = null;
          update({mode: "goal"});
        }
      }
    }).observe({type: "resource"});
  }
  setInterval(() => {
    if (localStorage.getItem("token") !== token || studyDay().toDateString() !== day ||
        (dirtyAt && !document.hidden)) return update({maxAge: 3000});
    return logger.retry();
  }, 60000);
  // A restored or newly opened Dreaming tab can start hidden.
  update({mode: "start"});
  return update;
}
