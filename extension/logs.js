// Shared by the extension and Violentmonkey. Only Dreaming consumes the queue.
function createLogger(store) {
  const busy = new Map();

  function localDay() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")].join("-");
  }

  async function digest(text) {
    const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
  }

  function receipt(record) {
    if (record?.saved) return {status: "saved", seconds: record.seconds};
    if (record?.pending) return {
      status: record.queued ? "queued" : "uncertain", seconds: record.pending.timeSeconds, locked: true
    };
    return {status: record?.error || "ready"};
  }

  async function enqueue(key, account, date, message, externalVideoUrl) {
    const previous = await store.get(key);
    if (previous?.saved || previous?.queued) return receipt(previous);
    const entry = previous?.pending || {
      id: String(Date.now()) + Array.from(crypto.getRandomValues(new Uint8Array(7)),
        n => n.toString(16).padStart(2, "0")).join(""),
      timeSeconds: message.seconds,
      description: message.title.trim(),
      type: "watching",
      date, today: date,
      idempotencyKey: await digest("ds-user-script/" + key),
      externalVideoUrl
    };
    await store.set(key, {queued: true, account, pending: entry});
    return receipt(await store.get(key));
  }

  async function handle(message, account, externalVideoUrl) {
    const date = localDay();
    const key = "log/" + date + "/" + await digest(account + "/" + message.videoId);
    if (busy.has(key)) return busy.get(key);
    if (message.action === "status") return receipt(await store.get(key));
    if (message.action !== "log" || !Number.isSafeInteger(message.seconds) || message.seconds < 1 ||
        typeof message.title !== "string" || !message.title.trim() || message.title.length > 512)
      return {status: "invalid"};
    const pending = enqueue(key, account, date, message, externalVideoUrl).finally(() => busy.delete(key));
    busy.set(key, pending);
    return pending;
  }

  async function submit(token, entry) {
    try {
      const response = await fetch("https://app.dreaming.com/api/externalTime?language=es", {
        headers: {Authorization: "Bearer " + token}, method: "POST", body: JSON.stringify(entry),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
      });
      if ([401, 403].includes(response.status)) return "signin";
      if ([400, 422].includes(response.status)) return "invalid";
      if (response.status === 429) return {retryAt: retryAfter(response)};
      if (!response.ok) return "uncertain";
      if (response.status !== 204) {
        const data = await response.json();
        if (data?.error || data?.success === false) return "uncertain";
      }
      return "saved";
    } catch {
      return "uncertain";
    }
  }

  async function queued(account) {
    const entries = [];
    if (account) {
      for (const key of await store.keys()) {
        if (!key.startsWith("log/")) continue;
        const record = await store.get(key);
        if (record?.queued && record.account === account) entries.push([key, record.pending]);
      }
    }
    return entries;
  }

  async function drain(entries, token, account) {
    let saved = false;
    for (const [key, entry] of entries) {
      // The verified identity is valid only for this batch and this session.
      if (await store.get("account") !== account || localStorage.getItem("token") !== token) break;
      const status = await submit(token, entry);
      if (status === "saved") {
        await store.set(key, {saved: true, seconds: entry.timeSeconds});
        // The app did not make this POST, so its persisted totals may lag.
        await store.set("lastLogAt", Date.now());
        saved = true;
      } else if (status === "invalid") {
        await store.set(key, {error: status});
      } else if (status === "uncertain") {
        // Require an explicit retry with the same idempotency key after a lost response.
        await store.set(key, {pending: entry});
      } else {
        if (status.retryAt) {
          await store.set("retryAt", status.retryAt);
          return "limited";
        }
        break;
      }
    }
    return saved;
  }

  // Serialize both snapshots and writes. A waiting tab must recheck storage
  // after acquiring the lock, including any cooldown set by the previous tab.
  async function synchronize({mode, changedAt, maxAge = 60000}, requestedAt) {
    const retryAt = await store.get("retryAt");
    if (mode === "retry" && !retryAt) return;
    const token = localStorage.getItem("token");
    if (!token) {
      if (retryAt) await store.remove("retryAt");
      await store.set("today", "signin");
      return "signin";
    }
    if (retryAt > Date.now()) {
      if (mode === "start" && dreamingProfile?.token !== token) await store.set("today", "unavailable");
      return;
    }
    if (retryAt) await store.remove("retryAt");
    const linked = await store.get("account");
    const entries = await queued(linked);
    const today = await store.get("today");
    const checkedAt = currentProgress(today)?.checkedAt;
    const explicit = mode === "lookup" || mode === "connect";
    const fresh = checkedAt > requestedAt || (mode !== "start" && mode !== "goal" &&
      (Date.now() - checkedAt < maxAge || (changedAt && checkedAt >= changedAt)));
    if (!entries.length && mode === "flush" && !retryAt) return;
    if (fresh && !explicit && !retryAt && (!entries.length || today.account !== linked)) return;

    let user, snapshot;
    try {
      // A cached goal is enough for playback updates, never for writes.
      const goalChanged = checkedAt > dreamingProfile?.time && today.goal !== dreamingProfile.goal;
      const verify = entries.length || explicit || goalChanged || mode === "goal";
      const cache = entries.length || explicit ? null : await dreamingCache(token);
      if (mode === "goal") await store.set("lastGoalAt", Date.now());
      const goal = verify ? null : cache?.user("goal", await store.get("lastGoalAt"));
      user = goal?.data ?? await dreamingUser(token, verify ? 0 : mode === "start" ? 5000 : 5 * 60000);
      const account = await digest(user.userId.toLowerCase());
      const saved = account === linked && await drain(entries, token, account);
      if (saved) dreamingProfile = null; // Overall input changed.
      if (saved === "limited") return;
      if (token !== localStorage.getItem("token")) return "unavailable";
      if (mode !== "flush" || saved || retryAt) {
        const since = Math.max(changedAt || 0, await store.get("lastLogAt") || 0,
          today?.account === account ? checkedAt || 0 : 0);
        snapshot = await readProgress(token, user, account, cache, since);
        if (token === localStorage.getItem("token")) await store.set("today", snapshot);
      }
    } catch (error) {
      if (token !== localStorage.getItem("token")) return "unavailable";
      const failed = [401, 403].includes(error.status) ? "signin" : "unavailable";
      if (failed !== "signin") await store.set("retryAt", error.retryAt || Date.now() + 60000);
      if (token === localStorage.getItem("token")) await store.set("today", failed);
      if (!user) return failed;
    }
    if (mode === "lookup" && token === localStorage.getItem("token") && /^[a-f0-9]{24}$/i.test(user.userId))
      return {userId: user.userId.toLowerCase()};
    return snapshot;
  }

  function sync(options = {}) {
    if (location.origin !== "https://app.dreaming.com") return;
    const requestedAt = Date.now();
    return navigator.locks.request("alexs-ds-mods/logs", () => synchronize(options, requestedAt));
  }

  function flush() { return sync({mode: "flush"}); }
  async function retry() {
    if (await store.get("retryAt") <= Date.now()) return sync({mode: "retry"});
  }

  async function prune() {
    const today = "log/" + localDay() + "/";
    for (const key of await store.keys()) {
      if (key.startsWith("log/") && !key.startsWith(today) && !(await store.get(key))?.queued)
        await store.remove(key);
    }
  }

  return {handle, sync, flush, retry, prune};
}

function createExtensionLogger(api) {
  const storage = api.storage.local;
  return createLogger({
    get: async key => (await storage.get(key))[key],
    keys: () => storage.getKeys(),
    set: (key, value) => storage.set({[key]: value}),
    remove: key => storage.remove(key)
  });
}
