// Model the single persisted React Query record, including independent query ages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../extension/cache.js"), "utf8");
const id = "a".repeat(24);
const day = "2026-12-24";
const now = Date.now();
const token = "session." + Buffer.from(JSON.stringify({id})).toString("base64url") + ".test";
function fixture() {
  const row = {buster:"v8", timestamp:now, state:{queries:[]}};
  function add(queryKey, data) {
    const state = {data, status:"success", dataUpdatedAt:now};
    row.state.queries.push({queryKey, state});
    return state;
  }
  const user = add(["userState"], {userId:id, username:"alex", dailyGoals:{es:1200},
    cumulativeWatchTimes:{es:3500}, externalTimeSummary:{es:{timeSeconds:120}}});
  const today = add(["dayWatchedTimeState", day, "es"], {date:day, timeSeconds:45});
  const history = add(["watchedVideosState","es"], {one:{videoId:"one", watched:true}});
  const sync = add(["watchedVideosSyncedAtState","es"], new Date(now).toISOString());
  const profile = add(["userProfileState","@alex","es"], {userId:id, achievements:[{slug:"a", type:"SERIES_BEGINNER"}]});
  const catalog = add(["videosState","es"], {videos:[{_id:"one",duration:60,guides:["Ana"],level:"beginner"}],
    guidesDictionary:{Ana:{name:"Ana",country:"Spain"}}});
  const series = add(["seriesState","es"], {series:[{_id:1,title:"One",numberOfEpisodes:1,level:"beginner"}]});
  return {row,add,user,today,history,sync,profile,catalog,series};
}

async function open(f, session = token) {
  const env = {location:{origin:"https://app.dreaming.com"}, atob,
    localStorage:{getItem:()=>session}, setTimeout:(fn,ms)=>setTimeout(fn,ms).unref(),
    indexedDB:{
      databases:async()=>[{name:"react_query_offline_db",version:1}],
      open() {
        const db = {version:1, close(){}, objectStoreNames:{contains:name=>name==="queries"},
          transaction(store, mode) {
            assert.equal(store, "queries");
            assert.equal(mode, "readonly");
            const tx = {objectStore:()=>({getAll:()=>({result:[f.row]})})};
            queueMicrotask(()=>tx.oncomplete());
            return tx;
          }};
        const request = {result:db};
        queueMicrotask(()=>request.onsuccess());
        return request;
      }
    }};
  return vm.runInNewContext(source + "\ndreamingCache", env)(session);
}

async function test() {
  let f = fixture(), cache = await open(f);
  assert.equal(cache.user("goal").data.dailyGoals.es,1200);
  assert.equal(cache.user("progress").data.cumulativeWatchTimes.es,3500);
  assert.equal(cache.day(id,day).data.timeSeconds,45);
  assert.equal(cache.day(id,day,now+1),undefined);
  assert.equal(cache.profile(id,"me").data.achievements.length,1);
  assert.equal(cache.profile(id,"me",0,["missing"]),undefined);
  assert.equal(cache.history(id).data.watchedVideos.length,1);
  assert.equal(cache.catalog().data.guides[0].country,"Spain");
  assert.equal(cache.series(id).data.series.length,1);

  f.today.dataUpdatedAt -= 61000;
  f.add(["dayWatchedTimeState",day,"fr"],{date:day,timeSeconds:900});
  assert.equal((await open(f)).day(id,day),undefined);
  f.add(["dayWatchedTimesState","es"],[{date:day,timeSeconds:0}]);
  assert.equal((await open(f)).day(id,day).data.timeSeconds,0);
  f.today.dataUpdatedAt = now;
  assert.equal((await open(f)).day(id,day),undefined,"conflicting native totals");
  f.user.dataUpdatedAt -= 61000;
  cache = await open(f);
  assert.equal(cache.user("progress"),undefined);
  assert(cache.user("goal"));
  f.profile.isInvalidated = true;
  f.catalog.data.nextPublicationTime = new Date(now-5000).toISOString();
  f.series.data.series = [];
  assert.equal(cache.profile(id,"me"),undefined);
  assert.equal(cache.catalog(),undefined);
  assert.equal(cache.series(id),undefined);

  f = fixture();
  f.history.data = {full:false,watchedVideos:[]};
  assert.equal((await open(f)).history(id),undefined);
  f = fixture();
  f.sync.data = new Date(now - 3600000).toISOString();
  assert.equal((await open(f)).history(id),undefined);
  f.sync.data = undefined;
  assert.equal((await open(f)).history(id),undefined);
  f = fixture();
  f.user.data.userId = "b".repeat(24);
  cache = await open(f);
  assert.equal(cache.user("goal"),undefined);
  assert.equal(cache.day(id,day),undefined);
  assert.equal(cache.profile(id,"me"),undefined);
  assert.equal(cache.history(id),undefined);
  assert.equal((await open(fixture(),"unknown")).user("identity"),undefined);
  f.row.buster = "unrecognized";
  assert.equal(await open(f),undefined);
  console.log("PASS read-only native cache, per-query expiry, account, language, day and completeness checks");
}
test().catch(error=>{console.error(error);process.exitCode=1});
