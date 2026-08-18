# dsh-rpg — 给在此仓库工作的 agent

**冒险者公会**：DeepSeek Harness 之上的一层 RPG 委托系统。你贴出带赏金的悬赏，指派一位配置好人设、skill、MCP 与模型的冒险家，他在你选定的项目目录里开一场独立会话去完成，你验收发赏。

产品愿景、词表与全部设计理由在 [VISION.md](VISION.md)。**任何设计分歧先回那里对齐，再讨论代码。** 本文件只讲不可破坏的约束和怎么干活。

---

## 一、绝对约束

### 1. 只做插件，不改 dsh 源码

dsh 的 checkout 在 `/Users/dyk/opt/open_project/deepseek-harness`，**只读**。所有能力必须通过文档记载的扩展点接入：Cordis 插件、能力 seam、slot 注册、patch 覆盖层。

出现「这里得改一下 dsh」的念头时，退回去找现成 seam。找不到就说出来，不要私自改。

### 2. 游戏层不得进入模型上下文

冒险家不知道自己在一个 RPG 里。会到达模型的**只有两样**：他 preset 里的人设，以及悬赏的 `brief`。

**永远不许进入模型的**：名称、描述、金币、等级、战绩、赏金数额、悬赏标题、"打回"这个概念本身。

最容易破功的地方是**打回意见**——送回去的必须是评审意见本身，措辞与普通用户反馈无异。不许出现"你的悬赏被打回了""赏金 200 金币"。

### 3. 赏金只能由用户发放

冒险家可以宣称交付（进 `review`），但**只有用户的验收动作能把金币打进账本**。任何让 agent 自评、自动验收、按启发式判定成功的设计都直接违反本条。

这是整个经济系统可信度的唯一支点。金币一旦能自己给自己发，等级和排行榜立刻变成噪音。

### 4. 单一真源

| 事实 | 唯一归属 |
|---|---|
| 名称、描述 | preset 目录的 `preset.yml` |
| 人设、skill、MCP | preset 目录的 `agent.cordis.yml` 及其 `skills/` |
| 冒险大陆 | `ctx.workspaceRegistry` |
| 任务进度 | session 事件流 |
| 模型、指派关系、赏金、验收结论 | 我们的 `rpg_guild` 领域 |

**不许把左列前四行复制进我们的库。** 需要展示时去它的归属处读。

### 5. 能派生的不要存

金币 = 账本求和；完成/失败场次 = 扫悬赏表。**不存总数**——存了就会漂移，而对不上账的钱包比没有钱包更糟。

两项求和都以该冒险家的 `createdAt` 为起算点。id 就是 preset 目录名、因而可被复用：除名后拿同一个名字招新人，没有这道起算点新人就会继承前任的家产与战绩。账本本身一条不删——账是全的，只是人换了。

同理，任务是否在跑应当从 session 事件读，不要把事件逐条同步进我们的表。

### 6. 存储介质不可迁移

dsh 明确不做介质迁移（预发布立场）：换后端 = 开一个空的新介质，旧的原地变孤儿。

`rpg_guild` 领域**已定死路由到 SQLite**，不要改回 JSON，也不要新增走别的后端的领域。这个决定只在没有数据时免费。

### 7. 大声失败，不静默跳过

preset 损坏、大陆目录消失、provider 掉线、会话找不到——都要在界面上呈现为一行**带原因**的错误。

被跳过的行仍然占着 id，而界面上却没有任何可操作的东西。这正是 dsh 自己处理损坏 preset 的方式，照做。

---

## 二、领域模型速查

一个领域 `rpg_guild`（version 1），四张表。完整 schema 见 [packages/core/src/spec.ts](packages/core/src/spec.ts)。

```
adventurers  键 = preset id     { model, createdAt }
quests       键 = quest-<uuid>  { title, brief, bounty, workspaceId, status,
                                  adventurerId?, sessionId?, reworkCount, ... }
comments     键 = comment-<uuid> { questId, kind: note|rework, body, createdAt }
ledger       键 = payout-<questId> { adventurerId, questId, amount, sessionId?, ... }
```

**悬赏状态机**（`packages/core/src/service.ts` 的 `LEGAL_TRANSITIONS` 是唯一真源）：

