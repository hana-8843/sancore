# 点卡不弹：状态→可见断点证据与回归（2026-12-30）

结论先行：Takuma 真机二图证明输入与 OPEN 逻辑是对的，断在「状态→可见」；
随后他刷新后窗开了但只有兜底标题（普通用户+✕、scrim 正常、按钮空白），
按他状态（1:02、普通用户骂骂咧咧、人群约 12.9、总约 30.7）复现，
**确切抛错点已实锤**（见 §2.1）：含「睡好觉」(act:'rest') 的投诉窗口必抛。
修复三层：修根（rest 别名）+ 分段降级 + 兜底不空带重试，
取证保留（OPEN-ERR / SHEET-partERR / JSERR / HEAL）。Takuma 刷新验不被本文档挡。

## 1. 真机证据（Takuma 二图，diag 环）

字段：`M`=当前菜单人群（逻辑层 cur），`S`=sheet/scrim 的 on/off，
`top`=sheet 顶 / 屏高（≈屏高 = 整张在屏外）。

- 一图 #349–356：战况抽屉 touch/pointer 齐、dist0 dur47 pass，路径好；
  #355 mouseup drawer、#356 click body 是兼容鼠标事件落点漂移，抽屉已开、无害；
  #357 抽屉滚动 pointercancel + sy 变是滚动接管预期。失败卡段在 #349 之前被滚出
  100 环——环已扩 200 + 面板一键复制全缓冲，不再靠截图截断取证。
- 二图 #419–429：card:user pointer/touch 齐、dist0 dur81 pass；
  #424 OPEN-call curBefore:boss，随后 M 翻 user（逻辑层已开）；
  #428 兼容 click 无 CLOSE——同势关、漂移吞 click 两个旧假设正式排除。
  但两图 S 恒 off/off、top 717/757（屏外）：sheet 从没显过。

## 2. 代码审计：OPEN 哪一步能断、为何只有「先 on」不够当案

修前 openSheet 顺序：`cur` 赋值 → `sheetHTML(cur)` 构造 → innerHTML 填充 →
`classList.add('on')` → bind/paint。任何一步在 add('on') 之前抛错，
结果都是 M 已翻、S 恒 off、top 屏外，且当时无 error 捕获、静默无行——
与真机二图逐项吻合。构造链 sheetHTML→moodOf/faceSVG/barHTML/complaints/
bubbleHTML→cantReason/priceText 任一环抛错都够。

### 2.1 确切抛错点（复现定案）

Takuma 状态复现（t=62、总 28.7、人群 mine 12.5、angry）：
complaints 含 `{say:'客服半天不回…', act:'rest', fix:'睡好觉'}`，
`sheetHTML` 抛 `Cannot read properties of undefined (reading 'ap')
at Object.actionCost (engine.js:230)`。
根因：`priceText` 先调 `E.actionCost(st,f,act)` 才判 `act==='rest'`，
而 CFG.actions 只有 `sleep` 没有 `rest`，actionCost 只特判 sleep，
于是 `CFG.actions['rest'].ap` 必抛。含 rest 投诉的窗口（三人 pool + 喝茶 hot
都有睡好觉）开窗必炸；此前合成测 t≈10 窗口无 rest，故假过。
全状态扫（30 种子 × 80 步 × 三人 = 1299 次 sheetHTML）修前 2 错
（seed23 boss t40/41，同错），修后 0 错。
修根：priceText 先判 rest/sleep 再算价；engine actionCost 认 rest 别名
（0 价）且未知键返回不可行动价不抛错。

排除项（证据，非推断）：全代码只有 closeSheet 摘 sheet 的 on，
而它必打 CLOSE 日志并把 cur 置空——真机日志两者都没有；
差分 tick（updateBars/paintPie/paintWarehouse/updateCardsDynamic）逐个查过，
都不碰 sheet 的 class。所以 on 不是被 tick 擦的，至少不在现有代码路径里。

