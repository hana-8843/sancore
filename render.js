// 《三核演义》render — 只读差分绘制: DOM 一次建好原地更新, 不每 tick innerHTML 重建.
// 不读时钟、不开定时器(juice 时序走 app 单一时钟 schedule/nextFrame),
// 不拼台词(查 copy.js), 不改引擎状态. 状态/别名由 app.js 共享上下文提供.
'use strict';
const setText=(el,v)=>{if(el&&el.textContent!==String(v))el.textContent=v;};
/* 价格含免单划线 <s> 标签(copy.freePrice), 必须 innerHTML 渲染;
   textContent 会把标签原文露出(Takuma 仓库大扫按钮 <s>4⚡</s> 病根).
   priceText 全部消费方: 气泡/降级窗走 innerHTML 模板本就正常, 仓库 sweepSub 此处修. */
const setHTML=(el,v)=>{if(el&&el.innerHTML!==String(v))el.innerHTML=v;};
function initShell(){
 setText($('#pieLab'),UI.pieLab);setText($('#hint'),UI.hint);
 setText($('#pauseBtn'),UI.pause);
 const np=$('#pieShare .npName');if(np)setText(np,UI.yourSlice);
 $('#bg').innerHTML=`<svg viewBox="0 0 390 300" preserveAspectRatio="none">
 <path d="M0 120 L70 40 L130 120 L200 60 L270 120 L330 50 L390 120 L390 300 L0 300Z" fill="#3f6b34"/>
 <path d="M0 250 Q195 215 390 250 L390 300 L0 300Z" fill="#33582a"/></svg>`;
}

