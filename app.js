// 《三核演义》app 壳 — 单一时钟 + 输入翻译 + 表现流派生.
// 全站唯一 requestAnimationFrame 在本文件 loop(); timescale 只在一处:
// 菜单 0.25 / 暂停 0 / 正常 1, dtGame=dtReal*timescale 固定步长喂引擎,
// juice(表现流)吃同一 dtGame, 根治双时钟. 定时/下一帧也走同一时钟队列
// (schedule/nextFrame), render 不自开时钟. 输入只翻译成 act(), 不改状态.
// 共享上下文: 本文件声明状态与别名, render.js 只读差分绘制(函数调用时读取).
'use strict';
const E=window.SancoreEngine, CFG=window.SancoreCfg.CFG, COPY=window.SancoreCopy, UI=COPY.ui;
const $=s=>document.querySelector(s);
const fmt=n=>(Math.round(n*10)/10).toString();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const COL=CFG.colors, SEG_W=CFG.segW;
const PEOPLE=COPY.people.map(p=>({...p,aff:CFG.segments.find(s=>s.id===p.id).aff}));
const PRAISE=COPY.praise, RESCUE=COPY.rescue, HOT=COPY.hot, BANNER=COPY.banner;
const WARN_BANNER=COPY.warnBanner, WARN_HINT=COPY.warnHint;
const MOODS=COPY.moods, MOOD_TXT=COPY.moodTxt;
let copyRot=0;
const pickRot=pool=>pool[(copyRot++)%pool.length];
let st=null,disp=null,cur=null,lastEvent=null,bannerTimer=null,paused=false,started=false;
let apShown=null,apAnimTimers=[],pendingApPops=0;
let flows=[],offsets={},segHist={},flowClock=0,shareGlowUntil=0,freezeFly=false,flyFrac=0.5;
const doneSet=new Set();
/* 单一时钟队列: schedule/nextFrame 由 loop 的 dtReal 驱动, 无 setTimeout/rAF 旁路 */
let clockMs=0,timerSeq=0,timers=[],frameQueue=[];
function schedule(ms,fn){const id=++timerSeq;timers.push({id,at:clockMs+ms,fn});return id;}
function cancelSchedule(id){timers=timers.filter(t=>t.id!==id);}
function nextFrame(fn){frameQueue.push(fn);}
function runClock(dtReal){
 clockMs+=dtReal*1000;
 const due=timers.filter(t=>t.at<=clockMs);timers=timers.filter(t=>t.at>clockMs);
 due.sort((a,b)=>a.at-b.at||a.id-b.id).forEach(t=>t.fn());
 const q=frameQueue;frameQueue=[];q.forEach(fn=>fn());
}
const timescale=()=>paused?0:cur?0.25:1; /* timescale 只此一处 */

function aggNorm(agg){
 const raw={};let tot=0;
 for(const id of[...E.FIDS,'undecided']){raw[id]=Math.max(0,id==='undecided'?agg.und:agg.sup[id]);tot+=raw[id];}
 tot=tot||1;
 return Object.fromEntries(Object.keys(raw).map(id=>[id,raw[id]/tot*100]));
}
let matrixCache={key:'',m:null};
function crowdMatrix(agg){
 const totals=aggNorm(agg);
 const key=[...E.FIDS,'undecided'].map(id=>totals[id].toFixed(6)).join(',');
 if(matrixCache.key===key)return matrixCache.m;
 const ids=[...E.FIDS,'undecided'],m={};
 for(const p of PEOPLE){m[p.id]={};
   for(const id of ids)m[p.id][id]=p.aff[id]*(totals[id]+0.5);}
 for(let it=0;it<60;it++){
   for(const p of PEOPLE){const s=ids.reduce((a,id)=>a+m[p.id][id],0)||1;
     for(const id of ids)m[p.id][id]*=100/s;}
   for(const id of ids){
     if(totals[id]<=1e-9){for(const p of PEOPLE)m[p.id][id]=0;continue;}
     const s=PEOPLE.reduce((a,p)=>a+SEG_W[p.id]*m[p.id][id],0)||1;
     for(const p of PEOPLE)m[p.id][id]*=totals[id]/s;}
 }
 matrixCache={key,m};return m;
}
function shares(p){
 const base=crowdMatrix(disp)[p.id],ids=[...E.FIDS,'undecided'];
 /* 偏移缩放保界: 整体缩放不破坏加权零和/行和零 */
 let scale=1;
 for(const pp of PEOPLE)for(const id of ids){
   const b=crowdMatrix(disp)[pp.id][id],o=(offsets[pp.id]||{})[id]||0;
   if(o>0)scale=Math.min(scale,(100-b)/o);
   if(o<0)scale=Math.min(scale,b/-o);
 }
 scale=Math.max(0,Math.min(1,scale));
 return ids.map(id=>({id,v:base[id]+scale*((offsets[p.id]||{})[id]||0)}));
}
function dispTotal(){return aggNorm(disp)[st.player];}
function engineAgg(){return{sup:Object.fromEntries(E.FIDS.map(id=>[id,st.factions[id].support])),und:st.undecided};}
function initFlows(){flows=[];segHist={};flowClock=0;shareGlowUntil=0;
 offsets=Object.fromEntries(PEOPLE.map(p=>[p.id,Object.fromEntries([...E.FIDS,'undecided'].map(id=>[id,0]))]));}
function queuedRemaining(){
 const rem={und:0};for(const id of E.FIDS)rem[id]=0;
 for(const f of flows){const left=1-f.appliedFrac;
  for(const id of E.FIDS)rem[id]+=(f.deltas[id]||0)*left;
  rem.und+=(f.deltas.undecided||0)*left;}
 return rem;
}
/* 流量连续(Takuma: 正反馈快/负反馈稳/大事件排匀成坡不跳):
   涨: 0.9秒ease-out爆发可见; 跌: smoothstep坡, 最大速率封顶约1.6%/秒
   (dur=1.5|Δ|/1.6, smoothstep峰值导数1.5); 日常蚕食小流1.2秒跟随. */
