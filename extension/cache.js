// Read Dreaming's persisted React Query snapshot. Its schema is private to
// the app, so an unfamiliar layout or unavailable database is a cache miss.
const dreamingCache = (() => {
  const name = "react_query_offline_db";
  const minute = 60000;
  let pending;

  async function read() {
    if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
    // Opening a missing database would create it. Also abort an upgrade if
    // the site deleted its database between enumeration and open.
    if (!(await indexedDB.databases()).some(db => db.name === name && db.version === 1)) return;
    return new Promise(resolve => {
      const request = indexedDB.open(name);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = request.onblocked = () => resolve();
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (db.version !== 1 || !db.objectStoreNames.contains("queries")) return resolve();
          const tx = db.transaction("queries", "readonly");
          const rows = tx.objectStore("queries").getAll(undefined, 2);
          tx.onabort = () => resolve();
          tx.oncomplete = () => resolve(rows.result.length === 1 ? rows.result[0] : undefined);
        } catch {
          resolve();
        } finally {
          db.close();
        }
      };
    });
  }

  // Use the same session ID field as Dreaming only to reject unrelated
  // display data. Never use a token claim or cached row to authorize a write.
  function sessionId(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) return;
      const {id, exp} = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (exp != null && (!Number.isFinite(exp) || exp * 1000 <= Date.now())) return;
      if (/^[a-f\d]{24}$/i.test(id)) return id;
    } catch { /* Unknown session format. */ }
  }

  const number = value => Number.isFinite(value) && value >= 0;
  const dictionary = value => value && typeof value === "object" && !Array.isArray(value);

  function snapshot(row, token) {
    if (row?.buster !== "v8" || !Array.isArray(row.state?.queries)) return;
    const queries = new Map();
    for (const item of row.state.queries) {
      if (!Array.isArray(item?.queryKey)) continue;
      const key = JSON.stringify(item.queryKey);
      queries.set(key, queries.has(key) ? null : item.state);
    }
    function get(key, age, since = 0) {
      const state = queries.get(JSON.stringify(key));
      if (state?.status !== "success" || state.isInvalidated || state.isFetching || state.isPaused ||
          (state.fetchStatus && state.fetchStatus !== "idle") || state.error ||
          token !== localStorage.getItem("token")) return;
      const time = state.dataUpdatedAt;
      if (!number(time) || !time || time > Date.now() || Date.now() - time >= age || time < since) return;
      return {data: state.data, time};
    }

    // The owner labels the other queries. Even when the goal is stale,
    // a live profile lookup can confirm the owner of a newer day record.
    const owner = get(["userState"], Infinity);
    const id = owner?.data?.userId;
    const session = sessionId(token);
    function matches(userId) {
      return !!id && id === userId && (!session || session === id);
    }

    function user(purpose, since = 0) {
      if (!session || !matches(session) || owner.time < since || Date.now() - owner.time >= 5 * minute) return;
      const u = owner.data;
      if (u.username != null && typeof u.username !== "string") return;
      if (purpose === "progress") {
        if (Date.now() - owner.time >= minute || !number(u.cumulativeWatchTimes?.es) ||
            !dictionary(u.externalTimeSummary) ||
            (u.externalTimeSummary.es != null && !number(u.externalTimeSummary.es.timeSeconds))) return;
      } else if (purpose === "goal" && !number(u.dailyGoals?.es)) return;
      return {time: owner.time, data: {
        userId: id, username: u.username, dailyGoals: {es: u.dailyGoals?.es},
        cumulativeWatchTimes: {es: u.cumulativeWatchTimes?.es},
        externalTimeSummary: {es: {timeSeconds: u.externalTimeSummary?.es?.timeSeconds}}
      }};
    }

    function day(userId, date, since) {
      if (!matches(userId)) return;
      const single = get(["dayWatchedTimeState", date, "es"], minute, since);
      const all = get(["dayWatchedTimesState", "es"], minute, since);
      const daily = Array.isArray(all?.data) && all.data.find(item => item?.date === date);
      const valid = item => item?.date === date && number(item.timeSeconds) &&
        (!item.userId || item.userId === userId) && (!item.language || item.language === "es");
      if (valid(single?.data) && valid(daily) && single.data.timeSeconds !== daily.timeSeconds) return;
      if (valid(single?.data)) return single;
      if (valid(daily)) return {data: daily, time: all.time};
    }

    function profile(userId, route, since, visible = []) {
      if (!matches(userId)) return;
      const keys = new Set([userId, route]);
      if (typeof owner.data.username === "string") {
        keys.add(owner.data.username);
        keys.add("@" + owner.data.username);
      }
      for (const key of keys) {
        if (!key) continue;
        const hit = get(["userProfileState", key, "es"], minute, since);
        const badges = hit?.data?.achievements;
        if (hit?.data?.userId === userId && Array.isArray(badges) && badges.length &&
            badges.every(b => b?.slug && typeof b.type === "string" && b.type) &&
            visible.every(slug => badges.some(b => b.slug === slug))) return hit;
      }
    }

    function history(userId, since) {
      if (!matches(userId)) return;
      const hit = get(["watchedVideosState", "es"], 5 * minute, since);
      const marker = get(["watchedVideosSyncedAtState", "es"], 5 * minute);
      // Only the merged dictionary has a sync baseline. An incremental
      // response by itself cannot establish which series were completed.
      if (!dictionary(hit?.data) || !marker?.data || marker.time > hit.time) return;
      const stamp = marker.data;
      if (!number(stamp) && typeof stamp !== "string") return;
      let syncedAt = /^\d+$/.test(stamp) ? Number(stamp) : Date.parse(stamp);
      if (syncedAt < 1e12) syncedAt *= 1000;
      if (!number(syncedAt) || Math.abs(Date.now() - syncedAt) >= 5 * minute) return;
      const watchedVideos = [];
      for (const [key, record] of Object.entries(hit.data)) {
        if (record?.videoId !== key || typeof record.watched !== "boolean" ||
            (record.userId && record.userId !== userId) || (record.language && record.language !== "es") ||
            (record.watchPosition != null && !number(record.watchPosition))) return;
        watchedVideos.push(record);
      }
      if (!watchedVideos.length && owner.data.cumulativeWatchTimes?.es !== 0) return;
      return {time: hit.time, data: {full: true, watchedVideos}};
    }

    function catalog() {
      const hit = get(["videosState", "es"], 30 * minute);
      const data = hit?.data;
      if (!Array.isArray(data?.videos) || !data.videos.length ||
          !data.videos.every(v => v?._id && number(v.duration) && Array.isArray(v.guides) &&
            (!v.language || v.language === "es")) ||
          !dictionary(data.guidesDictionary)) return;
      const guides = Object.values(data.guidesDictionary);
      if (!guides.length || !guides.every(g => typeof g?.name === "string" &&
          (g.country == null || typeof g.country === "string"))) return;
      const publication = data.nextPublicationTime;
      if (publication && !(Date.parse(publication) > Date.now())) return;
      return {time: hit.time, data: {videos: data.videos, guides, nextPublicationTime: publication}};
    }

    function series(userId) {
      if (!matches(userId)) return;
      const hit = get(["seriesState", "es"], 30 * minute);
      const list = hit?.data?.series;
      if (!Array.isArray(list) || !list.length || !list.every(s => s?._id && typeof s.title === "string" &&
          s.title && number(s.numberOfEpisodes) && (!s.language || s.language === "es"))) return;
      return {time: hit.time, data: {series: list}};
    }
    return {user, day, profile, history, catalog, series};
  }

  return async function open(token) {
    if (!token || location.origin !== "https://app.dreaming.com") return;
    try {
      if (typeof indexedDB === "undefined") return;
      if (!pending) {
        const task = pending = Promise.race([
          read(), new Promise(resolve => setTimeout(resolve, 1000))
        ]).catch(() => undefined);
        // Share one large structured clone across simultaneous page consumers.
        setTimeout(() => { if (pending === task) pending = null; }, 1000);
      }
      const row = await pending;
      if (token === localStorage.getItem("token")) return snapshot(row, token);
    } catch { /* Fall through to the normal request. */ }
  };
})();