```
open ──assign──▶ assigned ──setOut──▶ active ──deliver──▶ review ──accept──▶ done
  ▲                  │                                        │
  └───unassign───────┘                                        └──rework──▶ active
任何非终态 ──▶ failed          done / failed 为终态
```

`quests.brief` 是**唯一**会到达模型的字段。`sessionId` 一经写入永不改写——它同时锚定对话记录、打回时的 resume、日后的成本核算。

---

## 三、怎么干活

### 跑起来

```sh
pnpm typecheck                       # tsc 仅做类型检查，不产出构建物
cd /Users/dyk/opt/open_project/deepseek-harness
pnpm dsh web --patch /Users/dyk/opt/project/dsh-rpg/dev/cordis.yml
```

overlay 会挂上 SQLite 路由、公会服务与冒烟插件。冒烟结果直接打在终端。

**端口 3080 被占时不要另起炉灶**——先确认占用者，杀掉再跑（用户已授权占用该端口）。

### 工程约定

- **不需要构建。** dsh 经 tsx 直接加载我们的 `.ts` 源码。`tsc` 只是类型检查器（`noEmit`）。看到 `packages/*/lib/` 说明是陈旧产物，删掉。
- **依赖用 `link:` 指向本地 checkout**，让两侧解析到同一 realpath——否则会出现两份 cordis 实例，DI 直接崩。
- **当前锚定 dsh `0.1.0-rc.5`**（checkout 与已安装 profile 一致）。npm 上有 rc.6 但公开 git 历史里没有对应提交，因此选源码可查证的版本。
- **改了 `dev/cordis.yml` 里覆盖 `storage-domain` 的那行要格外小心**：patch 替换整个 `config`，`backend` 必须重述。升级 dsh base 时重看该行。

### 冒烟测试

[dev/smoke.ts](dev/smoke.ts) 对真实存储后端跑完整悬赏生命周期。**改动 core 服务后必须跑一遍**——类型检查看不出状态机和结算是否还对。

它会除名自己的冒险家并了结未完成的单，但**不删已结算的悬赏**（服务没有删除操作，那是历史）。重复跑会积累行；要清空就删 `~/.dsh/storages/rpg_guild.db`。

### 写代码的风格

对齐 dsh 自身：**JSDoc 解释「为什么这样」而不是复述签名**，注释写清取舍与拒绝的理由。这个仓库里的注释密度应当接近 dsh 的 `packages/`，不要写成裸代码。

---

## 四、当前进度

**已完成**

- `dsh-rpg-core` —— 领域声明 + `ctx.rpgGuild`（状态机、评审、结算）。[dev/smoke.ts](dev/smoke.ts) 20 项全过。
- `dsh-rpg-dispatch` —— `ctx.rpgDispatch`（建会话 / 组装冒险家 / attach 大陆 / 送简报 / 打回时 resume）。[dev/dispatch-smoke.ts](dev/dispatch-smoke.ts) 带真实模型调用跑通完整一单。

**已实证的机制**（不再是推断，改动这些路径时别退回旧假设）

