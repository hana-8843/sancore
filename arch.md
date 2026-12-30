# 《三核演义》架构/UI 微重构 — 一页结构图

裁决：轻科技帧不过、不如原版 → 换皮取消，脸保留，style 下线。Takuma 原话护栏：部落移，江湖留。改架构微重构，只动结构不动长相（抽屉除外）。
线上：https://sancore.154.19.43.116.nip.io/（Takuma 复判重构没问题，2026-12-30 根已切重构版 index=live，rt-engine/sim-live 已删；clean2004 诊断已删、输入原生 click）

## 现状（施工后）
- `index.html`=`live.html` 同一壳（CSS+结构）+ cfg/copy/engine/app/render 五模块，根已接重构版
- `engine.js` 纯状态+规则，台词全在 copy.js；旧 rt-engine/sim-live 已删
- 回合版已删：turn/engine/sim 站上彻底删除不归档，根 index 已接实时
- 病：平行账 · 双时钟 · 每 tick 重建 DOM · 文案散在逻辑里

## 目标（数据单向流动）
```
cfg.js（单一CFG真值） ─┐
copy.js（台词数据化） ─┤ 只读
                       ↓
engine.js（纯：状态+规则，不碰DOM/时钟/文案）
  step(state,dt)/act(state,key) → 新状态 + 事件{kind,key,params}
  份额单一分账：人群矩阵为真值，总=加权和派生，无平行账
                       ↓ 状态快照+事件（只读）
app.js（壳·单一时钟：唯一rAF，timescale只在一处 菜单0.25/暂停0/正常1；
        dtGame=dtReal×timescale 固定步长喂引擎；juice同帧时间，根治双时钟；
        输入只翻译成 act()）
                       ↓ 差分指令
render.js（只读差分：DOM一次建好原地更新，不再每tick innerHTML重建；
           事件key→查copy.js渲染）
sim.js 直读 cfg.js + engine.js 真值，无副本无覆盖（浏览器/Node同一份引擎）
```

## 页面收拢
- 唯一壳：`index.html`=实时接根（单版）；`live.html` 同内容别名保旧链，重构后单壳单 rt-engine
- `archive/` 只进 tribe · map · faces · style（tribe-full 随 tribe）；回合不进 archive，站上彻底删（本地隐藏备份，不进仓）
- 唯一 UI 变体：抽屉新战况 = 简气泡 + 快账，别数据腔

## 红线
除抽屉外视觉不动：三张脸 · 支持条 · 木饼 · 仓库箱堆 · 全部 juice 原样。轻科技令牌/细线/圆环一概不用。

## 护栏交接（部落移 · 江湖留，Takuma 原话）
- ✕ 部落视觉清：大陆/地图链 · 篝火 · 帐篷 · 部落剪影（含抽屉里的）· 一切部落素材与命名
- ✓ 江湖文化留：黑话 · 江湖快讯 · 赠礼 · 捧场 · 跑路 · 喝茶 · 投诉气泡的人话
- 承重不净：清部落只清皮，不连带清承重件——三张脸/支持条/木饼/仓库/juice/江湖文案池原样承重
- 抽屉新战况：简气泡 + 快账（谁涨谁跌一句话、账目快扫），别数据腔：不摆机制表、不露阈值速率、不写说明书

## 验收（零漂移）
重构前五基线已实测锁定（`baseline-pre-refactor.txt`，300局/组合，同种子 1000+i*13）：
挂机 35/35/34 · 均衡 143/155/160（P95 213/208/180，峰值51/53/48）· 堆功能 95/93/115 ·
不顾 35/36/35 · 先强后挂 113/114/125 秒；另 escape 逃逸 295/294/300。
重构后五对逐项对账：
存活中位·P95·峰值·终局份额·流向账全零漂移；份额恒等式逐 tick 误差 0；
点卡回归全 OPEN；390 宽截图与现 live 对照（抽屉外无差）。任一漂移停下查因。

## 顺序（已执行）
抽 cfg（零变模拟对）→ copy/引擎纯化（模拟对）→ 单时钟壳+渲染差分（模拟对）→ 页面收拢/archive → 五对对账零漂移 → 预览部署 390 对照 → Takuma 复判重构没问题 → 正式根已替换（rt-engine/sim-live 已删，index=live 单壳）；点卡 rest 根因已修并经 Takuma 真机验收，诊断与证伪防御已清理
