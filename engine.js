// 《三核演义》v1 engine — numbers per Hana's table, all in CFG.
(function (global) {
'use strict';
const CFG = {
  months: 12,
  initial: { support: 25, undecided: 25, funds: 100, energy: 100 },
  apBase: 10, apBurdenDivisor: 5, apMin: 2,
  donationRate: 0.8,
  burden: { protocol: 6, feature: 4, platform: 3 },
  burdenThresholds: { bug: 30, energy: 45, ap: 60 },
  bugLoss: [1, 3], burdenEnergyLoss: 10, burdenApLoss: 2,
  actions: {
    selfdev:  { ap: 6, gain: 4 },
    compat:   { ap: 4, gain: 2 },
    feature:  { ap: 5, gain: 3 },
    platform: { ap: 3, gain: 1.5 },
    refactor: { ap: 4, burdenCut: 8 },
    cut:      { ap: 2, burdenCut: 6, supportLoss: 2 },
    ads:      { ap: 0, funds: 30, gain: 2, diminish: 0.35 },
    rest:     { ap: 0, energy: 30 },
  },
  rivalLoss: 1,               // rival does a category => you -1
  protocolDebutMonths: 6,     // then decay
  protocolDecayPerMonth: 0.5,
  identifiedBurdenExtra: 6,   // maintenance doubles
  energyDrain: { heavy: 15, heavyAp: 8, normal: 8, normalAp: 5 },
  eventChance: 0.6,
  events: {
    firewallLoss: 6, starsGain: 3, vulnBurden: 10, vulnPay: 50,
  },
  factions: {
    rprx: { name: 'RPRX', core: 'Xray', color: '#e5484d', emoji: '🕶️',
      tag: '发明家', desc: '自研协议又快又便宜，仓库维护最重。',
      mods: { selfdevAp: -2, selfdevGain: 2.5, burdenMul: 1.3 } }, // debut +6.5 (Hana review tune)
    cat:  { name: '猫は世界', core: 'sing-box', color: '#f5a524', emoji: '🐱',
      tag: '全能整合', desc: '兼容与平台都便宜，膨胀也最快。',
      mods: { compatAp: -1, platformAp: -1, platformGain: 0.75, burdenMul: 1.2 } }, // platform +2.25 (Hana review tune)
    kt:   { name: 'KT', core: 'mihomo', color: '#3e9b4f', emoji: '👑',
      tag: '客户端王', desc: '广告转化高，功能落地强，自研偏弱。',
      mods: { adsMul: 1.5, featureGain: 1, burdenMul: 1.0 } },     // feature +4
  },
};
const FIDS = Object.keys(CFG.factions);
const PROTOCOL_NAMES = ['VLESS-X','Reality-2','Hysteria-3','TUIC-9','AnyTLS+','Nowhere','ShadowTLS-4','WireGuard-X','QUIC-Tunnel','Morph-2'];
const FEATURE_NAMES = ['Reality','finalmask','uTLS 指纹','ECH','分片混淆','多路复用','抗探测握手'];
const PLATFORM_NAMES = ['iOS','Android','Windows','macOS','Linux','路由器','TV'];

function rng(seed){ let s = seed>>>0 || 1; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }

function newGame(playerId, seed){
  const st = { month:1, player:playerId, undecided:CFG.initial.undecided,
    over:false, winner:null, feed:[], rand:rng(seed||Date.now()%2147483647), nameIdx:0, factions:{} };
  for (const id of FIDS){
    const f = { id, support:CFG.initial.support, funds:CFG.initial.funds,
      energy:CFG.initial.energy, burnouts:0, adsUsed:0, rested:false,
      skipNext:false, out:false, items:[], burdenAdj:0, ap:0, apSpent:0, acted:[] };
    addItem(st,f,'protocol'); addItem(st,f,'feature'); addItem(st,f,'platform');
    st.factions[id]=f;
  }
  startMonth(st);
  return st;
}
function addItem(st,f,type){
  const pool = type==='protocol'?PROTOCOL_NAMES:type==='feature'?FEATURE_NAMES:PLATFORM_NAMES;
  const name = pool[(st.nameIdx++)%pool.length];
  f.items.push({type,name,age:0,identified:false});
  return name;
}
function burden(st,f){
  let b = f.burdenAdj;
  for (const it of f.items){
    let v = CFG.burden[it.type];
    if (it.type==='protocol' && it.identified) v += CFG.identifiedBurdenExtra;
    b += v;
  }
  return Math.max(0, Math.round(b * CFG.factions[f.id].mods.burdenMul * 10)/10);
}
function apFor(st,f){
  const b = burden(st,f);
  let ap = CFG.apBase - Math.floor(b/CFG.apBurdenDivisor);
  if (b > CFG.burdenThresholds.ap) ap -= CFG.burdenApLoss;
  return Math.max(CFG.apMin, ap);
}
function startMonth(st){
  for (const id of FIDS){ const f=st.factions[id];
    f.ap = f.skipNext?0:apFor(st,f); f.apSpent=0; f.rested=false; f.acted=[]; f.hitCats={};
    f.funds += Math.round(f.support*CFG.donationRate);
  }
}
function transfer(st, from, to, amt){ // from/to: faction id or 'undecided'
  amt = Math.max(0, Math.min(amt, from==='undecided'?st.undecided:st.factions[from].support));
  if (from==='undecided') st.undecided-=amt; else st.factions[from].support-=amt;
  if (to==='undecided') st.undecided+=amt; else st.factions[to].support+=amt;
  return amt;
}
function gainSupport(st,f,amt){ // from undecided first, then rivals
  let left = amt - transfer(st,'undecided',f.id,amt);
  for (const id of FIDS){ if (left<=0) break; if (id!==f.id) left -= transfer(st,id,f.id,left/2+0.001); }
}
function actionCost(st,f,key){
  const m = CFG.factions[f.id].mods; let ap = CFG.actions[key].ap;
  if (key==='selfdev') ap += m.selfdevAp||0;
  if (key==='compat') ap += m.compatAp||0;
  if (key==='platform') ap += m.platformAp||0;
  return { ap, funds: CFG.actions[key].funds||0 };
}
function canAct(st,f,key){
  if (st.over || f.out || f.skipNext || f.rested) return false;
  if (key==='rest') return f.acted.length===0;
  const c = actionCost(st,f,key);
  if (c.ap > f.ap || c.funds > f.funds) return false;
  if (key==='cut' && !f.items.some(i=>i.type==='protocol')) return false;
  return true;
}
function act(st,fid,key){
  const f = st.factions[fid];
  if (!canAct(st,f,key)) return {ok:false};
  const c = actionCost(st,f,key), m = CFG.factions[fid].mods;
  f.ap -= c.ap; f.apSpent += c.ap; f.funds -= c.funds; f.acted.push(key);
  const log = [];
  const rivalHit = ()=>{ if (f.hitCats[key]) return; f.hitCats[key]=1;
    for (const id of FIDS) if (id!==fid) transfer(st,id,'undecided',CFG.rivalLoss); };
  if (key==='selfdev'){ const n=addItem(st,f,'protocol');
    gainSupport(st,f,CFG.actions.selfdev.gain+(m.selfdevGain||0)); rivalHit();
    log.push(`${CFG.factions[fid].name} 发布新协议 ${n}，首发声量大涨。`); }
  else if (key==='compat'){ addItem(st,f,'platform'); // compat work lands as support matrix (platform-class burden? no—)
    f.items.pop(); f.items.push({type:'compat',name:'兼容层',age:0,identified:false});
    gainSupport(st,f,CFG.actions.compat.gain+(m.compatGain||0)); rivalHit();
    log.push(`${CFG.factions[fid].name} 补齐兼容层，用户迁移更顺了。`); }
  else if (key==='feature'){ const n=addItem(st,f,'feature');
    gainSupport(st,f,CFG.actions.feature.gain+(m.featureGain||0)); rivalHit();
    log.push(`${CFG.factions[fid].name} 上线 ${n}。`); }
  else if (key==='platform'){ const n=addItem(st,f,'platform');
    gainSupport(st,f,CFG.actions.platform.gain+(m.platformGain||0)); rivalHit();
    log.push(`${CFG.factions[fid].name} 登陆 ${n} 平台。`); }
  else if (key==='refactor'){ f.burdenAdj -= CFG.actions.refactor.burdenCut;
    log.push(`${CFG.factions[fid].name} 埋头重构，仓库清爽了一截。`); }
  else if (key==='cut'){ const i=f.items.findIndex(x=>x.type==='protocol');
    const [gone]=f.items.splice(i,1); f.burdenAdj -= 0; // burden drops via item removal (6)
    transfer(st,fid,'undecided',CFG.actions.cut.supportLoss);
    log.push(`${CFG.factions[fid].name} 砍掉老协议 ${gone.name}，老用户骂声一片。`); }
  else if (key==='ads'){ const g=CFG.actions.ads.gain*(m.adsMul||1)/(1+f.adsUsed*CFG.actions.ads.diminish);
    f.adsUsed++; gainSupport(st,f,g);
    log.push(`${CFG.factions[fid].name} 投放广告，声量 +${g.toFixed(1)}。`); }
  else if (key==='rest'){ f.rested=true; f.energy=Math.min(100,f.energy+CFG.actions.rest.energy);
    log.push(`${CFG.factions[fid].name} 这个月躺平休整。`); }
  for (const l of log) st.feed.unshift({month:st.month,text:l,kind:'action'});
  return {ok:true,log};
}
// compat burden = platform-class 3 (not in Hana table; reuse smallest)
CFG.burden.compat = CFG.burden.platform;

function aiTakeTurn(st,fid,rand){
  const f = st.factions[fid]; let guard=0;
  while (!st.over && guard++<12){
    const b = burden(st,f);
    const lagging = f.support < Math.max(...FIDS.map(i=>st.factions[i].support)) - 4;
    let choices = [];
    const add=(k,w)=>{ if (canAct(st,f,k)) choices.push([k,w]); };
    if (f.energy < 30 && f.acted.length===0){ act(st,fid,'rest'); break; }
    if (b > 35){ add('refactor',5); add('cut',3); }
    if (lagging){ add('ads',4); add('compat',4); }
    add('selfdev', fid==='rprx'?5:2.5);
    add('feature', fid==='kt'?5:3);
    add('compat', fid==='cat'?5:2.5);
    add('platform', fid==='cat'?4:2);
    add('ads',1.5); add('refactor', b>22?2:0.4);
    if (!choices.length) break;
    const total = choices.reduce((s,c)=>s+c[1],0);
    let r = rand()*total, pick = choices[0][0];
    for (const [k,w] of choices){ if ((r-=w)<=0){ pick=k; break; } }
    if (!act(st,fid,pick).ok) break;
    if (f.ap<=0) break;
  }
}

const EVENTS = ['firewall','identified','airport','stars','tea','vuln'];
// Event banter adapted from real public repo issues (skeleton only, no verbatim).
const FLAVOR = [
  {text:'issue 区吵翻了：有人说新协议握手少带了一个参数，另一家说「我们早就默认不带」。'},
  {text:'有人发帖称某协议「可被百分百探测」，维护者回：测试不成立。帖子已关闭。'},
  {text:'兼容请求被标为 not planned 关掉了，楼里一片问号。'},
  {text:'新版服务端悄悄抬高了最低客户端版本，别家的客户端全连不上了。'},
  {text:'issue 翻旧账：协议到底谁先做的，两边甩出三年前的提交截图，围观群众看不懂时间戳。', effect:'first'},   // involved two -1 each, undecided +2
  {text:'README 署名顺序吵了三百楼，改成字母序，又吵了五十楼。', effect:'license'}, // one -1.5, another +1.5
];
function runEvent(st,rand,force){
  const type = force || EVENTS[Math.floor(rand()*EVENTS.length)];
  const alive = FIDS.filter(i=>!st.factions[i].out);
  const pick = alive[Math.floor(rand()*alive.length)];
  let text='';
  if (type==='firewall'){
    const hit=[];
    for (const id of alive){ const f=st.factions[id];
      if (!f.items.some(i=>i.type==='feature')){ transfer(st,id,'undecided',CFG.events.firewallLoss); hit.push(CFG.factions[id].name); } }
    text = hit.length?`防火墙升级：${hit.join('、')} 没有抗封锁功能，支持率 -${CFG.events.firewallLoss}。`
                     :'防火墙升级：三家都有抗封锁功能，平稳过关。';
  } else if (type==='identified'){
    const f=st.factions[pick];
    const p=f.items.find(i=>i.type==='protocol'&&!i.identified);
    if (p){ p.identified=true; text=`${CFG.factions[pick].name} 的 ${p.name} 被识别，维护成本翻倍。`; }
    else text=`${CFG.factions[pick].name} 的协议被盯上，但暂无实锤。`;
  } else if (type==='airport'){
    const f=st.factions[pick]; const amt=Math.min(4,f.support*0.15);
    transfer(st,pick,'undecided',amt);
    text=`一家大机场跑路，${CFG.factions[pick].name} 的用户四散，支持率重新洗牌。`;
  } else if (type==='stars'){
    gainSupport(st,st.factions[pick],CFG.events.starsGain);
    text=`${CFG.factions[pick].name} 在 GitHub 爆火，Star 暴涨，支持率 +${CFG.events.starsGain}。`;
  } else if (type==='tea'){
    st.factions[pick].skipNext=true;
    text=`${CFG.factions[pick].name} 被请喝茶，下个月停更。`;
  } else if (type==='vuln'){
    const f=st.factions[pick];
    if (f.funds>=CFG.events.vulnPay && rand()<0.6){ f.funds-=CFG.events.vulnPay;
      text=`${CFG.factions[pick].name} 上游依赖爆漏洞，花 ${CFG.events.vulnPay} 资金紧急修复。`; }
    else { f.burdenAdj+=CFG.events.vulnBurden;
      text=`${CFG.factions[pick].name} 上游依赖爆漏洞，仓库负担 +${CFG.events.vulnBurden}。`; }
  }
  st.feed.unshift({month:st.month,text,kind:'event'});
  return {type,text};
}

function endMonth(st,rand){
  rand = rand || st.rand;
  // AI turns
  for (const id of FIDS) if (id!==st.player && !st.factions[id].out) aiTakeTurn(st,id,rand);
  // monthly upkeep
  for (const id of FIDS){ const f=st.factions[id]; if (f.out) continue;
    const b=burden(st,f);
    if (b>CFG.burdenThresholds.bug){
      const loss=CFG.bugLoss[0]+rand()*(CFG.bugLoss[1]-CFG.bugLoss[0]);
      transfer(st,id,'undecided',loss);
      st.feed.unshift({month:st.month,text:`${CFG.factions[id].name} 仓库爆出连环 bug，支持率 -${loss.toFixed(1)}。`,kind:'event'});
    }
    if (b>CFG.burdenThresholds.energy) f.energy-=CFG.burdenEnergyLoss;
    if (!f.rested){
      if (f.apSpent>=CFG.energyDrain.heavyAp) f.energy-=CFG.energyDrain.heavy;
      else if (f.apSpent>=CFG.energyDrain.normalAp) f.energy-=CFG.energyDrain.normal;
    }
    for (const it of f.items){ it.age++;
      if (it.type==='protocol' && it.age>CFG.protocolDebutMonths && !it.identified)
        transfer(st,id,'undecided',CFG.protocolDecayPerMonth);
    }
    if (f.energy<=0){ f.burnouts++; f.energy=50; f.skipNext=true;
      transfer(st,id,'undecided',3);
      st.feed.unshift({month:st.month,text:`${CFG.factions[id].name} 过劳倒下（第 ${f.burnouts} 次），下月停更。`,kind:'event'});
    }
    if (f.support<5 || f.burnouts>=3){ f.out=true;
      st.feed.unshift({month:st.month,text:`${CFG.factions[id].name} 出局。`,kind:'event'}); }
  }
  let ev=null;
  if (rand()<CFG.eventChance) ev=runEvent(st,rand);
  // flavor disputes adapted from public issues; two carry small effects (Hana rewrite)
  if (rand()<0.5){
    const fl=FLAVOR[Math.floor(rand()*FLAVOR.length)];
    const alive=FIDS.filter(i=>!st.factions[i].out);
    if (fl.effect==='first' && alive.length>=2){
      const a=alive[Math.floor(rand()*alive.length)];
      let b=a; while(b===a) b=alive[Math.floor(rand()*alive.length)];
      transfer(st,a,'undecided',1); transfer(st,b,'undecided',1);
    } else if (fl.effect==='license' && alive.length>=2){
      const a=alive[Math.floor(rand()*alive.length)];
      let b=a; while(b===a) b=alive[Math.floor(rand()*alive.length)];
      transfer(st,a,b,1.5);
    }
    st.feed.unshift({month:st.month,text:fl.text,kind:'flavor'});
  }
  // normalize drift: undecided slowly returns to leader? keep as-is; round
  st.month++;
  if (st.month>CFG.months || st.factions[st.player].out){
    st.over=true;
    st.winner=FIDS.filter(i=>!st.factions[i].out)
      .sort((a,b)=>st.factions[b].support-st.factions[a].support)[0]||null;
  } else {
    for (const id of FIDS){ const f=st.factions[id];
      if (f.skipNext && f.ap===0) f.skipNext=false; }
    startMonth(st);
    // tea/burnout skip applies to the new month
    for (const id of FIDS){ const f=st.factions[id];
      if (f.skipNext) f.ap=0; }
  }
  return ev;
}

const api={CFG,FIDS,newGame,burden,apFor,act,canAct,actionCost,endMonth,aiTakeTurn,runEvent};
if (typeof module!=='undefined') module.exports=api;
global.Sancore=api;
})(typeof window!=='undefined'?window:globalThis);
