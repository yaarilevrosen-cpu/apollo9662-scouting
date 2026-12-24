// בדיקות גרסאות 22–23: איסוף מהפרח – כן או לא בפיט ובמאץ׳, והשוואה אצל המנהל. קבוצות דמיוניות בלבד.
const {chromium}=require('playwright');
const fs=require('fs');
const src=fs.readFileSync(process.argv[2],'utf8');const hook='(function(){\ndocument.documentElement.setAttribute("lang","he");';
if(!src.includes(hook))throw new Error('test hook point missing');
/* פתח לבדיקה בלבד */
const html=src.replace(hook,'(function(){window.__T=c=>eval(c);\ndocument.documentElement.setAttribute("lang","he");');
const mock=fs.readFileSync(__dirname+'/mock.js','utf8');const shots=process.argv[3];
const fails=[];const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails.push(m);};
const T=(pg,fn)=>pg.evaluate(c=>window.__T('('+c+')()'),fn.toString());
async function page(browser,seed,vp){
  const ctx=await browser.newContext({viewport:vp||{width:390,height:844},deviceScaleFactor:shots?2:1});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(`window.__SEED=${JSON.stringify(seed)};`+mock);
  await p.route('**/*',r=>r.request().url().startsWith('http://app/')?r.fulfill({body:html,contentType:'text/html'}):r.abort());
  await p.goto('http://app/');await p.waitForTimeout(400);p.errs=errs;return p;
}
const prof=n=>({nick:n,color:1,motto:"",joined:Date.now()});
(async()=>{
  const browser=await chromium.launch();
  const sched={1:[90001,90002,90003,90004],2:[90001,90003,90002,90004],3:[90001,90004,90002,90003]};
  // פיט
  const p=await page(browser,{me:"s1",owner:false,docs:{"control/main":{cur:1,ev:"",sched,assign:{s1:"r1"},pitAssign:{s1:[90001]}},"entries/s1":{rows:{},ts:1,profile:prof("נועה")}}});
  await p.click('[data-mode="pit"]');await p.waitForTimeout(150);await p.click('#v-pit [data-popen="90001"]');await p.waitForTimeout(200);
  ok((await p.locator('[data-pb="canFlower"]').count())===2&&!(await p.$('[data-pm="intake"]'))&&!(await p.$('[data-p1="intakeMain"]')),'pit: one yes/no question, the old two are gone');
  ok(await T(p,()=>pitReqFor(PF).includes("canFlower")&&!PF.set.includes("canFlower")),'pit: must question, nothing preselected');
  await p.click('[data-pb="canFlower"][data-v="no"]');
  await p.click('[data-pb="canFlower"][data-v="no"]');
  ok(await T(p,()=>!PF.set.includes('canFlower')),'pit: second tap clears the answer');
  await p.click('[data-pb="canFlower"][data-v="no"]');
  if(shots)await p.locator('#pitForm .block').first().screenshot({path:shots+'/pit.png'});
  await p.click('[data-psave]');await p.waitForTimeout(300);
  const pit=await p.evaluate(()=>window.__STORE["entries/s1"].pit.p90001);
  ok(pit.canFlower===false&&pit.set.includes("canFlower"),'pit: "no" is saved as an answer, not as unknown');
  ok((await T(p,()=>[["flower","floor"],["floor"]].map(intake=>{const c=pitClean({intake,set:["intake"]});return c.set.includes("canFlower")+":"+c.canFlower;}).join()))==="true:true,true:false"&&await T(p,()=>!pitClean({set:["drive"],drive:"tank"}).set.includes("canFlower")),'pit: old records keep their answer');
  ok(!p.errs.length,'pit: no JS errors '+p.errs.join('|'));
  // מאץ׳
  const m=await page(browser,{me:"s1",owner:false,docs:{"control/main":{cur:1,ev:"",sched,assign:{s1:"r1"}},"entries/s1":{rows:{},ts:1,profile:prof("נועה")}}});
  await m.click('[data-mode="match"]');await m.waitForTimeout(150);await m.click('[data-startm="1"]');await m.waitForTimeout(200);
  ok((await m.locator('[data-fk="tookFlower"] button').count())===2&&(await m.locator('[data-fk="tookFlower"] [aria-pressed="true"]').count())===0,'match: yes or no, none preselected');
  await m.click('#noShow');ok(await m.isHidden('#fFlowerQ'),'match: no-show hides the question');await m.click('#noShow');
  await m.click('[data-fk="tookFlower"] [data-v="no"]');
  const fit=await m.evaluate(()=>{const g=document.querySelector('[data-fk="tookFlower"]').getBoundingClientRect();return g.left>=0&&g.right<=innerWidth&&[...document.querySelectorAll('[data-fk="tookFlower"] button')].every(b=>b.scrollWidth<=b.clientWidth+1);});
  ok(fit,'match: answers fit a phone screen');
  if(shots)await m.locator('#fFlowerQ').screenshot({path:shots+'/match.png'});
  await m.click('#formSave');await m.waitForTimeout(300);
  const saved=()=>m.evaluate(()=>Object.values(window.__STORE["entries/s1"].rows)[0]);
  if(!(await saved())){await m.click('#formSave');await m.waitForTimeout(300);}
  ok((await saved())?.tookFlower==="no",'match: answer saved');
  ok(!m.errs.length,'match: no JS errors '+m.errs.join('|'));
  // מנהל: שלושה מאצ׳ים. במאץ׳ 1 שני סקאוטרים, אחד לא ענה; מאץ׳ 2 בתשובה של גרסה 22; מאץ׳ 3 רשומה ישנה בלי השדה
  const row=(n,x)=>({match:n,team:90001,ally:"red",slot:"r1",ts:1000+n,ev:"",fm:2,shotsHit:3,...x});
  const docs={"control/main":{cur:3,ev:"",sched,assign:{}},"entries/boss":{rows:{},ts:1,profile:prof("יעל")},
    "entries/s1":{rows:{"m1-t90001":row(1,{tookFlower:"no"}),"m2-t90001":row(2,{pickup:"flower"}),"m3-t90001":row(3,{})},pit:{p90001:pit},ts:1,profile:prof("נועה")},
    "entries/s2":{rows:{"m1-t90001":row(1,{ts:5000})},ts:1,profile:prof("איתי")}};
  const b=await page(browser,{me:"boss",owner:true,docs},{width:1200,height:900});
  const a=await T(b,()=>{const x=allStats().A.find(y=>y.team===90001);return [x.flowerYes,x.flowerN];});
  ok(a.join()==="1,2",'manager: unanswered is not counted, v22 "flower" counts as yes '+a);
  await T(b,()=>{S.team=90001;S.pitTeam=90001;renderTeam();renderPit();});
  for(const id of ['#teamBody','#pitSummary']){const t=await b.evaluate(i=>document.querySelector(i+' .pick-cmp')?.textContent||"",id);
    ok(t.includes("איסוף מהפרח")&&t.includes("1 מתוך 2")&&t.includes("אמרו שלא, אבל אספו"),'manager: said and seen side by side in '+id);}
  if(shots){await T(b,()=>{document.querySelectorAll('[id^="v-"]').forEach(e=>e.hidden=e.id!=="v-team");});await b.locator('#teamBody .pick-cmp').screenshot({path:shots+'/manager.png'});}
  ok(await T(b,()=>{S.pitTeam=90002;renderPit();const x=document.querySelector('#pitSummary .pick-cmp').textContent;return x.includes("עוד לא נשאלו")&&x.includes("עוד לא סומן");}),'manager: no data is shown as unknown');
  ok(!b.errs.length,'manager: no JS errors '+b.errs.join('|'));
  await browser.close();
  if(fails.length){console.log(fails.length+' failed');process.exit(1);}console.log('all passed');
})().catch(e=>{console.error(e);process.exit(1);});
