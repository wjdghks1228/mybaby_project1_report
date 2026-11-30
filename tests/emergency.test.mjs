import test from 'node:test';
import assert from 'node:assert/strict';
import {EMERGENCY_SYMPTOMS,EMERGENCY_CATEGORIES,EMERGENCY_SOURCES} from '../app/emergency-catalog.js';
import {findSymptoms,isYoungInfant,symptomContent,emergencyProfile} from '../app/emergency-ui.js';

test('증상은 분야·진료 신호·진료과·실제 출처와 자료 확인일을 함께 갖는다',()=>{
 assert.ok(EMERGENCY_SYMPTOMS.length>=30);assert.equal(new Set(EMERGENCY_SYMPTOMS.map(item=>item.id)).size,EMERGENCY_SYMPTOMS.length);
 for(const item of EMERGENCY_SYMPTOMS){assert.ok(EMERGENCY_CATEGORIES.some(category=>category.id===item.category));assert.ok(['emergency','urgent','observe'].includes(item.urgency));assert.ok(item.actions.length&&item.seekCare.length&&item.department&&item.sources.length);for(const key of item.sources){const source=EMERGENCY_SOURCES[key];assert.ok(source);assert.equal(new URL(source.url).protocol,'https:');assert.equal(source.checked,'2026-11-30');}assert.match(symptomContent(item),/의료진 감수 전/);}
});

test('띄어쓰기와 생활 표현으로 빠르게 찾고 검색 실패를 안전 판정으로 바꾸지 않는다',()=>{
 assert.ok(findSymptoms('누런콧물').some(item=>item.id==='yellow-runny-nose'));
 assert.ok(findSymptoms('귀 아픔','respiratory').some(item=>item.id==='ear-pain'));
 assert.deepEqual(findSymptoms('구토','skin-injury'),[]);assert.deepEqual(findSymptoms('<script>'),[]);
 const ids=['breathing-difficulty','unresponsive','green-vomit','blood-vomit','seizure','choking'];
 for(const id of ids){const item=EMERGENCY_SYMPTOMS.find(item=>item.id===id);assert.equal(item.urgency,'emergency');assert.match(item.actions.join(' ')+item.seekCare.join(' '),/119/);}
});

test('영아 주의 안내는 출생 전을 제외하고 실제 3개월 경계를 따른다',()=>{
 const child={date:'2026-08-31',unborn:false};
 assert.equal(isYoungInfant(child,+new Date('2026-11-29T23:59:00')),true);assert.equal(isYoungInfant(child,+new Date('2026-11-30T00:00:00')),false);
 assert.equal(isYoungInfant({...child,unborn:true}),false);assert.equal(isYoungInfant({date:'invalid',unborn:false}),false);
});

test('증상 제목·내용은 HTML로 실행하지 않고 기관 링크와 진료 신호를 유지한다',()=>{
 const item={...EMERGENCY_SYMPTOMS[0],situation:'<img src=x onerror=alert(1)>',actions:['<script>alert(1)</script>']};
 const html=symptomContent(item);assert.doesNotMatch(html,/<img|<script>/);assert.match(html,/&lt;img/);assert.match(html,/자료 확인/);assert.match(html,/tel:119/);
});

test('PIN 없이 여는 안내에는 잠긴 가족 프로필이나 월령 정보를 전달하지 않는다',()=>{
 const state={child:{id:'synthetic-child',name:'가상 검증',date:'2026-11-20'},records:[{type:'temperature',value:36.5}]};
 assert.equal(emergencyProfile(state,{connected:true,unlocked:false}),null);
 assert.equal(emergencyProfile(state,{connected:true,unlocked:true}),state.child);
 assert.equal(emergencyProfile(state,{connected:false,unlocked:false}),state.child);
});
