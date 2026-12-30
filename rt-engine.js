// 《三核演义》实时版引擎 — V5 份额即命 (2026-12-30, Takuma结构改版/Hana确认锚)
// 取消热度: 总支持份额就是命, 持续蚕食流失改道被对手吃(观望只吃小头), 跌破死线5%凉.
// tick0.25, 暂停冻结(页面层).
// 节奏: 挂机约30秒死, 均衡2.5-4.5分钟. 无独立精力系统.
(function (global) {
'use strict';
const CFG = {
  gameSec: 480, tick: 0.25, monthSec: 20, // 月结20秒(bug/协议衰减/对手窗口)
  apCap: 10, apStart: 7,
  // AP离散(Takuma: 获得行动力⚡️+1动画离散加): AP恒整数, 取消连续小数回复.
  // V5速率x2.5=(10-负担/5)/40*2.5 每秒(下限2/40*2.5, 负担税照旧), 间隔开局约2.2-2.4秒;
  // 计时进度apProg攒满1才落点+1(事件kind:'ap'), 满格计时暂停不浪费已攒进度.
  apMul: 2.5, apRegen: b => Math.max(2, 9.5 - b / 7) / 40 * CFG.apMul,
  fundsStart: 120, drip: sup => sup * 0.8 / 40, // 每秒
  supportStart: 25, undecidedStart: 25,
  burden: { protocol: 6, feature: 4, platform: 3, compat: 3 },
  identifiedExtra: 6,
  actions: {
    selfdev:  { ap: 6, gain: 4 },
    compat:   { ap: 4, gain: 2 },
    feature:  { ap: 5, gain: 3 },
    platform: { ap: 3, gain: 1.5 },
    refactor: { ap: 4, burdenCut: 10 },
    cut:      { ap: 2, supportLoss: 2 },
    ads:      { ap: 0, funds: 30, gain: 2, diminish: 0.35 },
    sleep:    { apGain: 3, slowSec: 10, cooldown: 45 },
  },
  rivalLoss: 1,               // 每月结窗口内每类一次: 对手 -1, 按流失去向改道
  protocolDebutMonths: 6, protocolDecay: 0.5, // 每月结
  bugThreshold: 30, bugLoss: [1, 3],          // 每月结
  aiEvery: [14, 22],          // 秒, 对手表现行动间隔(收拾仓库/发版气泡; 压力节奏归导演啃食)
  // 压力不饱和分段加速(Takuma: 玩长了对手太弱/什么不做都可, 病根压力恒定+强势收入
  // +赠礼无限对冲出稳态, 违生存): 玩家收入标尺固定(AP/收益/赠礼不涨, 赠礼份额还衰减),
  // 对手进攻无上限爬且越晚越陡——数学上不存在稳态, 最终必被超. 播报只说圈内行情
  // (查严/省墙升级/环境收紧/同行围剿), 不露机制. aiGainMul分段见函数.
  aiPressure: { cadenceSec: 300, cadenceFloor: 0.22 },
  // 导演供给(Hana推翻枪打出头/互啃): 对手之间不竞争、不互啃、永不出局——两家是
  // 压力前线的表现层, 导演供份额保地板+匀势; 对手收益只针对玩家(+观望), 强度
  // f(玩家份额,时长): 玩家越强围剿越狠, 垫底也照样针对只是强度低. 数值不进UI.
  overloadAt: 44, // 过载阈值(不进UI)
  director: { aiFloor: 8, rebalanceRate: 0.02, biteScale: 2.6, aiGainScale: 0.21 },
  giftEvery: 22, giftShareMin: 35,
  gift: { bossCash: [20, 40], geekCut: 6, userDrift: 0.15, userDriftSec: 20 },
  // 赠礼橡皮筋B平移到份额(UI零解释): 倍率挂节奏不挂概率——
  // 份额>33检查间隔x2(44秒)少发+机场现金x0.7; 基准22秒; 份额<12检查间隔/1.6(13.8秒)脉冲,
  // 低份额停基线经济赠礼, 救命替代不叠加(只救份额+2.7, 防死亡线叠赚钱), 连发冷却递减.
  giftBand: { hotIntervalMul: 2, hotCash: 0.7,
              lowIntervalDiv: 1.6, lowCooldownMul: [1, 1.5, 2] },
  eventEvery: [30, 45], firewallWarn: 5, firewallLoss: 6,
  outSupport: 5, // 死线: 份额跌破5%凉(饼底红弧=此线, UI不露数字只露份额%)
  // 份额即命锚(V5, 反证三件套缺一不达标: 爆发/负担二次流失/零和抢份额):
  // 蚕食leak(%/秒)=0.25+0.001*t+0.004*负担+0.0008*max(0,负担-30)^2+0.55*冷脸人群数
  // 开局约0.30-0.32/秒, 均衡中局约0.49, 堆功能(负担60)约1.21——仓库箱堆过30流失陡增.
  // 爆发=原回热/3叠在原支持收益上(定向落主条规则不变, 表现层); 大扫除不直接涨份额,
  // 只清实际箱子止漏(清0按钮灰「没啥可扫」, 不留负负担信用). 收益零和按比例抢观望+对手.
  // 流失去向模型修正(Takuma: 玩到最后观望越来越多不对, 份额应被别人吃):
  // 观望=没选, 不是退选——流失开局68%直接被对手吃/32%回观望, 去向权重随局倾斜,
  // 90秒后92%归对手(后期>=85); 对手间按三人群平均份额加权, 强者吃多.
  // 大事件(防火墙/机场跑路)去向权重临时下调, 观望可短暂回升, 长期仍单调被瓜分:
  // 市场成熟流把观望持续分给三家(同样按人群份额加权), 终局残量压到个位数.
  share: { leak: 0.25, accel: 0.001, accelQuad: 0.00001, accelQuadAt: 240, // 蚕食200秒后二次加速, 与对手爬坡一起终结长尾
           burdenK: 0.003, burdenQuad: 0.0009, burdenQuadAt: 30,
           coldK: 0.68, burst: { compat: 2, feature: 2.7, selfdev: 2.7, platform: 2, ads: 1.3 },
           giftShare: 1.7, rescueShare: 2.7, lowShare: 12, hotShare: 33, rescueSegMin: 35,
           flow: { rivalStart: 0.68, rivalLate: 0.92, rampSec: 90, lateAt: 90,
                   eventRivalCut: 0.35, eventRivalMin: 0.33 },
           leakRef: 25, leakBase: 0.75, leakSlope: 0.25, // 蚕食部分按自身份额: 25%时x1, 强者漏得多防垄断
           market: { base: 0.045, perUndecided: 0.00225, accel: 0.00045 },
           leakScale: 0.52, gainScale: 1.18 }, // 导演模型重标: 收益x1.18再强者递减; 蚕食x0.48(对手无流失回喂玩家)
  // 人群冷脸线(Takuma: 各家态度影响太低, 界限以下严重影响; UI零解释):
  // 任一人群份额破进线 -> 宽限4秒(脸冷饼闪) -> 第5秒生效, 份额流失每冷脸人群+0.55%/秒叠加(流失改道后冷脸是态度悬崖主罚);
  // 滞回出线=进线+2, 份额>=出线保持2秒才停罚. 进线=min(18, 开局份额-2.5), 线备案:
  // 开局表核过——KT极客开局仅8%低于建议10, RPRX用户12.35, 猫最低22.22;
  // 纯10线模拟均衡/堆零触发、猫/KT不顾人群不罚(态度仍不管用), 故进线按开局下修且上限18
  // (与骂骂咧咧脸阈值18对齐, 冷脸不违和), 无人开局线下:
  // RPRX用户9.85/11.85 极客18/20 老板17.5/19.5; 猫三人群18/20; KT用户18/20 极客5.5/7.5 老板11.5/13.5.
  cold: { enterCap: 18, openingDrop: 2.5, exitGap: 2, grace: 4, exitHold: 2 },
  factions: {
    rprx: { name: 'RPRX', core: 'Xray', color: '#e5484d', emoji: '🕶️', tag: '发明家',
      desc: '自研协议又快又便宜，仓库维护最重。',
      mods: { selfdevAp: -2, selfdevGain: 2.5, burdenMul: 1.3 } },
    cat:  { name: '猫は世界', core: 'sing-box', color: '#f5a524', emoji: '🐱', tag: '全能整合',
      desc: '兼容与平台都便宜，膨胀也最快。',
      mods: { compatAp: -1, platformAp: -1, platformGain: 0.75, burdenMul: 1.2 } },
    kt:   { name: 'KT', core: 'mihomo', color: '#3e9b4f', emoji: '👑', tag: '客户端王',
      desc: '广告转化高，功能落地强，自研偏弱。',
      mods: { adsMul: 1.5, featureGain: 1, burdenMul: 1.0 } },
  },
  // 段内份额表现派生(与回合版一致), 赠礼判定用
  segments: [
    { id: 'user', aff: { rprx: .5,  cat: .9,  kt: 1.85, undecided: .8 } },
    { id: 'geek', aff: { rprx: 2.08, cat: .96, kt: .32,  undecided: .64 } },
    { id: 'boss', aff: { rprx: .8,  cat: 1.92, kt: .56,  undecided: .72 } },
  ],
};
const FIDS = Object.keys(CFG.factions);
const PROTOCOL_NAMES = ['VLESS-X','Reality-2','Hysteria-3','TUIC-9','AnyTLS+','Nowhere','ShadowTLS-4','WireGuard-X','QUIC-Tunnel','Morph-2'];
const FEATURE_NAMES = ['Reality','finalmask','uTLS 指纹','ECH','分片混淆','多路复用','抗探测握手'];
const PLATFORM_NAMES = ['iOS','Android','Windows','macOS','Linux','路由器','TV'];
const EVENTS = ['firewall','identified','airport','stars','tea','vuln'];

function rng(seed){ let s = seed>>>0 || 1; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function newGame(playerId, seed){
  const st = { t:0, player:playerId, undecided:CFG.undecidedStart, over:false, winner:null,
    winReason:null, feed:[], rand:rng(seed||Date.now()%2147483647), nameIdx:0, factions:{},
    nextEvent:0, warn:null, monthAt:CFG.monthSec, hold:{}, log:[], pressurePhase:0, copyIdx:0, directorAt:0, directorActor:0,
    // 流向账本(验收+结算「被谁吃掉」): 每家流出总量/归对手/归观望, 后期(lateAt后)同记一份
    flow:Object.fromEntries(FIDS.map(id=>[id,{out:0,toRivals:0,toUndecided:0,
      lateOut:0,lateToRivals:0,byRival:{}}])) };
  st.nextEvent = CFG.eventEvery[0] + st.rand()*(CFG.eventEvery[1]-CFG.eventEvery[0]);
  st.directorAt = 11 + st.rand()*8; // 导演首啃 11-19 秒(收紧: 挂机锚30秒, 原25-40致挂机40-46)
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
  // 冷脸线按开局份额备案: 进线=min(18, 开局-2.5), 出线=进线+2, 开局无人在线下
  for (const id of FIDS) for (const seg of CFG.segments){
    const opening = segShare(st, seg, id);
    const enter = Math.min(CFG.cold.enterCap, opening - CFG.cold.openingDrop);
    st.factions[id].cold[seg.id] = { opening, enter, exit: enter + CFG.cold.exitGap,
      phase:'ok', graceUntil:0, exitSince:null, entries:0, activeSec:0 };
  }
  return st;
}
// 冷脸状态机: ok --份额<进线--> grace(宽限4秒, 脸冷热闪, 不罚)
 // grace --份额>=出线 或 宽限末份额>=进线--> ok(拉回); grace --宽限末仍<进线--> cold(生效)
 // cold --份额>=出线保持2秒--> ok(停罚); 保持中跌破出线则计时清零, 罚照扣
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
      } else { // cold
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
  const pool = type==='protocol'?PROTOCOL_NAMES:type==='feature'?FEATURE_NAMES:PLATFORM_NAMES;
  const name = pool[(st.nameIdx++)%pool.length];
  f.items.push({type,name,age:0,identified:false});
  return name;
}
function rawBurden(st,f){ // 未乘维护系数的实际箱子数(可为负=信用, 大扫除不再产生)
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
  // 流向账本: 只有阵营流出记账(归对手/归观望, 后期单独一份)
  if (from!=='undecided' && amt>0 && st.flow && st.flow[from]){
    const fl=st.flow[from]; fl.out+=amt;
    if (to==='undecided') fl.toUndecided+=amt;
    else { fl.toRivals+=amt; fl.byRival[to]=(fl.byRival[to]||0)+amt; }
    if (st.t>=CFG.share.flow.lateAt){ fl.lateOut+=amt;
      if (to!=='undecided') fl.lateToRivals+=amt; }
  }
  return amt;
}
// 人群强度: 三人群平均份额(强者在人群里占得多, 吃流失也吃得多)
function crowdStrength(st, fid){
  return CFG.segments.reduce((s,seg)=>s+segShare(st,seg,fid),0)/CFG.segments.length;
}
// 流失去向权重: 开局rivalStart归对手, 随局线性倾到rivalLate; 大事件临时下调(观望短回)
function rivalShareAt(st, event){
  const F=CFG.share.flow;
  let r = F.rivalStart + (F.rivalLate-F.rivalStart)*clamp(st.t/F.rampSec,0,1);
  if (event) r = Math.max(F.eventRivalMin, r-F.eventRivalCut);
  return r;
}
// 流失改道: amt从fid流出, rivalShareAt比例按人群份额加权分给存活对手, 其余回观望.
// 无存活对手时全回观望. 返回实际流出量.
function loseSupport(st, fid, amt, opts){
  const f=st.factions[fid];
  amt = Math.max(0, Math.min(amt, f.support));
  if (amt<=0) return 0;
  // 对手流失全回观望(导演前线不喂玩家/不互啃); 玩家流失按流向模型被对手吃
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
// 市场成熟流: 观望持续被三家瓜分(按人群份额加权), 观望长期只减不增、终残个位数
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
// 导演围剿(Hana规格, 首段收紧): 间隔分段 0-45取15-23 / 45-120取18-28 / 120-210取12-20 /
// 210后8-14且随时间下探地板6; 单啃0.6-1份额×强度×玩家份额档.
// 强度: 45秒x1.3 / 120秒x1.6 / 210秒x2 / 其后每30秒+0.1无上限(段间线性).
// 玩家份额档: >45 x1.5 / >35 x1.25 / 低 x1(垫底也针对只是强度低).
// 玩家收入标尺固定 < 压力增速, 数学无稳态. biteScale为验收校准系数(单啃基数照规格).
function directorIntensity(t){
  if (t<=45) return 1+0.3*t/45;
  if (t<=120) return 1.3+0.3*(t-45)/75;
  if (t<=210) return 1.6+0.4*(t-120)/90;
  return 2+0.1*(t-210)/30;
}
function pressureShareFactor(st){
  const sup=st.factions[st.player].support;
  return sup>45?1.5:sup>35?1.25:1;
}
function directorInterval(st){
  const t=st.t; let lo,hi;
  if (t<45){ lo=15; hi=23; }
  else if (t<120){ lo=18; hi=28; }
  else if (t<210){ lo=12; hi=20; }
  else { lo=Math.max(6,8-(t-210)/90); hi=Math.max(lo+2,14-(t-210)/60); }
  return lo+st.rand()*(hi-lo);
}
function directorBite(st,events){
  if (st.t<st.directorAt || st.factions[st.player].out) return;
  const ais=FIDS.filter(id=>id!==st.player);
  const actor=ais[st.directorActor++%ais.length];
  // 首段弱势加力(仅<45秒): 开局不操作份额滑到22以下被围剿吃满, 认真打涨过26不受此罚;
  // 45秒后回原规格(强者>35/>45加力, 低x1). 纯提前/全员加力会经冷脸级联挤压均衡, 故按弱势分档.
  const supNow=st.factions[st.player].support;
  const weakMul = st.t<45 ? (supNow<22?3.2:supNow<26?1.9:1) : 1;
  const bite=(0.6+0.4*st.rand())*CFG.director.biteScale
    *directorIntensity(st.t)*pressureShareFactor(st)*weakMul;
  // 从玩家+观望按比例啃, 分给两家前线(导演供给, 非互啃)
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
// 赠礼份额衰减: 180秒后按180/t缩(360秒减半), 赠礼不再无限对冲压力爬坡;
// 经济赠礼(红包/清箱/免费/漂移)不变, 只缩直接份额.
function giftDecay(t){ return t<=180?1:180/t; }
// 导演供给: 对手永不出局(地板8, 先观望补/再两家匀), 两家份额向均分靠拢(前线匀势, 非互啃竞争).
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
  // 强者收益递减(份额越高越难再抢, 防一家垄断对手全凉): 25%时x0.9, 50%时x0.65, 下限x0.35
  amt *= CFG.share.gainScale * clamp(1.15 - f.support/100, 0.35, 1);
  if (f.id!==st.player) amt *= CFG.director.aiGainScale*directorIntensity(st.t)*pressureShareFactor(st);
  // 零和抢份额: 玩家从观望+两家对手按比例抢; 对手只针对玩家+观望(不互啃)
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
// 仓库过载(Takuma): 负担达阈值除大扫除外所有AP翻倍, 阈值不进UI(靠红档/抖/价格读);
// 大扫除豁免是出口(睡收益不翻/不花AP), 翻倍不软锁. 红档30先预警, 36才翻倍给反应窗.
function overloaded(st,f){ return burden(st,f) >= CFG.overloadAt; }
// 大扫除花钱随负担凸增(逼早勤扫): b17约3/b26约5/b35约8/b45约13, 封顶20防没钱软锁
// (资金滴流+红包总能攒回扫的钱). AP4保留.
function sweepCost(st,f){
  const b = burden(st,f);
  return Math.min(20, Math.ceil(1 + b*b/180));
}
function actionCost(st,f,key){
  if (key==='sleep') return { ap:0, funds:0 };
  const m = CFG.factions[f.id].mods; let ap = CFG.actions[key].ap;
  if (key==='selfdev') ap += m.selfdevAp||0;
  if (key==='compat') ap += m.compatAp||0;
  if (key==='platform') ap += m.platformAp||0;
  if (key!=='refactor' && overloaded(st,f)) ap *= 2; // 过载翻倍, 大扫除豁免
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
  if (key==='refactor' && rawBurden(st,f) <= 0) return false; // 扫空无成就: 没啥可扫
  return true;
}
// 本次动作份额爆发(原回热/3): 大扫除/砍/睡无爆发; 大扫除只报实际清箱量(止漏不涨份额)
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
    // 离散授予: 实际到账逐个+1(UI连弹, 间隔120ms), 满格截断不超发
    const gain = Math.min(CFG.actions.sleep.apGain, CFG.apCap - f.ap);
    f.ap += gain;
    f.slowUntil = st.t + CFG.actions.sleep.slowSec;
    f.sleepCdUntil = st.t + CFG.actions.sleep.cooldown;
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 睡了一觉。`,`${CFG.factions[fid].name} 作者补了觉。`]));
    pushFeed(st,log,'action'); return {ok:true,log,apGain:gain};
  }
  const c = actionCost(st,f,key);
  const hg = burstGainFor(st,f,key); // 大扫除须在清箱前按实际存量算
  if (f.freeNext && CFG.actions[key].ap>0) f.freeNext=false;
  f.ap -= c.ap; f.funds -= c.funds;
  const rivalHit = ()=>{ if (f.hitCats[key]) return; f.hitCats[key]=1;
    const targets = fid===st.player ? FIDS.filter(id=>id!==fid) : [st.player];
    for (const id of targets) if (!st.factions[id].out) loseSupport(st,id,CFG.rivalLoss,{exclude:[fid]}); };
  if (key==='selfdev'){ const n=addItem(st,f,'protocol');
    gainSupport(st,f,CFG.actions.selfdev.gain+(m.selfdevGain||0)); rivalHit();
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 发布新协议 ${n}，首发声量大涨。`,`${CFG.factions[fid].name} 新招 ${n} 上线，群里炸了。`])); }
  else if (key==='compat'){ f.items.push({type:'compat',name:'兼容层',age:0,identified:false});
    gainSupport(st,f,CFG.actions.compat.gain); rivalHit();
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 补齐兼容层，用户迁移更顺了。`,`${CFG.factions[fid].name} 把老配置都兼容了，迁移不骂了。`])); }
  else if (key==='feature'){ const n=addItem(st,f,'feature');
    gainSupport(st,f,CFG.actions.feature.gain+(m.featureGain||0)); rivalHit();
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 上线 ${n}。`,`${CFG.factions[fid].name} 的 ${n} 悄悄上线了。`])); }
  else if (key==='platform'){ const n=addItem(st,f,'platform');
    gainSupport(st,f,CFG.actions.platform.gain+(m.platformGain||0)); rivalHit();
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 登陆 ${n} 平台。`,`${CFG.factions[fid].name} 终于有 ${n} 版了。`])); }
  else if (key==='refactor'){ f.burdenAdj -= hg.cleared; // 只清实际存量, 不留负负担信用
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 埋头重构，仓库清爽了一截。`,`${CFG.factions[fid].name} 大扫除，箱子少了一截。`])); }
  else if (key==='cut'){ const i=f.items.findIndex(x=>x.type==='protocol');
    const [gone]=f.items.splice(i,1);
    loseSupport(st,fid,CFG.actions.cut.supportLoss);
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 砍掉老协议 ${gone.name}，老用户骂声一片。`,`${CFG.factions[fid].name} 断舍离 ${gone.name}，老用户不干了。`])); }
  else if (key==='ads'){ const g=CFG.actions.ads.gain*(m.adsMul||1)/(1+f.adsUsed*CFG.actions.ads.diminish);
    f.adsUsed++; gainSupport(st,f,g);
    log.push(pickCopy(st,[`${CFG.factions[fid].name} 投放广告。`,`${CFG.factions[fid].name} 买了推广。`])); }
  if (hg.burst) gainSupport(st,f,hg.burst); // 爆发份额(定向落主条为表现层分配)
  if (st.warn && (key==='feature'||key==='selfdev')) st.warn.immune[fid]=true; // 预警期上伪装/换协议免疫
  pushFeed(st,log,'action');
  return {ok:true,log,burst:hg.burst,cleared:hg.cleared};
}
function pushFeed(st,lines,kind){ for(const l of lines) st.feed.unshift({t:Math.round(st.t),text:l,kind}); }
// 文案轮换(只文案池, 不动机制数值): 同事件多说法轮着来, 不耗随机数不扰数值序列.
// 「省墙」降为同族之一: 人大/APAC敏感/查严/会议/先风后墙/特征库轮换, 不万能复读.
function pickCopy(st,pool){ return pool[(st.copyIdx++)%pool.length]; }
const COPY = {
  warn: ['听说大会要开了，低调点……','下月有大活动，风紧……','群里传严查，敏感时期先准备……',
         '听说省墙要发力了……','APAC 这阵子敏感得很，小心……','先风后墙，风已经到了……'],
  wallHit: ['省墙发力','人大期间查得严','APAC 敏感期扫了一轮','先风后墙，墙到了','特征库更新了'],
  wallSafe: ['省墙发力，三家都藏好了，平稳过关。','人大期间风声紧，三家都藏好了。',
             'APAC 敏感期，三家都低调过关。','先风后墙，墙到时三家都藏好了。'],
  pressure1: ['听说最近查得严，小心。','大会快开了，风声一天比一天紧。',
              'APAC 这阵子敏感，特征库更新勤。','先风后墙，听说墙在路上了。',
              '同行开始免费了，圈子不好混了。'],
  pressure2: ['环境收紧，同行围剿，上游还涨价，老协议裸奔的先凉。',
              '大会还没开完，查得更严了，同行还免费卷时长。',
              '敏感时期没完没了，机场跑路的客户都在找下家。',
              '上游涨价，同行挖人，大客户都在比位置。',
              '查严还没收，圈里都说不好混了。'],
};

function aiAct(st,fid){
  const f=st.factions[fid], rand=st.rand;
  if (f.out || st.t < f.lockUntil) return null;
  const b=burden(st,f);
  const lagging = f.support < Math.max(...FIDS.map(i=>st.factions[i].support)) - 4;
  const choices=[]; const add=(k,w)=>{ if(canAct(st,f,k)) choices.push([k,w]); };
  // 对手会收拾仓库(同规同价): 负担高先止漏, 不再爆仓把份额白漏给挂机玩家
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
  let text='';
  if (type==='firewall'){
    const hit=[];
    for (const id of alive){ const f=st.factions[id];
      const immune = f.items.some(i=>i.type==='feature') || (st.warn&&st.warn.immune[id]);
      if (!immune){ loseSupport(st,id,CFG.firewallLoss,{event:true}); hit.push(CFG.factions[id].name); } }
    text = hit.length?`${pickCopy(st,COPY.wallHit)}：${hit.join('、')} 没藏好。`
                     :pickCopy(st,COPY.wallSafe);
    st.warn=null;
  } else if (type==='identified'){
    const f=st.factions[pick];
    const p=f.items.find(i=>i.type==='protocol'&&!i.identified);
    if (p){ p.identified=true; text=pickCopy(st,[
      `${CFG.factions[pick].name} 的 ${p.name} 被认出来了。`,
      `${CFG.factions[pick].name} 的 ${p.name} 指纹进了特征库。`,
      `${CFG.factions[pick].name} 的 ${p.name} 被盯上了，藏不住了。`]); }
    else text=pickCopy(st,[`${CFG.factions[pick].name} 被盯上，但暂无实锤。`,
      `${CFG.factions[pick].name} 风声紧，但暂无实锤。`]);
  } else if (type==='airport'){
    const f=st.factions[pick]; const amt=Math.min(4,f.support*0.15);
    loseSupport(st,pick,amt,{event:true});
    text=pickCopy(st,[`一家大机场跑路，${CFG.factions[pick].name} 的用户四散求收留。`,
      `一家机场连夜跑路，客户找下家，${CFG.factions[pick].name} 门口排队。`,
      `大机场没了，${CFG.factions[pick].name} 的用户到处求收留。`]);
  } else if (type==='stars'){
    gainSupport(st,st.factions[pick],3);
    text=pickCopy(st,[`${CFG.factions[pick].name} 爆火。`,
      `${CFG.factions[pick].name} 被大 V 安利了。`,
      `${CFG.factions[pick].name} 上热搜了。`]);
  } else if (type==='tea'){
    st.factions[pick].lockUntil = st.t + 30;
    text=pickCopy(st,[`${CFG.factions[pick].name} 被请喝茶，没动静。`,
      `${CFG.factions[pick].name} 作者失联，群里都在问。`,
      `${CFG.factions[pick].name} 仓库没动静，懂的都懂。`]);
  } else if (type==='vuln'){
    const f=st.factions[pick];
    if (f.funds>=50 && rand()<0.6){ f.funds-=50;
      text=pickCopy(st,[`${CFG.factions[pick].name} 祖传代码出事，花 50 紧急收拾。`,
        `${CFG.factions[pick].name} 老毛病犯了，花 50 紧急收拾。`]); }
    else { f.burdenAdj+=10;
      text=pickCopy(st,[`${CFG.factions[pick].name} 祖传代码出事，仓库又堆了箱子。`,
        `${CFG.factions[pick].name} 历史包袱爆了，仓库又堆了箱子。`]); }
  }
  pushFeed(st,[text],'event');
  return {type,text};
}

// 赠礼橡皮筋B平移份额: 倍率挂节奏不挂概率, 人群份额>35不掷骰(救命门槛>20).
// 份额>33检查间隔x2(44秒)+机场现金x0.7; 基准22秒; 份额<12检查间隔/1.6(13.8秒)脉冲,
// 低份额停基线经济赠礼, 救命替代不叠加——只救份额+2.7, 不发钱/不清箱/不漂移,
// 同局低份额连发冷却递减 x1/x1.5/x2 防贴线刷. UI零解释.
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
    // 救命替代基线: 只救份额, 经济赠礼停发
    const shareGain = gainSupport(st,f,CFG.share.rescueShare*giftDecay(st.t));
    f.lowGifts++;
    events.push({kind:'gift',fid:id,seg:best.seg,rescue:true,shareGain});
    pushFeed(st,[pickCopy(st,[`有人给 ${CFG.factions[id].name} 续了一口气。`,
        `老用户给 ${CFG.factions[id].name} 续了命。`])],'gift');
  } else if (fire){
    const shareGain = gainSupport(st,f,CFG.share.giftShare*giftDecay(st.t));
    const ev = {kind:'gift',fid:id,seg:best.seg,rescue:false,shareGain};
    if (best.seg==='boss'){
      const cashMul = band==='hot' ? B.hotCash : 1;
      const amt=Math.round((CFG.gift.bossCash[0]+rand()*(CFG.gift.bossCash[1]-CFG.gift.bossCash[0]))*cashMul);
      if (id===st.player){ f.packet={amt,until:st.t+10}; }
      else f.funds+=amt;
      ev.amt=amt;
      pushFeed(st,[pickCopy(st,[`机场主老板给 ${CFG.factions[id].name} 塞了红包 ${amt}。`,
        `老板私下给 ${CFG.factions[id].name} 转了 ${amt}，说别声张。`])],'gift');
    } else if (best.seg==='geek'){
      if (rand()<0.5){ const cut=Math.round(CFG.gift.geekCut); f.burdenAdj-=cut;
        ev.cut=cut;
        pushFeed(st,[pickCopy(st,[`极客顺手帮 ${CFG.factions[id].name} 清了箱子。`,
        `极客连夜提了 PR，${CFG.factions[id].name}。`])],'gift');
      } else { f.freeNext=true;
        ev.free=true;
        pushFeed(st,[pickCopy(st,[`极客说 ${CFG.factions[id].name} 下次更新他包了，不花行动力。`,
        `极客请客，${CFG.factions[id].name} 下次更新免单。`])],'gift');
      }
    } else {
      f.driftUntil=st.t+CFG.gift.userDriftSec;
      f.driftRate=CFG.gift.userDrift;
      pushFeed(st,[pickCopy(st,[`普通用户到处安利 ${CFG.factions[id].name}，观望的人在漂移。`,
        `宿舍里都在传 ${CFG.factions[id].name}，观望的人在漂移。`])],'gift');
    }
    events.push(ev);
  }
  let interval = CFG.giftEvery;
  if (band==='hot') interval = CFG.giftEvery*B.hotIntervalMul;
  if (band==='low'){
    // 脉冲: 查频x1.6(13.8秒), 救成后连发冷却递减x1.5/x2(13.8/20.6/27.5)防贴线刷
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
      pushFeed(st,[pickCopy(st,[`${CFG.factions[id].name} 仓库爆出连环 bug。`,
        `${CFG.factions[id].name} 箱子堆太高，压出 bug。`])],'event');
    }
    for (const it of f.items){ it.age++;
      if (it.type==='protocol' && it.age>CFG.protocolDebutMonths && !it.identified)
        loseSupport(st,id,CFG.protocolDecay);
    }
  }
}

// advance dt seconds (default tick). Returns events that happened (for UI juice).
function step(st, dt){
  dt = dt===undefined?CFG.tick:dt;
  const events=[];
  if (st.over) return events;
  st.t += dt;
  // 压力爬坡播报(圈内原话, 只说行情不露机制)
  if (st.pressurePhase<1 && st.t>=180){ st.pressurePhase=1;
    events.push({kind:'pressure',phase:1});
    pushFeed(st,[pickCopy(st,COPY.pressure1)],'event'); }
  if (st.pressurePhase<2 && st.t>=300){ st.pressurePhase=2;
    events.push({kind:'pressure',phase:2});
    pushFeed(st,[pickCopy(st,COPY.pressure2)],'event'); }
  updateCold(st, events, dt); // 冷脸线: 宽限/生效/逃生, 生效人群数进份额流失
  // regen + drip + drift
  for (const id of FIDS){ const f=st.factions[id]; if (f.out) continue;
    let regen = CFG.apRegen(burden(st,f));
    if (st.t < f.slowUntil) regen/=2;
    // AP离散落点: 计时攒满1才+1并报事件(UI弹⚡️+1); 满格计时暂停,
    // 已攒进度保留不浪费, 花掉后从暂停处续攒. 速率/负担税与连续版同.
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
    // 份额蚕食: 持续流失改道被对手吃(负担二次项+冷脸叠加, 仓库观察者读得出危险)
    const _b=burden(st,f);
    const leakRate = CFG.share.leak + CFG.share.accel*st.t
      + CFG.share.accelQuad*Math.pow(Math.max(0,st.t-CFG.share.accelQuadAt),2)
      + _b*CFG.share.burdenK
      + Math.pow(Math.max(0,_b-CFG.share.burdenQuadAt),2)*CFG.share.burdenQuad
      + coldCount(f)*CFG.share.coldK;
    // 蚕食只作用玩家(对手是导演前线表现层, 无自身流失; 否则份额全漏回观望冲爆饼)
    if (id===st.player) loseSupport(st,id,CFG.share.leakScale*leakRate
      *(CFG.share.leakBase+CFG.share.leakSlope*f.support/CFG.share.leakRef)*dt);
    f.peak = Math.max(f.peak, f.support);
  }
  marketFlow(st, dt); // 市场成熟: 观望持续被三家瓜分, 长期只减不增
  directorSupply(st, dt); // 对手永不出局+前线匀势(导演供给)
  directorBite(st, events); // 导演围剿啃食(间隔/强度规格见directorIntensity)
  // AI timers
  for (const id of FIDS){ if (id===st.player) continue; const f=st.factions[id];
    if (!f.out && st.t>=f.aiAt){
      const pick=aiAct(st,id);
      if (pick) events.push({kind:'ai',fid:id,act:pick});
      f.aiAt = st.t + CFG.aiEvery[0] + st.rand()*(CFG.aiEvery[1]-CFG.aiEvery[0]);
    }
  }
  // gifts (per-faction timer, rubber-band bands inside checkGift)
  for (const id of FIDS){ const f=st.factions[id];
    if (!f.out && st.t>=f.giftAt) checkGift(st,events,id); }
  // month upkeep
  if (st.t>=st.monthAt){ monthTick(st,events); st.monthAt += CFG.monthSec; }
  // events + firewall warning
  if (!st.warn && st.t>=st.nextEvent){
    const type = EVENTS[Math.floor(st.rand()*EVENTS.length)];
    if (type==='firewall'){
      st.warn={until:st.t+CFG.firewallWarn,immune:{}};
      events.push({kind:'warn',type});
      pushFeed(st,[pickCopy(st,COPY.warn)],'warn');
    } else {
      const ev=runEvent(st,type); events.push({kind:'event',type:ev.type});
    }
    st.nextEvent = st.t + CFG.eventEvery[0] + st.rand()*(CFG.eventEvery[1]-CFG.eventEvery[0]);
  }
  if (st.warn && st.t>=st.warn.until){
    const ev=runEvent(st,'firewall'); events.push({kind:'event',type:ev.type});
  }
  // 份额即命: 跌破死线凉(无固定终点, 成绩=存活秒数+峰值份额)
  for (const id of [st.player]){ const f=st.factions[id]; // 对手永不出局(导演供给)
    if (!f.out && f.support<CFG.outSupport){ f.out=true; f.diedAt=st.t;
      events.push({kind:'out',fid:id});
      pushFeed(st,[`${CFG.factions[id].name} 份额没了，凉了，大家忘了。`],'event'); }
  }
  if (!st.over && st.factions[st.player].out){
    st.over=true; st.winReason = 'out';
    st.winner=FIDS.filter(i=>!st.factions[i].out)
      .sort((a,b)=>st.factions[b].support-st.factions[a].support)[0]||null;
    st.survived=st.t; st.peak=st.factions[st.player].peak;
  }
  return events;
}

// 当前AP计时速率(每秒攒的进度, 倒数=距下一个+1的秒数; 睡后减半照旧)
function apRegenRate(st,f){
  let r = CFG.apRegen(burden(st,f));
  if (st.t < f.slowUntil) r/=2;
  return r;
}
const api={CFG,FIDS,newGame,burden,rawBurden,segShare,act,canAct,actionCost,burstGainFor,step,collectPacket,runEvent,coldCount,apRegenRate,crowdStrength,rivalShareAt,loseSupport,giftDecay,directorIntensity,directorInterval,pressureShareFactor,directorSupply,directorBite,overloaded,sweepCost};
if (typeof module!=='undefined') module.exports=api;
global.SancoreRT=api;
})(typeof window!=='undefined'?window:globalThis);
