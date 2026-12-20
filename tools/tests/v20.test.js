// בדיקות גרסה 20: אזור ההכשרה – שיעורים, מבחן, תרגול מאץ׳ חי ושמירת ההתקדמות בטלפון. קבוצות דמיוניות בלבד.
const {chromium}=require('playwright');
const fs=require('fs');
const src=fs.readFileSync(process.argv[2],'utf8');const hook='(function(){\ndocument.documentElement.setAttribute("lang","he");';
if(!src.includes(hook))throw new Error('test hook point missing');
const html=src.replace(hook,'(function(){window.__T=c=>eval(c);\ndocument.documentElement.setAttribute("lang","he");');
const mock=fs.readFileSync(__dirname+'/mock.js','utf8');
const fails=[];const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails.push(m);};
const T=(pg,fn)=>pg.evaluate(c=>window.__T('('+c+')()'),fn.toString());
async function page(browser,seed,dark){
  const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme:dark?'dark':'light'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(`window.__SEED=${JSON.stringify(seed)};`+mock);
  await p.route('**/*',r=>r.request().url().startsWith('http://app/')?r.fulfill({body:html,contentType:'text/html'}):r.abort());
  await p.goto('http://app/');await p.waitForTimeout(400);p.errs=errs;return p;
}
const prof=n=>({nick:n,color:1,motto:"",joined:Date.now()});
const scoutSeed={me:"s1",owner:false,docs:{"control/main":{cur:1,ev:"",sched:{1:[90001,90002,90003,90004]},assign:{s1:"r1"}},"entries/s1":{rows:{},ts:1,profile:prof("נועה")}}};
(async()=>{
  const browser=await chromium.launch();
  const p=await page(browser,scoutSeed);
  // לפני בחירת מצב: יש הכשרה, וכרטיס במסך הבחירה מוביל אליה
  ok(!!(await p.$('#tab-train')),'mode screen: training tab');
  await p.click('.tr-promo');await p.waitForTimeout(150);
  ok(await T(p,()=>S.tab==="train")&&await p.isVisible('#v-train .tr-hero'),'promo card opens training');
  ok((await p.$$('#v-train .tr-card')).length===4,'three tracks and the practice card');
  // שיעורים: עוברים על כל מסלול המשחק, ובסוף מגיעים למבחן
  await p.click('#v-train [data-trk="game"].btn.pri');await p.waitForTimeout(100);
  const n=await T(p,()=>TRAIN_TRACKS[0].lessons.length);
  for(let i=0;i<n;i++){await p.click('[data-trnext]');await p.waitForTimeout(60);}
  ok(await T(p,()=>TR.view==="quiz"),'last lesson leads to the quiz');
  ok(await T(p,()=>trStore().done.filter(x=>x.startsWith("g-")).length===TRAIN_TRACKS[0].lessons.length),'lessons saved as done');
  // מבחן: תשובה שגויה ואחר כך נכונות, הסבר מופיע אחרי כל תשובה
  const qs=await T(p,()=>TRAIN_TRACKS[0].quiz.map(q=>q.c));
  await p.click(`[data-tropt="${(qs[0]+1)%4}"]`);await p.waitForTimeout(60);
  ok(await p.isVisible('#v-train .tr-box.bad')&&await p.isVisible('#v-train .tr-opt.ok'),'wrong answer: shows the right one and why');
  ok((await p.$$('#v-train .tr-opt:not([disabled])')).length===0,'cannot answer twice');
  await p.click('[data-trqnext]');
  for(let i=1;i<qs.length;i++){await p.click(`[data-tropt="${qs[i]}"]`);await p.waitForTimeout(40);await p.click('[data-trqnext]');await p.waitForTimeout(40);}
  ok(await T(p,()=>Math.abs(trStore().quiz.game-0.8)<1e-9),'quiz score 4/5 saved ('+(await T(p,()=>trStore().quiz.game))+')');
  ok((await p.textContent('#v-train')).includes('עברת'),'80% passes');
  // הציון הכי טוב נשמר: ניסיון גרוע לא מוריד
  await p.click('[data-trquiz="game"]');for(let i=0;i<qs.length;i++){await p.click(`[data-tropt="${(qs[i]+1)%4}"]`);await p.click('[data-trqnext]');}
  ok(await T(p,()=>Math.abs(trStore().quiz.game-0.8)<1e-9),'best score kept after a worse try');
  // תרגול מאץ׳: לוחצים בדיוק לפי האירועים → 100%
  await p.click('[data-trhome]');await p.click('[data-trtp]');await p.waitForTimeout(100);
  await p.click('[data-tppause]');
  const evs=await T(p,()=>TP_EVENTS.map(e=>e.d||{}));
  for(let i=0;i<evs.length-1;i++){
    for(const [k,v] of Object.entries(evs[i])){for(let j=0;j<v;j++){if(await p.$(`[data-tpt="${k}"]`))await p.click(`[data-tpt="${k}"]`);else await p.click(`[data-tpk="${k}"][data-d="1"]`);}}
    if(i===4)await T(p,()=>{render();render();return 1;}); /* עדכון חי מהענן לא מוחק את התרגול */
    await p.click('[data-tpnext]');await p.waitForTimeout(30);
  }
  ok(await T(p,()=>TR.tp.score===1&&trStore().tp===1),'practice: exact taps → 100% ('+(await T(p,()=>TR.tp.score))+')');
  ok((await p.$$('#v-train .tr-res tr.bad')).length===0,'practice: no wrong rows');
  // תרגול עם טעות: סופרים כדור של השותף
  await p.click('[data-trtp]');await p.click('[data-tppause]');
  await p.click('[data-tpk="aHit"][data-d="1"]');await p.click('[data-tpk="aHit"][data-d="1"]');await p.click('[data-tpk="aHit"][data-d="1"]');
  for(let i=0;i<evs.length-1;i++)await p.click('[data-tpnext]');
  ok(await T(p,()=>TR.tp.score<1)&&(await p.$$('#v-train .tr-res tr.bad')).length>0,'practice: mistakes listed with why');
  ok(await T(p,()=>trStore().tp===1),'practice best kept');
  // הזמן מתקדם לבד, והמיקוד נשאר על הכפתור שנלחץ
  await p.click('[data-trtp]');const i0=await T(p,()=>TR.tp.i);await p.click('[data-tpk="hit"][data-d="1"]');await p.waitForTimeout(4800);
  ok(await T(p,()=>TR.tp.i)>i0,'practice auto-advances');
  ok(await p.evaluate(()=>document.activeElement?.dataset?.tpk==="hit"),'focus kept on + across auto-advance');
  ok((await p.textContent('#tpSay'))===(await T(p,()=>TP_EVENTS[TR.tp.i].s))&&(await p.textContent('#v-train [data-tpk="hit"][data-d="1"]').then(()=>p.$eval('#v-train .ctr:has([data-tpk="hit"]) output',o=>o.textContent)))==="1",'feed and counter updated in place');
  await p.click('[data-mode="match"]').catch(()=>{});await T(p,()=>{go("mode");return 1;});await p.waitForTimeout(4800);
  await T(p,()=>{go("train");return 1;});await p.waitForTimeout(100);
  ok(await T(p,()=>TR.tp.paused===true)&&(await p.textContent('#v-train')).includes('להמשיך'),'back to tab mid-practice: paused, can resume');
  // מקלדת: אחרי ״הלאה״ המיקוד נשאר על הכפתור
  await p.click('[data-trhome]');await p.click('#v-train [data-trk="match"].btn.pri');await p.focus('[data-trnext]');await p.keyboard.press('Enter');await p.waitForTimeout(80);
  ok(await p.evaluate(()=>document.activeElement?.dataset?.trnext==="1"),'keyboard focus kept after next');
  // ההתקדמות נשמרת אחרי רענון
  await p.reload();await p.waitForTimeout(400);await T(p,()=>{go("train");return 1;});await p.waitForTimeout(100);
  ok(await T(p,()=>trProgress().les>=TRAIN_TRACKS[0].lessons.length+1),'progress survives reload');
  ok(await T(p,()=>localStorage.getItem("bbz-train:s1")!=null&&trKey()==="bbz-train:s1"),'progress stored per scout');
  await T(p,()=>{localStorage.setItem("bbz-train:s1",JSON.stringify({done:"x",quiz:{game:{a:1},pit:"0.5"},tp:"9"}));return 1;});
  ok(await T(p,()=>{const s=trStore();return Array.isArray(s.done)&&!("game" in s.quiz)&&s.quiz.pit===0.5&&s.tp===1;}),'bad stored values cleaned');
  await T(p,()=>{TR.view="home";drawTrain();return 1;});ok(!(await p.textContent('#v-train')).includes('NaN'),'no NaN on home');
  ok(!p.errs.length,'scout: no JS errors '+p.errs.join(' | '));
  // מצב מאצ׳ים ופיט: ההכשרה בשניהם, וקישור מהמאץ׳ שלי
  await T(p,()=>{setMode("match");return 1;});await p.waitForTimeout(100);
  ok(!!(await p.$('#tab-train'))&&!!(await p.$('#v-mission [data-go="train"]')),'match mode: training tab and link from my match');
  await T(p,()=>{setMode("pit");return 1;});await p.waitForTimeout(100);
  ok(!!(await p.$('#tab-train')),'pit mode: training tab');
  // מנהל, במצב כהה
  const m=await page(browser,{me:"m1",owner:true,docs:{"control/main":{cur:1,ev:"",sched:{1:[90001,90002,90003,90004]}}}},true);
  ok(!!(await m.$('#tab-train')),'manager: training tab');
  await m.click('#tab-train');await m.waitForTimeout(150);
  ok(await m.isVisible('#v-train .tr-hero'),'manager: training renders');
  ok(!m.errs.length,'manager: no JS errors '+m.errs.join(' | '));
  await browser.close();
  console.log(fails.length?'\n'+fails.length+' FAILED':'\nall passed');process.exit(fails.length?1:0);
})();
