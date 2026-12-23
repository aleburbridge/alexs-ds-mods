const assert=require('node:assert/strict'), vm=require('node:vm'),fs=require('node:fs');
const context={location:{origin:'https://app.dreaming.com'},window:{top:null}};
context.window.top=context.window;
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../extension/achievements.js'),'utf8').split('  const css =')[0]+'Object.assign(globalThis, {summarize,describe,progressTimes,formatCalendar,suggestions,timeLeft});})();',context);
const {summarize,describe,progressTimes,formatCalendar,suggestions,timeLeft}=context;
const history={full:true,watchedVideos:[{videoId:'a',watched:true},{videoId:'a',watched:true},{videoId:'b',watched:false,watchPosition:120},{videoId:'c',watched:true},{videoId:'d',watched:true}]};
const v=(_id,seriesId,level='beginner')=>({_id,seriesId,level,duration:1800,guides:['A','B'],language:'es'});
const catalog={videos:[v('a',1),v('a',1),v('b',1),v('c',2),v('d',3),v('e',4)],guides:[{name:'A',country:'Spain'},{name:'B',country:'Spain'}]};
const meta={series:[{_id:2,level:'intermediate',numberOfEpisodes:1},{_id:3,level:'beginner',numberOfEpisodes:3}]};
const stats=summarize(catalog,history,meta);
assert.equal(stats.countries.get('SPAIN'),5520);
assert.equal(stats.teachers.get('B'),5520);
assert.equal(stats.series.length,4);
assert.equal(stats.series.filter(s=>s.complete).length,1);
assert.equal(describe({type:'SERIES_INTERMEDIATE'},stats).text,'1 / 10');
assert.equal(describe({type:'SERIES_BEGINNER'},stats).text,'0 / 10');
assert.equal(describe({type:'SERIES_BEGINNER',achievedAt:'2026'},stats).text,'10 / 10');
assert.equal(describe({type:'SERIES_SUPERBEGINNER'},stats).text,'0 / 5');
assert.equal(describe({type:'COUNTRY_SPAIN'},stats).text,'≈92 / 180 min');
assert.equal(describe({type:'GUIDES_ENCOUNTERED',options:{amount:6}},stats,3).text,'≈3 / 6');
assert.equal(describe({type:'CHALLENGE_BACKGROUND'},stats).text,'Goal 3 h');
assert.equal(describe({type:'SERIES_BEGINNER'},summarize(catalog,history)).text,'≈2 / 10');
assert.throws(()=>summarize(catalog,{...history,full:false},meta));
console.log('PASS duplicate episodes, partial playback, mixed guide time, upcoming episodes, metadata, thresholds, earned state and history safeguards');
for(const earned of [true,false]){
 const p=describe({type:'GUIDES_ENCOUNTERED',options:{amount:3},achievedAt:earned?'today':null},{teachers:new Map([['A',3599],['B',0],['C',3600],['D',4200],['E',123.45]])},0);
 assert.equal(p.teachers.map(t=>t.name).join(''),'AEDCB');
 assert.equal(p.teachers.map(t=>t.left).join(','),'1,3477,0,0,3600');
 assert.equal(p.teachers[2].watched,4200);
}
console.log('PASS 0 seconds, fractional, one second short, exactly one hour and over an hour on both earned and locked badges');
for (const [platform,outside,expected] of [
  [125*3600+31*60+59,60,'125h 32m'], [0,0,'0m'], [59,0,'0m'],
  [3600,60,'1h 1m'], [3599,1,'1h'], [null,null,null], [35*60,undefined,'35m']
]){
 const times=progressTimes({cumulativeWatchTimes:{es:platform,fr:5000}, externalTimeSummary:{es:{timeSeconds:outside},fr:{timeSeconds:1000}}});
 assert.equal(times === null ? null : times.total,expected);
}
const remaining=(seconds,target,outside=0)=>progressTimes({
  cumulativeWatchTimes:{es:seconds}, externalTimeSummary:{es:{timeSeconds:outside}}
},target).remaining;
assert.equal(remaining(125*3600+31*60+59,'150 hrs',60),'24h 28m');
assert.equal(remaining(49*3600,'50 hrs'),'1h');
assert.equal(remaining(50*3600-35*60,'50 hrs'),'35m');
assert.equal(remaining(50*3600-1,'50 hrs'),'1m');
assert.equal(remaining(50*3600,'50 hrs'),null);
assert.equal(remaining(50*3600,'150 hrs'),'100h');
assert.equal(remaining(1500*3600,undefined),null);
assert.equal(remaining(3600,'Loading'),null);
console.log('PASS Spanish total, next level, minute boundaries and missing targets');

