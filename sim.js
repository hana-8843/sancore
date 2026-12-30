// Balance sanity: scripted strategies vs the two rule-based AIs.
const E = require('./engine.js');
function playGame(player, strategy, seed){
  const st = E.newGame(player, seed);
  const rand = (()=>{let s=seed*7+1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};})();
  let guard=0;
  while(!st.over && guard++<40){
    const f = st.factions[player];
    if (!f.skipNext && f.ap>0) strategy(st,f,rand);
    E.endMonth(st, rand);
  }
  return st;
}
const stacking = (st,f)=>{ // only ever add stuff
  for (const k of ['selfdev','feature','platform','compat','ads'])
    while (E.canAct(st,f,k) && E.act(st,f.id,k).ok) {}
};
const balanced = (st,f)=>{
  if (f.energy<35){ E.act(st,f.id,'rest'); return; }
  if (E.burden(st,f)>32){ E.act(st,f.id,'refactor'); if (E.burden(st,f)>36) E.act(st,f.id,'cut'); }
  if (!f.items.some(i=>i.type==='feature')) E.act(st,f.id,'feature');
  const order={rprx:['selfdev','feature','compat','platform'],cat:['platform','compat','feature','selfdev'],kt:['feature','platform','compat','selfdev']}[f.id];
  let moved=true;
  while(moved){ moved=false;
    for (const k of order){ if (E.burden(st,f)<=38 && E.canAct(st,f,k) && E.act(st,f.id,k).ok){ moved=true; break; } } }
  if (f.funds>70) E.act(st,f.id,'ads');
  if (f.ap>=4 && E.burden(st,f)>26) E.act(st,f.id,'refactor');
};
const adsOnly=(st,f)=>{ while(E.canAct(st,f,'ads')&&E.act(st,f.id,'ads').ok){} E.act(st,f.id,'platform'); };
for (const [name,strat] of [['stacking',stacking],['balanced',balanced],['adsOnly',adsOnly]]){
  for (const p of E.FIDS){
    let wins=0, sup=0, N=300;
    for(let i=0;i<N;i++){ const st=playGame(p,strat,1000+i*13);
      if(st.winner===p)wins++; sup+=st.factions[p].support; }
    console.log(`${name} as ${p}: win ${(wins/N*100).toFixed(0)}% avgSupport ${(sup/N).toFixed(1)}`);
  }
}
// AI legality / completion check
let done=0; for(let i=0;i<200;i++){ const st=playGame('cat',balanced,5000+i); if(st.over)done++; }
console.log(`completion: ${done}/200 games finished`);
