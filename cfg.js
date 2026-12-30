// 《三核演义》单一 CFG 真值 — 数值/价格/阈值/阵营/人群/颜色唯一出处.
// engine.js / sim.js / app.js / render.js 全部直读本文件, 无副本无覆盖.
// 浏览器: window.SancoreCfg; Node: require('./cfg.js').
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
  director: { aiFloor: 8, rebalanceRate: 0.02, biteScale: 2.6, aiGainScale: 0.21,
    // 三台阶通关(Takuma: 难度太大, 一二三分钟各一档, 顶满3分钟通关恭喜;
    // Hana: 终局段废, 换通关): 导演按分钟跳段——段内平+小斜(台阶非坡道),
    // 60/120跳一档, 顶格有限(撤无上限数学必死), 第三档难但好活、容错小非不可能;
    // 180秒未跌破红线即通关胜利, 红线5%仍是唯一死法.
    clearAt: 180,
    stages: [ // [段末秒, 段首强度, 段内小斜(整段增量), 啃咬间隔lo, hi]
      [60,  1.00, 0.05, 15, 23],
      [120, 1.09, 0.09, 19, 28],
      [180, 1.23, 0.12, 16, 23],
    ] },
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
  // 开局表核过——K丁极客开局仅8%低于建议10, RPRY用户12.35, 犬最低22.22;
  // 纯10线模拟均衡/堆零触发、犬/K丁不顾人群不罚(态度仍不管用), 故进线按开局下修且上限18
  // (与骂骂咧咧脸阈值18对齐, 冷脸不违和), 无人开局线下:
  // RPRY用户9.85/11.85 极客18/20 老板17.5/19.5; 犬三人群18/20; K丁用户18/20 极客5.5/7.5 老板11.5/13.5.
  cold: { enterCap: 18, openingDrop: 2.5, exitGap: 2, grace: 4, exitHold: 2 },
  factions: {
    rprx: { name: 'RPRY', core: 'Xray', color: '#e5484d', emoji: '🕶️', tag: '发明家',
      desc: '自研协议又快又便宜，仓库维护最重。',
      mods: { selfdevAp: -2, selfdevGain: 2.5, burdenMul: 1.3 } },
    cat:  { name: '犬は世界', core: 'sing-box', color: '#f5a524', emoji: '🐶', tag: '全能整合',
      desc: '兼容与平台都便宜，膨胀也最快。',
      mods: { compatAp: -1, platformAp: -1, platformGain: 0.75, burdenMul: 1.2 } },
    kt:   { name: 'K丁', core: 'mihomo', color: '#3e9b4f', emoji: '👑', tag: '客户端王',
      desc: '广告转化高，功能落地强，自研偏弱。',
      mods: { adsMul: 1.5, featureGain: 1, burdenMul: 1.0 } },
  },
  // 段内份额表现派生(与回合版一致), 赠礼判定用
  segments: [
    { id: 'user', aff: { rprx: .5,  cat: .9,  kt: 1.85, undecided: .8 } },
    { id: 'geek', aff: { rprx: 2.08, cat: .96, kt: .32,  undecided: .64 } },
    { id: 'boss', aff: { rprx: .8,  cat: 1.92, kt: .56,  undecided: .72 } },
  ],
  segW: { user: .4, geek: .35, boss: .25 }, // 人群加权(单一分账: 总=加权和)
  colors: { rprx: '#e5484d', cat: '#f08c1e', kt: '#2f9e44', undecided: '#9a958c' },
};

const FIDS = Object.keys(CFG.factions);
const api = { CFG, FIDS };
if (typeof module !== 'undefined') module.exports = api;
global.SancoreCfg = api;
})(typeof window !== 'undefined' ? window : globalThis);