function flowTiming(dPlayer){
 if(dPlayer>0.35)return{dur:0.9,ease:'out'};
 if(dPlayer<-0.35)return{dur:Math.min(6.5,Math.max(1.2,1.1*Math.abs(dPlayer))),ease:'smooth'};
 return{dur:1.2,ease:'linear'};
}
/* 非玩家变化(AI/事件/赠礼/漂移): 同流量规则, 近期同类合并防队列爆炸 */
function syncTickFlow(){
 const eng=engineAgg(),rem=queuedRemaining(),deltas={};let any=false;
 for(const id of E.FIDS){deltas[id]=eng.sup[id]-disp.sup[id]-rem[id];if(Math.abs(deltas[id])>1e-9)any=true;}
 deltas.undecided=eng.und-disp.und-rem.und;if(Math.abs(deltas.undecided)>1e-9)any=true;
 if(!any)return;
 const last=flows[flows.length-1];
 if(last&&last.kind==='tick'&&last.elapsed<0.3&&Math.abs(deltas[st.player])<=0.35){
   for(const k in deltas)last.deltas[k]=(last.deltas[k]||0)+deltas[k]/(1-last.appliedFrac||1);
 }else flows.push({kind:'tick',deltas,...flowTiming(deltas[st.player]),elapsed:0,appliedFrac:0});
}
/* 定向主条: 修稳/多开->用户 发版/补档/自研->极客 伪装/换协议/扩平台->机场 广告->三条通吃
   大扫除->仓库(止漏不涨份额) 砍->饼图(份额-2) 睡->行动力 */
function mainSegFor(act,fix){
 if(act==='refactor')return 'warehouse';
 if(act==='cut')return 'pie';
 if(['sleep','rest'].includes(act))return 'ap';
 if(act==='ads')return 'all';
 if(UI.fixSeg[fix])return UI.fixSeg[fix];
 if(act==='compat'||act==='platform')return 'user';
 if(act==='selfdev')return 'geek';
 if(act==='feature')return 'boss';
 return 'user';
}
/* 玩家收益改流: 60%爆发1秒(>=70%落主条, 偏移量补足派生稀释) + 40%余流5秒派生涓流; 总量与引擎一致 */
function queuePlayerGain(before,after,act,fix){
 const deltas={};for(const id of E.FIDS)deltas[id]=after.sup[id]-before.sup[id];
 deltas.undecided=after.und-before.und;
 const dSup=deltas[st.player],main=mainSegFor(act,fix);
 if(dSup>0.01&&!['warehouse','pie','ap'].includes(main)){
   const burst={},trickle={};
   for(const k in deltas){burst[k]=deltas[k]*0.6;trickle[k]=deltas[k]*0.4;}
   /* 定向分配保恒等: 爆发总量0.6*dSup, 主人群分70%加权量/余两群各15%(广告均分),
      人群pct增量=alloc*0.6*dSup/SEG_W; 偏移=该增量-基准增量(≈0.6*dSup),
      加权和恒0, 另三列按总量比例摊回保行和与各列加权零和. */
   const totals=aggNorm(before),offsetDeltas={};let burstPoints=0;
   for(const p of PEOPLE){
     const alloc=main==='all'?SEG_W[p.id]:(p.id===main?0.7:0.15);
     const crowdGain=alloc*0.6*dSup/SEG_W[p.id];
     if(p.id===main||main==='all')burstPoints=crowdGain;
     const offP=crowdGain-0.6*dSup;
     offsetDeltas[p.id]={[st.player]:offP};
     const rest=100-totals[st.player]||1;
     for(const id of[...E.FIDS,'undecided'])if(id!==st.player)
       offsetDeltas[p.id][id]=-offP*totals[id]/rest;
   }
   flows.push({kind:'burst',deltas:burst,offsetDeltas,dur:0.9,ease:'out',elapsed:0,appliedFrac:0});
   flows.push({kind:'trickle',deltas:trickle,dur:2.2,ease:'linear',elapsed:0,appliedFrac:0});
   return{main,burstPoints};
 }
 if(Object.values(deltas).some(v=>Math.abs(v)>1e-9))
   flows.push({kind:'trickle',deltas,...flowTiming(dSup),elapsed:0,appliedFrac:0});
 return{main,burstPoints:0};
}
let dispBurden=null,dispFunds=null;
function advanceFlows(dt){
 if(dt<=0)return;flowClock+=dt;
 /* 特殊状态同连续化: 仓库负担/资金显示限速跟随, 箱堆/钱数不跳变(AP离散是设计) */
 if(started&&st){
   const bT=E.burden(st,st.factions[st.player]);
   if(dispBurden===null)dispBurden=bT;
   dispBurden+=Math.max(-7*dt,Math.min(7*dt,bT-dispBurden));
   const fT=st.factions[st.player].funds;
   if(dispFunds===null)dispFunds=fT;
   dispFunds+=Math.max(-45*dt,Math.min(45*dt,fT-dispFunds));
 }
 /* 定向偏移5秒衰减回基准矩阵(标量衰减保加权零和) */
 const decay=Math.exp(-dt/5);
 for(const seg in offsets)for(const id in offsets[seg])offsets[seg][id]*=decay;
 for(const f of flows){
   f.elapsed+=dt;const x=Math.min(1,f.elapsed/f.dur);
   const frac=f.ease==='out'?1-Math.pow(1-x,2):f.ease==='smooth'?x*x*(3-2*x):x;
   const inc=frac-f.appliedFrac;f.appliedFrac=frac;
   if(inc!==0){
     for(const id of E.FIDS)disp.sup[id]+=(f.deltas[id]||0)*inc;
     disp.und+=(f.deltas.undecided||0)*inc;
     if(f.offsetDeltas)for(const seg in f.offsetDeltas)
       for(const id in f.offsetDeltas[seg])offsets[seg][id]+=f.offsetDeltas[seg][id]*inc;
   }
 }
 flows=flows.filter(f=>f.appliedFrac<1);
}
/* 条活: 原地更新宽度/一位小数滚动百分比/10秒趋势/变化亮/回热微亮, 不重建DOM */

function myShare(p){return shares(p).find(s=>s.id===st.player).v;}
/* 冷脸线(隐形, 不露线不说明): 份额破线宽限/生效时脸冷最差档+黑话标签 */
function chillOf(p){const c=st.factions[st.player].cold?.[p.id];
 return c&&(c.phase==='grace'||c.phase==='cold')?c.phase:null;}
