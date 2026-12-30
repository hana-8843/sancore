// sim 直读 cfg.js + engine.js 真值(浏览器/Node同一份引擎), 无副本无覆盖.
// 实时版 tick 模拟 — 三台阶通关验收: 均衡通关50-70% / 堆通关<=15% / 挂机一档30-40秒死 /
 // 不顾二档内死 / 均衡死多在三档 / 三档存活率; 180未红死通关, 红线5不变
// 流失去向验收: 终局观望残量中位<=8(均衡) / 玩家流出>=70%归对手全程、后期>=85% / 份额守恒=100
// 策略每1秒决策, 红包点收, 300局/组合. 成绩=存活秒数+峰值份额.
const E = require('./engine.js');

function playGame(player, strategy, seed){
  const st = E.newGame(player, seed);
  const stats = { gifts:0, rescues:0, und60:null, undMaxAfter60:0, maxDev:0, overloadSec:0, recoveredAt:null, wasOverloaded:false };
  let think = 0;
  while (!st.over && st.t < 400){
    const evs = E.step(st, 0.25);
    for (const ev of evs)
      if (ev.kind==='gift' && ev.fid===player){ stats.gifts++; if (ev.rescue) stats.rescues++; }
    if (st.factions[player].packet) E.collectPacket(st);
    if (E.overloaded(st, st.factions[player])){ stats.overloadSec+=0.25; stats.wasOverloaded=true; }
    else if (st._esc && stats.recoveredAt===null && E.burden(st,st.factions[player])<E.CFG.overloadAt)
      stats.recoveredAt=st.t;
    if (++think % 4 === 0) strategy(st, st.factions[player]);
    const total = st.undecided + E.FIDS.reduce((s,id)=>s+st.factions[id].support,0);
    stats.maxDev = Math.max(stats.maxDev, Math.abs(total-100));
    if (stats.und60===null && st.t>=60) stats.und60 = st.undecided;
    if (st.t>=60) stats.undMaxAfter60 = Math.max(stats.undMaxAfter60, st.undecided);
  }
  st.stats = stats;
  return st;
}
const stacking = (st,f)=>{
  for (const k of ['selfdev','feature','platform','compat','ads'])
    while (E.canAct(st,f,k) && E.act(st,f.id,k).ok) {}
  if (f.ap < 3) E.act(st,f.id,'sleep');
};
const balanced = (st,f)=>{
  if (st.warn && !f.items.some(i=>i.type==='feature')){
    if (E.act(st,f.id,'feature').ok) return;
    if (E.act(st,f.id,'selfdev').ok) return;
  }
  if (E.burden(st,f) > 32){ if (E.act(st,f.id,'refactor').ok) return;
    if (E.burden(st,f) > 38 && E.act(st,f.id,'cut').ok) return; }
  if (!f.items.some(i=>i.type==='feature') && E.act(st,f.id,'feature').ok) return;
  const order={rprx:['selfdev','feature','compat','platform'],
               cat:['platform','compat','feature','selfdev'],
               kt:['feature','platform','compat','selfdev']}[f.id];
  for (const k of order){
    if (E.burden(st,f) <= 38 && E.canAct(st,f,k)){ E.act(st,f.id,k); return; }
  }
  if (f.funds > 70 && E.act(st,f.id,'ads').ok) return;
  if (f.ap >= 4 && E.burden(st,f) > 26 && E.act(st,f.id,'refactor').ok) return;
  if (f.ap < 3) E.act(st,f.id,'sleep');
};
const idle = ()=>{};
// 逃逸验收: 先堆到过载(负担>=45或60秒), 之后只睡+扫爬回红档下, 不软锁
const escape = (st,f)=>{
  if (!st._esc && (E.burden(st,f)>=45 || st.t>=60)) st._esc=true;
  if (!st._esc){ stacking(st,f); return; }
  if (E.canAct(st,f,'refactor')){ E.act(st,f.id,'refactor'); return; }
  if (f.ap<4) E.act(st,f.id,'sleep');
};
// 先强后挂: 前90秒认真均衡, 90秒后挂机——验收挂后90秒内死(长尾稳态杀手)
const strongIdle = (st,f)=>{ if (st.t<90) balanced(st,f); };
// 不顾人群: 只大扫除/睡觉, 不做任何拉份额动作, 份额任其滑落破冷脸线
const neglect = (st,f)=>{
  if (f.ap < 3) E.act(st,f.id,'sleep');
  else E.act(st,f.id,'refactor');
};
const med = a => { a.sort((x,y)=>x-y); return a[a.length>>1]; };
const pct = (a,q) => a[Math.min(a.length-1, Math.floor(a.length*q))];