function faceSVG(p,mood){
 const brow=mood==='angry'?'M38 62 L62 72 M102 62 L78 72':mood==='happy'?'M38 58 Q50 52 62 58 M78 58 Q90 52 102 58':'M38 60 L62 60 M78 60 L102 60';
 const mouth=p.id==='boss'&&mood==='meh'?'M50 102 Q70 116 90 102'
   :mood==='angry'?'M52 108 Q70 94 88 108':mood==='happy'?'M50 100 Q70 122 90 100':'M54 106 L86 106';
 let eyes;
 if(p.id==='user'&&mood==='happy')
   eyes='<text x="38" y="90" font-size="24">⭐</text><text x="78" y="90" font-size="24">⭐</text>';
 else if(p.id==='geek'&&mood==='angry') /* eye-roll */
   eyes='<circle cx="50" cy="76" r="5" fill="#222"/><circle cx="90" cy="76" r="5" fill="#222"/><path d="M40 88 L60 88 M80 88 L100 88" stroke="#222" stroke-width="4" stroke-linecap="round"/>';
 else if(mood==='angry')
   eyes='<circle cx="50" cy="80" r="5" fill="#222"/><circle cx="90" cy="80" r="5" fill="#222"/>';
 else if(mood==='happy')
   eyes='<path d="M40 82 Q50 72 60 82 M80 82 Q90 72 100 82" stroke="#222" stroke-width="5" fill="none" stroke-linecap="round"/>';
 else
   eyes='<circle cx="50" cy="80" r="6" fill="#222"/><circle cx="90" cy="80" r="6" fill="#222"/><path d="M40 72 L60 72 M80 72 L100 72" stroke="#222" stroke-width="4" stroke-linecap="round"/>';
 const extra=mood==='angry'?'<text x="104" y="40" font-size="26">💢</text>'
   +(p.id==='boss'?'<rect x="14" y="132" width="112" height="10" rx="4" fill="#7a4a2e"/><text x="96" y="128" font-size="24">👊</text>'
     :'<path d="M24 66 q-6 12 0 18 q6-6 0-18" fill="#6ec6ff"/>')
  :mood==='happy'?'<text x="102" y="38" font-size="22">✨</text><ellipse cx="36" cy="98" rx="9" ry="5" fill="#ffb3ab" opacity=".8"/><ellipse cx="104" cy="98" rx="9" ry="5" fill="#ffb3ab" opacity=".8"/>'
   +(p.id==='boss'?'<text x="100" y="122" font-size="26">💵</text>':p.id==='geek'?'<text x="98" y="66" font-size="20">👆</text>':'')
  :(p.id==='boss'?'<path d="M110 60 q-6 12 0 18 q6-6 0-18" fill="#6ec6ff"/><text x="100" y="124" font-size="20">🧮</text>':'');
 let top='',body='';
 if(p.id==='user'){ /* round face, hood, hugging phone */
  top='<path d="M16 96 Q8 18 70 12 Q132 18 124 96 L108 96 Q112 34 70 30 Q28 34 32 96Z" fill="#e8912d"/>'
     +'<path d="M28 52 L36 24 L48 40 L58 18 L70 38 L84 20 L92 40 L104 28 L112 52 Q70 32 28 52Z" fill="#2b2b3a"/>';
  body='<path d="M22 140 Q70 112 118 140 L118 150 L22 150Z" fill="#1f9e9a"/>'
     +'<rect x="92" y="94" width="32" height="52" rx="6" fill="#222" transform="rotate(10 108 120)"/>'
     +'<rect x="97" y="101" width="22" height="36" rx="3" fill="#bfe9ff" transform="rotate(10 108 120)"/>'
     +(mood==='happy'?'<text x="100" y="128" font-size="16" transform="rotate(10 108 120)">✓</text>'
       :'<text x="101" y="128" font-size="17" font-weight="900" fill="#e5484d" transform="rotate(10 108 120)">✕</text>');
 }else if(p.id==='geek'){ /* green code, dark circles, keyboard, thermos */
  top='<path d="M26 54 Q24 14 70 14 Q116 14 114 54 L104 54 Q106 28 70 28 Q34 28 36 54Z" fill="#3a3a4a"/>'
     +'<path d="M20 78 Q16 30 70 26 Q124 30 120 78" stroke="#222" stroke-width="9" fill="none"/>'
     +'<rect x="12" y="70" width="20" height="34" rx="9" fill="#222"/><rect x="108" y="70" width="20" height="34" rx="9" fill="#222"/>'
     +'<rect x="16" y="78" width="12" height="18" rx="6" fill="#39ff6a"/><rect x="112" y="78" width="12" height="18" rx="6" fill="#39ff6a"/>';
  body='<path d="M20 140 Q70 112 120 140 L120 150 L20 150Z" fill="#2e2e3e"/>'
     +'<rect x="34" y="128" width="72" height="17" rx="4" fill="#1c1c26"/>'
     +'<g fill="#39ff6a">'+Array.from({length:12},(_,i)=>`<rect x="${39+(i%6)*11}" y="${132+Math.floor(i/6)*7}" width="8" height="4.5" rx="1.5"/>`).join('')+'</g>'
     +'<rect x="112" y="112" width="15" height="30" rx="5" fill="#c22e33"/><rect x="115" y="106" width="9" height="8" rx="2" fill="#8a1f24"/>'
     +'<g fill="#8a7a66">'+Array.from({length:14},(_,i)=>`<circle cx="${48+(i%7)*8}" cy="${116+Math.floor(i/7)*7}" r="1.8"/>`).join('')+'</g>'
     +'<ellipse cx="50" cy="92" rx="11" ry="4.5" fill="#5a4a6b" opacity=".55"/><ellipse cx="90" cy="92" rx="11" ry="4.5" fill="#5a4a6b" opacity=".55"/>';
 }else{ /* gold chain, shades on head (never dropped), floral shirt, bill */
  top='<path d="M28 50 Q30 12 72 12 Q112 14 112 50 Q92 30 60 34 Q38 38 28 50Z" fill="#14141c"/>'
     +'<g transform="rotate(-7 70 26)"><rect x="30" y="16" width="34" height="17" rx="8" fill="#14141c" stroke="#ffc400" stroke-width="2.5"/><rect x="76" y="16" width="34" height="17" rx="8" fill="#14141c" stroke="#ffc400" stroke-width="2.5"/><rect x="62" y="22" width="16" height="5" fill="#ffc400"/></g>';
  body='<path d="M18 140 Q70 110 122 140 L122 150 L18 150Z" fill="#c94f7c"/>'
     +'<g font-size="13"><text x="30" y="140">🌺</text><text x="92" y="138">🌼</text><text x="58" y="148">🌺</text></g>'
     +'<path d="M56 122 L70 140 L84 122 L76 118 L70 128 L64 118Z" fill="#fff"/>'
     +'<g fill="none" stroke="#ffc400" stroke-width="10">'+[0,1,2].map(i=>`<path d="M${36+i*5} ${114+i*8} Q70 ${146+i*8} ${104-i*5} ${114+i*8}"/>`).join('')+'</g>'
     +'<circle cx="70" cy="146" r="8" fill="#ffc400" stroke="#b8860b" stroke-width="2"/><text x="64" y="151" font-size="11" font-weight="900" fill="#7a5200">¥</text>';
 }
 const glasses=p.id==='geek'
  ?'<rect x="32" y="64" width="36" height="30" rx="7" fill="rgba(20,60,30,.88)" stroke="#39ff6a" stroke-width="3.5"/>'
   +'<rect x="72" y="64" width="36" height="30" rx="7" fill="rgba(20,60,30,.88)" stroke="#39ff6a" stroke-width="3.5"/>'
   +'<path d="M68 76 L72 76" stroke="#39ff6a" stroke-width="4"/>'
   +'<text x="37" y="80" font-size="11" font-family="monospace" fill="#39ff6a">&gt;_</text><text x="37" y="92" font-size="9" font-family="monospace" fill="#39ff6a">ok</text>'
   +'<text x="77" y="80" font-size="11" font-family="monospace" fill="#39ff6a">▓▓</text><text x="77" y="92" font-size="9" font-family="monospace" fill="#39ff6a">run</text>'
  :'';
 const tooth=p.id==='boss'&&mood!=='angry'?'<rect x="74" y="104" width="9" height="9" fill="#ffc400" stroke="#b8860b"/>':'';
 return `<svg viewBox="0 0 140 150">
  <ellipse cx="70" cy="82" rx="46" ry="50" fill="${p.skin}"/>
  <ellipse cx="24" cy="84" rx="8" ry="12" fill="${p.skin}"/><ellipse cx="116" cy="84" rx="8" ry="12" fill="${p.skin}"/>
  ${body}${top}
  <path d="${brow}" stroke="#222" stroke-width="5.5" fill="none" stroke-linecap="round"/>
  ${p.id==='geek'?'':eyes}${glasses}
  <path d="M70 84 Q76 94 69 97" stroke="#c98a5a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="${mouth}" stroke="#7a3b1e" stroke-width="5.5" fill="${mood==='happy'?'#8a3b2e':'none'}" stroke-linecap="round"/>
  ${tooth}${extra}</svg>`;
}

