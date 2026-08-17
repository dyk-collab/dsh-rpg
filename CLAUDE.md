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

- `dsh-rpg-roster` —— `ctx.rpgRoster`（表单化招募：生成 preset 目录、组装、skill、展示元信息）。[dev/roster-smoke.ts](dev/roster-smoke.ts) 21 项全过。

- `dsh-rpg-api` —— `/api/rpg` 一条 JSON 路由，浏览器半的全部入口。已用 curl 验证状态码与领域拒绝透传。

- `dsh-rpg-client` —— 浏览器半：公会大厅面板（`shell.overlay`）+ 侧边栏入口（`sidebar.footer.action`）。已验证 bundle 进入启动图并对外服务。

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
