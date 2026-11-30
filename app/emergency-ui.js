import {EMERGENCY_CATEGORIES,EMERGENCY_SYMPTOMS,EMERGENCY_SOURCES} from './emergency-catalog.js';
import {icon} from './icons.js';
const medicalEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const medicalNormalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const urgencyLabel={emergency:'즉시 응급 도움',urgent:'신속한 진료 확인',observe:'대처·관찰 안내'};
export function findSymptoms(query='',category='all'){
 const needle=medicalNormalize(query).slice(0,80);
 return EMERGENCY_SYMPTOMS.filter(item=>(category==='all'||item.category===category)&&(!needle||medicalNormalize([item.title,...item.aliases].join(' ')).includes(needle)));
}
export function isYoungInfant(child,now=Date.now()){
 if(!child||child.unborn)return false;
 const birth=new Date(child.date+'T00:00:00');if(!Number.isFinite(+birth)||+birth>now)return false;
 const boundary=new Date(birth.getFullYear(),birth.getMonth()+3,1);
 boundary.setDate(Math.min(birth.getDate(),new Date(boundary.getFullYear(),boundary.getMonth()+1,0).getDate()));
 return now<+boundary;
}
export function symptomContent(item){
 const list=values=>`<ul>${values.map(text=>`<li>${medicalEscape(text)}</li>`).join('')}</ul>`;
 return `<div class="symptom-detail"><span class="symptom-status ${item.urgency}">${urgencyLabel[item.urgency]}</span><p class="symptom-situation">${medicalEscape(item.situation)}</p><section><h3>지금 이렇게 해주세요</h3>${list(item.actions)}</section><section class="symptom-seek"><h3>이런 변화가 있으면 진료받으세요</h3>${list(item.seekCare)}</section><section><h3>어디로 가면 되나요?</h3><p>${medicalEscape(item.department)}</p><div class="emergency-links"><a href="tel:119">${item.urgency==='emergency'?'119 전화 화면 열기':'긴급 신호가 있으면 119'}</a><a href="https://www.nmc.or.kr/nmc/emergencyRoom" target="_blank" rel="noopener noreferrer">국립중앙의료원 응급실 찾기</a></div></section><details class="symptom-sources"><summary>근거 자료와 확인일</summary>${item.sources.map(key=>{const source=EMERGENCY_SOURCES[key];return `<p><a href="${medicalEscape(source.url)}" target="_blank" rel="noopener noreferrer">${medicalEscape(source.title)}</a><small>자료 확인 ${source.checked} · 기관 원문</small></p>`;}).join('')}</details><p class="medical-limit">공공·전문기관 자료를 요약한 참고 안내이며 별도의 의료진 감수 전입니다. 진단이나 개인별 처방을 대신하지 않아요. 여러 증상이 함께 있거나 판단이 어려우면 의료진에게 상담하세요. 조치 후에도 나빠지면 기다리지 말고 진료받으세요.</p></div>`;
}
export function emergencyProfile(state,status){return status.connected&&!status.unlocked?null:state.child;}
export function createEmergencyUI({read,modal}){
 let category='all',query='';
 const quick=['breathing-difficulty','unresponsive','green-vomit','blood-vomit','seizure','choking'];
 function resultMarkup(){const items=findSymptoms(query,category);return `<p class="symptom-result-count" role="status">${items.length}개 안내 · 증상을 눌러 확인해요</p>${items.length?`<div class="symptom-list">${items.map(item=>`<button data-symptom="${item.id}"><span><strong>${medicalEscape(item.title)}</strong><small>${medicalEscape(EMERGENCY_CATEGORIES.find(c=>c.id===item.category)?.label)}</small></span><span class="symptom-list-urgency ${item.urgency}">${urgencyLabel[item.urgency]}</span></button>`).join('')}</div>`:'<div class="empty">일치하는 증상이 없어요.<br>검색어를 줄이거나 다른 분야를 선택해주세요.<br>증상이 걱정되면 소아청소년과에 문의하세요.</div>'}`;}
 function page(){return `<div class="heading"><div><span class="eyebrow">WHEN YOU NEED HELP</span><h1>증상, 빠르게 찾아봐요</h1><p class="muted">지금 할 일과 진료가 필요한 신호를 확인해요.</p></div></div><section class="emergency-first"><div>${icon('emergency',25)}<strong>숨쉬기 힘들거나 깨우기 어렵다면</strong></div><p>안내를 찾느라 기다리지 말고 119에 연락하세요.</p><a href="tel:119">119 전화 화면 열기</a></section>${(!read().child||isYoungInfant(read().child))?'<p class="infant-alert">생후 3개월 미만에서 38°C 이상이면 지체 없이 의료진의 평가를 받아야 해요. 측정 부위·체온과 아이 상태를 함께 알려주세요.</p>':''}<section class="emergency-quick"><h2>긴급 신호 바로 확인</h2><div>${quick.map(id=>{const item=EMERGENCY_SYMPTOMS.find(s=>s.id===id);return item?`<button data-symptom="${id}">${medicalEscape(item.title)}</button>`:'';}).join('')}</div></section><label class="symptom-search">${icon('search',22)}<input type="search" id="symptom-query" value="${medicalEscape(query)}" maxlength="80" placeholder="예: 누런 콧물, 귀아픔, 구토" aria-label="증상 검색"></label><div class="symptom-categories" role="group" aria-label="증상 분야">${[{id:'all',label:'전체'},...EMERGENCY_CATEGORIES].map(item=>`<button data-symptom-category="${item.id}" aria-pressed="${category===item.id}">${medicalEscape(item.label)}</button>`).join('')}</div><section id="symptom-results">${resultMarkup()}</section><p class="medical-limit">증상 선택은 안전 여부를 판정하지 않아요. 아이의 월령·지속 시간·호흡·수유·소변·반응을 함께 살펴보세요. 안내는 앱 안에 포함되어 인터넷 없이도 읽을 수 있으며, 기관 원문과 병원 찾기는 인터넷 연결이 필요해요.</p>`;}
 function bindItems(root=document){root.querySelectorAll('[data-symptom]').forEach(button=>button.onclick=()=>{const item=EMERGENCY_SYMPTOMS.find(s=>s.id===button.dataset.symptom);if(item)modal(item.title,symptomContent(item));});}
 function bind(){const input=document.querySelector('#symptom-query');if(!input)return;bindItems();const update=()=>{const result=document.querySelector('#symptom-results');result.innerHTML=resultMarkup();bindItems(result);};input.oninput=()=>{query=input.value;update();};document.querySelectorAll('[data-symptom-category]').forEach(button=>button.onclick=()=>{category=button.dataset.symptomCategory;document.querySelectorAll('[data-symptom-category]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));update();});}
 return {page,bind};
}