function moodOf(p){if(chillOf(p))return 'angry';
 const v=myShare(p);return v>=32?'happy':v>=18?'meh':'angry';}

const win40=()=>Math.floor(st.t/20); /* 牢骚轮换20秒一窗(V5节奏) */
function complaints(p){
 const out=[];
 const hot=lastEvent&&st.t-lastEvent.at<20?HOT[lastEvent.type]?.[p.id]:null;
 if(hot)out.push({...hot,say:Array.isArray(hot.say)?hot.say[Math.floor(lastEvent.at)%hot.say.length]:hot.say,hot:true});
 const off=(win40()*3)%p.pool.length;
 for(let i=0;out.length<4&&i<p.pool.length;i++){
   const raw=p.pool[(off+i)%p.pool.length];
   const b={...raw,say:Array.isArray(raw.say)?raw.say[win40()%raw.say.length]:raw.say};
   if(!out.some(x=>x.say===b.say||x.act===b.act))out.push(b);
 }
 return out;
}
function targets(){
 const f=st.factions[st.player];
 return {funds:f.funds,ap:f.ap,und:st.undecided,
  sup:Object.fromEntries(E.FIDS.map(id=>[id,st.factions[id].support]))};
}
/* 气泡信号只给不满意(Takuma): 冷脸/骂骂咧咧/刚发生的事件才冒泡, 满意安静环境池退役 */
function dissatisfied(p){
 if(chillOf(p))return true;
 if(lastEvent&&st.t-lastEvent.at<20&&HOT[lastEvent.type]?.[p.id])return true;
 return moodOf(p)==='angry';
}
/* 饼图木板: 切片=三家+观望份额(表现流disp), 饼底红弧=死线(不露数字), 低份额缩红脉 */

function warehouseSweep(){
 const f=st.factions[st.player];
 const beforeAgg=engineAgg(),res=E.act(st,st.player,'refactor');
 if(!res.ok){paintWarehouse();return;}
 queuePlayerGain(beforeAgg,engineAgg(),'refactor','');
 disp={...targets(),sup:disp.sup,und:disp.und};
 lastPileKey='';paintTop();renderTicker();updateBars();
 floatNote($('#warehouse'),`📦 -${fmt(res.cleared)}`);
}


/* ===== 临时诊断日志(Takuma真机点卡不弹, 不盲修先取证) =====
   默认隐藏不挡屏: 内存环形缓冲常驻记录最近200条(输入/菜单翻转/时间),
   只存不显. 抽屉顶部小按钮避卡: [武装]后点坏卡自动带倒计时开日志截图;
   [看已缓冲]直接显已记录的, 坏卡不用复现. 面板[复制]一键拷全缓冲文本发回,
   免截图截断(失败卡段曾被滚出100环). 字段: M=当前菜单人群(-=没开)
   S=sheet/scrim的on/off(抽屉开着也是off, 正常) top=sheet顶/屏高(≈屏高=屏外).
   二图已定性断在状态→可见, 可见性修复已落地(见sheet-visible-evidence.md);
   诊断暂留等Takuma真机验, 若仍不弹OPEN-ERR/JSERR/HEAL行抓确切抛错点.
   真机过后整段删除. */
const DIAG_BUILD='diag-20261230-1959';
const DIAG_MAX=200;
let diagSeq=0;const diagT0=performance.now();let diagLines=[];
let diagArmed=false,diagShown=false,diagFrozen=false,diagCount=null,diagArmPending=false;
let diagCopyMsg='📋 复制全缓冲';
function diagEl(){let el=document.getElementById('diagLog');
 if(!el){el=document.createElement('div');el.id='diagLog';document.body.appendChild(el);}return el;}
function diagMenu(){
 const sh=document.getElementById('sheet'),sc=document.getElementById('scrim');
 if(!sh)return 'menu:?';
 const r=sh.getBoundingClientRect();
 return `M:${cur?cur.id:'-'} S:${sh.classList.contains('on')?'on':'off'}/${sc&&sc.classList.contains('on')?'on':'off'} top:${Math.round(r.top)}/${Math.round(innerHeight)}`;
}
function diagTarget(t){
 if(!t||!t.tagName)return String(t);
 const card=t.closest?t.closest('.card'):null;
 if(t.id)return '#'+t.id+(t.dataset&&t.dataset.act?'['+t.dataset.act+']':'');
 if(card)return 'card:'+(card.dataset.id||'?');
 let s=t.tagName.toLowerCase();
 if(t.className&&typeof t.className==='string'&&t.className.trim())
   s+='.'+t.className.trim().split(/\s+/)[0];
 if(t.dataset&&t.dataset.act)s+='['+t.dataset.act+']';
 return s;
}
function diagRender(){
 const el=diagEl();
 el.classList.toggle('show',diagShown);
 if(!diagShown)return;
 const head=diagFrozen?`DIAG ${DIAG_BUILD} 已冻结·复制或截图发回`
   :`DIAG ${DIAG_BUILD} 截图倒计时 ${diagCount===null?'':diagCount}`;
 el.innerHTML=`<div class="diagHead"><span>${head} (环${diagLines.length}/${DIAG_MAX})</span>`
  +`<button id="diagCopy" type="button">${diagCopyMsg}</button>`
  +`<button id="diagClose" type="button">✕</button></div>`
  +`<div class="diagLegend">M=菜单人群 S=sheet/scrim top=sheet顶/屏高 · 复制=全${DIAG_MAX}条文本</div>`
  +diagLines.slice(-44).map(l=>`<div>${l.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</div>`).join('');
 const cb=document.getElementById('diagClose');
 if(cb)cb.onclick=()=>{diagShown=false;diagFrozen=false;diagCount=null;diagRender();};
 const cp=document.getElementById('diagCopy');
 if(cp)cp.onclick=()=>diagCopy();
}
function diagCopy(){
 const text=`DIAG ${DIAG_BUILD} ${new Date().toISOString()} 环${diagLines.length}/${DIAG_MAX}\n`
  +diagLines.join('\n');
 const done=ok=>{diagCopyMsg=ok?`✅ 已复制${diagLines.length}条`:'❌ 复制失败·截图发回';
   diagFrozen=true;diagRender();};
 if(navigator.clipboard&&navigator.clipboard.writeText){
   navigator.clipboard.writeText(text).then(()=>done(true),()=>diagCopyFallback(text,done));
 }else diagCopyFallback(text,done);
}
function diagCopyFallback(text,done){
 try{
  const ta=document.createElement('textarea');
  ta.value=text;ta.style.cssText='position:fixed;left:0;top:0;opacity:0';
  document.body.appendChild(ta);ta.focus();ta.select();
  ta.setSelectionRange(0,text.length);
  const ok=document.execCommand('copy');ta.remove();done(!!ok);
 }catch(err){done(false);}
}
function diagLog(kind,extra){
 const line=`#${++diagSeq} +${Math.round(performance.now()-diagT0)}ms ${kind}${extra?' '+extra:''} | ${diagMenu()}`;
 diagLines.push(line);if(diagLines.length>DIAG_MAX)diagLines=diagLines.slice(-DIAG_MAX);
 if(diagShown&&!diagFrozen)diagRender();
}
function diagClear(why){ /* 常驻环不清空: 只打标记, 坏卡已缓冲不用复现 */
 const ua=(navigator.userAgent.match(/(iPhone|iPad|Android|CriOS\/[\d.]+|Version\/[\d.]+|Safari\/[\d.]+|Chrome\/[\d.]+)/g)||[]).join(' ');
 diagLog('START',why+` vp:${innerWidth}x${innerHeight} dpr:${devicePixelRatio} ${ua}`);}