const N = 300;
for (const [name,strat] of [['idle',idle],['balanced',balanced],['stacking',stacking],['neglect',neglect],['strongIdle90',strongIdle],['escape',escape]]){
  for (const p of E.FIDS){
    const lens=[], peaks=[], undEnd=[], und60=[], undRise=[];
    let gifts=0, rescues=0, ended=0, maxDev=0, clears=0, d1=0, d2=0, d3=0;
    let flowOut=0, flowRivals=0, lateOut=0, lateRivals=0;
    const chillE=[], chillS=[], overS=[], recov=[]; let wasOver=0;
    for (let i=0;i<N;i++){
      const st = playGame(p, strat, 1000+i*13);
      lens.push(st.t); peaks.push(st.factions[p].peak);
      undEnd.push(st.undecided);
      if (st.stats.und60!==null){ und60.push(st.stats.und60);
        undRise.push(st.stats.undMaxAfter60-st.stats.und60); }
      maxDev = Math.max(maxDev, st.stats.maxDev);
      const fl=st.flow[p];
      flowOut+=fl.out; flowRivals+=fl.toRivals;
      lateOut+=fl.lateOut; lateRivals+=fl.lateToRivals;
      gifts += st.stats.gifts; rescues += st.stats.rescues;
      if (st.over) ended++;
      if (st.winReason==='clear') clears++;
      else if (st.t<60) d1++; else if (st.t<120) d2++; else d3++;
      const cs=Object.values(st.factions[p].cold);
      overS.push(st.stats.overloadSec); if(st.stats.wasOverloaded)wasOver++;
      if(st.stats.recoveredAt!==null)recov.push(st.stats.recoveredAt);
      chillE.push(cs.reduce((s,c)=>s+c.entries,0));
      chillS.push(cs.reduce((s,c)=>s+c.activeSec,0));
    }
    lens.sort((x,y)=>x-y);
    console.log(`${name} as ${p}: medianSurvive ${med(lens).toFixed(0)}s ` +
      `p10 ${pct(lens,.1).toFixed(0)} p90 ${pct(lens,.9).toFixed(0)} p95 ${pct(lens,.95).toFixed(0)} max ${lens[lens.length-1].toFixed(0)} ` +
      (name==='strongIdle90'?`deadBy180 ${lens.filter(x=>x<=180).length}/${N} `:'') +
      `clear ${(100*clears/N).toFixed(1)}% deathStage ${d1}/${d2}/${d3} ` +
      `alive60 ${100*(N-d1)/N}% alive120 ${(100*(N-d1-d2)/N).toFixed(1)}% ` +
      `medianPeak ${med(peaks).toFixed(0)}% ended ${ended}/${N} ` +
      `und60Med ${und60.length?med(und60).toFixed(1):'-'} undEndMed ${med(undEnd).toFixed(1)} ` +
      `undRiseAfter60Med ${undRise.length?med(undRise).toFixed(1):'-'} ` +
      `flowToRivals ${flowOut?(100*flowRivals/flowOut).toFixed(1):'-'}% ` +
      `lateFlowToRivals ${lateOut?(100*lateRivals/lateOut).toFixed(1):'-'}% ` +
      `maxDev ${maxDev.toExponential(1)} ` +
      `gifts/game ${(gifts/N).toFixed(1)} rescues/game ${(rescues/N).toFixed(2)} ` +
      `chillEntries/game ${(chillE.reduce((s,r)=>s+r,0)/N).toFixed(2)} chillActiveSec/game ${(chillS.reduce((s,r)=>s+r,0)/N).toFixed(0)} ` +
      `overloadSecMed ${med([...overS]).toFixed(0)} wasOver ${wasOver}/${N} recovered ${recov.length}/${N}` + (recov.length?` recovMed ${med([...recov]).toFixed(0)}s`:''));
  }
}
let done=0; for(let i=0;i<200;i++){ const st=playGame('cat',balanced,5000+i); if(st.over)done++; }
console.log(`completion: ${done}/200 games finished (clear or share death)`);
