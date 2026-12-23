// בדיקות גרסה 22: מאיפה הרובוט אוסף – העדפה בפיט, בפועל במאץ׳, והשוואה אצל המנהל. קבוצות דמיוניות בלבד.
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
  ok((await p.locator('[data-p1="intakeMain"]').count())===3,'pit: preference question shown with three places');
  ok(await T(p,()=>pitReqFor(PF).includes("intakeMain")),'pit: preference is a must question');
  await p.click('[data-pm="intake"][data-v="floor"]');
  ok(!(await p.$('[data-p1="intakeMain"]'))&&await T(p,()=>!pitReqFor(PF).includes("intakeMain")),'pit: one place only → preference not asked');
  await p.click('[data-pm="intake"][data-v="flower"]');
  ok((await p.locator('[data-p1="intakeMain"]').count())===2&&!(await p.$('[data-p1="intakeMain"][data-v="human"]')),'pit: only the places they collect from are offered');
  await p.click('[data-p1="intakeMain"][data-v="flower"]');
  if(shots)await p.locator('#pitForm .block').first().screenshot({path:shots+'/pit.png'});
  await p.click('[data-pm="intake"][data-v="human"]');await p.click('[data-pm="intake"][data-v="flower"]');
  ok(await T(p,()=>PF.intakeMain===""&&!PF.set.includes("intakeMain")),'pit: removing the preferred place clears the preference');
  await p.click('[data-pm="intake"][data-v="flower"]');await p.click('[data-p1="intakeMain"][data-v="flower"]');
  await p.click('[data-psave]');await p.waitForTimeout(300);
  const pit=await p.evaluate(()=>window.__STORE["entries/s1"].pit.p90001);
  ok(pit.intakeMain==="flower"&&pit.set.includes("intakeMain"),'pit: preference saved');
  ok(!p.errs.length,'pit: no JS errors '+p.errs.join('|'));
  // מאץ׳
  const m=await page(browser,{me:"s1",owner:false,docs:{"control/main":{cur:1,ev:"",sched,assign:{s1:"r1"}},"entries/s1":{rows:{},ts:1,profile:prof("נועה")}}});
  await m.click('[data-mode="match"]');await m.waitForTimeout(150);await m.click('[data-startm="1"]');await m.waitForTimeout(200);
  ok((await m.locator('[data-fk="pickup"] button').count())===4&&(await m.locator('[data-fk="pickup"] [aria-pressed="true"]').count())===0,'match: four answers, none preselected');
  await m.click('#noShow');ok(await m.isHidden('#fPickup'),'match: no-show hides the question');await m.click('#noShow');
  await m.click('[data-fk="pickup"] [data-v="floor"]');
  const fit=await m.evaluate(()=>{const g=document.querySelector('[data-fk="pickup"]').getBoundingClientRect();return g.left>=0&&g.right<=innerWidth&&[...document.querySelectorAll('[data-fk="pickup"] button')].every(b=>b.scrollWidth<=b.clientWidth+1);});
  ok(fit,'match: answers fit a phone screen');
  if(shots)await m.locator('#fPickup').screenshot({path:shots+'/match.png'});
  await m.click('#formSave');await m.waitForTimeout(300);
  const saved=()=>m.evaluate(()=>Object.values(window.__STORE["entries/s1"].rows)[0]);
  if(!(await saved())){await m.click('#formSave');await m.waitForTimeout(300);}
  ok((await saved())?.pickup==="floor",'match: answer saved');
  ok(!m.errs.length,'match: no JS errors '+m.errs.join('|'));
  // מנהל: שלושה מאצ׳ים. במאץ׳ 1 שני סקאוטרים, אחד לא ראה; מאץ׳ 3 רשומה ישנה בלי השדה
  const row=(n,x)=>({match:n,team:90001,ally:"red",slot:"r1",ts:1000+n,ev:"",fm:2,shotsHit:3,...x});
  const docs={"control/main":{cur:3,ev:"",sched,assign:{}},"entries/boss":{rows:{},ts:1,profile:prof("יעל")},
    "entries/s1":{rows:{"m1-t90001":row(1,{pickup:"floor"}),"m2-t90001":row(2,{pickup:"floor"}),"m3-t90001":row(3,{})},pit:{p90001:pit},ts:1,profile:prof("נועה")},
    "entries/s2":{rows:{"m1-t90001":row(1,{pickup:"unk",ts:5000})},ts:1,profile:prof("איתי")}};
  const b=await page(browser,{me:"boss",owner:true,docs},{width:1200,height:900});
  const a=await T(b,()=>{const x=allStats().A.find(y=>y.team===90001);return [x.pickMode,x.pickHits,x.pickN];});
  ok(a.join()==="floor,2,2",'manager: "did not see" and old records are not counted '+a);
  await T(b,()=>{S.team=90001;S.pitTeam=90001;renderTeam();renderPit();});
  for(const id of ['#teamBody','#pitSummary']){const t=await b.evaluate(i=>document.querySelector(i+' .pick-cmp')?.textContent||"",id);
    ok(t.includes("מהפרח")&&t.includes("מהרצפה")&&t.includes("2 מתוך 2")&&t.includes("לא תואם"),'manager: said and seen side by side in '+id);}
  if(shots){await T(b,()=>{document.querySelectorAll('[id^="v-"]').forEach(e=>e.hidden=e.id!=="v-team");});await b.locator('#teamBody .pick-cmp').screenshot({path:shots+'/manager.png'});}
  ok(await T(b,()=>{S.pitTeam=90002;renderPit();const x=document.querySelector('#pitSummary .pick-cmp').textContent;return x.includes("עוד לא נשאלו")&&x.includes("עוד לא סומן");}),'manager: no data is shown as unknown');
  ok(!b.errs.length,'manager: no JS errors '+b.errs.join('|'));
  await browser.close();
  if(fails.length){console.log(fails.length+' failed');process.exit(1);}console.log('all passed');
})().catch(e=>{console.error(e);process.exit(1);});
