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

  async function submit(account, entry) {
    const origin = "https://app.dreaming.com";
    if (location.origin !== origin) return "unavailable";
    let posting = false;
    try {
      const token = localStorage.getItem("token");
      if (!token) return "signin";
      const options = {
        headers: {Authorization: "Bearer " + token},
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000)
      };
      const zone = -new Date().getTimezoneOffset() / 60;
      const profile = await fetch(origin + "/api/user?timezone=" + zone, options);
      if (!profile.ok) return "unavailable";
      const id = (await profile.json())?.user?.userId;
      if (!id || await digest(id.toLowerCase()) !== account ||
          await store.get("account") !== account || localStorage.getItem("token") !== token)
        return "account";

      posting = true;
      const response = await fetch(origin + "/api/externalTime?language=es", {
        ...options, method: "POST", body: JSON.stringify(entry)
      });
      if ([401, 403].includes(response.status)) return "signin";
      if ([400, 422].includes(response.status)) return "invalid";
      if (response.status === 429) return "limit";
      if (!response.ok) return "uncertain";
      if (response.status !== 204) {
        const data = await response.json();
        if (data?.error || data?.success === false) return "uncertain";
      }
      return "saved";
    } catch {
      return posting ? "uncertain" : "unavailable";
    }
  }

  async function drain() {
    const account = await store.get("account");
    if (!account) return;
    let saved = false;
    for (const key of await store.keys()) {
      if (!key.startsWith("log/")) continue;
      const record = await store.get(key);
      if (!record?.queued || record.account !== account) continue;
      const entry = record.pending;
      const status = await submit(account, entry);
      if (status === "saved") {
        await store.set(key, {saved: true, seconds: entry.timeSeconds});
        saved = true;
      } else if (status === "invalid") {
        await store.set(key, {error: status});
      } else if (status === "uncertain") {
        // Require an explicit retry with the same idempotency key after a lost response.
        await store.set(key, {pending: entry});
      } else {
        // Signed out, wrong account, offline or rate-limited. Try again on a later sync.
        break;
      }
    }
    if (saved) await store.set("today", await readProgress());
  }

  function flush() {
    if (location.origin !== "https://app.dreaming.com") return;
    // Multiple Dreaming tabs can be notified of the same entry.
    return navigator.locks.request("alexs-ds-mods/logs", drain);
  }

  async function prune() {
    const today = "log/" + localDay() + "/";
    for (const key of await store.keys()) {
      if (key.startsWith("log/") && !key.startsWith(today) && !(await store.get(key))?.queued)
        await store.remove(key);
    }
  }

  return {handle, flush, prune};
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
