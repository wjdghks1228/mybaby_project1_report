import {SNACK_KINDS,SNACK_UNITS,TEMPERATURE_SITES} from './record-details.js';
import {diaperFields,readDiaperFields} from './detail-fields.js';
import {icon} from './icons.js';
const fieldEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createRecordForms({save,commitTemperature}){
 function snack(flow){flow.choose('어떤 간식을 먹었나요?',SNACK_KINDS,kind=>{
  const initialUnit=['우유','물'].includes(kind)?'mL':kind==='과자'?'개':'g';
  flow.modal('간식을 기록해요',`<form id="snack-form"><label>간식 이름<input id="snack-name" maxlength="80" ${kind==='기타'?'required':''} value="${kind==='기타'?'':kind}" placeholder="예: 우유, 쌀과자"></label><div class="amount-with-unit"><label>먹은 양 (선택)<input id="snack-amount" type="number" min="0.1" max="2000" step="0.1" inputmode="decimal" placeholder="모르면 비워두세요"></label><label>단위<select id="snack-unit">${SNACK_UNITS.map(unit=>`<option ${unit===initialUnit?'selected':''}>${unit}</option>`).join('')}</select></label></div><label>메모 (선택)<input id="snack-memo" maxlength="1000"></label><p class="form-help">실제로 먹은 내용을 남기는 기록이에요. 아이의 월령에 맞는 섭취는 의료진과 확인해주세요. 수유량과 간식의 단위별 양은 따로 집계해요.</p><button class="primary full" type="submit">간식 저장</button></form>`,()=>{
   document.querySelector('#snack-form').onsubmit=event=>{event.preventDefault();const get=id=>document.querySelector('#'+id).value;save({...flow.base('snack'),kind,snackName:get('snack-name').trim(),amount:get('snack-amount')?Number(get('snack-amount')):null,unit:get('snack-unit'),memo:get('snack-memo').trim()||null});};
  });
 });}
 function diaper(flow,kind){flow.modal('기저귀 상태를 남겨요',`<form id="diaper-form"><p class="diaper-kind-heading">${fieldEscape(kind)}</p>${diaperFields({kind})}<label>메모 (선택)<input id="diaper-note" maxlength="1000" placeholder="평소와 달랐던 점"></label><button class="primary full" type="submit">기저귀 기록 저장</button></form>`,()=>{
  document.querySelector('#diaper-form').onsubmit=event=>{event.preventDefault();save({...flow.base('diaper'),kind,...readDiaperFields(kind),memo:document.querySelector('#diaper-note').value.trim()||null});};
 });}
 function temperature(flow){flow.modal('어디에서 체온을 쟀나요?',`<div class="temperature-sites entry-sites">${TEMPERATURE_SITES.map((site,index)=>`<button type="button" data-measurement-pick="${index}">${icon(site==='귀'?'ear':site==='겨드랑이'?'arm':'temperature',34)}<strong>${site}</strong></button>`).join('')}</div><p class="form-help">측정한 부위 그대로 기록해요. 생후 6개월 미만은 귀 체온계의 정확도가 떨어질 수 있어요. 기기 사용법과 월령에 맞는 측정 방법을 의료진에게 확인해주세요.</p>`,()=>document.querySelectorAll('[data-measurement-pick]').forEach(button=>button.onclick=()=>{
  const site=TEMPERATURE_SITES[Number(button.dataset.measurementPick)];
  flow.choose(`${site} 체온은 몇 도인가요?`,['34°','35°','36°','37°','38°','39°','40° 이상'],integer=>{
   if(integer==='40° 이상')return flow.numeric(`${site} 체온을 입력해주세요`,'°C',40,45,0.1,value=>commitTemperature(value,flow,site));
   flow.choose(`${site} ${parseInt(integer)}도 몇인가요?`,Array.from({length:10},(_,index)=>`.${index}`),decimal=>commitTemperature(parseInt(integer)+Number(decimal),flow,site));
  });
 }));}
 return {snack,diaper,temperature};
}