function diagShow(){
 diagShown=true;diagFrozen=false;diagCount=5;diagRender();
 const step=()=>{if(!diagShown)return;
   if(diagCount<=0){diagFrozen=true;diagRender();return;}
   diagCount--;diagRender();schedule(1000,step);};
 schedule(1000,step);
}
window.diagArm=function(){
 diagArmed=!diagArmed;diagArmPending=false;
 diagLog(diagArmed?'ARM':'DISARM','');
 const d=document.getElementById('drawer');if(d)d.classList.remove('on');
 if(diagArmed){diagShown=false;diagFrozen=false;diagRender();}
};
window.diagShowBuffered=function(){
 diagLog('SHOW-buffered','');
 const d=document.getElementById('drawer');if(d)d.classList.remove('on');
 diagShow();
};
window.diagArmLabel=()=>diagArmed?'🎯 已武装·点坏卡':'🎯 武装诊断';
function diagMaybeTrigger(e){
 if(!diagArmed||diagArmPending||diagShown)return;
 const card=e.target&&e.target.closest?e.target.closest('.card'):null;
 if(!card)return;
 diagArmPending=true;diagArmed=false;
 diagLog('ARM-trigger','card:'+(card.dataset.id||'?')+' settle1200ms');
 schedule(1200,()=>{diagArmPending=false;diagLog('ARM-reveal','');diagShow();});
}
function diagEvt(phase,e){
 let xy='',more='';
 const t=e.changedTouches&&e.changedTouches[0];
 if(t)xy=`@${Math.round(t.clientX)},${Math.round(t.clientY)}`;
 else if(e.clientX!==undefined)xy=`@${Math.round(e.clientX)},${Math.round(e.clientY)}`;
 if(e.pointerType)more+=` ${e.pointerType}`;
 if(e.detail!==undefined)more+=` d${e.detail}`;
 more+=` t${e.isTrusted?1:0}${e.defaultPrevented?' prev':''} sy${Math.round(scrollY)}`;
 if(e.type==='touchend'&&typeof tapRec!=='undefined'&&tapRec){
   const tt=e.changedTouches[0];
   const dist=Math.round(Math.hypot(tt.clientX-tapRec.x,tt.clientY-tapRec.y));
   const dur=Date.now()-tapRec.t,dsy=Math.round(Math.abs(scrollY-tapRec.sy));
   more+=` rec:${diagTarget(tapRec.el)} dist${dist} dur${dur} dsy${dsy} pass${dist<44&&dur<700&&dsy<6?1:0}`;
 }
 if(e.type==='click'&&typeof tapSuppressUntil!=='undefined')
   more+=` sup${Math.max(0,tapSuppressUntil-Date.now())}`;
 diagLog(`${e.type}-${phase}`,`${diagTarget(e.target)} ${xy}${more}`);
 if(phase==='cap'&&(e.type==='pointerdown'||e.type==='touchstart'))diagMaybeTrigger(e);
}
for(const type of['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','mousedown','mouseup'])
 document.addEventListener(type,e=>diagEvt('cap',e),{capture:true,passive:true});
document.addEventListener('click',e=>diagEvt('cap',e),true);
document.addEventListener('click',e=>diagEvt('bub',e),false);
document.addEventListener('transitionstart',e=>{
 if(e.target.id==='sheet')diagLog('sheet-trans-start',e.propertyName);},true);
document.addEventListener('transitionend',e=>{
 if(e.target.id==='sheet')diagLog('sheet-trans-end',e.propertyName);},true);
window.addEventListener('error',e=>{
 diagLog('JSERR',(e.message||'?')+' @'+(e.filename||'').split('/').pop()+':'+(e.lineno||'?'));});
window.addEventListener('unhandledrejection',e=>{
 diagLog('JSREJ',String(e.reason&&e.reason.message||e.reason||'?'));});

let lastDown=null;
document.addEventListener('pointerdown',e=>{lastDown={x:e.clientX,y:e.clientY,t:Date.now()};},true);
/* 真机点卡不弹根因(Takuma复判, 合成click证伪): 卡片只靠click, 真手指漂移>=~15px
   浏览器就pointercancel并吞click(滚动接管判定), touchend还在但没人听.
   修: touchend按位移<44px+时长<700ms+页面没真滚(scrollY变化<6)判tap, 直接触发目标click;
   真滚动位移大/页面滚了不误开. 鼠标/笔走pointerup同容差. 随后原生click去重吞掉.
   触摸期间冻结卡片动态布局(气泡显隐/脸/红包), 手指下不跳高. */
