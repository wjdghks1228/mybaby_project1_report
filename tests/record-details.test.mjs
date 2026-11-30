import test from 'node:test';
import assert from 'node:assert/strict';
import {summary,validate} from '../app/model.js';
import {snackBreakdown,needsDetailedClient} from '../app/record-details.js';
import {journalEntries} from '../app/journal.js';
import {dayTimeline} from '../app/day-view.js';
import {detailReportCards} from '../app/reports.js';
const at=value=>+new Date(value),day='2026-11-30',now=at('2026-11-30T18:00:00');
const base=type=>({id:crypto.randomUUID(),type,at:at(day+'T10:00:00'),memo:null});

test('간식은 단위별로 집계하며 수유량과 이유식에 섞이지 않는다',()=>{
 const rows=[{...base('feeding'),kind:'분유',amount:100},{...base('food'),kind:'이유식',foodName:'미음',amount:30,unit:'g'},...['mL','g','개'].map((unit,i)=>({...base('snack'),kind:'과자',snackName:'직접 입력 과자',amount:[20,3,2][i],unit})),{...base('snack'),kind:'물',snackName:'물',amount:null,unit:'mL'}];
 rows.forEach(validate);const s=summary(rows,day,now);
 assert.equal(s.amount,100);assert.equal(s.food.amount,30);
 const cracker=s.snacks.find(item=>item.kind==='과자');assert.equal(cracker.count,3);assert.deepEqual(cracker.units.map(item=>item.amount),[20,3,2]);
 assert.equal(s.snacks.find(item=>item.kind==='물').units[0].amount,null);
 assert.equal(s.snacks.find(item=>item.kind==='물').units[0].unknown,1);
 const html=detailReportCards(rows);assert.match(html,/20 mL/);assert.match(html,/3 g/);assert.match(html,/2 개/);
 assert.deepEqual(JSON.parse(JSON.stringify(rows)),rows);
});

test('간식·기저귀·측정 부위의 잘못된 조합을 거절하고 구버전 상세 미기록은 유지한다',()=>{
 const snack={...base('snack'),kind:'기타',snackName:'쌀과자',amount:2,unit:'개'};
 assert.doesNotThrow(()=>validate(snack));
 for(const patch of [{snackName:''},{unit:'L'},{amount:0},{amount:-1},{amount:2001},{amount:NaN},{kind:'미지원'}])assert.throws(()=>validate({...snack,...patch}));
 for(const kind of ['소변','대변','소변 + 대변'])assert.doesNotThrow(()=>validate({...base('diaper'),kind}));
 assert.doesNotThrow(()=>validate({...base('diaper'),kind:'소변 + 대변',urineColor:'진한 노랑',stoolColor:'초록',stoolConsistency:'묽은 변'}));
 for(const patch of [{kind:'소변',stoolColor:'초록'},{kind:'대변',urineColor:'갈색'},{kind:'대변',stoolConsistency:'추측 상태'},{kind:'소변',urineColor:'푸른색'}])assert.throws(()=>validate({...base('diaper'),...patch}));
 assert.doesNotThrow(()=>validate({...base('temperature'),value:36.5}));
 assert.throws(()=>validate({...base('temperature'),value:36.5,measurementSite:'자동 추정'}));
 assert.equal(needsDetailedClient({...base('temperature'),value:36.5}),false);assert.equal(needsDetailedClient({...snack}),true);
});

test('체온은 부위별로 나누고 기존 기록에 측정 부위를 추정해 넣지 않는다',()=>{
 const rows=[{...base('temperature'),value:36.5,measurementSite:'귀'},{...base('temperature'),value:37.1,measurementSite:'귀'},{...base('temperature'),value:36.3,measurementSite:'겨드랑이'},{...base('temperature'),value:36.7}];
 const groups=summary(rows,day,now).temperatureSites;
 assert.ok(Math.abs(groups.find(item=>item.site==='귀').average-36.8)<0.0001);assert.equal(groups.find(item=>item.site==='겨드랑이').average,36.3);assert.equal(groups.find(item=>item.site==='미기록').count,1);
 assert.equal(rows[3].measurementSite,undefined);
});

test('홈 기록은 8개로 자르지 않고 시간순이며 식사·화장실 필터와 자정 수면을 처리한다',()=>{
 const rows=Array.from({length:12},(_,i)=>({...base('feeding'),at:at(day+'T00:10:00')+i*60000,kind:'분유',amount:40}));
 const active={...base('sleep'),at:at('2026-11-29T23:00:00'),end:at(day+'T01:00:00')};
 rows.push({...base('snack'),kind:'우유',snackName:'우유',amount:30,unit:'mL'},active,{...base('diaper'),kind:'소변'});
 const all=journalEntries(rows,day,'all',now);assert.equal(all.length,15);assert.equal(all[0].id,active.id);assert.equal(all.filter(item=>item.id===active.id).length,1);
 assert.equal(journalEntries(rows,day,'meal',now).length,13);assert.equal(journalEntries(rows,day,'sleep',now).length,1);assert.equal(journalEntries(rows,day,'diaper',now).length,1);
 assert.equal(dayTimeline(rows,day,'feeding',now).events.flatMap(item=>item.records).length,13);
 assert.deepEqual(journalEntries(rows,'2026-11-28'),[]);
});