function barHTML(p){
 const sh=shares(p);
 const lab=id=>id==='undecided'?UI.undecided:(id===st.player?UI.you+' ':'')+CFG.factions[id].name;
 return `<div class="barWrap" data-seg="${p.id}"><div class="bar">${sh.map(s=>`<i data-id="${s.id}" class="${s.id===st.player?'me':''}" style="width:${s.v}%;background:${COL[s.id]};--segCol:${COL[s.id]}">${s.v>=11?Math.round(s.v)+'%':''}</i>`).join('')}</div>
 <div class="barLab">${sh.map(s=>`<span class="namePct ${s.id===st.player?'me':''}" data-lab="${s.id}"><span class="npName">${s.id==='undecided'?'':CFG.factions[s.id].emoji+' '}${lab(s.id)}</span><span class="npVal"><b data-val>${s.v.toFixed(1)}%</b>${s.id===st.player?'<span class="trend" data-trend></span>':''}</span></span>`).join('')}</div></div>`;
}


function updateBars(){
 for(const p of PEOPLE){
   const sh=shares(p),mine=sh.find(s=>s.id===st.player).v;
   const hist=segHist[p.id]||(segHist[p.id]=[]);
   if(!hist.length||flowClock-hist[hist.length-1].t>=0.1)hist.push({t:flowClock,v:mine});
   while(hist.length&&hist[0].t<flowClock-11)hist.shift();
   const ago10=[...hist].reverse().find(h=>h.t<=flowClock-9)||hist[0];
   const ago1=[...hist].reverse().find(h=>h.t<=flowClock-0.9);
   const trend=ago10&&flowClock-ago10.t>2?mine-ago10.v:0;
   const live=ago1&&Math.abs(mine-ago1.v)>0.03;
   document.querySelectorAll(`.barWrap[data-seg="${p.id}"]`).forEach(wrap=>{
     for(const s of sh){
       const seg=wrap.querySelector(`i[data-id="${s.id}"]`);
       if(seg){seg.style.width=s.v+'%';seg.textContent=s.v>=11?Math.round(s.v)+'%':'';
         seg.classList.toggle('live',s.id===st.player&&!!live);}
       const lab=wrap.querySelector(`[data-lab="${s.id}"] [data-val]`);
       if(lab)lab.textContent=s.v.toFixed(1)+'%';
     }
     const tr=wrap.querySelector('[data-trend]');
     if(tr){tr.textContent=trend>0.05?'▲':trend<-0.05?'▼':'';
       tr.className='trend '+(trend>0.05?'up':trend<-0.05?'down':'');}
   });
 }
}

function moodTagHTML(p,mood){return chillOf(p)
 ?`<span class="moodTag m-chill">${UI.chillTag}</span>`
 :`<span class="moodTag m-${mood}">${MOOD_TXT[MOODS.indexOf(mood)]}</span>`;}