let tapRec=null,tapSuppressUntil=0,touchActive=false;
const TAP_SEL='.card,#warehouse,#ticker,button';
document.addEventListener('touchstart',e=>{
  touchActive=true;
  const t=e.changedTouches[0];
  const el=t.target.closest?t.target.closest(TAP_SEL):null;
  tapRec=el?{el,x:t.clientX,y:t.clientY,t:Date.now(),sy:scrollY}:null;
},{passive:true,capture:true});
document.addEventListener('touchend',e=>{
  touchActive=false;
  if(!tapRec)return;
  const t=e.changedTouches[0],r=tapRec;tapRec=null;
  const dist=Math.hypot(t.clientX-r.x,t.clientY-r.y);
  if(dist<44&&Date.now()-r.t<700&&Math.abs(scrollY-r.sy)<6
     &&r.el.isConnected&&!r.el.disabled){
    tapSuppressUntil=Date.now()+600;
    r.el.click();
  }
},{passive:true,capture:true});
document.addEventListener('touchcancel',()=>{touchActive=false;tapRec=null;},{passive:true,capture:true});
document.addEventListener('pointerup',e=>{
  if(e.pointerType==='touch')return; /* 触摸走touchend */
  const el=e.target.closest?e.target.closest(TAP_SEL):null;
  if(el&&lastDown&&Math.hypot(e.clientX-lastDown.x,e.clientY-lastDown.y)>=8
     &&Math.hypot(e.clientX-lastDown.x,e.clientY-lastDown.y)<44&&el.isConnected&&!el.disabled){
    tapSuppressUntil=Date.now()+600;el.click();
  }
},true);
document.addEventListener('click',e=>{
  if(e.detail>0&&Date.now()<tapSuppressUntil){e.stopPropagation();e.preventDefault();}
},true);
function downOutside(el){
  if(!lastDown||Date.now()-lastDown.t>1000)return false;
  const r=el.getBoundingClientRect();
  return lastDown.x<r.left||lastDown.x>r.right||lastDown.y<r.top||lastDown.y>r.bottom;
}
function bindPacket(){
 const pk=$('#packet');
 if(pk)pk.onclick=e=>{e.stopPropagation();
   if(e.detail>0&&downOutside(pk)){openSheet('boss');return;}
   const amt=E.collectPacket(st);
   if(amt){floatNote(pk,'+'+amt+' 💰');pk.remove();lastPacket=false;
     disp={...targets(),sup:disp.sup,und:disp.und};paintTop();}};
}

function cantReason(key){
 const f=st.factions[st.player];
 if(st.over)return UI.cant.over;
 if(f.out)return UI.cant.out;
 if(st.t<f.lockUntil)return UI.cant.tea;
 if(key==='rest')return st.t<f.sleepCdUntil?UI.cant.sleep:'';
 if(key==='cut'&&!f.items.some(i=>i.type==='protocol'))return UI.cant.cut;
 if(key==='refactor'&&E.rawBurden(st,f)<=0)return UI.cant.refactor;
 const c=E.actionCost(st,f,key);
 if(c.funds>f.funds)return UI.cant.funds;
 if(c.ap>f.ap)return UI.cant.ap;
 return '';
}
/* 按钮只标价(Takuma原执行): 只行动名+价, 效果靠反馈探索, 不写效果副文案.
   过载翻倍价直接标在按钮上(翻倍提示扫), 极客免单划线保留, 钱/AP不够置灰. */
function priceText(act){
 if(act==='rest'||act==='sleep')return UI.noAp; /* 先判睡: CFG.actions 无 rest 键, 先算价必抛(Takuma 1:02 空窗根因) */
 const f=st.factions[st.player],c=E.actionCost(st,f,act);
 const parts=[];
 if(f.freeNext&&act!=='ads'){
   const raw={...f,freeNext:false};
   const orig=E.actionCost(st,raw,act).ap;
   if(orig>0)parts.push(UI.freePrice(orig));
 }else if(c.ap>0)parts.push(`${c.ap}⚡`);
 if(c.funds>0)parts.push(`${c.funds}💰`);
 return parts.join(' + ')||UI.noAp;
}

function bindSheet(){
 const cb=$('#closeBtn');if(cb)cb.onclick=closeSheet;
 const rb=$('#sheetRetry');if(rb)rb.onclick=()=>{if(cur)openSheet(cur.id);};
 document.querySelectorAll('.bubble .fix').forEach(btn=>{
  if(!btn.disabled)btn.onclick=()=>resolve(btn);
 });
}
/* 降级兜底不空: 整窗构造抛错时用投诉池直出带按钮内容+重试, 不只剩标题 */
function degradedSheetHTML(p){
 const rows=(p.pool||[]).slice(0,4).map(raw=>{
  const say=Array.isArray(raw.say)?raw.say[0]:raw.say;
  let price='';try{price=priceText(raw.act);}catch(err){/* 降级里价可缺 */}
  return `<div class="bubble" data-say="${esc(say)}"><div class="say">“${esc(say)}”</div>`
   +`<button class="fix" data-act="${raw.act}" data-fix="${esc(raw.fix)}">${esc(raw.fix)}<small>${price}</small></button></div>`;}).join('');
 return `<div class="head"><div class="headTxt"><h2>${UI.sheetTitle(p.name)}</h2>`
  +`<div class="sub">${UI.sheetSub}</div></div>`
  +`<button id="sheetRetry">重试</button><button id="closeBtn">✕</button></div>`
  +`<div class="bubbles">${rows}</div>`;
}
function fillSheet(p){
 try{$('#sheet').innerHTML=sheetHTML(p);}
 catch(err){diagLog('OPEN-ERR',p.id+' '+(err&&err.message||err));
  try{$('#sheet').innerHTML=degradedSheetHTML(p);}
  catch(err2){diagLog('OPEN-fillERR',p.id+' '+(err2&&err2.message||err2));
   $('#sheet').innerHTML=`<div class="head"><div class="headTxt"><h2>${esc(p.name)}</h2></div>`
    +`<button id="sheetRetry">重试</button><button id="closeBtn">✕</button></div>`;}}
}
function openSheet(id){
 diagLog('OPEN-call',id+' curBefore:'+(cur?cur.id:'-'));
 cur=PEOPLE.find(p=>p.id===id);
 /* 可见性不押在内容构建上(Takuma二图: M翻了S恒off top屏外, 输入/逻辑对断在可见):
    先把sheet/scrim置on再构造/填内容; 构造或填充抛错也保持可见+兜底+日志记错,
    不再静默不弹. 证据与修前/修后回归见sheet-visible-evidence.md. */
 $('#sheet').classList.add('on');$('#scrim').classList.add('on');
 fillSheet(cur);
 try{bindSheet();paintTop();}catch(err){diagLog('OPEN-bindERR',id+' '+(err&&err.message||err));}
 const f=$('#sheetFace');
 if(f){f.classList.remove('duang');void f.offsetWidth;f.classList.add('duang');}
 diagLog('OPEN-done',id);
 schedule(480,()=>diagLog('OPEN+480ms',id));
}
/* 状态→可见不变式: cur有值则sheet/scrim必须on. 差分tick每帧对账,
   谁擦了on下一帧立刻补回并记HEAL(定案后随诊断整段删HEAL日志, 对账保留). */
