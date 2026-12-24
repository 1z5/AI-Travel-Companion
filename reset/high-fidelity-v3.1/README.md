# 旅间 · Living Journey V3.1.1

双击 [index.html](index.html) 可运行。需要在同一地址保留浏览器数据时，在本目录运行 `python3 serve.py --port 8071`，打开 [本地预览](http://127.0.0.1:8071/index.html)。

## V3.1.1 行程首屏与字标

选择「打开东京示例」，可在行程首屏看到第 3 天的新宿和 18:10 的夜间摄影散步预约。点「查看预约」打开原有详情。切到第 2 天可看见无预约时的位置和安排，第 3 天仍标为当前。重开行程会显示已保存的当前日。东京和京都的真实当前日按日本当地时间筛选未过签到截止的预约。无法确认日期或时区时，卡片标为「当天预约」。

| Chrome 视口 | 改前 | 改后 | 切换日期 | 滚动到底 |
| --- | --- | --- | --- | --- |
| 390 × 844 | [截图](review/itinerary/trip-before-390.png) | [截图](review/itinerary/trip-after-390.png) | [截图](review/itinerary/trip-switched-390.png) | [截图](review/itinerary/trip-bottom-390.png) |
| 430 × 932 | [截图](review/itinerary/trip-before-430.png) | [截图](review/itinerary/trip-after-430.png) | [截图](review/itinerary/trip-switched-430.png) | [截图](review/itinerary/trip-bottom-430.png) |
| 1440 × 1000 | [截图](review/itinerary/trip-before-1440.png) | [截图](review/itinerary/trip-after-1440.png) | [截图](review/itinerary/trip-switched-1440.png) | [截图](review/itinerary/trip-bottom-1440.png) |

- [390px 首屏对比](review/itinerary/trip-comparison-390.png) · [当前日无预约](review/itinerary/trip-today-no-booking-390.png) · [预约详情](review/itinerary/booking-390.png)
- [实拍页头和 Chrome 页签、16px 原尺寸](review/itinerary/wordmark-preview.png) · [单色 SVG](assets/wordmark-tab.svg)
- [新导出的离线小册](review/itinerary/等灯亮的日子.html) · [断网打开后的末页](review/itinerary/book-offline-390.png)

Chrome 158.0.8127.107 在三个尺寸通过验收。固定底栏只用短珊瑚线标注当前入口，选中文字对比度为 **17.46:1**，地图和最后一项内容可完整滚到它上方。「查看预约」保留 18:10 和固定预约状态。预算表单复测覆盖每日全同行、双上限、预约超限、模糊口径和人民币口径。新导出的小册断网打开后，五张内嵌照片和新字标均正常显示。现有 23 组规划回归全部通过。 [行程验收](review/itinerary/browser-results.txt) · [预算验收](review/itinerary/budget-results.txt) · [规划回归](review/itinerary/planning-results.txt)

复现时使用下方的专用 Chrome 实例，执行 `node tests/browser.mjs --itinerary`、`LJ_REVIEW_DIR=/tmp/lj-budget-review node tests/browser.mjs --finish` 和 `node tests/planning.cjs`。行程验收会在专用实例中切换东京示例的当前日，并恢复为第 3 天。预算验收会重建该实例中的测试数据。

## V3.1.1 视觉与品牌收尾

五个主页面和弹窗共用暖白、亮珊瑚橙 `#E06B43`、深墨字和浅暖中性色。「留一刻」使用浅暖纸色，回忆内页和离线小册使用暖纸与炭黑。新标记借用「间」的门框与日光，已用于页头、浏览器页签和小册末页。

- [五页截图总览](review/visual/overview.png) · [宽屏手机行程](review/visual/trip-430.png) · [桌面留一刻](review/visual/journal-1440.png)
- [原标记、两个真实页头方案和 16／24／32 px 试样](review/visual/brand-comparison.png) · [双色 SVG](assets/brand.svg) · [单色 SVG](assets/brand-monochrome.svg)
- 留一刻的[改前](review/visual/journal-before.png)和[改后](review/visual/journal-after.png) · 回忆内页的[改前](review/visual/book-before.png)和[改后](review/visual/book-after.png)
- [地图](review/visual/map-390.png) · [预算](review/visual/budget-390.png) · [旅伴建议](review/visual/assistant-390.png) · [地点详情](review/visual/place-390.png) · [编辑作品](review/visual/edit-390.png)
- [新导出的离线小册](review/visual/等灯亮的日子.html) · [Chrome 断网实拍](review/visual/book-offline-390.png)

Chrome 158.0.8127.107 实测 390 × 844、430 × 932 和 1440 × 1000。三个视口的主按钮与选中日期文字为 **5.47:1**，底栏选中文字为 **5.76:1**，固定预约文字为 **16.17:1**。确认预约排在旅伴建议之前，地图操作可滚到固定底栏上方，原 GSI 底图可加载。断网打开新导出的 HTML 后，五张内嵌照片均可显示。

按下方 Chrome 调试实例的启动方式，运行 `node tests/browser.mjs --visual`。原有规划回归用 `node tests/planning.cjs` 运行，23 组通过。 [浏览器记录](review/visual/browser-results.txt) · [规划记录](review/visual/planning-results.txt)

## V3.1.1 收尾验证

- 「三个人每天合计 10000 日元」按每天、全同行、3 人核算。「整趟 5000 日元，每天不超过 1000 日元」显示两条独立预算，规划同时检查两条上限。
- 实际 Chrome 表单覆盖了这两条输入、模糊预算确认、两人人民币预算和固定预约超限反馈。原有 21 组规划测试加 2 组新回归全部通过。 [规划日志](review/finish/planning-results.txt) · [浏览器与对比度日志](review/finish/browser-results.txt)
- 保留当前暖白 `#FCFBF7`、亮珊瑚橙 `#E06B43`、宋体和街景版式。预约条使用深墨字和加重的左边线，自由时间使用更淡的中性色。

Chrome 158.0.8127.88 在 390 × 844、430 × 932、1440 × 1000 实际渲染。以下比值由浏览器计算的前景色和背景色得出。

| 文字 | 前景 | 背景 | 对比度 |
| --- | --- | --- | --- |
| 主按钮、选中日期及其小字 | `#171614` | `#E06B43` | 5.47:1 |
| 首页主按钮悬停 | `#171614` | `#D5623B` | 4.86:1 |
| 底栏选中项 | `#9B3E27` | `#FAEAE2` | 5.76:1 |
| 预约时间及名称 | `#171614` | `#FDF0E6` | 16.17:1 |
| 午餐时间 | `#9B3E27` | `#FCF1E8` | 6.07:1 |
| 自由时间 | `#69655E` | `#FAF8F4` | 5.46:1 |

| 视口 | 首页 | 行程 |
| --- | --- | --- |
| 390 × 844 | [首页](review/finish/home-390.png) | [行程](review/finish/trip-390.png) |
| 430 × 932 | [首页](review/finish/home-430.png) | [行程](review/finish/trip-430.png) |
| 1440 × 1000 | [首页](review/finish/home-1440.png) | [行程](review/finish/trip-1440.png) |

[全同行每日预算](review/finish/budget-daily-group-390.png) · [两条预算](review/finish/budget-combined-390.png) · [预约超限](review/finish/budget-overage-390.png)

复测使用下方启动命令中的专用 Chrome，运行 `node tests/planning.cjs` 和 `node tests/browser.mjs --finish`。若调试实例用其他端口，设置 `LJ_CHROME_PORT`。

## 这次修了什么

- **预算**识别人均／全同行、整趟／每日／单次和多条约束。「两个人总预算8000元人民币，不含机票」保留 2 人、CNY、整趟及机票排除。口径明确的字段直接展示。缺少可信换算时只用地点库的免费候选，人民币金额不能校验日元费用。已知预约超预算时保留预约，采纳前明确展示差额。
- **局部调整**允许上午预约与午后休息共存，真正冲突时指出预约名称和签到余量。下午留空、雨天室内备选与跨日请求仅影响目标日期。保留无关日期和活动 ID。无可用室内替代时保留自由时段，缺少明确地点和时段时说明需要补充什么。
- **行程**保留带标点的完整条件，分开显示长期偏好与当天意图。对缺少标签依据的「网红景点」说明识别边界。夜景优先安排可用的傍晚时段，开放、日落和返程待核对。短时段会继续尝试较短候选。
- **V2 兼容**同一浏览器地址可将 `lj.v2.trips` 复制到应用现有的 `lj.v3.1.trips`。明确选择是否替换来源不明的旧条目。固定预约、可识别的手动安排、原话与配文保留。V2 原键未写入或删除。不同协议、端口或浏览器的数据依浏览器规则分开保存。照片二进制迁移留待 V3.2。

## V3.1.1 首次交付截图

移动端标题和主操作落在照片下方，桌面图文并排。行程头图更紧凑，使用浅杏午餐与休息、浅青自由时间、浅黄预约。底栏用不透明暖白。作品沿用原有排版和离线导出。

| 界面 | V3.1 | V3.1.1 |
| --- | --- | --- |
| 首页 390 | [改前](review/before-v31/01-首次打开-390.png) | [改后](review/01-首次打开-390.png) |
| 行程 390 | [改前](review/before-v31/03-第二天行程-390.png) | [改后](review/03-第二天行程-390.png) |
| 预约日 430 | [改前](review/before-v31/06-预约日-430.png) | [改后](review/06-预约日-430.png) |
| 桌面行程 | [改前](review/before-v31/08-桌面行程.png) | [改后](review/08-桌面行程.png) |

[430 首页](review/12-首页-430.png) · [桌面首页](review/13-桌面首页.png) · [模糊预算](review/02-预算口径-390.png) · [人民币预算](review/14-人民币预算-390.png) · [预算超限](review/15-预算超限-390.png) · [途中建议](review/07-途中建议-430.png)

## V3.1.1 首次交付验收与复现

- **确定性规划通过。** `node tests/planning.cjs` 执行 15 组原有回归和 6 组新增回归。原有冲突夹具改为相对实际午餐结束时间创建真实重叠。项目与附件中未找到独立的 `v31-repro.cjs`，已用原评审输入重现预算丢失和上午预约误拦。 [规则日志](review/planning-results.txt)
- **真实浏览器通过。** Chrome 158.0.8127.88，390 × 844、430 × 932 与 1440 × 1000。验证了新建表单中的人民币及模糊预算、6,000／5,000 日元冲突、上午与下午预约、局部预览、V2 同源复制重排、旧配文、刷新和 Chrome 重启恢复。预算弹窗经过实际截图复查，未确认字段保持未选。地图底部操作能滚到导航上方。离线小册可独立打开。 [浏览器日志](review/browser-results.txt) · [导出测试作品](review/等灯亮的日子.html)
- **模型。** 本轮本机模型后端不可用，已走通真实请求失败后返回规则规划。实时推理未验证。更强模型比较、付费服务和私人资料外传等待授权。
- **地图。** GSI 真实底图已实际加载，阻断底图网络后位置点仍可用。[底图截图](review/09-真实街道底图-390.png)。虚线表示计划顺序，实时路线、营业、票价与汇率仍需核对。支持东京、京都样本库和手动行程。费用只覆盖已知安排，未知项目另计。

浏览器回归用专用调试实例运行。以下第一条在一个终端启动，第二条在原型目录另一个终端运行。测试会重建该专用浏览器在 8071 地址下的样本数据。若已另开本机模型，可加 `LJ_MODEL_LIVE=1` 走模型成功路径。

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --remote-debugging-port=9456 --user-data-dir=/tmp/lj311-test-browser about:blank
node tests/browser.mjs
```

本轮停在 V3.1.1。行程与「留一刻」关联、照片迁移与纪念册扩展留待 V3.2。
