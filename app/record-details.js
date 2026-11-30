export const SNACK_KINDS=['우유','물','과자','과일','기타'];
export const SNACK_UNITS=['mL','g','개'];
export const TEMPERATURE_SITES=['귀','겨드랑이','이마','기타'];
export const URINE_COLORS=['맑음·투명','연한 노랑','노랑','진한 노랑','분홍·주황','붉음','갈색','기타'];
export const STOOL_COLORS=['노랑','갈색','초록','검정','빨강','흰색·회백색','기타'];
export const STOOL_CONSISTENCIES=['보통','묽은 변','물 같은 변','단단한 변','설사로 관찰'];
const detailPresent=value=>value!==undefined&&value!==null&&value!=='';
export function validateRecordDetails(record){
 if(record.type==='snack'){
  if(!SNACK_KINDS.includes(record.kind)||!SNACK_UNITS.includes(record.unit)||typeof record.snackName!=='string'||record.snackName.length>80||record.kind==='기타'&&!record.snackName.trim()||record.amount!==null&&(!Number.isFinite(record.amount)||record.amount<=0||record.amount>2000))throw Error('간식 종류·이름·양과 단위를 확인해주세요.');
 }
 if(record.type==='temperature'&&detailPresent(record.measurementSite)&&!TEMPERATURE_SITES.includes(record.measurementSite))throw Error('체온을 측정한 부위를 확인해주세요.');
 if(record.type==='diaper'){
  if(detailPresent(record.urineColor)&&(!URINE_COLORS.includes(record.urineColor)||record.kind==='대변'))throw Error('소변 색상과 기저귀 종류를 확인해주세요.');
  if(detailPresent(record.stoolColor)&&(!STOOL_COLORS.includes(record.stoolColor)||record.kind==='소변'))throw Error('대변 색상과 기저귀 종류를 확인해주세요.');
  if(detailPresent(record.stoolConsistency)&&(!STOOL_CONSISTENCIES.includes(record.stoolConsistency)||record.kind==='소변'))throw Error('대변 상태와 기저귀 종류를 확인해주세요.');
 }
 return record;
}
export function needsDetailedClient(record){return record?.type==='snack'||record?.type==='temperature'&&detailPresent(record.measurementSite)||record?.type==='diaper'&&['urineColor','stoolColor','stoolConsistency'].some(key=>detailPresent(record[key]));}
export function snackBreakdown(rows){
 const snacks=rows.filter(r=>r.type==='snack');
 return SNACK_KINDS.map(kind=>{
  const group=snacks.filter(r=>r.kind===kind);
  return {kind,count:group.length,units:SNACK_UNITS.map(unit=>{const records=group.filter(r=>r.unit===unit),known=records.filter(r=>Number.isFinite(r.amount));return {unit,count:records.length,amount:known.length?known.reduce((sum,r)=>sum+r.amount,0):null,unknown:records.filter(r=>r.amount===null).length};})};
 });
}
export function temperatureBreakdown(rows){return [...TEMPERATURE_SITES,'미기록'].map(site=>{const records=rows.filter(r=>r.type==='temperature'&&(r.measurementSite||'미기록')===site);return {site,count:records.length,average:records.length?records.reduce((sum,r)=>sum+r.value,0)/records.length:null};});}
export function diaperDetail(record){return [record.kind,record.urineColor?'소변 '+record.urineColor:null,record.stoolColor?'대변 '+record.stoolColor:null,record.stoolConsistency].filter(Boolean).join(' · ');}