let healCount=0;
function reconcileSheet(){
 if(!cur)return;
 const sh=$('#sheet'),sc=$('#scrim');
 if(sh&&!sh.classList.contains('on')){sh.classList.add('on');
   if(++healCount<=20)diagLog('HEAL-sheet-on','cur:'+cur.id+' n'+healCount);}
 if(sc&&!sc.classList.contains('on'))sc.classList.add('on');
}
function closeSheet(){
 if(cur||$('#sheet').classList.contains('on'))diagLog('CLOSE-call','curBefore:'+(cur?cur.id:'-'));
 $('#sheet').classList.remove('on');$('#scrim').classList.remove('on');cur=null;
 if(diagLines.length&&diagLines[diagLines.length-1].includes('CLOSE-call'))diagLog('CLOSE-done','');
 if(started){updateCardsDynamic();paintTop();} /* 不重建三卡, 关菜单后立刻点不丢 */
}
$('#scrim').onclick=closeSheet;
function resolve(btn){
 const row=btn.parentElement,say=row.dataset.say;
 const key=btn.dataset.act==='rest'?'sleep':btn.dataset.act;
 const fix=btn.dataset.fix||'';
 const sayEl=row.querySelector('.say'),sayRect=sayEl.getBoundingClientRect();
 const apBefore=st.factions[st.player].ap;
 const beforeAgg=engineAgg();
 const res=E.act(st,st.player,key);
 if(!res.ok){openSheet(cur.id);return;}
 /* AP离散授予: 睡实际到账逐个计数连弹(间隔120ms), 不+3糊; 其余动作消费原样即时扣 */
 apAnimTimers.forEach(cancelSchedule);apAnimTimers=[];
 if(key==='sleep'&&(res.apGain||0)>0)apShown=apBefore;else apShown=null;
 const gain=queuePlayerGain(beforeAgg,engineAgg(),key,fix);
 if((res.burst||0)>0)shareGlowUntil=flowClock+1.4;
 doneSet.add(`${win40()}:${cur.id}:${say}`);
 const r=btn.getBoundingClientRect();
 for(let n=0;n<6;n++){const c=document.createElement('div');c.className='coin';
  c.textContent=key==='ads'?'💰':key==='sleep'?'💤':'⚡';
  c.style.left=(r.left+r.width/2)+'px';c.style.top=r.top+'px';document.body.appendChild(c);
  nextFrame(()=>{c.style.left=(60+Math.random()*140)+'px';c.style.top='8px';
   c.style.opacity='0';c.style.transform='scale(.5) rotate(200deg)';});
  schedule(850,()=>c.remove());}
 const sc=$('#sheet').scrollTop;
 fillSheet(cur);$('#sheet').scrollTop=sc;bindSheet();
 const doneRow=[...document.querySelectorAll('.bubble')].find(x=>x.dataset.say===say);
 if(doneRow)doneRow.classList.add('pop');
 const f=$('#sheetFace');f.classList.remove('duang');void f.offsetWidth;f.classList.add('duang');
 disp={...targets(),sup:disp.sup,und:disp.und};paintTop();renderTicker();updateBars();
 /* 得落条: 气泡飞向主条, 撞条涨, 浮字一位小数实数 */
 const segName=UI.segName;
 const target=gain.main==='warehouse'?$('#warehouse')
   :gain.main==='pie'?$('#pieWrap')
   :gain.main==='ap'?($('#apPill')||$('#pieWrap')):$('#sheet .barWrap');
 const floatTxt=gain.main==='warehouse'?`📦 -${fmt(res.cleared||0)}`
   :gain.main==='pie'?UI.floatCut
   :gain.main==='ap'?UI.floatSleep
   :gain.main==='all'?UI.floatAll(gain.burstPoints.toFixed(1))
   :(gain.main===cur.id?'':segName[gain.main]+' ')+`+${gain.burstPoints.toFixed(1)}%`;
 flyToBar(say,sayRect,target,floatTxt);
 if(key==='sleep'&&(res.apGain||0)>0){
   for(let i=1;i<=res.apGain;i++){
     apAnimTimers.push(schedule(i*120,()=>{
       apShown=apBefore+i;paintTop();popAp();
       if(i===res.apGain)apShown=null; /* 弹完与引擎整数同步 */
     }));
   }
 }
}

$('#ticker').onclick=openDrawer;