- `agentPresets.mount()` 与 `installModelSelection()` **可以**在同一个 `setup(agentCtx)` 里共存，顺序是**先装模型选择、后挂 preset**（与第一方网关一致）。
- 释放掉的会话可以 `resume()` + 重跑同一个 setup + `followup()` **续上**，上下文完整，且复用同一个 sessionId。
- `attachSession()` 接受我们建的会话——header 的 cwd 通过了规范路径校验。
- `turn/end` 会话事件是可靠的交付信号；用它而不是 `whenIdle()`（后者在 followup 刚入队时可能立即 resolve）。
- `theme.overrideTokens` 的键**必须是完整变量名**（`--dsw-alias-bg-layer-1`），presenter 原样 `setProperty`，短名（`bg-layer-1`）会被 CSSOM 静默忽略、整层无声失效。且该 seam 接受任意 `--dsw-*` 变量——字体（`--dsw-font-family`）、阴影（`--dsw-shadow-lv*`）、specific 层（输入框 `--dsw-specific-input-major`、气泡 `--dsw-specific-bubble`）都能覆盖，因为 token 以 inline style 打在 `body` 上、压过样式表里的定义。
- 上一条的推论，公会靠它吃饭：`--dsw-rpg-*` **一整套公会私有材质**（羊皮纸、鎏金三阶、板面、木料、火漆）也走同一个 seam，因而免费拥有深浅两套值。这是必需品而非风格：海报是羊皮纸、它身后的面板是石头，两者不可能同时来自 `bg-layer-2`。组件一律经 `rpg.tsx` 的 `C` 读取，**不要把 `--dsw-rpg-*` 直接写进组件**。
- **token 够不着的「非颜色」换装走 `chrome.ts`**（注入 `<style>` + GuildSidebar 的改名 observer）：工作区→冒险大陆、文件夹→地图图标、对话面虚化 hall.jpg 背景。这是全插件唯一耦合 dsh 客户端**标记结构**的地方，规则：① locale seam 改不了文案——`register` 对重复 (ns, locale) 直接 throw，且 CSS 读不出文本（同一个 span 在 flat 模式下显示「会话」，必须放过），所以只能 MutationObserver 改文本节点（React 只会写回、不会崩，等值守卫防死循环）；② CSS-module 类名按**局部名后缀**匹配（`[class*="_folder"]`，hash 前缀会换、作者起的名不会）并全部圈在 `.rpg-worlds` 标记类内；③ 对话根不用类名、用语义 data 属性锚定（`[data-phase]:has([data-conversation-scroll])`）；④ 图标替换只许藏 svg + 在外层 span 上用 mask + `currentColor` 画（动 React 拥有的元素结构会在 hover 交换时崩）；⑤ 整层软降级——选择器失配就退回 dsh 原装外观，不炸。**升级 dsh 时与 `livePresetMounts()` 一起重查这些选择器。**
- **字体栈按字符逐个解析，不是按整串。** 中文艺术字族大多不带（或只带丑的/倾斜的）拉丁字形：`隶变` 的拉丁是斜的，把它放在栈首会让侧栏里每一个会话标题、工作区名和时间戳变成斜体。所以每个栈都以一个拉丁族打头（`Luminari` / `Trattatello` / `Palatino`），CJK 自然落到后面的中文族。系统字体清单见 [memory](../../../.claude/projects/-Users-dyk-opt-project-dsh-rpg/memory/mac-cjk-font-inventory.md)——这台机器**没有** `PingFang SC`、`Kaiti SC`、`Iowan Old Style`。
- **插件带自己的资源**（`packages/client/assets/`，经 `/rpg-asset` 送出）。曾经以为「不引入资源文件」是条戒律——不是，CLAUDE.md 只禁止改 dsh 源码。程序化 SVG 纹章顶不了美术：抽象图形贴在悬赏令上，画得再讲究也像占位符。
  - **字体**（`assets/fonts/`，OFL）：思源宋体 Heavy 走 `TITLE`（金属上凿出来的字），马善政毛笔楷书走 `HAND`（纸上写出来的字）。这个分工是**材质规则**：铭牌/面板/CTA 是刻的，海报/写字条/会话内悬赏条是写的。
  - **画作**（`assets/art/`）：8 张场景图，源图在仓库根的 `arts/`（未跟踪），用 `sips -Z 560 -s formatOptions 62` 压成约 45KB 的派生图；`hall.jpg` 是页面背后那张大厅。**别把源 PNG 直接装进包**——单张 2.5MB。scene-0..4 是委托绘制；5–7 是公版油画（Friedrich / John Martin / Aivazovsky，出处见 `assets/art/SOURCES.txt`）——19 世纪浪漫主义能混进这面墙，靠的是 `Scene` 压的统一冷色罩，暖调的（试过 Thomas Cole《帝国的毁灭》）罩不住，别选。
  - `Scene` 按 quest id 的哈希同时选**图**和**裁切位置**，所以 8 张图铺满一墙悬赏时，重复的两张看着像同一地点的两个视角，而不是同一张图贴了两次。图挂了就把 `<img>` 隐掉留深色底衬——装饰画是唯一适用静默降级、不适用 §7 的地方。
  - 背景大厅压着 `--dsw-rpg-hall-scrim`（深浅两值）。这层必须重：页面上每一行字都要透过它读。
  - **务必保留 Google 的 unicode-range 分片**（每族约 100 片）。整族 3MB+，但浏览器只取该屏真正用到的那几片——实测首屏 29 片约 1.8MB，之后走缓存。合并成单文件会让每次加载都背上全族。
  - 宿主用 `serveAssets()`（[packages/api/src/assets.ts](packages/api/src/assets.ts)）在 `/rpg-asset` 上开只读路由，路径经 resolve 后校验必须落在资产根内、且只放行 `.woff2/.css/.txt/.jpg/.png`。客户端半在 `apply()` 里插 `<link>`，卸载时摘掉。
  - 资产目录靠 `require.resolve('dsh-rpg-client/package.json')` 定位，**不是**相对本文件的路径——两个包是各自安装的。因此 `dsh-rpg-api` 依赖 `dsh-rpg-client`（仅为解析路径，不加载其代码），且 client 的 `files` 必须含 `assets`。
