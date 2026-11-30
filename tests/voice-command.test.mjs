import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVoiceCommand,spokenNumber} from '../app/voice-command.js';
import {validate} from '../app/model.js';

test('명확한 음성 한 가지는 현재 기록의 필드로 해석하고 수유 종류·측정 부위는 추정하지 않는다',()=>{
 for(const [text,type,amount] of [['분유 100밀리 기록해줘','feeding',100],['유축유 칠십 밀리 기록해줘','feeding',70],['이유식 쌀미음 30그램 기록해줘','food',30],['우유 50밀리 간식 기록해줘','snack',50],['과자 두 개 기록해줘','snack',2]]){
  const result=parseVoiceCommand(text);assert.equal(result.status,'ready',text);assert.equal(result.record.type,type);assert.equal(result.record.amount,amount);validate({...result.record,id:'synthetic',at:Date.now()});
 }
 const feed=parseVoiceCommand('수유 100ml 기록해줘');assert.equal(feed.status,'clarify');assert.equal(feed.field,'feedingKind');assert.equal(feed.record.kind,null);
 const temp=parseVoiceCommand('체온 36.5도 기록해줘');assert.equal(temp.status,'clarify');assert.equal(temp.field,'measurementSite');
 const ear=parseVoiceCommand('귀 체온 삼십육점오도 기록해줘');assert.equal(ear.record.measurementSite,'귀');assert.equal(ear.record.value,36.5);
 assert.equal(parseVoiceCommand('소변 노랑 기록해줘').record.urineColor,'노랑');assert.equal(parseVoiceCommand('소변 기록해줘').record.kind,'소변');assert.equal(parseVoiceCommand('소변 대변 기록해줘').record.kind,'소변 + 대변');
 assert.equal(parseVoiceCommand('수면 시작').action,'sleep-start');assert.equal(parseVoiceCommand('수면 종료').action,'sleep-end');
});

test('질문·부정·예정·과거 시각·여러 명령과 잘못된 양은 자동 저장하지 않는다',()=>{
 for(const text of ['분유 100밀리 먹여도 돼?','소변을 안 봤어','아직 소변이 없어','분유 100밀리 먹이고 싶어','분유 100밀리 먹었으면 좋겠어','소변 초록색 기록해줘','어제 분유 100ml 기록해줘','분유 100ml 소변 기록해줘','분유 100ml 120ml 기록해줘','분유 -100ml 기록해줘','분유 0ml 기록해줘','분유 3000ml 기록해줘','체온 99도','귀 겨드랑이 체온 36도','분유 1리터 기록해줘','수면 기록해줘','기저귀 기록해줘','취소'])assert.ok(!['ready','clarify'].includes(parseVoiceCommand(text).status),text);
});

test('한글 수와 소수 인식은 단위를 보존하고 임의 텍스트는 수로 바꾸지 않는다',()=>{
 for(const [text,value] of [['백',100],['이백오십',250],['천구백구십구',1999],['삼십육점오',36.5],['두',2],['100.5',100.5]])assert.equal(spokenNumber(text),value);
 for(const text of ['일반','백천','십백','점오','삼십육점반'])assert.ok(Number.isNaN(spokenNumber(text)),text);
 assert.equal(parseVoiceCommand('<script>alert(1)</script>').status,'unsupported');
});
