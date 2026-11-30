import {bounds,segments,summary} from './model.js';
export const JOURNAL_FILTERS=[['all','전체'],['sleep','수면'],['meal','식사'],['diaper','화장실'],['temperature','체온'],['other','병원·기타']];
const mealTypes=['feeding','food','snack'];
export function journalEntries(records,day,filter='all',now=Date.now()){
 const start=bounds(day)[0];
 const rows=[...new Map([...summary(records,day,now).rows,...segments(records,day,now)].map(record=>[record.id,record])).values()];
 return rows.filter(r=>filter==='all'||filter==='meal'&&mealTypes.includes(r.type)||filter==='other'&&!mealTypes.includes(r.type)&&!['sleep','diaper','temperature'].includes(r.type)||r.type===filter).sort((a,b)=>Math.max(a.at,start)-Math.max(b.at,start)||a.at-b.at||String(a.id).localeCompare(String(b.id)));
}