// Keep both nodes intact when React reuses a calendar cell for another month.
context.Node = {TEXT_NODE: 3};
const number = {nodeType: 3, data: '125', nextSibling: {nodeType: 3, data: 'm'}};
const cell = {
  firstChild: number,
  get textContent() { return number.data + (number.nextSibling?.data || ''); },
  classList: {add(name) { assert.equal(name, 'dsp-day-time'); }}
};
context.document = {querySelector: () => ({querySelectorAll: () => [cell]})};
for (const unit of [number.nextSibling, null]) {
  number.nextSibling = unit;
  for (const [minutes, expected] of [
    [35,'35m'], [125,'2h 5m'], [60,'1h'], [120,'2h'], [0,'0m'],
    [7,'7m'], [59,'59m'], [120,'2h'], [61,'1h 1m']
  ]) {
    number.data = String(minutes) + (unit ? '' : 'm');
    formatCalendar();
    formatCalendar();
    assert.equal(cell.textContent, expected);
    assert.equal(number.nextSibling, unit);
  }
}
console.log('PASS calendar labels, repeated renders and month changes');
function sample(id,done,length,position=0,count=10,cut=0) {
 const videos=Array.from({length:count},(_,i)=>({...v(id+i,id),duration:length,endCutout:cut}));
 const watchedVideos=videos.map((x,i)=>({videoId:x._id,watched:i<done,watchPosition:i===done?position:0}));
 const result=summarize({videos},{full:true,watchedVideos},{series:[{_id:id,title:id}]}).series[0];
 return result;
}
const long=sample('Long',8,3600),short=sample('Short',5,300),partial=sample('Partial',0,2000,500,1,60);
assert.equal(long.remaining,7200);
assert.equal(short.remaining,1500);
assert.equal(partial.remaining,1440);
const picks=suggestions([long,short,partial,sample('Unknown',9,null),sample('Done',10,12),{...long,title:'Future',total:11,remaining:20}]);
assert.equal(picks.map(s=>s.title).join(','),'Partial,Short,Long,Unknown');
assert.equal(picks.map(s=>timeLeft(s.remaining)).join(','),'24m left,25m left,2h left,Time unknown');
assert.equal(suggestions([sample('many',0,30),sample('few',0,600,0,2)])[0].title,'many');
assert.equal(suggestions([short,sample('Single',9,1500)])[0].title,'Single');
assert.equal(timeLeft(3599),'1h left');
assert.equal(timeLeft(31),'31s left');
console.log('PASS time-based ranking, partial first episode, end cuts, unreleased and completed series, missing duration, ties and fallback');

const newSeries=sample('New',0,300,0,4);
assert.equal(newSeries.remaining,1200);
assert.equal(newSeries.started,false);
assert.equal(suggestions([long,short,partial,newSeries]).map(s=>s.title).join(','),'New,Partial,Short,Long');
assert.equal(suggestions([sample('Equal',0,1500,0,1),short])[0].title,'Short');
assert.equal(suggestions([short,newSeries,sample('Longer',0,1800,0,1),long]).map(s=>s.title).join(','),'New,Short,Longer,Long');
assert.equal(suggestions([long,partial,short,sample('Longer',0,9999)]).map(s=>s.title).join(','),'Partial,Short,Long,Longer');
console.log('PASS mixed suggestions, unstarted runtime, ties and full list');
const seriesWithGuides=summarize({videos:[
 {...v('1','cast'),guides:['Ana','Ana','Pablo']},
 {...v('2','cast'),guides:['Pablo','Ester']},
 {...v('3','cast'),guides:['Pablo','   ']},
 {...v('4','unknown'),guides:[]},
 {...v('5','cast'),guides:['Future'],publishedAt:'2099-01-01'},
]}, {full:true,watchedVideos:[{videoId:'1',watched:true}]}).series;
assert.equal(seriesWithGuides[0].guides.join(', '),'Pablo, Ana, Ester');
assert.equal(seriesWithGuides[1].guides.length,0);
console.log('PASS guide frequency, deduplication, unwatched episodes, future episodes and missing credits');
for (const earned of [true,false]) {
  const p=describe({type:'GUIDES_ENCOUNTERED',slug:'fluent-in-people',options:{amount:15},achievedAt:earned?'today':null},{teachers:new Map([['A',0],['B',3599],['C',3600],['D',3601],['E',8592]])},9);
  assert.equal(p.watchedTeachers.map(t=>t.name).join(''),'EDC');
  assert.equal(p.closest.map(t=>t.name).join(''),'BA');
}
console.log('PASS Already watched uses actual estimated times at or above 1h even when the server milestone is higher');

const people=describe({type:'GUIDES_ENCOUNTERED',slug:'fluent-in-people',options:{amount:15}},{teachers:new Map([['A',0],['E',1],['F',3599],['C',3200],['B',3200],['Z',0],['G',3600]])},0);
assert.deepEqual(Array.from(people.closest,t=>t.name),['F','B','C','E','A','Z']);
assert.deepEqual(Array.from(people.closest,t=>t.left),[1,400,400,3599,3600,3600]);
console.log('PASS all remaining teachers, ties, and zero-time teachers last');