function handleEvents(evs){
 for(const ev of evs){
  if(ev.kind==='ap'&&ev.fid===st.player)pendingApPops++; /* 计时落点+1, paint后弹 */
  if(ev.kind==='warn'){document.body.classList.add('warnSky');
    const el=$('#banner');el.innerHTML=`${pickRot(WARN_BANNER)}<small>${UI.warnSmall}</small>`;
    el.classList.add('on');}
  if(ev.kind==='event'){document.body.classList.remove('warnSky');
    lastEvent={type:ev.type,at:st.t};showBanner(ev.type);}
  if(ev.kind==='ai'&&['selfdev','feature'].includes(ev.act))
    popBubble('aiBubble',pickRot(UI.aiUpdate(CFG.factions[ev.fid].name)));
  if(ev.kind==='gift'&&ev.fid===st.player){
    const pool=ev.rescue?RESCUE[ev.seg]:PRAISE[ev.seg];
    const line=pool[Math.floor(Math.random()*pool.length)];
    popBubble('praise',UI.giftBubble(ev.rescue,line,fmt(ev.shareGain||1.7)),ev.seg);
    shareGlowUntil=flowClock+1.4;
    const face=$('#face-'+ev.seg);
    if(face){face.classList.remove('duang');void face.offsetWidth;face.classList.add('duang');}
  }
  if(ev.kind==='out'&&ev.fid!==st.player)
    popBubble('aiBubble',pickRot(UI.aiOut(CFG.factions[ev.fid].name)));
  if(ev.kind==='chill'&&ev.fid===st.player){
    if(ev.phase==='grace')popBubble('chillBubble',pickRot(UI.chillGrace),ev.seg);
    if(ev.phase==='escape')popBubble('praise',pickRot(UI.chillEscape),ev.seg);
  }
 }
}

/* 单一时钟 loop: 唯一 rAF; dtGame 喂引擎固定步长 + juice 同帧时间 */
let lastReal=performance.now(),acc=0;
function loop(now){
 requestAnimationFrame(loop);
 const dtReal=Math.min(0.5,(now-lastReal)/1000);lastReal=now;
 runClock(dtReal);
 reconcileSheet();
 if(!started||!st||st.over)return;
 const dtGame=dtReal*timescale();
 if(dtGame<=0)return;
 acc+=dtGame;
 let stepped=false;
 while(acc>=CFG.tick){acc-=CFG.tick;handleEvents(E.step(st,CFG.tick));stepped=true;
   if(st.over)break;}
 if(stepped){
   syncTickFlow();
   disp={...targets(),sup:disp.sup,und:disp.und};paintTop();renderTicker();
   while(pendingApPops>0){pendingApPops--;popAp();}
   if(st.over)showResult();
 }
 updateApFilament();
 advanceFlows(dtGame);
 if(!cur)updateCardsDynamic();else{updateBars();paintPie();paintWarehouse();}
}
requestAnimationFrame(loop);
window.__sancore={get st(){return st},get disp(){return disp},shares,myShare,dispTotal,aggNorm,PEOPLE,SEG_W,timescale,schedule};
$('#pauseBtn').onclick=()=>{
 paused=!paused;
 $('#pauseBtn').textContent=paused?UI.resume:UI.pause;
 paintTop();
};
function start(pid,seed){
 st=E.newGame(pid,seed||Date.now()%100000000);
 initFlows();disp=targets();lastEvent=null;doneSet.clear();paused=false;started=true;
 diagClear('start:'+pid);
 apShown=null;pendingApPops=0;apAnimTimers.forEach(cancelSchedule);apAnimTimers=[];lastPileKey='';
 dispBurden=null;dispFunds=null;matrixCache={key:'',m:null};
 document.body.classList.remove('pickMode','warnSky');
 $('#pick').innerHTML='';$('#result').classList.remove('on');
 $('#pauseBtn').textContent=UI.pause;
 closeSheet();paintTop();renderCards();renderTicker();
}
initShell();
renderPick();