为何「先 on」单独不够：它只覆盖构造/填充抛错这一类；若 on 被别处擦掉
（未知路径）或 bind 抛错连带，仍会不弹。故修复三层：
1. 先置 sheet/scrim `on`，再构造/填充；sheetHTML 分段降级
   （face/bar/每气泡 cant/price 各自 try，坏段只丢那段记 SHEET-partERR）；
   整窗仍抛则降级兜底不空：投诉池直出 4 气泡带按钮 + 重试按钮
   （degradedSheetHTML），记 OPEN-ERR；bind 空安全，bind/paint 抛错记
   OPEN-bindERR 不挡可见。resolve 回填走同一 fillSheet。
2. loop 每帧 `reconcileSheet()` 对账不变式「cur 有值 ⇒ sheet/scrim 必须 on」，
   谁擦了下一帧补回并记 `HEAL-sheet-on`。
3. `window error / unhandledrejection` 进诊断环（JSERR/JSREJ），静默抛错不再无行。

## 3. 可见回归（HKG Chromium 390×844，部署根 diag-20261230-1956）

合成注入只验仪器与可见性，不作真机结论；真机仍等 Takuma 刷新验。

| 场景 | sheetOn | scrimOn | top/屏高 | 标题 | 日志 |
|---|---|---|---|---|---|
| 正常点 user | true | true | 350/844 | 普通用户怎么说 | OPEN-done，trans-end |
| 正常点 geek | true | true | 365/844 | 极客怎么说 | OPEN-done，trans-end |
| 正常点 boss | true | true | 350/844 | 机场主老板怎么说 | OPEN-done，trans-end |
| 构造抛错（修后，注入 sheetHTML throw） | true | true | 778/844（兜底短 sheet 贴底可见） | 普通用户（兜底） | OPEN-ERR INJECT-construct |
| bind 抛错（修后，注入 bindSheet throw） | true | true | 365/844 | 极客怎么说 | OPEN-bindERR INJECT-bind |
| 构造抛错（修前顺序模拟：构造在 on 前、无对账、无 catch） | **false** | **false** | **846/844 屏外** | 无 | cur=user 已翻，700ms 后仍 off —— **FAIL，复现真机形态** |
| 手动擦 on（cur 有值） | true（0.4s 内补回） | true | 350/844 | 机场主老板怎么说 | HEAL-sheet-on n1 |
| Takuma 状态实开（t=62 人群 12.5 总 28.7，diag-1959） | true | true | 350/844 | 普通用户怎么说，4 气泡 | 打广告30💰/睡好觉不花⚡/修稳定4⚡/上新伪装5⚡；点睡好觉→✓搞定 |
| 全状态扫 sheetHTML（1299 次） | — | — | — | 每窗含 bubble | 修前 2 错（actionCost ap）→ 修后 0 错 |
| 整窗注入抛错（修后降级） | true | true | 474/844 | 普通用户怎么说，4 气泡带按钮 | 重试按钮在，OPEN-ERR |

截图：90-sheet-takuma-state.png（1:02 人群 12.5% 四气泡含睡好觉）；
91-sheet-degraded.png（整窗注入抛错降级带按钮+重试）；
89-sheet-construct-throw.png（旧兜底仅标题，已被降级取代）；
87-sheet-visible.png（正常开窗）；88-diag-copy.png（复制全缓冲）。

## 4. 未定与下一步

- 确切抛错点已定（rest 算价），等 Takuma 刷新根链接真机验内容齐全；
  他的复制 error 文本仍请转来对账（应为 actionCost reading 'ap'）。
  若仍有异，抽屉「看已缓冲」→「复制全缓冲」发回文本定案。
- 诊断暂留（默认隐藏、环 200、复制全缓冲）；真机过后整段删诊断，
  reconcileSheet 对账保留。
- 五对基线零漂移不变（挂 35/35/34、均衡 143/155/160、堆 95/93/115、
  不顾 35/36/35、先强 113/114/125），见 refactor-acceptance.md。