function slicePath(a0,a1){
 const cx=40,cy=40,r=34;
 if(a1-a0>=359.99)return `M${cx-r} ${cy} a${r} ${r} 0 1 0 ${2*r} 0 a${r} ${r} 0 1 0 ${-2*r} 0`;
 const pt=a=>[cx+r*Math.cos(a*Math.PI/180),cy+r*Math.sin(a*Math.PI/180)];
 const [x0,y0]=pt(a0),[x1,y1]=pt(a1);
 return `M${cx} ${cy} L${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
}
function paintPie(){
 if(!st||!disp)return;
 const tot=E.FIDS.reduce((sum,id)=>sum+Math.max(0,disp.sup[id]),0)+Math.max(0,disp.und)||1;
 let a=-90;
 for(const id of [...E.FIDS,'undecided']){
   const v=Math.max(0,id==='undecided'?disp.und:disp.sup[id])/tot*100;
   const el=document.getElementById('pie-'+id);
   if(el){el.setAttribute('d',v<=0.01?'':slicePath(a,a+v*3.6));
     el.classList.toggle('me',id===st.player);}
   a+=v*3.6;
 }
 const r=37.2,pt=deg=>[40+r*Math.cos(deg*Math.PI/180),40+r*Math.sin(deg*Math.PI/180)];
 const [dx0,dy0]=pt(81),[dx1,dy1]=pt(99); /* 饼底红弧=死线5%弧长, 不标数字 */
 const arc=$('#pieDeath');
 if(arc)arc.setAttribute('d',`M${dx0.toFixed(2)} ${dy0.toFixed(2)} A${r} ${r} 0 0 1 ${dx1.toFixed(2)} ${dy1.toFixed(2)}`);
 const f=st.factions[st.player];
 /* 总份额与三人群条/饼切片/图例同源disp同tick(原读引擎瞬时值=三账, 各群升总不升病根之一) */
 const totals=aggNorm(disp);
 if(!$('#pieShareVal'))$('#pieShare').innerHTML=`<span class="npName">${UI.yourSlice}</span><span class="npVal" id="pieShareVal"></span>`;
 setText($('#pieShareVal'),fmt(totals[st.player])+'%');
 setText($('#clock'),UI.clock(mmss(st.t),fmt(f.peak)));
 /* 三台阶横条: 无数字, 段内填满进度, 跳档气氛收紧 */
 const sb=$('#stageBar');
 if(sb){const stage=E.stageAt(st.t);
   sb.className=stage===2?'tight3':stage===1?'tight2':'';
   sb.querySelectorAll('i b').forEach((b,i)=>{
     const start=i*60,frac=Math.max(0,Math.min(1,(st.t-start)/60));
     b.style.width=(frac*100).toFixed(1)+'%';});}
 if(!$('#pieLegend').children.length)
   $('#pieLegend').innerHTML=[...E.FIDS,'undecided'].map(id=>
     `<span class="namePct ${id===st.player?'me':''}"><span class="npName"><i style="background:${COL[id]}"></i>${id==='undecided'?UI.undecided:id===st.player?UI.you:CFG.factions[id].name}</span><span class="npVal" data-leg="${id}"></span></span>`).join('');
 for(const id of[...E.FIDS,'undecided']){
   const el=document.querySelector(`[data-leg="${id}"]`);
   setText(el,totals[id].toFixed(1)+'%');}
 $('#pieWrap').classList.toggle('low',totals[st.player]<CFG.share.lowShare);
 $('#pieWrap').classList.toggle('chillFlash',PEOPLE.some(pp=>chillOf(pp)));
 /* 警报/低份额/任一冷脸: 木板抖+红光+总份额红; 全解除即停 */
 $('#pieWrap').classList.toggle('alert',!!st.warn
   ||totals[st.player]<CFG.share.lowShare||PEOPLE.some(pp=>chillOf(pp)));
}
/* 第四观察者仓库: 箱堆随负担长, 过线变色抖动(不说明阈值), 大扫除直接止漏 */
let lastPileKey='';
function paintWarehouse(){
 const el=$('#warehouse');if(!el||!started)return;
 const f=st.factions[st.player],b=dispBurden===null?E.burden(st,f):dispBurden;
 const boxesF=Math.max(0,Math.min(24,b/2.5)),boxes=Math.floor(boxesF);
 const why=cantReason('refactor');
 const cls=b>=30?'danger':b>=22?'hot':'';
 const word=UI.wareWord(b);
 /* 原地更新不重建: AP变化不再换掉大扫除按钮(按住点击目标不脱离文档) */
 if(!$('#sweepBtn')){
   el.innerHTML=`<div class="pile" id="pile"></div>
  <div class="info"><h2>${UI.warehouse}</h2><div class="who" id="wareWho"></div>
  <span class="moodTag" id="wareTag"></span></div>
  <button id="sweepBtn">${UI.sweep}<small id="sweepSub"></small></button>`;
   el.onclick=openDrawer;
   $('#sweepBtn').onclick=e=>{e.stopPropagation();warehouseSweep();};
   lastPileKey='';
 }
 const key=boxes+'|'+cls+'|'+Math.round((boxesF-boxes)*4);
 if(key!==lastPileKey){lastPileKey=key;
   const frac=boxesF-boxes;
   $('#pile').innerHTML=(('<span class="box '+cls+'"></span>').repeat(boxes)
     +(frac>0.08&&boxes<24?`<span class="box ${cls}" style="transform:scaleY(${frac.toFixed(2)});transform-origin:bottom;opacity:${(0.35+0.65*frac).toFixed(2)}"></span>`:''))
     ||`<span style="font-size:12px;font-weight:800;color:#8a6a42">${UI.emptyPile}</span>`;}
 const over=E.overloaded(st,f);
 /* 仓翻横幅: 翻全程常驻顶栏下(非toast), 解除/终局整撤; 文案用批句 wareTagOver */
 const ob=$('#overBanner');
 if(ob){ob.classList.toggle('on',over&&!st.over);setText(ob,UI.wareTagOver);}
 setText($('#wareWho'),over?UI.wareOver:word);
 const tag=$('#wareTag');
 tag.className='moodTag '+(over||b>=30?'m-angry':b>=16?'m-meh':'m-happy');
 setText(tag,over?UI.wareTagOver:b>=30?UI.wareTagDanger:b>=16?UI.wareTagMeh:UI.wareTagHappy);
 el.classList.toggle('alert',b>=30); /* 仓库红档抖+红光, 扫回红档下即停 */
 $('#sweepBtn').disabled=!!why;
 $('#sweepBtn').classList.toggle('sweepHot',over&&!why); /* 过载高亮扫解, 解除撤 */
 setHTML($('#sweepSub'),why===UI.cant.refactor?why:priceText('refactor'));
}

function apDisplayVal(){return apShown!==null?apShown:st.factions[st.player].ap;}
function apFilFrac(){
 const f=st.factions[st.player];
 if(f.ap>=CFG.apCap)return 1; /* 满格细丝停满暂停 */
 return Math.min(1,Math.max(0,f.apProg+E.apRegenRate(st,f)*acc));
}
function paintTop(){
 const f=st.factions[st.player];
 const apVal=apDisplayVal(),full=f.ap>=CFG.apCap;
 /* 顶栏原地更新不重建DOM: 每tick换掉战况按钮会让按住的点击目标脱离文档 */
 if(!$('#warBtn')){
   $('#top').innerHTML=`<b>${UI.title}</b>
  <span class="pill apPill" id="apPill">⚡ <span id="apNum"></span><span id="apFull"></span><span class="apFil"><i id="apFilFill"></i></span></span>
  <span class="pill">💰 <span id="fundNum"></span></span>
  <button id="warBtn">${UI.warBtn}</button>`;
   $('#warBtn').onclick=openDrawer;
 }
 $('#apPill').classList.toggle('full',full);
 $('#apNum').textContent=apVal;
 setText($('#apFull'),full?UI.full:'');
 $('#apFilFill').style.width=(apFilFrac()*100).toFixed(1)+'%';
 $('#fundNum').textContent=Math.floor(dispFunds===null?disp.funds:dispFunds);
 paintPie();paintWarehouse();
 setText($('#hint'),st.warn?WARN_HINT[Math.floor(st.warn.until)%WARN_HINT.length]
   :f.support<CFG.share.lowShare?UI.lowHint:UI.hint);
}
/* 落点弹: 计数脉冲 + ⚡️+1浮起(逐个, 不糊成+3) */
function popAp(still){
 const pill=$('#apPill');if(!pill)return;
 pill.classList.remove('roll');void pill.offsetWidth;pill.classList.add('roll');
 const r=pill.getBoundingClientRect(),el=document.createElement('div');
 el.className='apPlus'+(still?' still':'');el.textContent='⚡️+1';
 el.style.left=(r.left-44+Math.random()*10-5)+'px'; /* 顶栏与饼图行空档, 不压计数 */
 el.style.top=(still?r.bottom-14:r.bottom+2)+'px';
 document.body.appendChild(el);
 if(!still)nextFrame(()=>{el.style.top=(r.bottom-30)+'px';
   el.style.opacity='0';el.style.transform='scale(1.25)';});
 schedule(still?60000:850,()=>el.remove());
}
/* 细丝逐帧走(计时进度含未落tick的acc), 计数与引擎整数同步(连弹中除外) */
function updateApFilament(){
 const fill=$('#apFilFill');if(!fill||!started)return;
 fill.style.width=(apFilFrac()*100).toFixed(1)+'%';
 if(apShown===null){const n=$('#apNum');
   if(n&&n.textContent!=String(st.factions[st.player].ap))paintTop();}
}
let lastTickerKey=null;
function renderTicker(){
 const x=st.feed[0];
 const key=x?x.t+'|'+x.key+'|'+x.seq:'';
 if(key===lastTickerKey)return; /* 差分: 江湖没新话不重绘 */
 lastTickerKey=key;
 $('#ticker').innerHTML=x?`<b>${UI.jianghu}</b> [${mmss(x.t)}] ${esc(COPY.feedText(x,CFG))}`
  :`<b>${UI.jianghu}</b> ${UI.jianghuQuiet}`;
}
function renderCards(bind=true){
 $('#cards').innerHTML=PEOPLE.map(p=>{
  const mood=moodOf(p),teaser=complaints(p)[0].say;
  const pkt=p.id==='boss'&&st.factions[st.player].packet;
  return `<article class="card${chillOf(p)?' chill alert':''}" data-id="${p.id}" data-mood="${mood}" data-chill="${chillOf(p)||''}">${barHTML(p)}
   <div class="row"><div class="face" id="face-${p.id}">${faceSVG(p,mood)}</div>
    <div class="info"><h2>${p.name}</h2><div class="who">${p.who}</div>
    <div class="teaser${dissatisfied(p)?'':' quiet'}">“${esc(teaser)}”</div>
    ${moodTagHTML(p,mood)}</div></div>
   ${pkt?`<button id="packet">${UI.packet(pkt.amt)}</button>`:''}
   <div class="go">›</div></article>`;}).join('');
 lastPacket=!!st.factions[st.player].packet;
 if(bind)document.querySelectorAll('.card').forEach(c=>c.onclick=()=>openSheet(c.dataset.id));
 updateBars();
 bindPacket();
}
let lastPacket=false;
function updateCardsDynamic(){
 const pkt=!!st.factions[st.player].packet;
 if(pkt!==lastPacket){ /* 红包出现/消失只增删按钮, 不重建三卡丢点击 */
   lastPacket=pkt;
   const boss=document.querySelector('.card[data-id="boss"]');
   if(pkt&&boss&&!$('#packet')){
     const b=document.createElement('button');b.id='packet';
     b.textContent=UI.packet(st.factions[st.player].packet.amt);
     boss.appendChild(b);bindPacket();
   }else if(!pkt&&$('#packet'))$('#packet').remove();
 }
 for(const p of PEOPLE){
   const card=document.querySelector(`.card[data-id="${p.id}"]`);if(!card)continue;
   const mood=moodOf(p),chill=chillOf(p)||'';
   if(card.dataset.mood!==mood||card.dataset.chill!==chill){
     card.dataset.mood=mood;card.dataset.chill=chill;
     card.classList.toggle('chill',!!chill);
     card.classList.toggle('alert',!!chill); /* 冷脸解除即停抖停红 */
     const face=card.querySelector('.face');if(face)face.innerHTML=faceSVG(p,mood);
     const tag=card.querySelector('.moodTag');
     if(tag)tag.outerHTML=moodTagHTML(p,mood);}
   const teaser=card.querySelector('.teaser'),txt='“'+complaints(p)[0].say+'”';
   if(teaser){if(teaser.textContent!==txt)teaser.textContent=txt;
     teaser.classList.toggle('quiet',!dissatisfied(p));}
 }
 updateBars();paintPie();paintWarehouse();
}

function bubbleHTML(p,b){
 const done=doneSet.has(`${win40()}:${p.id}:${b.say}`);
 let why='',price='';
 try{why=done?'':cantReason(b.act);}catch(err){why='';}
 try{price=done?'':priceText(b.act);}catch(err){price='';}
 return `<div class="bubble ${b.hot?'hot':''} ${done?'done':''}" data-say="${esc(b.say)}">
  <div class="say">${b.hot?`<span class="hotTag">${UI.hotTag}</span>`:''}“${done?UI.doneSay:esc(b.say)}”</div>
  <button class="fix" data-act="${b.act}" data-fix="${esc(b.fix)}" ${done||why?'disabled':''}>
   ${done?UI.doneBtn:esc(b.fix)}<small>${price}</small></button></div>`;
}
/* 分段降级: 任一段/任一气泡抛错只丢那段, 整窗不空(Takuma空窗教训) */
function sheetHTML(p){
 const part=(name,fn,fb)=>{try{return fn();}
   catch(err){return fb;}};
 const mood=part('mood',()=>moodOf(p),'meh');
 const bubbles=part('complaints',()=>complaints(p).map(b=>
   part('bubble:'+b.act,()=>bubbleHTML(p,b),
     `<div class="bubble" data-say="${esc(b.say)}"><div class="say">“${esc(b.say)}”</div>`
     +`<button class="fix" data-act="${b.act}" data-fix="${esc(b.fix)}">${esc(b.fix)}</button></div>`)).join(''),
   '');
 return `<div class="head"><div class="face" id="sheetFace">${part('face',()=>faceSVG(p,mood),'')}</div>
   <div class="headTxt"><h2>${UI.sheetTitle(p.name)}</h2><div class="sub">${UI.sheetSub}</div>
   ${part('moodTag',()=>moodTagHTML(p,mood),'')}</div>
   <button id="closeBtn">✕</button></div>
  <div id="sheetBar">${part('bar',()=>barHTML(p),'')}</div>
  <div class="bubbles">${bubbles}</div>`;
}

function flyToBar(text,fromRect,target,floatTxt){
 if(!target)return;
 const chip=document.createElement('div');chip.className='flyChip';
 chip.textContent='💬 '+text;
 chip.style.left=fromRect.left+'px';chip.style.top=fromRect.top+'px';
 document.body.appendChild(chip);
 const tr=target.getBoundingClientRect();
 const inSheet=!!target.closest('#sheet');
 /* 轨迹避标题: 落点在条下沿从下方撞入, 弧线下沉, 全程不进菜单标题区 */
 const destX=Math.min(Math.max(8,tr.left+tr.width*0.32-chip.offsetWidth/2),
   Math.max(8,innerWidth-chip.offsetWidth-8));
 const destY=inSheet?tr.bottom+4:tr.top+tr.height/2-12;
 const sx=fromRect.left,sy=fromRect.top;
 const cx=(sx+destX)/2,cy=Math.max(sy,destY)+26; /* 控制点下沉, 弧线绕开标题 */
 const pt=t=>{const u=1-t;return{x:u*u*sx+2*u*t*cx+t*t*destX,
   y:u*u*sy+2*u*t*cy+t*t*destY};};
 /* 飞饼图/仓库必经标题区时标题让位淡出, 落点后恢复 */
 const sheet=$('#sheet'),head=sheet.querySelector('.head');
 const crossesTitle=sheet.classList.contains('on')&&head&&destY<head.getBoundingClientRect().bottom;
 if(crossesTitle)sheet.classList.add('yieldHead');
 if(freezeFly){ /* 评审摆拍: 停在半途 */
   const p=pt(flyFrac);
   chip.style.left=p.x+'px';chip.style.top=p.y+'px';
   chip.style.transform='scale(.92) rotate(-2deg)';
   return;
 }
 const t0=clockMs; /* 单一时钟逐帧飞, 不用 WAAPI 旁路时钟 */
 const stepFly=()=>{
   const t=Math.min(1,(clockMs-t0)/500),p=pt(t);
   chip.style.left=p.x+'px';chip.style.top=p.y+'px';
   chip.style.transform=`scale(${1-.28*t}) rotate(${-2*t}deg)`;
   chip.style.opacity=String(1-.75*t);
   if(t<1){nextFrame(stepFly);return;}
   chip.remove();sheet.classList.remove('yieldHead');
   const wrap=target.closest('.barWrap')||target;
   wrap.classList.remove('hit');void wrap.offsetWidth;wrap.classList.add('hit');
   floatNote(target,floatTxt,inSheet);
 };
 nextFrame(stepFly);
}
function floatNote(el,txt,below){
 const r=el.getBoundingClientRect(),ft=document.createElement('div');
 ft.className='floatTxt';ft.textContent=txt;ft.style.color='#2f9e44';
 if(below){ /* 菜单内浮字从条下升到条面, 不压标题 */
   ft.style.left=(r.left+r.width*0.3)+'px';ft.style.top=(r.bottom+8)+'px';
   document.body.appendChild(ft);
   nextFrame(()=>{ft.style.top=(r.bottom-30)+'px';ft.style.opacity='0';});
 }else{
   ft.style.left=(r.left-30)+'px';ft.style.top=(r.top-16)+'px';document.body.appendChild(ft);
   nextFrame(()=>{ft.style.top=(r.top-78)+'px';ft.style.opacity='0';});
 }
 schedule(1050,()=>ft.remove());
}
/* 抽屉新战况(唯一UI变体): 简气泡 + 快账, 别数据腔; 部落移·江湖留显式——
   无部落视觉/命名, 江湖快讯整段保留. */
function openDrawer(){
 const f=st.factions[st.player],fc=CFG.factions[st.player];
 const bubbles=[UI.drawerBubbleYou(fmt(f.support)),
  ...E.FIDS.filter(id=>id!==st.player).map(id=>
    UI.drawerBubbleRival(CFG.factions[id].name,fmt(st.factions[id].support))),
  UI.drawerBubbleUnd(fmt(st.undecided)),
  UI.drawerBubbleWare(UI.wareWord(E.burden(st,f)))];
 const rows=['protocol','feature','platform','compat'].map(t=>{
  const items=f.items.filter(i=>i.type===t);if(!items.length)return'';
  return `<div class="kv"><span>${UI.itemKind[t]} × ${items.length}</span></div>`;
 }).join('');
 $('#drawer').innerHTML=`<button class="x" id="drawerX">✕</button>
  <h3>${UI.drawerTitle}</h3>
  <div class="bubbles">${bubbles.map(b=>
   `<div class="bubble"><div class="say">${esc(b)}</div></div>`).join('')}</div>
  <h3>${UI.drawerQuick} · ${fc.emoji} ${fc.name}</h3>
  <div class="kv namePct me"><span class="npName">${UI.drawerYou(fc.emoji,fc.name)}</span><span class="npVal">${fmt(f.support)}%</span></div>
  <div class="kv namePct"><span class="npName">${UI.drawerAlive}</span><span class="npVal">${mmss(st.t)} · ${fmt(f.peak)}%</span></div>
  ${E.FIDS.filter(id=>id!==st.player).map(id=>`<div class="kv namePct"><span class="npName">${CFG.factions[id].emoji} ${CFG.factions[id].name}${st.factions[id].out?UI.drawerCool:''}</span><span class="npVal">${fmt(st.factions[id].support)}%</span></div>`).join('')}
  <div class="kv namePct"><span class="npName">${UI.undecided}</span><span class="npVal">${fmt(st.undecided)}%</span></div>
  <div class="kv"><span>⚡ / 💰</span><b>⚡${f.ap} · 💰${Math.floor(f.funds)}</b></div>
  ${rows}
  <h3>${UI.drawerItems}</h3><div class="chips">${f.items.map(i=>`<span>${UI.itemIcon[i.type]} ${esc(COPY.itemLabel(i))}${i.identified?UI.identified:''}</span>`).join('')||UI.drawerEmpty}</div>
  <h3>${UI.jianghuFeed}</h3><div class="feed">${st.feed.slice(0,16).map(x=>
   `<div class="${x.kind==='event'?'ev':''}">[${mmss(x.t)}] ${esc(COPY.feedText(x,CFG))}</div>`).join('')||`<div>${UI.jianghuCalm}</div>`}</div>`;
 $('#drawer').classList.add('on');
 $('#drawerX').onclick=()=>$('#drawer').classList.remove('on');
}
function showBanner(type){
 const pool=BANNER[type];if(!pool)return;
 const b=pickRot(pool);
 const el=$('#banner');el.innerHTML=`${b[0]}<small>${b[1]}</small>`;
 el.classList.add('on');
 cancelSchedule(bannerTimer);bannerTimer=schedule(4200,()=>el.classList.remove('on'));
}
function popBubble(cls,text,seg,sticky){
 const el=document.createElement('div');el.className=cls;el.textContent=text;
 const face=seg?$('#face-'+seg):null;
 if(face){ /* anchor over the lower face, clear of the card title/who line */
   const r=face.getBoundingClientRect();
   el.style.left='18px';
   el.style.top=Math.max(152,Math.min(r.top+52,innerHeight-118))+'px';
 }else{ /* unanchored: bottom toast above the ticker, clear of titles */
   el.style.left='18px';
   el.style.bottom='calc(88px + env(safe-area-inset-bottom,0px))';
 }
 document.body.appendChild(el);
 if(!sticky){
   schedule(2600,()=>{el.style.opacity='0';el.style.transform='translateY(-14px)';});
   schedule(3200,()=>el.remove());
 }
}

function showResult(){
 const f=st.factions[st.player];
 const clear=st.winReason==='clear';
 const rec=JSON.parse(localStorage.getItem('sancore-live-record')||'{"t":0,"peak":0,"clears":0}');
 const isRec=st.t>rec.t;
 if(clear&&!st._clearCounted){st._clearCounted=true;rec.clears=(rec.clears||0)+1;}
 if(isRec||clear)localStorage.setItem('sancore-live-record',
   JSON.stringify({t:Math.max(rec.t||0,Math.round(st.t)),peak:Math.round(f.peak),clears:rec.clears||0}));
 const score=Math.round(st.t+f.peak);
 /* 终局饼: 你那块缩没了, 对手变大, 观望只剩小头; 流向账本说清被谁吃掉 */
 const tot=E.FIDS.reduce((sum,id)=>sum+Math.max(0,st.factions[id].support),0)+Math.max(0,st.undecided)||1;
 let a=-90;const slices=[...E.FIDS,'undecided'].map(id=>{
   const v=Math.max(0,id==='undecided'?st.undecided:st.factions[id].support)/tot*100;
   const d=v<=0.01?'':slicePath(a,a+v*3.6);a+=v*3.6;
   return {id,v,d};});
 const fl=st.flow?.[st.player]||{out:0,toRivals:0,byRival:{}};
 const eater=Object.entries(fl.byRival).sort((x,y)=>y[1]-x[1])[0];
 const eaterTxt=eater&&fl.out>0
   ?UI.resultEater(Math.round(100*fl.toRivals/fl.out),CFG.factions[eater[0]].emoji,CFG.factions[eater[0]].name)
   :UI.resultNoEater;
 $('#result').innerHTML=`<div class="card2"><div style="font-size:${clear?52:36}px">${clear?'🎉🏆🎉':'🥶'}</div>
  <h2${clear?' style="font-size:30px"':''}>${clear?UI.resultClearTitle:UI.resultTitle}</h2>
  <svg viewBox="0 0 80 80" style="width:118px;height:118px">${slices.map(x=>
    `<path d="${x.d}" fill="${COL[x.id]}" stroke="${x.id===st.player?'#fff8e8':'#54341a'}" stroke-width="${x.id===st.player?4.2:1.6}" style="${x.id===st.player?`filter:drop-shadow(0 0 3.5px ${COL[x.id]})`:''}"/>`).join('')}
    <circle cx="40" cy="40" r="12.5" fill="#54341a" stroke="#ffd75e" stroke-width="2"/></svg>
  <div class="pieLegend2">${slices.map(x=>
    `<span class="namePct ${x.id===st.player?'me':''}"><span class="npName"><i style="background:${COL[x.id]}"></i>${x.id==='undecided'?UI.undecided:(x.id===st.player?UI.you+' ':'')+CFG.factions[x.id].name}</span><span class="npVal">${x.v.toFixed(1)}%</span></span>`).join('')}</div>
  <p style="font-size:17px;font-weight:900;margin:10px 0 4px">${UI.resultAlive(mmss(st.t),fmt(f.peak))} · ${UI.resultScore(score)}</p>
  <p style="color:#6b6350;font-size:13px;margin:4px 0">${clear?UI.resultClearLine:eaterTxt}<br>
  ${clear?UI.resultClears(rec.clears||0):isRec?UI.resultRecord:UI.resultNear(mmss(rec.t),rec.peak)}</p>
  <button onclick="location.reload()">${clear?UI.resultClearAgain:UI.resultAgain}</button></div>`;
 $('#result').classList.add('on');
}

function renderPick(){
 /* 开始只留阵营三卡(Takuma): 人群全隐藏不渲染, 顶栏/饼图/底栏CSS隐藏 */
 document.body.classList.add('pickMode');
 st=E.newGame('rprx',42);initFlows();disp=targets();started=false;
 $('#cards').innerHTML='';
 $('#pick').innerHTML=`<div class="sheet"><h1>${UI.pickTitle}</h1>
 <div class="sub">${UI.pickSub}</div>
 ${E.FIDS.map(id=>{const f=CFG.factions[id];return `<button class="pick" data-pick="${id}">
  <span class="ava">${f.emoji}</span><span><b>${f.name}</b><span class="tag" style="background:${COL[id]}">${f.tag}</span>
  <span class="core"> ${f.core}</span><p>${f.desc}</p></span><span class="startGo">${UI.pickGo}</span></button>`;}).join('')}</div>`;
 document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>start(b.dataset.pick));
}
