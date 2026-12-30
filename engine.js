

(function (global) {
'use strict';
const CFG = (typeof module!=='undefined' ? require('./cfg.js') : global.SancoreCfg).CFG;
const FIDS = Object.keys(CFG.factions);
const EVENTS = ['firewall','identified','airport','stars','tea','vuln'];

function rng(seed){ let s = seed>>>0 || 1; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function newGame(playerId, seed){
  const st = { t:0, player:playerId, undecided:CFG.undecidedStart, over:false, winner:null,
    winReason:null, feed:[], rand:rng(seed||Date.now()%2147483647), nameIdx:0, factions:{},
    nextEvent:0, warn:null, monthAt:CFG.monthSec, hold:{}, log:[], pressurePhase:0, copyIdx:0, directorAt:0, directorActor:0,

    flow:Object.fromEntries(FIDS.map(id=>[id,{out:0,toRivals:0,toUndecided:0,
      lateOut:0,lateToRivals:0,byRival:{}}])) };
  st.nextEvent = CFG.eventEvery[0] + st.rand()*(CFG.eventEvery[1]-CFG.eventEvery[0]);
  st.directorAt = 11 + st.rand()*8;
  for (const id of FIDS){
    const f = { id, support:CFG.supportStart, funds:CFG.fundsStart, ap:CFG.apStart, apProg:0,
      adsUsed:0, out:false, items:[], burdenAdj:0, hitCats:{}, aiAt:0,
      sleepCdUntil:0, slowUntil:0, lockUntil:0, freeNext:false, driftUntil:0, packet:null,
      giftAt:CFG.giftEvery, lowGifts:0,
      peak:CFG.supportStart, diedAt:null, cold:{} };
    addItem(st,f,'protocol'); addItem(st,f,'feature'); addItem(st,f,'platform');
    f.aiAt = CFG.aiEvery[0] + st.rand()*(CFG.aiEvery[1]-CFG.aiEvery[0]);
    st.factions[id]=f; st.hold[id]=0;
  }

  for (const id of FIDS) for (const seg of CFG.segments){
    const opening = segShare(st, seg, id);
    const enter = Math.min(CFG.cold.enterCap, opening - CFG.cold.openingDrop);
    st.factions[id].cold[seg.id] = { opening, enter, exit: enter + CFG.cold.exitGap,
      phase:'ok', graceUntil:0, exitSince:null, entries:0, activeSec:0 };
  }
  return st;
}

function updateCold(st, events, dt){
  for (const id of FIDS){ const f=st.factions[id]; if (f.out) continue;
    for (const seg of CFG.segments){
      const c=f.cold[seg.id], sh=segShare(st,seg,id);
      if (c.phase==='ok'){
        if (sh < c.enter){ c.phase='grace'; c.graceUntil=st.t+CFG.cold.grace;
          events.push({kind:'chill',fid:id,seg:seg.id,phase:'grace'}); }
      } else if (c.phase==='grace'){
        if (sh >= c.exit){ c.phase='ok';
          events.push({kind:'chill',fid:id,seg:seg.id,phase:'escape'}); }
        else if (st.t >= c.graceUntil){
          if (sh >= c.enter){ c.phase='ok';
            events.push({kind:'chill',fid:id,seg:seg.id,phase:'escape'}); }
          else { c.phase='cold'; c.entries++; c.exitSince=null;
            events.push({kind:'chill',fid:id,seg:seg.id,phase:'cold'}); }
        }
      } else {
        c.activeSec += dt;
        if (sh >= c.exit){
          if (c.exitSince===null) c.exitSince=st.t;
          else if (st.t - c.exitSince >= CFG.cold.exitHold){ c.phase='ok'; c.exitSince=null;
            events.push({kind:'chill',fid:id,seg:seg.id,phase:'escape'}); }
        } else c.exitSince=null;
      }
    }
  }
}
function coldCount(f){ return CFG.segments.filter(s=>f.cold[s.id].phase==='cold').length; }
function addItem(st,f,type){
  const nameIdx = st.nameIdx++;
  f.items.push({type,nameIdx,age:0,identified:false});
  return nameIdx;
}
function rawBurden(st,f){
  let b = f.burdenAdj;
  for (const it of f.items){
    let v = CFG.burden[it.type];
    if (it.type==='protocol' && it.identified) v += CFG.identifiedExtra;
    b += v;
  }
  return b;
}
function burden(st,f){
  return Math.max(0, Math.round(rawBurden(st,f) * CFG.factions[f.id].mods.burdenMul * 10)/10);
}
function segShare(st, seg, fid){
  let tot=0, mine=0;
  for (const id of [...FIDS,'undecided']){
    const v = (id==='undecided'?st.undecided:st.factions[id].support) * seg.aff[id];
    tot+=v; if(id===fid) mine=v;
  }
  return tot? mine/tot*100 : 0;
}
function transfer(st, from, to, amt){
  amt = Math.max(0, Math.min(amt, from==='undecided'?st.undecided:st.factions[from].support));
  if (from==='undecided') st.undecided-=amt; else st.factions[from].support-=amt;
  if (to==='undecided') st.undecided+=amt; else st.factions[to].support+=amt;

  if (from!=='undecided' && amt>0 && st.flow && st.flow[from]){
    const fl=st.flow[from]; fl.out+=amt;
    if (to==='undecided') fl.toUndecided+=amt;
    else { fl.toRivals+=amt; fl.byRival[to]=(fl.byRival[to]||0)+amt; }
    if (st.t>=CFG.share.flow.lateAt){ fl.lateOut+=amt;
      if (to!=='undecided') fl.lateToRivals+=amt; }
  }
  return amt;
}

function crowdStrength(st, fid){
  return CFG.segments.reduce((s,seg)=>s+segShare(st,seg,fid),0)/CFG.segments.length;
}

function rivalShareAt(st, event){
  const F=CFG.share.flow;
  let r = F.rivalStart + (F.rivalLate-F.rivalStart)*clamp(st.t/F.rampSec,0,1);
  if (event) r = Math.max(F.eventRivalMin, r-F.eventRivalCut);
  return r;
}

function loseSupport(st, fid, amt, opts){
  const f=st.factions[fid];
  amt = Math.max(0, Math.min(amt, f.support));
  if (amt<=0) return 0;

  const rivals = fid===st.player
    ? FIDS.filter(id=>id!==fid && !(opts&&opts.exclude||[]).includes(id) && !st.factions[id].out) : [];
  const rShare = rivals.length ? rivalShareAt(st, opts&&opts.event) : 0;
  const toRivals = amt*rShare;
  if (toRivals>0){
    const weights = rivals.map(id=>Math.pow(Math.max(0.01,crowdStrength(st,id)),1.5));
    const wTot = weights.reduce((s,w)=>s+w,0);
    rivals.forEach((id,i)=>transfer(st,fid,id,toRivals*weights[i]/wTot));
  }
  if (amt-toRivals>0) transfer(st,fid,'undecided',amt-toRivals);
  return amt;
}

function marketFlow(st, dt){
  const M=CFG.share.market;
  const alive=FIDS.filter(id=>!st.factions[id].out);
  if (!alive.length || st.undecided<=0) return;
  const rate = M.base + M.accel*st.t + M.perUndecided*st.undecided;
  const amt = Math.min(st.undecided, rate*dt);
  const weights = alive.map(id=>Math.sqrt(Math.max(0.01,crowdStrength(st,id))));
  const wTot = weights.reduce((s,w)=>s+w,0);
  alive.forEach((id,i)=>transfer(st,'undecided',id,amt*weights[i]/wTot));
}

function stageAt(t){
  const S=CFG.director.stages;
  for (let i=0;i<S.length;i++) if (t<S[i][0]) return i; /* 0/1/2 三档 */
  return S.length-1;
}
function directorIntensity(t){
  /* 三台阶: 段内平+小斜, 分钟跳段, 顶格有限(末档段末封顶) */
  const S=CFG.director.stages, i=stageAt(t);
  const start=i===0?0:S[i-1][0], span=S[i][0]-start;
  return S[i][1]+S[i][2]*clamp((t-start)/span,0,1);
}
function pressureShareFactor(st){
  const sup=st.factions[st.player].support;
  return sup>45?1.5:sup>35?1.25:1;
}
function directorInterval(st){
  const seg=CFG.director.stages[stageAt(st.t)];
  return seg[3]+st.rand()*(seg[4]-seg[3]);
}
function directorBite(st,events){
  if (st.t<st.directorAt || st.factions[st.player].out) return;
  const ais=FIDS.filter(id=>id!==st.player);
  const actor=ais[st.directorActor++%ais.length];

  const supNow=st.factions[st.player].support;
  const weakMul = st.t<45 ? (supNow<22?3.2:supNow<26?1.9:1) : 1;
  const bite=(0.6+0.4*st.rand())*CFG.director.biteScale
    *directorIntensity(st.t)*pressureShareFactor(st)*weakMul;

  const pool=st.undecided+st.factions[st.player].support;
  if (pool>0){ const take=Math.min(bite,pool);
    const fromPlayer=take*st.factions[st.player].support/pool;
    const fromUnd=take-fromPlayer;
    for (const id of ais){
      transfer(st,st.player,id,fromPlayer/ais.length);
      transfer(st,'undecided',id,fromUnd/ais.length);
    }
  }
  events.push({kind:'ai',fid:actor,act:'feature',director:true});
  st.directorAt=st.t+directorInterval(st);
}

function giftDecay(t){ return t<=180?1:180/t; }

function directorSupply(st,dt){
  const D=CFG.director, ais=FIDS.filter(id=>id!==st.player);
  for (const id of ais){ const f=st.factions[id]; f.out=false;
    if (f.support<D.aiFloor){ let need=D.aiFloor-f.support;
      need-=transfer(st,'undecided',id,Math.min(need,st.undecided));
      if (need>0){ const other=st.factions[ais.find(x=>x!==id)];
        transfer(st,other.id,id,Math.min(need,Math.max(0,other.support-D.aiFloor))); } } }
  const [a,b]=ais.map(id=>st.factions[id]);
  const move=(a.support-b.support)/2*Math.min(1,D.rebalanceRate*dt*4);
  if (move>0) transfer(st,a.id,b.id,move); else if (move<0) transfer(st,b.id,a.id,-move);
}
function gainSupport(st,f,amt){

  amt *= CFG.share.gainScale * clamp(1.15 - f.support/100, 0.35, 1);
  if (f.id!==st.player) amt *= CFG.director.aiGainScale*directorIntensity(st.t)*pressureShareFactor(st);

  const targets = f.id===st.player
    ? FIDS.filter(id=>id!==f.id&&!st.factions[id].out) : [st.player];
  const pool = st.undecided + targets.reduce((s,id)=>s+st.factions[id].support,0);
  if (pool<=0 || amt<=0) return 0;
  const take = Math.min(amt,pool);
  const weights = { undecided: st.undecided };
  let wTot = st.undecided;
  for (const id of targets){ weights[id]=st.factions[id].support; wTot+=weights[id]; }
  if (wTot<=0) return 0;
  transfer(st,'undecided',f.id,take*weights.undecided/wTot);
  for (const id of FIDS){ if (weights[id]) transfer(st,id,f.id,take*weights[id]/wTot); }
  return take;
}

function overloaded(st,f){ return burden(st,f) >= CFG.overloadAt; }

function sweepCost(st,f){
  const b = burden(st,f);
  return Math.min(20, Math.ceil(1 + b*b/180));
}
function actionCost(st,f,key){
  if (key==='sleep' || key==='rest') return { ap:0, funds:0 }; /* rest=投诉层睡好觉别名 */
  if (!CFG.actions[key]) return { ap:1e9, funds:0 }; /* 未知键不可行动, 不抛错炸 UI */
  const m = CFG.factions[f.id].mods; let ap = CFG.actions[key].ap;
  if (key==='selfdev') ap += m.selfdevAp||0;
  if (key==='compat') ap += m.compatAp||0;
  if (key==='platform') ap += m.platformAp||0;
  if (key!=='refactor' && overloaded(st,f)) ap *= 2;
  if (f.freeNext && ap>0) ap = 0;
  const funds = key==='refactor' ? sweepCost(st,f) : (CFG.actions[key].funds||0);
  return { ap, funds };
}
function canAct(st,f,key){
  if (st.over || f.out || st.t < f.lockUntil) return false;
  if (key==='sleep') return st.t >= f.sleepCdUntil;
  const c = actionCost(st,f,key);
  if (c.ap > f.ap || c.funds > f.funds) return false;
  if (key==='cut' && !f.items.some(i=>i.type==='protocol')) return false;
  if (key==='refactor' && rawBurden(st,f) <= 0) return false;
  return true;
}

function burstGainFor(st,f,key){
  const burst = CFG.share.burst[key]||0;
  const cleared = key==='refactor'
    ? clamp(rawBurden(st,f), 0, CFG.actions.refactor.burdenCut) : 0;
  return { burst, cleared };
}
function act(st,fid,key){
  const f = st.factions[fid];
  if (!canAct(st,f,key)) return {ok:false};
  const m = CFG.factions[fid].mods, log=[];
  if (key==='sleep'){

    const gain = Math.min(CFG.actions.sleep.apGain, CFG.apCap - f.ap);
    f.ap += gain;
    f.slowUntil = st.t + CFG.actions.sleep.slowSec;
    f.sleepCdUntil = st.t + CFG.actions.sleep.cooldown;
    log.push(feed(st,'act.sleep',{fid}));
    pushFeed(st,log,'action'); return {ok:true,log,apGain:gain};
  }
  const c = actionCost(st,f,key);
  const hg = burstGainFor(st,f,key);
  if (f.freeNext && CFG.actions[key].ap>0) f.freeNext=false;
  f.ap -= c.ap; f.funds -= c.funds;
  const rivalHit = ()=>{ if (f.hitCats[key]) return; f.hitCats[key]=1;
    const targets = fid===st.player ? FIDS.filter(id=>id!==fid) : [st.player];
    for (const id of targets) if (!st.factions[id].out) loseSupport(st,id,CFG.rivalLoss,{exclude:[fid]}); };
  if (key==='selfdev'){ const n=addItem(st,f,'protocol');
    gainSupport(st,f,CFG.actions.selfdev.gain+(m.selfdevGain||0)); rivalHit();
    log.push(feed(st,'act.selfdev',{fid,itemType:'protocol',nameIdx:n})); }
  else if (key==='compat'){ f.items.push({type:'compat',nameKey:'compatLayer',age:0,identified:false});
    gainSupport(st,f,CFG.actions.compat.gain); rivalHit();
    log.push(feed(st,'act.compat',{fid})); }
  else if (key==='feature'){ const n=addItem(st,f,'feature');
    gainSupport(st,f,CFG.actions.feature.gain+(m.featureGain||0)); rivalHit();
    log.push(feed(st,'act.feature',{fid,itemType:'feature',nameIdx:n})); }
  else if (key==='platform'){ const n=addItem(st,f,'platform');
    gainSupport(st,f,CFG.actions.platform.gain+(m.platformGain||0)); rivalHit();
    log.push(feed(st,'act.platform',{fid,itemType:'platform',nameIdx:n})); }
  else if (key==='refactor'){ f.burdenAdj -= hg.cleared;
    log.push(feed(st,'act.refactor',{fid})); }
  else if (key==='cut'){ const i=f.items.findIndex(x=>x.type==='protocol');
    const [gone]=f.items.splice(i,1);
    loseSupport(st,fid,CFG.actions.cut.supportLoss);
    log.push(feed(st,'act.cut',{fid,itemType:'protocol',nameIdx:gone.nameIdx})); }
  else if (key==='ads'){ const g=CFG.actions.ads.gain*(m.adsMul||1)/(1+f.adsUsed*CFG.actions.ads.diminish);
    f.adsUsed++; gainSupport(st,f,g);
    log.push(feed(st,'act.ads',{fid})); }
  if (hg.burst) gainSupport(st,f,hg.burst);
  if (st.warn && (key==='feature'||key==='selfdev')) st.warn.immune[fid]=true;
  pushFeed(st,log,'action');
  return {ok:true,log,burst:hg.burst,cleared:hg.cleared};
}

function feed(st,key,params){ return {key,seq:st.copyIdx++,params:params||{}}; }
function pushFeed(st,entries,kind){
  for(const e of entries) st.feed.unshift({t:Math.round(st.t),key:e.key,seq:e.seq,params:e.params,kind});
}

function aiAct(st,fid){
  const f=st.factions[fid], rand=st.rand;
  if (f.out || st.t < f.lockUntil) return null;
  const b=burden(st,f);
  const lagging = f.support < Math.max(...FIDS.map(i=>st.factions[i].support)) - 4;
  const choices=[]; const add=(k,w)=>{ if(canAct(st,f,k)) choices.push([k,w]); };

  if (b>34 && canAct(st,f,'refactor')){ const res=act(st,fid,'refactor');
    return res.ok?'refactor':null; }
  if (b>42 && canAct(st,f,'cut')){ const res=act(st,fid,'cut');
    return res.ok?'cut':null; }
  if (st.warn && !f.items.some(i=>i.type==='feature')){ add('feature',9); add('selfdev',6); }
  if (b>26){ add('refactor',8); add('cut',2); add('ads',2); }
  if (lagging){ add('ads',4); add('compat',4); }
  if (b<=34){
    add('selfdev', fid==='rprx'?5:2.5);
    add('feature', fid==='kt'?5:3);
    add('compat', fid==='cat'?5:2.5);
    add('platform', fid==='cat'?4:2);
  }
  add('ads',1.5); add('refactor', b>22?3:0.4);
  if (f.ap<3) add('sleep',4);
  if (!choices.length) return null;
  const total=choices.reduce((s,c)=>s+c[1],0);
  let r=rand()*total, pick=choices[0][0];
  for (const [k,w] of choices){ if((r-=w)<=0){ pick=k; break; } }
  const res=act(st,fid,pick);
  return res.ok?pick:null;
}

function runEvent(st, force){
  const rand=st.rand;
  const type = force || EVENTS[Math.floor(rand()*EVENTS.length)];
  const alive = FIDS.filter(i=>!st.factions[i].out);
  const pick = alive[Math.floor(rand()*alive.length)];
  let entry=null;
  if (type==='firewall'){
    const hit=[];
    for (const id of alive){ const f=st.factions[id];
      const immune = f.items.some(i=>i.type==='feature') || (st.warn&&st.warn.immune[id]);
      if (!immune){ loseSupport(st,id,CFG.firewallLoss,{event:true}); hit.push(id); } }
    entry = hit.length?feed(st,'event.wallHit',{hit})
                     :feed(st,'event.wallSafe',{});
    st.warn=null;
  } else if (type==='identified'){
    const f=st.factions[pick];
    const p=f.items.find(i=>i.type==='protocol'&&!i.identified);
    if (p){ p.identified=true;
      entry=feed(st,'event.identified',{fid:pick,itemType:'protocol',nameIdx:p.nameIdx}); }
    else entry=feed(st,'event.identifiedNone',{fid:pick});
  } else if (type==='airport'){
    const f=st.factions[pick]; const amt=Math.min(4,f.support*0.15);
    loseSupport(st,pick,amt,{event:true});
    entry=feed(st,'event.airport',{fid:pick});
  } else if (type==='stars'){
    gainSupport(st,st.factions[pick],3);
    entry=feed(st,'event.stars',{fid:pick});
  } else if (type==='tea'){
    st.factions[pick].lockUntil = st.t + 30;
    entry=feed(st,'event.tea',{fid:pick});
  } else if (type==='vuln'){
    const f=st.factions[pick];
    if (f.funds>=50 && rand()<0.6){ f.funds-=50;
      entry=feed(st,'event.vulnPaid',{fid:pick}); }
    else { f.burdenAdj+=10;
      entry=feed(st,'event.vulnPile',{fid:pick}); }
  }
  pushFeed(st,[entry],'event');
  return {type,entry};
}

function checkGift(st, events, id){
  const f=st.factions[id]; if (f.out) return;
  const B=CFG.giftBand, rand=st.rand;
  const band = f.support>CFG.share.hotShare ? 'hot' : f.support<CFG.share.lowShare ? 'low' : 'mid';
  let best=null;
  for (const seg of CFG.segments){
    const sh=segShare(st,seg,id);
    if (!best || sh>best.sh) best={seg:seg.id,sh};
  }
  const fire = best && best.sh>(band==='low'?CFG.share.rescueSegMin:CFG.giftShareMin);
  if (fire && band==='low'){

    const shareGain = gainSupport(st,f,CFG.share.rescueShare*giftDecay(st.t));
    f.lowGifts++;
    events.push({kind:'gift',fid:id,seg:best.seg,rescue:true,shareGain});
    pushFeed(st,[feed(st,'gift.rescue',{fid:id})],'gift');
  } else if (fire){
    const shareGain = gainSupport(st,f,CFG.share.giftShare*giftDecay(st.t));
    const ev = {kind:'gift',fid:id,seg:best.seg,rescue:false,shareGain};
    if (best.seg==='boss'){
      const cashMul = band==='hot' ? B.hotCash : 1;
      const amt=Math.round((CFG.gift.bossCash[0]+rand()*(CFG.gift.bossCash[1]-CFG.gift.bossCash[0]))*cashMul);
      if (id===st.player){ f.packet={amt,until:st.t+10}; }
      else f.funds+=amt;
      ev.amt=amt;
      pushFeed(st,[feed(st,'gift.bossCash',{fid:id,amt})],'gift');
    } else if (best.seg==='geek'){
      if (rand()<0.5){ const cut=Math.round(CFG.gift.geekCut); f.burdenAdj-=cut;
        ev.cut=cut;
        pushFeed(st,[feed(st,'gift.geekCut',{fid:id})],'gift');
      } else { f.freeNext=true;
        ev.free=true;
        pushFeed(st,[feed(st,'gift.geekFree',{fid:id})],'gift');
      }
    } else {
      f.driftUntil=st.t+CFG.gift.userDriftSec;
      f.driftRate=CFG.gift.userDrift;
      pushFeed(st,[feed(st,'gift.userDrift',{fid:id})],'gift');
    }
    events.push(ev);
  }
  let interval = CFG.giftEvery;
  if (band==='hot') interval = CFG.giftEvery*B.hotIntervalMul;
  if (band==='low'){

    interval = CFG.giftEvery/B.lowIntervalDiv;
    if (fire) interval *= B.lowCooldownMul[Math.min(f.lowGifts-1, B.lowCooldownMul.length-1)];
  }
  f.giftAt = st.t + interval;
}
function collectPacket(st){
  const f=st.factions[st.player];
  if (f.packet && st.t<=f.packet.until){ const amt=f.packet.amt; f.funds+=amt; f.packet=null; return amt; }
  f.packet=null; return 0;
}

function monthTick(st, events){
  const rand=st.rand;
  for (const id of FIDS){ const f=st.factions[id]; f.hitCats={}; if (f.out) continue;
    const b=burden(st,f);
    if (b>CFG.bugThreshold){
      const loss=CFG.bugLoss[0]+rand()*(CFG.bugLoss[1]-CFG.bugLoss[0]);
      loseSupport(st,id,loss);
      events.push({kind:'bug',fid:id,loss});
      pushFeed(st,[feed(st,'event.bug',{fid:id})],'event');
    }
    for (const it of f.items){ it.age++;
      if (it.type==='protocol' && it.age>CFG.protocolDebutMonths && !it.identified)
        loseSupport(st,id,CFG.protocolDecay);
    }
  }
}

function step(st, dt){
  dt = dt===undefined?CFG.tick:dt;
  const events=[];
  if (st.over) return events;
  st.t += dt;

  /* 跳档情报: 60风紧难上来/120最后一档, 江湖封查措辞收紧, 不露机制数字 */
  const PRESSURE_AT=[60,120];
  while (st.pressurePhase<PRESSURE_AT.length && st.t>=PRESSURE_AT[st.pressurePhase]){
    st.pressurePhase++;
    events.push({kind:'stage',stage:st.pressurePhase+1});
    pushFeed(st,[feed(st,'pressure.'+st.pressurePhase,{})],'event'); }
  updateCold(st, events, dt);

  for (const id of FIDS){ const f=st.factions[id]; if (f.out) continue;
    let regen = CFG.apRegen(burden(st,f));
    if (st.t < f.slowUntil) regen/=2;

    if (f.ap < CFG.apCap){
      f.apProg += regen*dt;
      while (f.apProg >= 1 && f.ap < CFG.apCap){
        f.ap++; f.apProg -= 1;
        events.push({kind:'ap',fid:id,gain:1,ap:f.ap});
      }
    }
    f.funds += CFG.drip(f.support)*dt;
    if (st.t < f.driftUntil) transfer(st,'undecided',id,(f.driftRate||CFG.gift.userDrift)*dt);
    if (f.packet && st.t>f.packet.until) f.packet=null;

    const _b=burden(st,f);
    const leakRate = CFG.share.leak + CFG.share.accel*st.t
      + CFG.share.accelQuad*Math.pow(Math.max(0,st.t-CFG.share.accelQuadAt),2)
      + _b*CFG.share.burdenK
      + Math.pow(Math.max(0,_b-CFG.share.burdenQuadAt),2)*CFG.share.burdenQuad
      + coldCount(f)*CFG.share.coldK;

    if (id===st.player) loseSupport(st,id,CFG.share.leakScale*leakRate
      *(CFG.share.leakBase+CFG.share.leakSlope*f.support/CFG.share.leakRef)*dt);
    f.peak = Math.max(f.peak, f.support);
  }
  marketFlow(st, dt);
  directorSupply(st, dt);
  directorBite(st, events);

  for (const id of FIDS){ if (id===st.player) continue; const f=st.factions[id];
    if (!f.out && st.t>=f.aiAt){
      const pick=aiAct(st,id);
      if (pick) events.push({kind:'ai',fid:id,act:pick});
      f.aiAt = st.t + CFG.aiEvery[0] + st.rand()*(CFG.aiEvery[1]-CFG.aiEvery[0]);
    }
  }

  for (const id of FIDS){ const f=st.factions[id];
    if (!f.out && st.t>=f.giftAt) checkGift(st,events,id); }

  if (st.t>=st.monthAt){ monthTick(st,events); st.monthAt += CFG.monthSec; }

  if (!st.warn && st.t>=st.nextEvent){
    const type = EVENTS[Math.floor(st.rand()*EVENTS.length)];
    if (type==='firewall'){
      st.warn={until:st.t+CFG.firewallWarn,immune:{}};
      events.push({kind:'warn',type});
      pushFeed(st,[feed(st,'warn',{})],'warn');
    } else {
      const ev=runEvent(st,type); events.push({kind:'event',type:ev.type});
    }
    st.nextEvent = st.t + CFG.eventEvery[0] + st.rand()*(CFG.eventEvery[1]-CFG.eventEvery[0]);
  }
  if (st.warn && st.t>=st.warn.until){
    const ev=runEvent(st,'firewall'); events.push({kind:'event',type:ev.type});
  }

  for (const id of [st.player]){ const f=st.factions[id];
    if (!f.out && f.support<CFG.outSupport){ f.out=true; f.diedAt=st.t;
      events.push({kind:'out',fid:id});
      pushFeed(st,[{key:'out',seq:null,params:{fid:id}}],'event'); }
  }
  if (!st.over && st.factions[st.player].out){
    st.over=true; st.winReason = 'out';
    st.winner=FIDS.filter(i=>!st.factions[i].out)
      .sort((a,b)=>st.factions[b].support-st.factions[a].support)[0]||null;
    st.survived=st.t; st.peak=st.factions[st.player].peak;
  }
  /* 通关: 顶满180秒未跌破红线即胜利(死判定在前, 同tick红死不算通) */
  if (!st.over && st.t>=CFG.director.clearAt){
    st.over=true; st.winReason='clear'; st.winner=st.player;
    st.survived=st.t; st.peak=st.factions[st.player].peak;
    events.push({kind:'clear',fid:st.player});
    pushFeed(st,[feed(st,'clear',{fid:st.player})],'event');
  }
  return events;
}

function apRegenRate(st,f){
  let r = CFG.apRegen(burden(st,f));
  if (st.t < f.slowUntil) r/=2;
  return r;
}
const api={CFG,FIDS,newGame,burden,rawBurden,segShare,act,canAct,actionCost,burstGainFor,step,collectPacket,runEvent,coldCount,apRegenRate,crowdStrength,rivalShareAt,loseSupport,giftDecay,directorIntensity,directorInterval,stageAt,pressureShareFactor,directorSupply,directorBite,overloaded,sweepCost};
if (typeof module!=='undefined') module.exports=api;
global.SancoreEngine=api;
})(typeof window!=='undefined'?window:globalThis);
