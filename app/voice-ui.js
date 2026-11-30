import {parseVoiceCommand} from './voice-command.js';
import {TEMPERATURE_SITES} from './record-details.js';
const voiceEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createVoiceUI({read,status,base,save,modal,close,toast,icon,afterTemperature}){
 let pending=null,generation=0;
 const native=()=>window.AndroidVoice;
 function cancel(){generation++;pending=null;native()?.cancel?.();}
 function eligible(source){const state=read(),auth=status();return state.child?.id===source.childId&&(state.sync?.recordEpoch??0)===source.epoch&&(!auth.connected||auth.unlocked);}
 function speak(message){try{native()?.speak?.(message);}catch{}}
 function start(){
  const auth=status();if(!read().child||auth.connected&&!auth.unlocked)return toast('아이 프로필과 가족 PIN 입장을 먼저 확인해주세요.');
  cancel();
  const available=native()?.isSupported?.()??false;
  modal('말로 남기는 작은 기록',`<div class="voice-sheet"><span class="voice-mark">${icon('mic',36)}</span><h3 id="voice-status">${available?'한 가지 기록을 말해주세요':'Android 앱에서 음성 기록을 사용해요'}</h3><p id="voice-result" class="voice-result" aria-live="polite">${available?'예: 분유 100밀리 기록해줘':'기기 내 한국어 음성인식을 지원하는 Android 12 이상 기기에서 사용할 수 있어요.'}</p><div class="voice-examples"><span>소변 기록해줘</span><span>겨드랑이 체온 36.5도</span><span>수면 시작</span></div><p class="form-help">마이크를 누른 동안 한 번만 들어요. 호출어는 필요 없어요. 음성과 인식 문장은 기록함에 보관하지 않아요.</p>${available?'<button type="button" class="primary full" id="voice-again">다시 말하기</button>':''}<button type="button" class="full" id="voice-finish">닫기</button></div>`,()=>{
   document.querySelector('#voice-finish').onclick=close;
   if(available){document.querySelector('#voice-again').onclick=listen;listen();}
  });
 }
 function listen(){
  cancel();const state=read();
  pending={id:crypto.randomUUID(),childId:state.child.id,epoch:state.sync?.recordEpoch??0};
  document.querySelector('#voice-status').textContent='듣고 있어요';
  document.querySelector('#voice-result').textContent='한 가지 기록과 양을 짧게 말해주세요.';
  native().start(pending.id);
 }
 function result(payload){
  if(!pending||payload?.id!==pending.id)return;
  const source=pending;pending=null;
  if(!eligible(source)){cancel();return toast('기록함이 바뀌었어요. 가족 기록을 확인한 뒤 다시 말해주세요.');}
  if(payload.error){document.querySelector('#voice-status').textContent='음성을 확인해주세요';document.querySelector('#voice-result').textContent=payload.error;return;}
  const parsed=parseVoiceCommand(payload.text);
  document.querySelector('#voice-result').textContent=payload.text||'';
  if(parsed.status==='cancel'||parsed.status==='unsupported'){document.querySelector('#voice-status').textContent=parsed.message;return;}
  if(parsed.status==='clarify'){
   close();const token=generation;
   const choices=parsed.field==='feedingKind'?['분유','모유','유축유','혼합']:TEMPERATURE_SITES;
   modal(parsed.message,`<p class="voice-heard">${voiceEscape(payload.text)}</p><div class="choices two">${choices.map((value,i)=>`<button data-voice-detail="${i}">${voiceEscape(value)}</button>`).join('')}</div><p class="form-help">선택하면 기록을 저장해요. 잘못 들었다면 닫고 다시 말해주세요.</p>`,()=>document.querySelectorAll('[data-voice-detail]').forEach(button=>button.onclick=()=>{
    const chosen=choices[Number(button.dataset.voiceDetail)];
    const record={...parsed.record,...(parsed.field==='feedingKind'?{kind:chosen}:{measurementSite:chosen})};
    perform({...parsed,status:'ready',record},source,token);
   }));
  }else perform(parsed,source,generation);
 }
 function perform(command,source,token){
  if(token!==generation||!eligible(source))return toast('기록함이 바뀌어 음성 기록을 취소했어요.');
  let record;
  if(command.action){
   const active=read().records.find(item=>item.type==='sleep'&&item.end===null);
   if(command.action==='sleep-start'){
    if(active)return toast('이미 진행 중인 수면이 있어요. 새 수면은 시작하지 않았어요.');
    record={...base('sleep'),end:null};
   }else{
    if(!active||Date.now()-active.at<1000)return toast('종료할 수면을 확인해주세요.');
    record={...active,end:Date.now(),updated_at:Date.now()};
   }
  }else record={...base(command.record.type),...command.record};
  if(save(record)){
   speak('기록되었습니다.');
   if(record.type==='temperature')afterTemperature?.(record.value);
  }else{const label=document.querySelector('#voice-status');if(label)label.textContent='저장하지 못했어요. 안내를 확인해주세요.';}
 }
 return {start,cancel,result};
}