- **纸是靠三层噪声 + 一个位移遮罩做出来的**，不是靠一个米色背景。
  - `agedPaper()` 叠了四边卷边、茶渍，再压 `PAPER_BLOTCH`/`PAPER_MOTTLE`/`PARCHMENT_GRAIN` 三个不同尺度的湍流。**不要加折痕**——试过，海报尺寸下那道亮脊读成接缝或镜头光斑，平的更像纸。纤维 alpha 从 .06 提到 .13——**低于 .10 根本看不见**，那正是先前悬赏卡看着像米色 div 的原因。
  - **不要画帘纹（laid lines）**。帘纹属于抄造纸，羊皮纸是兽皮；加过一版横帘纹，每张悬赏立刻变成横线笔记本。
  - 撕边是 `deckle(id)`：一个矩形被 `feDisplacementMap` 推乱后当 CSS mask。它取代了原来 50 齿的锯齿 SVG——等距三角形看着像花边剪刀剪的。
  - **mask 会裁掉 `box-shadow`**。所以阴影、悬停抬升、选中金边全部改用外层 wrapper 上的 `filter: drop-shadow()`（叠两层 1px 金色就能描出跟着撕边走的轮廓）。同理，**任何探出纸面的东西（图钉、火漆绶带）必须放在被 mask 的 div 外面**，否则会被齐边削掉。
- **终态悬赏盖 `MagicSeal`**：法阵式印章（刻度环 + 六芒星 + 节点 + 中央「验」/「废」）。关键是 `mixBlendMode: 'multiply'`——那让它读成渗进纸里的印泥而不是贴上去的徽章，纸的纤维和污渍会透过来。位置压在 56% 而不是居中：印泥叠在深色画面上会糊，落在纸上才清楚。
  - 印章的旋转在外层、按压动画在内层。`transform` 关键帧会整体替换该属性，写在一起会把倾角吃掉。
- **输入框分两种材质，跟面一致**：石面上用 `FIELD_WELL`（深色下陷井，class `rpg-stone-well`），纸面上用墨水井（浅色水洗 + 褐边，class `rpg-ink-well`，见 GuildPages 的 `inkWell`）——深色井压在羊皮纸上读成纸上开了个洞，第一版书写台就是这么破功的。两种井的 `:focus` / `::placeholder` 走 `RpgFx` 的 style 标签（内联样式够不着伪类，且要 `!important` 才压得过内联基样式）。
- **招募表单不再用 dsh 的 Modal**：契约面板自绘在 `shell.overlay` 上。该层默认点击穿透，backdrop 必须自己 `pointerEvents: 'auto'` opt-in，忘了就是一张点不到的表单。

- `dsh-rpg-roster` —— `ctx.rpgRoster`（表单化招募：生成 preset 目录、组装、skill、展示元信息）。[dev/roster-smoke.ts](dev/roster-smoke.ts) 21 项全过。

- `dsh-rpg-api` —— `/api/rpg` 一条 JSON 路由，浏览器半的全部入口。已用 curl 验证状态码与领域拒绝透传。

- `dsh-rpg-client` —— 浏览器半：公会大厅面板（`shell.overlay`）+ 侧边栏入口（`sidebar.footer.action`）。已验证 bundle 进入启动图并对外服务。RPG 视觉层已落地：**深蓝黑底 + 鎏金重框 + 羊皮纸海报**的暗黑奇幻语言（`src/client/rpg.tsx`），theme token 全量覆盖（含对话/输入框/气泡/字体/阴影），深浅两个模式均已截图验证。悬赏栏是三层结构（参照 multica 的 board→issue 跳转：卡片即门，没有侧挂选中态）：**总览挂五面板子**（待领/已委派/远征中/待验收/已结案，各自门楣带状态色与计数，迷你悬赏帖钉在板上；已结案的迷你帖不挂画、靠印章颜色分「验/废」）；点面板**入栏**——该状态的纯海报墙，顶部通道栏 = 返回键 + 五个横签；**点任何一张帖（迷你或大海报）直接跳进这张悬赏自己的整页**——大幅 writ 细读（纸管叙述）+ 石面卷宗与裁决面板（石管操作，评审写字有整页的地方），面包屑「悬赏栏 · 栏 · 标题」，返回回到来处。`questId` 叠在 `laneKey` 之上而不是取代它，所以「放回墙上」自然回到取下它的那面墙。

