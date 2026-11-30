import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceUI} from '../app/voice-ui.js';

function setup({saveOK=true}={}){
 const previousDocument=globalThis.document,previousWindow=globalThis.window;
 const elements=new Map(['voice-status','voice-result','voice-finish','voice-again'].map(id=>[id,{textContent:'',onclick:null}]));
 const choices=Array.from({length:4},(_,i)=>({dataset:{voiceDetail:String(i)},onclick:null}));
 globalThis.document={querySelector:selector=>elements.get(selector.slice(1))??null,querySelectorAll:selector=>selector==='[data-voice-detail]'?choices:[]};
 const started=[],spoken=[],saved=[],notices=[];
 globalThis.window={AndroidVoice:{isSupported:()=>true,start:id=>started.push(id),cancel:()=>{},speak:text=>spoken.push(text)}};
 let state={child:{id:'synthetic-child'},records:[],sync:{recordEpoch:0}},auth={connected:true,unlocked:true},ui;
 ui=createVoiceUI({read:()=>state,status:()=>auth,base:type=>({id:crypto.randomUUID(),child_id:state.child.id,type,at:Date.now(),memo:null}),save:record=>{if(!saveOK)return false;saved.push(record);ui.cancel();return true;},modal:(_title,_body,bind)=>bind?.(),close:()=>ui.cancel(),toast:text=>notices.push(text),icon:()=>''});
 return {ui,started,spoken,saved,notices,choices,elements,read:()=>state,replace:next=>{state=next;},lock:()=>{auth={connected:true,unlocked:false};},restore:()=>{globalThis.document=previousDocument;globalThis.window=previousWindow;}};
}

test('음성은 최종 결과 한 번만 저장하고 실제 성공 뒤에만 응답한다',()=>{
 const app=setup();try{
  app.ui.start();const result={id:app.started[0],text:'분유 100밀리 기록해줘'};
  app.ui.result(result);app.ui.result(result);
  assert.equal(app.saved.length,1);assert.equal(app.saved[0].amount,100);assert.deepEqual(app.spoken,['기록되었습니다.']);
 }finally{app.restore();}
});

test('종류가 빠진 수유는 선택 전 저장하지 않고 선택 후에도 중복 저장하지 않는다',()=>{
 const app=setup();try{
  app.ui.start();app.ui.result({id:app.started[0],text:'수유 100밀리 기록해줘'});
  assert.equal(app.saved.length,0);app.choices[2].onclick();app.choices[2].onclick();
  assert.equal(app.saved.length,1);assert.equal(app.saved[0].kind,'유축유');
 }finally{app.restore();}
});

test('취소하거나 기록함이 바뀐 뒤 오는 결과는 저장하지 않는다',()=>{
 const app=setup();try{
  app.ui.start();const id=app.started[0];app.ui.cancel();app.ui.result({id,text:'소변 기록해줘'});assert.equal(app.saved.length,0);
  app.ui.start();const newer=app.started.at(-1);app.replace({...app.read(),sync:{recordEpoch:1}});app.ui.result({id:newer,text:'소변 기록해줘'});assert.equal(app.saved.length,0);
 }finally{app.restore();}
});

test('저장 실패·인식 오류·가족 잠금에서는 저장 성공 음성을 내보내지 않는다',()=>{
 const app=setup({saveOK:false});try{
  app.ui.start();app.ui.result({id:app.started[0],text:'소변 기록해줘'});assert.equal(app.spoken.length,0);assert.match(app.elements.get('voice-status').textContent,/저장하지 못/);
  app.ui.start();app.ui.result({id:app.started.at(-1),error:'마이크 권한을 확인해주세요.'});assert.equal(app.saved.length,0);
  app.lock();const before=app.started.length;app.ui.start();assert.equal(app.started.length,before);
 }finally{app.restore();}
});