/* demo stages: ?stage=pick|home|quiet|unhappy|pie|warehouse|waregif|warn|gift|praise|result|ap|apgif */
const stage=new URLSearchParams(location.search).get('stage');
if(stage==='pick'){renderPick();}
else if(stage){
 start('rprx',20261230);
 for(let i=0;i<40;i++)E.step(st,0.25); // 10s in (V5挂机30秒死, 摆拍不能久跑)
 disp=targets();
 if(stage==='warn'){st.warn={until:st.t+5,immune:{}};
   document.body.classList.add('warnSky');
   const el=$('#banner');el.innerHTML=`${pickRot(WARN_BANNER)}<small>${UI.warnSmall}</small>`;
   el.classList.add('on');paused=true;}
 if(stage==='gift'){st.factions.rprx.packet={amt:32,until:st.t+10};}
 if(stage==='rescue'){st.factions.rprx.support=11;st.undecided=39;
   disp=targets();paintTop();renderCards();
   popBubble('praise',UI.stageRescue,'boss',true);paused=true;}
 if(stage==='praise'){renderCards();popBubble('praise',UI.stagePraise,'user',true);paused=true;}
 if(stage==='chill'){ /* 冷脸帧: 用户份额滑破线, 宽限过后生效, 脸冷+饼闪+黑话 */
   st.factions.rprx.support=16;st.undecided=34;
   for(let i=0;i<20;i++)E.step(st,0.25);
   disp=targets();paintTop();renderCards();
   popBubble('chillBubble',UI.stageChill,'user',true);paused=true;}
 /* V5四帧: quiet安静/unhappy不满意冒泡/pie饼红低份额/warehouse仓库箱堆(+waregif逐帧扫) */
 if(stage==='quiet'){st.factions.rprx.support=42;st.factions.cat.support=26;
   st.factions.kt.support=20;st.undecided=12;st.factions.rprx.peak=42;
   disp=targets();paintTop();renderCards();paused=true;}
 if(stage==='unhappy'){st.factions.rprx.support=18;st.factions.cat.support=34;
   st.factions.kt.support=34;st.undecided=14;
   disp=targets();paintTop();renderCards();paused=true;}
 if(stage==='pie'){st.factions.rprx.support=8.5;st.factions.cat.support=42;
   st.factions.kt.support=43;st.undecided=6.5;st.factions.rprx.peak=41;
   disp=targets();paintTop();renderCards();paused=true;}
 if(stage==='warehouse'||stage==='waregif'){
   const fr=stage==='warehouse'?0:Math.min(3,Math.max(0,parseInt(new URLSearchParams(location.search).get('f')||'0')));
   const f=st.factions.rprx;f.burdenAdj+=[34,26,18,10][fr];f.ap=10-fr*2;
   lastPileKey='';disp=targets();paintTop();renderCards();
   if(fr>0)floatNote($('#warehouse'),'📦 -8');
   paused=true;}
 if(stage==='alert'){ /* 警报帧: 冷脸卡+木板红抖+仓库红档 */
   st.factions.rprx.support=11;st.factions.cat.support=44;st.factions.kt.support=38;st.undecided=7;
   st.factions.rprx.burdenAdj+=22;
   for(const seg of['user','geek','boss'])st.factions.rprx.cold[seg].phase='grace';
   st.warn={until:st.t+5,immune:{}};
   document.body.classList.add('warnSky');
   const el=$('#banner');el.innerHTML=`${pickRot(WARN_BANNER)}<small>${UI.warnSmall}</small>`;
   el.classList.add('on');
   disp=targets();dispBurden=null;advanceFlows(0.016);
   paintTop();renderCards();paused=true;}
 if(stage==='menu'){openSheet('user');paused=true;}
 if(stage==='drawer'){disp=targets();paintTop();renderCards();openDrawer();paused=true;}
 if(stage==='swept'){ /* 扫空帧: 负担清零, 大扫除按钮灰「没啥可扫」 */
   const f=st.factions.rprx;f.burdenAdj-=E.rawBurden(st,f);f.ap=10;
   openSheet('geek');paused=true;}
 if(stage==='labels1'||stage==='labels2'){ /* 名字百分比两行定高: 窄(个位)/宽(两位数)零跳对照 */
   if(stage==='labels1'){st.factions.rprx.support=9;st.factions.cat.support=30;
     st.factions.kt.support=45;st.undecided=16;}
   else{st.factions.rprx.support=39;st.factions.cat.support=30;
     st.factions.kt.support=20;st.undecided=11;}
   st.factions.rprx.peak=39;disp=targets();paintTop();renderCards();paused=true;}
 if(stage==='result'){st.t=187;st.factions.rprx.support=4.5;st.factions.cat.support=47;
   st.factions.kt.support=42;st.undecided=6.5;st.factions.rprx.peak=41;
   st.flow.rprx={out:120,toRivals:105,toUndecided:15,lateOut:70,lateToRivals:63,byRival:{cat:62,kt:43}};
   disp=targets();paintTop();renderCards();showResult();paused=true;}
 paintTop();renderCards();renderTicker();
 if(stage==='home')paused=true;
 /* AP离散帧: ap=细丝将满+落点⚡️+1; apgif&f=0..4 睡三连弹逐帧(7→8→9→10满) */
 if(stage==='ap'||stage==='apgif'){
   const f=st.factions.rprx;
   const fr=stage==='ap'?3:Math.min(4,Math.max(0,parseInt(new URLSearchParams(location.search).get('f')||'0')));
   const frames=[{ap:7,prog:.35,pop:false},{ap:8,prog:.35,pop:true},
                 {ap:9,prog:.35,pop:true},{ap:10,prog:.35,pop:true},{ap:10,prog:.35,pop:false}];
   const fr2=stage==='ap'?{ap:7,prog:.86,pop:true}:frames[fr];
   f.ap=fr2.ap;f.apProg=fr2.prog;apShown=null;pendingApPops=0;
   disp=targets();paintTop();renderCards();renderTicker();
   if(fr2.pop)popAp(true);
   paused=true;
 }
 /* 反馈感四帧: burst爆发/trickle余流/bubble气泡飞条/trend趋势/gif逐帧 */
 if(['burst','trickle','bubble','trend','gif'].includes(stage)){
   initFlows();disp=targets();
   const stageFloat=(target,txt)=>{const r=target.getBoundingClientRect();
     const ft=document.createElement('div');ft.className='floatTxt';ft.textContent=txt;
     ft.style.color='#2f9e44';ft.style.left=(r.left+r.width*0.3)+'px';ft.style.top=(r.top-24)+'px';
     document.body.appendChild(ft);};
   const seedTrend=(seg,delta)=>{const p=PEOPLE.find(x=>x.id===seg),mine=myShare(p);
     segHist[seg]=[{t:flowClock-10,v:mine-delta},{t:flowClock,v:mine}];};
   const stageGain=(act,fix,advance)=>{st.factions.rprx.ap=10;st.factions.rprx.funds=200;
     const b=engineAgg();E.act(st,'rprx',act);
     const g=queuePlayerGain(b,engineAgg(),act,fix);
     shareGlowUntil=flowClock+advance+1.4;advanceFlows(advance);
     disp={...targets(),sup:disp.sup,und:disp.und};
     paintTop();renderCards();updateBars();return g;};
   if(stage==='burst'){
     const g=stageGain('compat',PEOPLE[0].pool[0].fix,0.55);
     seedTrend('user',2.0);seedTrend('geek',0.4);seedTrend('boss',0.3);updateBars();
     stageFloat(document.querySelector('.barWrap[data-seg="user"]'),'+'+g.burstPoints.toFixed(1)+'%');
     paused=true;
   }
   if(stage==='trickle'){
     stageGain('compat',PEOPLE[0].pool[0].fix,3.2);
     seedTrend('user',2.6);seedTrend('geek',0.6);seedTrend('boss',0.5);updateBars();
     stageFloat(document.querySelector('.barWrap[data-seg="user"]'),UI.stageTrickle);
     paused=true;
   }
   if(stage==='trend'){
     stageGain('ads',PEOPLE[0].pool.find(b=>b.act==='ads').fix,0.8);
     seedTrend('user',1.8);seedTrend('geek',-1.2);seedTrend('boss',0.9);updateBars();
     paused=true;
   }
   if(stage==='bubble'||stage==='gif'){
     st.factions.rprx.ap=10;st.factions.rprx.funds=200;
     openSheet('user');freezeFly=true;
     $('#sheet').style.transition='none';void $('#sheet').offsetWidth; /* 摆拍先让菜单落定, 气泡坐标才实 */
     const f=stage==='gif'?Math.max(0,parseInt(new URLSearchParams(location.search).get('f')||'2')):2;
     flyFrac=Math.min(1,f/3);
     const btn=document.querySelector('.bubble .fix:not(:disabled)');
     if(btn)resolve(btn);
     advanceFlows(stage==='gif'?f*0.18:0.3);updateBars();
     if(stage==='gif'&&f>=3){const w=$('#sheet .barWrap');if(w)stageFloat(w,'+2.1%');}
     paused=true;
   }
 }
}