**未开始**：bundle 打包（`dsh.bundle` + 一键安装）、`tools`（面向模型的显式交付）、命令。

**客户端开发循环**

```sh
cd packages/client && pnpm bundle     # 改了浏览器半就必须重新构建
cd /Users/dyk/opt/open_project/deepseek-harness
pnpm dsh web --patch /Users/dyk/opt/project/dsh-rpg/dev/api.yml
```

已装进 profile：`pnpm dsh plugin --profile web add -w <path>`（profile 目录带 `pnpm-workspace.yaml`，**必须加 `-w`**）。

**客户端那一半的前提（已查实）**

- `dsh.client` 扫描按**包名**从 `ctx.baseUrl`（= profile 目录，此机为 `~/.dsh/profiles/web/`）解析。**绝对路径的 `--patch` 行扫不到**，所以客户端包必须以包名安装进 profile：`pnpm dsh plugin --profile web add <路径>`。
- 客户端包**必须构建**（tsdown → `lib/client.js`，由 `exports["./client"]` 指向）。宿主侧插件靠 tsx 跑源码，客户端半不行。
- 主机↔浏览器通信**不要碰 typert**（要 dsh 自己的代码生成器）。走 `dsh-rpg-api` 的 `/api/rpg`：`ctx.webServer.register()` 是文档明许的路子——「其他插件负责注册所有功能路由，包括 `/api` 桥接」。
- 面板挂 `shell.overlay`（list 型、additive、点击穿透，占位不抢已有条目），入口按钮挂 `sidebar.footer.action`（list 型）。
- 命令若要好用需要 `ctx.commandUi` 的 `popupSelect`，那也是客户端能力——所以**命令必须排在客户端之后**，纯宿主命令只能吐文本、且要手打 uuid。

**已知限制与简化**

- **交付信号是「一个轮次结束」**，不是冒险家显式宣称。他提问后停下也会被当成交付。对无人应答的委托场景这是诚实的（反正要你验收），但 `tools` 包落地后应换成显式交付工具。
- **改配置后要回收旧挂载，这是我们自己补的洞。** dsh 不回收被取代的代际（它源码里就是个 TODO，说需要一个它没维护的 joined-agent 计数）。不回收的话，编辑过的 preset 会挂出**第二份存活代际**，MCP 的 `serverName` 在存活实例间唯一，于是撞名。`RosterService.reclaim()` 用 `livePresetMounts()` + `fiber.dispose()` 补上，守卫是「没有任何活着的 agent 挂在该 preset 上」。
  - 该守卫必须保留：冒险家的 preset 会出现在 dsh 自己的 preset 选择器里，用户可能正开着普通会话。
  - 回收不了时记入 `pendingRestart`，在 profile 上明说，而不是让下次派单撞名。
  - `livePresetMounts()` 虽是导出 API 但偏内省用途，**升级 dsh 时重点重看这里**。
  - `dismiss()` 也必须回收——否则被除名冒险家的 MCP 子进程会一直留到进程结束。
- **绝不要「试着挂载一次」来校验 preset。** 挂载有副作用——MCP 行会真的连接，stdio 型会真的 spawn 子进程。曾经加过这样一道校验，它既提前启动了 MCP 服务器，又让带 MCP 的冒险家永远改不了配置。组装有效性只在真正派单时揭晓，由 dispatch 带原因报错；生成器的正确性由冒烟测试保证。
- **生成的组装必须逐行对齐 shipped `standard` preset 的 config。** 有些行带**必填且无默认值**的配置（`tool-fs-search.sampleOverCapGlobResults` 就是一个），漏了会让整个 preset 在挂载时失败。改 `assembly.ts` 的 base 行后务必跑 roster 冒烟。
