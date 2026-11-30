import {URINE_COLORS} from './record-details.js';
const voiceDigits={'영':0,'공':0,'일':1,'이':2,'삼':3,'사':4,'오':5,'육':6,'칠':7,'팔':8,'구':9};
export function spokenNumber(value){
 if(/^\d+(?:\.\d+)?$/.test(value))return Number(value);
 const native={'한':1,'하나':1,'두':2,'둘':2,'세':3,'셋':3,'네':4,'넷':4,'다섯':5,'여섯':6,'일곱':7,'여덟':8,'아홉':9,'열':10};
 if(Object.hasOwn(native,value))return native[value];
 const pieces=value.split('점');if(pieces.length>2||!pieces[0])return NaN;
 let integer=0,current=0;
 if(!/[십백천]/.test(pieces[0])){
  if([...pieces[0]].some(char=>!Object.hasOwn(voiceDigits,char)))return NaN;
  integer=Number([...pieces[0]].map(char=>voiceDigits[char]).join(''));
 }else{
  let lastUnit=10000;
  for(const char of pieces[0]){
   if(Object.hasOwn(voiceDigits,char)){if(current!==0)return NaN;current=voiceDigits[char];}
   else {const unit={'십':10,'백':100,'천':1000}[char];if(!unit||unit>=lastUnit)return NaN;integer+=(current||1)*unit;current=0;lastUnit=unit;}
  }
  integer+=current;
 }
 if(!pieces[1])return pieces.length===1?integer:NaN;
 if([...pieces[1]].some(char=>!Object.hasOwn(voiceDigits,char)))return NaN;
 return Number(integer+'.'+[...pieces[1]].map(char=>voiceDigits[char]).join(''));
}
const unsupported=message=>({status:'unsupported',message});
export function parseVoiceCommand(input){
 if(typeof input!=='string'||input.length>300)return unsupported('한 가지 기록을 짧게 말해주세요.');
 let text=input.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/밀리리터|밀리|미리리터|미리|엠엘|ml/g,'mL').replace(/그램|그람/g,'g').replace(/리터/g,'L').replace(/,/g,'');
 if(/취소|그만|기록하지|저장하지|기록안|저장안|안(?:먹|쌌|했|봤|나왔)|못(?:먹|쌌|했|봤)|없(?:어|어요|다)|아직|않|아닌|아니|말고/.test(text))return {status:'cancel',message:'기록하지 않았어요.'};
 if(/\?|해도|될까|되나요|괜찮|할까|할까요|먹일|먹여도|먹이|먹어야|먹을|싶|예정|나중|앞으로|할거|하려|이면|라면|하면|으면|일까|였나|했나|먹었나|아마|모르|같아|알려|어떻게|왜|무슨|어때|때문|인가요|추천|얼마|가능|영하|마이너스|-\d/.test(text))return unsupported('질문은 기록하지 않아요. 예: 분유 100밀리 기록해줘.');
 if(/어제|그제|지난|아까|오전|오후|새벽|아침|저녁|[0-9]+시|[0-9]+분전/.test(text))return unsupported('지난 기록은 날짜와 시각을 직접 선택해주세요. 음성은 지금 기록에 사용해요.');
 text=text.replace(/(\d{2})도([0-9])(?=기록|저장|였|야|$)/,'$1.$2도');
 const numberPattern='(?:\\d+(?:\\.\\d+)?|[영공일이삼사오육칠팔구십백천점한두세네다섯여섯일곱여덟아홉열]+)';
 const quantities=[...text.matchAll(new RegExp('('+numberPattern+')(mL|g|개|도)','g'))].map(match=>({amount:spokenNumber(match[1]),unit:match[2],raw:match[0]}));
 if(quantities.length>1)return unsupported('한 번에 한 가지 기록과 한 개의 양만 말해주세요.');
 const q=quantities[0];
 const flags={feeding:/분유|모유|유축유|혼합|수유/.test(text),food:/이유식/.test(text),snack:/간식|우유|과자|과일|(?:^|기록)물/.test(text),diaper:/소변|대변|기저귀|설사/.test(text),temperature:/체온|온도/.test(text)||q?.unit==='도',sleep:/수면|잠들|잠시작|깼|잠에서깸/.test(text)};
 if(Object.values(flags).filter(Boolean).length!==1)return unsupported('어떤 기록인지 한 가지만 말해주세요. 예: 소변 기록해줘.');
 if(q&&(!Number.isFinite(q.amount)||q.amount<=0||q.amount>2000))return unsupported('양을 정확히 인식하지 못했어요. 숫자와 단위를 다시 말해주세요.');
 if(flags.feeding){
  if(!q||q.unit!=='mL'||q.amount<1)return unsupported('수유량과 밀리리터 단위를 함께 말해주세요.');
  const kinds=['분유','모유','유축유','혼합'].filter(kind=>text.includes(kind));
  if(kinds.length>1)return unsupported('수유 종류를 하나만 말해주세요. 혼합 수유는 혼합이라고 말해주세요.');
  const record={type:'feeding',kind:kinds[0]??null,amount:q.amount};
  return {status:record.kind?'ready':'clarify',field:record.kind?null:'feedingKind',record,message:record.kind?`${record.kind} ${q.amount}mL`:'수유 종류를 선택해주세요.'};
 }
 if(flags.food){if(!q||q.unit!=='g')return unsupported('이유식은 실제 먹은 양을 그램으로 말해주세요.');const name=text.split('이유식')[1]?.split(q.raw)[0]?.replace(/먹은양|먹었어|은|는/g,'')??'';return {status:'ready',record:{type:'food',kind:'이유식',foodName:name.slice(0,80),amount:q.amount,unit:'g'},message:`이유식 ${q.amount}g`};}
 if(flags.snack){
  const kinds=['우유','물','과자','과일'].filter(kind=>text.includes(kind));
  if(kinds.length!==1||!q||!['mL','g','개'].includes(q.unit))return unsupported('간식 종류와 양·단위를 함께 말해주세요. 예: 우유 50밀리 간식 기록해줘.');
  return {status:'ready',record:{type:'snack',kind:kinds[0],snackName:kinds[0],amount:q.amount,unit:q.unit},message:`${kinds[0]} ${q.amount}${q.unit}`};
 }
 if(flags.diaper){
  if(q)return unsupported('기저귀 기록은 소변 또는 대변 상태를 말해주세요.');
  const urine=text.includes('소변'),stool=/대변|설사/.test(text);
  if(!urine&&!stool)return unsupported('소변인지 대변인지 함께 말해주세요.');
  const record={type:'diaper',kind:urine&&stool?'소변 + 대변':urine?'소변':'대변'};
  if(/설사/.test(text))record.stoolConsistency='설사로 관찰';
  else if(/물같|물변/.test(text)&&stool)record.stoolConsistency='물 같은 변';
  else if(/묽/.test(text)&&stool)record.stoolConsistency='묽은 변';
  const color=/흰색|회백색/.test(text)?'흰색·회백색':/초록|녹색/.test(text)?'초록':/검정|검은|흑색/.test(text)?'검정':/빨강|빨간|붉/.test(text)?'빨강':/갈색/.test(text)?'갈색':/노랑|노란/.test(text)?'노랑':null;
  if(color&&urine&&stool)return unsupported('소변·대변을 함께 색상 기록하려면 기저귀 입력창에서 각각 선택해주세요.');
  if(color&&stool)record.stoolColor=color;
  if(urine&&color){record.urineColor=color==='노랑'?(/진한/.test(text)?'진한 노랑':/연한/.test(text)?'연한 노랑':'노랑'):color==='빨강'?'붉음':color;if(!URINE_COLORS.includes(record.urineColor))return unsupported('소변 색상은 기저귀 입력창에서 직접 선택하고 메모로 남겨주세요.');}
  return {status:'ready',record,message:record.kind};
 }
 if(flags.temperature){
  if(!q||q.unit!=='도'||q.amount<30||q.amount>45)return unsupported('체온을 30~45도 범위에서 다시 말해주세요.');
  const sites=['귀','겨드랑이','이마'].filter(site=>text.includes(site));
  if(sites.length>1)return unsupported('측정 부위를 하나만 말해주세요.');
  const record={type:'temperature',value:q.amount,measurementSite:sites[0]??null};
  return {status:record.measurementSite?'ready':'clarify',field:record.measurementSite?null:'measurementSite',record,message:record.measurementSite?`${record.measurementSite} 체온 ${q.amount}도`:'체온을 측정한 부위를 선택해주세요.'};
 }
 if(q)return unsupported('수면은 시작 또는 종료를 말해주세요. 지난 수면은 직접 입력해주세요.');
 const start=/수면시작|잠들|잠시작/.test(text),end=/수면종료|수면끝|깼|잠에서깸/.test(text);
 if(start===end)return unsupported('수면 시작 또는 수면 종료라고 말해주세요.');
 return {status:'ready',action:start?'sleep-start':'sleep-end',message:start?'수면 시작':'수면 종료'};
}
