# 工作台瘦身转型设计:worklog 记录中枢(2026-11-17,v4)

> 分支:`feat/worklog-slim`(基于 `feat/utools-adapter`,含知识库 ENOENT 修复)
> 状态:v2 经第二轮三路审阅(修复验证+交叉一致性+需求回归)修订,v3 为开工稿。
> v2→v3 变更:锁协议双层化(进程内 mutex+文件锁 retries)、快照锁内取数、mcp 装配断链补全(sdk-loader/server.ts/types.ts)、
> shared 类型二次迁移(usage/agent 6 类型被保留的 ClaudeSessionScanner 引用)、删项目端点补齐、死代码直删清单,详见各节。
> **v3→v4(2026-12-07)**:界面重设计落地,现行界面设计见 **§11**;§4、§5、§7 中已被实施取代的内容已就地标注。
>
> **阅读提示**:§3–§6 是 2026-11 瘦身转型时的开工稿,保留作决策背景。以下几处实施后已有变化,本文未逐条重写:
> - 数据模型由「项目 → 版本 → 条目」改为「**建设主题 → 版本 → 条目**」,项目降为字典(路径归属与筛选),见 `shared/src/types/worklog.ts` 与 `backend/src/application/migration/`;
> - MCP 工具现为 14 个(工作记录 11 + 结论 2 + 知识库 1),以 `versionId` 定位版本、不自动建层,现行清单见 `backend/src/interfaces/mcp/tools/` 与 `docs/mcp-registration.md`;
> - HTTP 端点随之上调整,以 `backend/src/interfaces/http/routes/worklogRoutes.ts` 为准。

## 1. 背景与动机

产品从「任务编排看板 + AI 聊天 + 个人工具集」瘦身转型为「**AI 工作记录中枢 + 个人工具集**」:

- 砍掉 AI 聊天与任务指派两大块(维护成本高、实际使用少);
- 核心循环变为:用户在终端用 Claude Code/ZCode 干活 → AI 通过 MCP 调 `record_work`
  记录「项目 → 版本 → 功能点」→ 用户在工作记录页按项目/版本回溯,页面上直接看 diff。

## 2. 已确认决策(头脑风暴结论 + v2 修订)

| # | 决策点 | 结论 |
|---|--------|------|
| 1 | 周边模块去留 | 保留 webClip、claude-profile;砍 UsageView(含后端 usage 统计) |
| 2 | 默认落地视图 | 工作记录页 |
| 3 | 存储形态 | JSON 单文件 `~/.ai-task-flow/worklog.json`(写入者/查询者都是 AI;人类阅读靠 UI;CHANGELOG 可日后从 JSON 导出) |
| 4 | 版本建模 | 版本必填(无当前版本指针),项目/版本不存在自动创建 |
| 5 | diff 关联 | A+B:存 diff 原始文本 + 结构化文件引用;git 深度集成留待下期「项目关联」功能 |
| 6 | CRUD 范围 | MCP 全量 9 工具;**所有删除与重命名操作**(含单条 delete_work)执行前自动备份 |
| 7 | claude-profile | 功能不变,交互重做:单面板完成全部操作,消灭二级弹窗 |
| 8 | 页面可编辑 | 工作记录页支持人工增删改**与重命名**,内联编辑不弹窗,更新为 partial 语义 |
| 9 | 工具指南 | 9 工具说明/场景/示例话术在工作记录页指南视图;元数据单一来源(shared)。(实施后修订:指南改为从右侧滑入的面板,不顶替页面;工作记录工具已增至 11 个,见 §11.3) |
| 10 | **跨进程写协调(v2/v3)** | MCP 保持 stdio 独立进程(业界共识:本地单用户场景 stdio 即最佳实践);**双层锁**(进程内 mutex + proper-lockfile retries 配置)+ write-file-atomic 原子写;**每次操作读最新文件,不缓存** |

## 3. 砍除范围(数据文件保留,只删代码)

### 3.1 后端

| 类别 | 砍除项 |
|------|--------|
| 领域/应用 | `domain/workflow`(整目录)、`domain/research` 聊天链路(ChatMessage/Conversation/ChatRepository)、ChatService、SearchOrchestrator、ClassifierService、GlmWebSearchClient、ArxivClient(唯一消费者为 SearchOrchestrator)、UsageService、`application/agent/`(整目录,AgentRuntimeManager 等) |
| 基础设施 | JsonTaskRepository、TaskFileWatcher、JsonChatRepository、TaskSessionStore、SessionTitleStore、taskDoc.ts、`infrastructure/git/`(WorktreeManager)、EventBus/EventStore(pubsub)、`utils/sdk-loader.ts`(import AgentRunner,agent 删后必断)、TerminalLauncher.ts(open 死端点专用)、modelPricing.ts(UsageService 专用)、isSafeRepoPath/isValidRepoPath/projectChatHelpers.ts(调用点全在死端点内,**直删不迁移**) |
| HTTP 路由 | taskRoutes、sseRoutes、chatRoutes、taskChatRoutes、projectChatRoutes、projectRoutes、usageRoutes |
| MCP | 5 个任务工具(list_pending_tasks / get_task / record_result / complete_step / add_note_to_task);装配面 `mcp/server.ts`(TaskRepository/JsonTaskRepository import)与 `tools/types.ts`(ToolDeps.taskRepository)同步重写 |
| system 裁剪 | 保留 storage/health;砍 select-directory、claude-sessions、open、agent-runtime/snapshot、**mcp-setup** 端点(唯一消费者 McpHelpPanel 已删,指南页纯静态渲染 catalog)及 AgentRuntimeManager;`node-file-dialog` 依赖随之移除 |

**保留**:knowledge、mindmap、vocab、maimemo、webclip、llm-config(被 vocab/maimemo/webclip 依赖)、claude-profile、file、upload、system(裁剪后)、MCP 的 save_to_knowledge、`migrations.ts`(被 JsonMindmapRepository 引用)、**ClaudeSessionScanner.ts**(claude-profile 链的 ClaudeSettingsTargetResolver 依赖其 listWslDistros)、**`@anthropic-ai/claude-agent-sdk` 依赖**(claude-profile 经 pathCodec/sdk-loader 链使用,勿误删)。
`dataDir.ts`:tasksFilePath/chatFilePath/eventsFilePath/taskDocsDirPath **暂留**(保留的 StorageService 引用,仅更新类目文案);taskSessionsFilePath/sessionTitlesFilePath/taskDocPath/uploadsDirWindowsPath 零引用**删除**。

### 3.2 前端

- BoardView + board 组件、ChatView + chat 组件、**floating/ 悬浮聊天整目录**(8 文件,依赖被砍 projectChatStore)、DocsView(docs/TaskDocsView)、UsageView;
- taskStore / chatStore / taskChatStore / projectChatStore / boardGroupingStore、stores/chat/;
- api 层:task/taskChat/projectChat/chat/chatStream/sse/sse-utils/files(仅 docs 引用)/**usage**;**先迁出** api/task.ts 内被保留功能引用的 systemApi(仅保留 getStorage/clearStorage 等活方法)/fetchHealth → api/system.ts;
- **先迁移后删**:`chat/MessageContent`、`chat/CodeBlock`、`chat/MermaidBlock` 为通用 Markdown 渲染组件(被保留的 KnowledgeViewer 引用),迁至 components/common/ 后再删 chat 目录;
- lib:删 chatEvents/repoHistory/taskMeta/shortcuts.ts(消费者均在砍除范围,ShortcutsPanel 动作全是任务语义,随 SettingsDialog 过时 Tab 一并移除);**保留** speech/docExport/formatDate/copyPath(VocabView/KnowledgeViewer 在用);
- **McpHelpPanel 删除**(指南唯一入口在工作记录页,与决策 9 一致);NightModePanel 随过时 Tab 处置一并评估移除(唯一消费场景是被砍的 board);
- SidebarNav 对应入口;App.tsx 启动 effect 重写为 **fetchHealth + getStorage(侧边栏存储红点)**,移除 fetchAll/sseClient/taskStore 逻辑。

### 3.3 shared 包(两轮抽取,缺一编译断)

1. types/task.ts 中 WebClipService 使用的 StepBlock/TaskStep 等 → 抽至 types/webclip.ts(含其现有 `import ... from './task.js'` 的内联),改 WebClipService import;
2. **types/usage.ts 的 ModelAccum/SessionUsage/TokenUsage 与 types/agent.ts 的 ChatTurn/ChatBlock → 迁至保留的 types/claude-session.ts**(消费者是保留的 ClaudeSessionScanner),随后才可删 types/{task,research,usage,agent}.ts 与 utils/{prompt,steps}.ts;
3. index.ts barrel 对应行清理;shared rebuild 后前端 tsc 才绿。

### 3.4 测试资产

- `tests/test-mcp-tools.sh`、`tests/curl/test_task_api.sh`、**`tests/curl/test_claude_sessions.sh`(claude-sessions 端点被裁)** 删除;`routes/__tests__/systemRoutes.test.ts`(测被裁端点)删除;新增 worklog curl 冒烟(record→query→delete 前备份断言),保住 `tests/run_all.sh` 统一回归入口。

## 4. worklog 数据模型与存储

> 实施后已变化:版本之上增加了「建设主题」一层,条目挂在版本下;项目从树根降为字典。下面的结构保留作背景,现行结构见 `shared/src/types/worklog.ts`。

```jsonc
// ~/.ai-task-flow/worklog.json(路径经 resolveDataDir() 收口)
{
  "projects": [
    {
      "name": "ai-task-flow",            // 项目名,唯一键,精确匹配;trim 后非空,禁含 '/'(防路由参数歧义)
      "createdAt": 1763000000000,
      "versions": [
        {
          "name": "v1.2.0",              // 版本名,自由文本,项目内唯一,必填;同上约束
          "createdAt": 1763000000000,
          "entries": [
            {
              "id": "e_ab12cd34",        // 短随机 id,全局唯一
              "title": "砍掉任务派发链路",
              "detail": "## 改动\n- 删除 workflow 域...",
              "diff": "diff --git a/...",  // 可选:git diff 原始文本(记录时快照)
              "files": [                  // 可选:结构化文件引用(行号是记录时刻的,只展示不承诺跳转)
                { "path": "backend/src/server.ts", "startLine": 12, "endLine": 40 }
              ],
              "tags": ["refactor"],       // 可选,约定 feat/fix/refactor/docs
              "date": "2026-11-17",       // 记录当天本地日期(YYYY-MM-DD)
              "createdAt": 1763000000000,
              "updatedAt": 1763000000000  // v2:update_work 时刷新
            }
          ]
        }
      ]
    }
  ]
}
```

### 4.1 跨进程写协调(v3:双层锁,替换 v1"单写者"表述)

MCP(stdio 独立进程,业界共识:本地单用户场景的最佳 transport)与 HTTP backend 是**两个 OS 进程**,不存在"共享内存实例"。写协议(双层):

- **进程内**:`JsonWorklogRepository extends JsonRepository` 基类,复用其 `withWriteLock` promise-chain mutex——同进程并发请求(Fastify 多路 PUT)先排队,不直接撞文件锁;
- **跨进程**:进程内临界区内再取 `proper-lockfile` 文件锁(**必须配 retries/backoff**——默认 retries:0,竞争即抛 ELOCKED,HTTP 侧映射 409/503、MCP 侧 isError)→ **锁内重读** worklog.json → 内存变更 → `write-file-atomic`(同目录 tmp+rename 原子替换)写回 → 解锁(catch ECOMPROMISED 记日志);stale 阈值调大(默认 10s 在慢盘/杀毒扫描下可能误抢);
- **读侧不锁不缓存**:write-file-atomic 的原子替换保证读者永远读到完整的旧版或新版,无撕裂;**每次操作重读磁盘**——AI 刚记的条目在页面**下次拉取时可见**(刷新/操作后重拉,页面提供刷新按钮;SSE 已砍,不做自动推送);
- **快照时机**:破坏性操作的备份在**锁内重读之后、写回之前**落盘(锁外先读会漏掉他进程刚提交的更新,恢复即丢数据);
- **层次归属**:备份与锁实现在 JsonWorklogRepository;HTTP 与 MCP **统一经 WorklogService**(partial/建层/重名规则单点),禁止任一入口直调 Repository;
- 两进程各持实例,协议一致性由上述双层锁保证(单测双实例模拟双进程 + Step8 真双进程冒烟)。

### 4.2 备份(v2:范围扩大)

- **触发**:delete_work / delete_version / delete_project / rename_* 执行前,**以及页面删单条**——所有不可逆删除均有兜底;record/update(追加/可逆修改)不快照,防滚动窗口挤掉救命快照;
- 文件:`~/.ai-task-flow/worklog-backups/backup-<YYYYMMDDHHMMSSmmm>_<随机4位>.json`(毫秒+随机后缀,防同秒互覆);
- 滚动保留最近 10 份;恢复本期不做 UI(备份即普通 JSON,手工复制即可)。

## 5. MCP 工具契约(9 个,显式分开不合并)

> 实施后已变化:工作记录工具为 11 个(增加 `list_programs` / `list_versions`;`record_work` 改为传 `versionId`,不再按名称自动建层),另有结论 2 个、知识库 1 个。下表保留作背景,现行契约见 `backend/src/interfaces/mcp/tools/`。

| 工具 | 入参 | 行为 |
|------|------|------|
| `record_work` | project, version, title, detail, files?, diff?, tags? | 项目/版本不存在自动创建;返回 entryId、path,**若新建了项目/版本,返回文本显式标注"已新建版本 xxx"**(人扫一眼即知拼错) |
| `query_work` | project?, version?, keyword?, tags?, **dateFrom?, dateTo?**(v2), limit?=20, includeDiff?=false | project/version 精确;keyword 对 title/detail/files.path 不区分大小写;date 过滤 entry.date;diff 默认不返回(省 token) |
| `list_projects` | — | 项目/版本树 + 每版本条目数/首末日期 |
| `update_work` | entryId, title?, detail?, tags?, files?, diff?, date?, version? | **partial 语义**(只改传入字段);version 指向不存在的版本**自动创建**(与 record 建层一致)并挪入 |
| `delete_work` | entryId | 删单条,**执行前自动备份**(v2) |
| `delete_version` | project, version | 删整个版本,备份 |
| `delete_project` | project | 删整个项目,备份 |
| `rename_version` | project, version, newName | 重命名;**newName 与既有版本重名 → AI 可读错误,不改**(v2 明确) |
| `rename_project` | project, newName | 重命名;重名同上报错 |

错误语义:校验失败返回 `isError: true` + AI 可读结构化文本(v2:补 isError,语义更准,客户端可识别)。
工具 description 写明 files/diff 从 `git diff`/`git status` 获取、**何时调用**(干完活、汇报完成前——业界同类工具 Clockwork-MCP/Daily Work Log 同一定位)。

**工具元数据单一来源**:`shared` 包 mcpToolCatalog(含 name/description/whenToUse/userPromptExample),
经 shared barrel(index.ts)导出——MCP server 注册工具名/描述、前端指南视图渲染均从此取;
inputSchema 仍手写在工具文件(catalog 不含 schema),测试断言 catalog 与注册表 name/description 一致。

## 6. HTTP API(与 MCP 走同一 Repository + 文件锁协议)

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/worklog` | GET | 全树(含 diff;>2MB 时演进见 §9) |
| `/api/worklog/entries` | POST | 新增条目(项目/版本自动建层,同 record_work) |
| `/api/worklog/entries/:id` | PUT | **partial 更新**(同 update_work 语义;严禁全量替换实现——表单无 diff 字段,全量会把 AI 记录的 diff 抹掉) |
| `/api/worklog/entries/:id` | DELETE | 删单条,自动备份 |
| `/api/worklog/versions?project=&version=` | DELETE | 删版本(可删非空),备份(参数走 query) |
| `/api/worklog/versions/rename` | POST | 重命名版本(页面右键用) |
| `/api/worklog/projects/:name` | DELETE | v3 补:删项目(页面右键用,补齐页面增删改查对称性),自动备份 |
| `/api/worklog/projects/:name/rename` | POST | 重命名项目 |

## 7. 前端设计

### 7.1 工作记录页(默认落地视图)

> **本节已被 §11.3 取代**:布局、默认范围、条目卡、空态与指南入口都在 2026-12 的界面重设计中重做。以下保留 v3 开工稿原文作背景,其中「删除不弹 Dialog」一条仅对单条条目成立——主题与版本的删除一直是强确认弹窗。

两栏布局,与知识库页同构:

```
┌─────────────┬──────────────────────────────┐
│ 项目/版本树   │  条目列表(当前版本下,新在前)     │
│ ▼ ai-task    │  ┌────────────────────────┐  │
│   v1.2.0 (3) │  │ 砍掉任务派发链路           │  │
│   v1.1.0 (12)│  │ refactor · 11-17 · 3文件  │  │
│ ▶ proj-b     │  │ [detail markdown 渲染]    │  │
│              │  │ [diff 折叠面板 DiffViewer] │  │
│ [+记一条]     │  │ [编辑] [删除] ← 内联展开    │  │
│ [AI 使用指南] │  └────────────────────────┘  │
└─────────────┴──────────────────────────────┘
```

- 编辑内联(原地变表单,partial 提交,diff/files 不在表单时不回传即保留);
- 「+ 记一条」内联表单:项目/版本**下拉支持"新建项目/新建版本"**(人工开层,同 record 建层);人工记录默认无 diff,可由 AI 后补;
- 删除:按钮变红色确认态(再点才删),不弹 Dialog;
- 树节点**右键菜单:重命名 / 删除**(v3:删除覆盖项目与版本,同红色确认态;删除项目走 DELETE /projects/:name,自动备份);
- 工具栏**刷新按钮**(读不缓存,手动拉最新;SSE 已砍不做自动推送);
- diff 折叠默认收起,点开用现成 DiffViewer 渲染;
- AI 使用指南:左栏入口 → 页内切换指南视图(非弹窗),渲染 mcpToolCatalog。

### 7.2 claude-profile 单面板化(功能不变)

单面板:profile 卡片列表(选中即当前)、两段确认切换(实施修订:切换为覆盖性操作,采用
「切换→确认切换」内联两段确认而非单击直达,自动备份兜底不变)、编辑区内联展开
(常用字段表单 + JSON 高级模式折叠 + 保存前校验)、API 预设下拉管理。零二级弹窗。
(实施修订:原"备份/回滚内联列表"暂缓——后端切换前自动备份已存在且有效,
备份浏览/回滚 UI 留待下期与 worklog 备份恢复入口一并做。)

### 7.3 样式统一原则

只用现有 ui/(shadcn/ui)组件;颜色/间距/字号走 Tailwind v4 设计 token(CSS 变量),禁硬编码,亮暗主题兼容;布局密度对齐 KnowledgeView;中文文案语气统一。界面只做中文;断点一律用容器查询而不用视口断点(见 §11.1)。

## 8. 实施顺序与风险(顺序详见实施计划文档,v3 时间修正)

预估 **18-20h**(两轮审阅一致判定:v1 的 11h、v2 的 15.5h 均偏乐观;Step1 牵动 60+ 文件、Step5 叠加两轮迁移)。

| 风险 | 应对 |
|------|------|
| 砍除牵动 server.ts 与 60+ 文件 | 每步 tsc + 全量测试;砍除步独立 commit;grep 残留清零(floating/projectChatStore 关键词在列) |
| 双进程丢更新 | 双层锁(§4.1):进程内 mutex + proper-lockfile(retries 配置);Step2 双实例单测 + **Step8 真双进程冒烟** |
| 旧功能反悔 | 旧数据文件保留;代码 git 可回滚 |
| AI 误删 | 所有删除(含单条)前快照,滚动 10 份 |
| 版本树变脏 | list_projects 先查 + record 返回"已新建版本"标注 + 指南话术 |
| proper-lockfile 在 Windows 的兼容性 | mkdir 锁策略跨文件系统原子;stale 调大防杀毒扫描误抢;Step8 双进程并发覆盖 |
| uTools/desktop 壳引用被砍模块 | Step8 冒烟;desktop 仅依赖 server 启动入口 |

## 9. 明确不做(YAGNI 清单)

- git 深度集成(项目路径注册/实时 diff/跳转)→ 下期「项目关联」功能;
- CHANGELOG markdown 导出(导出是视图;changesets 的"文件级冲突隔离"布局留作多人协作时的参考);
- 备份恢复 UI;worklog 分片;
- GET 全树按需加载:worklog.json > 2MB 时再做 entries/:id 按需拉 diff(触发条件写明);
- webclip 的 ClipResponse 任务草稿流向:本期声明"草稿仅供扩展侧预览"(看板已砍,不再入任务流);
- 多用户/权限。

## 10. 业界对照与借鉴(v2 新增)

| 来源 | 结论 | 对本项目 |
|------|------|----------|
| MCP 官方 spec / AWS / TrueFoundry(2025) | 本地单用户单客户端 → stdio 是最佳实践;Streamable HTTP 用于远程多租户 | 保持 stdio,不换 transport;跨进程一致性用文件锁解决 |
| proper-lockfile / write-file-atomic 生态实践 | 锁(mkdir 原子+stale 恢复)+ 原子替换(tmp+rename)是 Node 跨进程写标准组合 | §4.1 直接采用 |
| changesets(npm 标准 changelog 工具) | 每变更独立 md+frontmatter,价值在冲突隔离;聚合是发布时视图 | 验证"导出是视图";多人协作场景可借鉴其文件布局 |
| Clockwork-MCP / Daily Work Log Generator | 同类工具定位"干完活后、汇报完成前记录" | record_work 的 whenToUse 话术与此对齐 |

## 11. 界面重设计(2026-12-07 落地)

> 依据 2026-12-04 的可交互原型评审;评审结论已全部写入本节,阅读不依赖原型文件。
> 原则:沿用现有 shadcn/ui + Tailwind v4 token,不引入新组件库;只做中文;断点一律用容器查询(浏览器窗口、uTools 主窗 802、独立窗口拖窄都以容器实宽为准,视口断点在嵌入场景下会误判)。

### 11.1 应用外壳

| 要素 | 现行做法 |
|------|----------|
| 导航栏(`SidebarNav`) | 宽度跟随应用根容器(`App.tsx` 的 `@container/app`):≥1180 带文字 208px;<1180 图标栏 72px,悬停或聚焦时显示名称。不提供手动折叠 |
| 上下文栏 + 顶栏(`WorkspaceLayout`) | ≥980 上下文栏常驻 264px;<980 变成抽屉 288px,由顶栏最左的按钮打开。顶栏统一为「抽屉开关 / 标题 / 搜索框 / 操作区」(`WorkspaceToolbar`),搜索框占剩余宽度,上限 480px |
| 抽屉何时收起 | 选中项变化(`selectionKey`);或在抽屉里点到**当前所在的项**——当前项须把 `aria-current` 标在选择它的那个按钮上,项内嵌的小控件(收藏星、复制按钮)不算点这一项。Esc 关闭并归还焦点,Tab 在抽屉内循环 |
| 视图保活 | 四个视图全部挂载、用 `hidden` 切换,保留内部状态;切回某个视图时打点(`viewEnterTick`),工作记录与结论页据此静默重拉 |

### 11.2 提示条(toast)

- 位置:内容区底部居中(相对 `<main>` 定位),放在视图容器外,不随视图切换淡入淡出。
- 时长:普通 4 秒;带操作(如「撤销」)8 秒。悬停与聚焦期间暂停计时,移开后按剩余时间继续。
- 调用方式不变:`toast.success / error / info / warning(message, { action?: { label, onClick } })`。

### 11.3 工作记录页

**目录栏**:「最近」+「建设主题 → 版本」树。

- 未选版本就是「最近」,也是默认范围:跨版本按时间倒序取最新 **12** 条(`RECENT_LIMIT`),按「今天 / 昨天 / M月D日」分组,每条带「主题 / 版本」面包屑。条数超过上限时,列表底部写明「共 N 条,只显示最近 12 条」;目录栏「最近」的计数是会列出的条数,与版本行的「N 条」同口径。
- 选中的版本被删后自动回到「最近」。

**顶栏**:标题(「最近记录」/「主题 / 版本」/「搜索「关键词」」)+ 搜索框 + 「筛选」+「全部展开/收起」+「记一条」。

- 搜索是全局的:命中标题、详情或文件路径即显示,不分版本、不截断;结果平铺,带面包屑。
- 筛选收在一个弹层里(`FilterPopover`,与结论页共用):项目(实际归属)/ 关联项目 / 阶段(切换按钮)。改动即时生效,按钮上标出生效数量;阶段、项目、关联项目只做叠加。筛选先于「最近」的条数上限,留下的是满足条件的最新几条。

**条目卡**:

- 折叠:只露详细说明的前两节(按 `###` 标题切分,每节最多四行)。底部一行写还有什么没露出来——「涉及文件 N · diff +a −b」;只有正文被截断时写「展开全文」;全部看得到时不出这一行。
- 展开:左栏正文,右栏「涉及的文件与改动」(文件清单 + diff)。按卡片自身宽度决定并排还是堆叠(卡片内容区 ≥720px 并排)。
- 编辑仍是原地变表单、partial 提交。
- 删除:条目为两步确认(按钮变红色确认态);主题与版本走强确认弹窗,须手工输入完整名称。

**空态**(`WorklogEmptyState`,渲染用通用的 `EmptyState`):

| 场景 | 文案 | 出路 |
|------|------|------|
| 没有任何主题与版本 | 还没有建设主题(三步引导) | 新建主题 / 看看 AI 怎么用 |
| 首次拉取失败 | 连不上后端服务(`role="alert"`) | 重试 |
| 搜索或筛选无结果 | 没有匹配的记录 | 清除搜索 / 清除筛选 |
| 选中的版本下没有条目 | 版本 X 还没有记录 | 记一条 |
| 有主题和版本但没有任何记录 | 还没有记录 | 看看 AI 怎么用 |

拉取失败但已有数据时保留现有内容,只弹失败提示。

**AI 使用指南**:目录栏的指南按钮打开从右侧滑入的面板(`Sheet`),不顶替当前页面;正文渲染 shared 的 `mcpToolCatalog`。

### 11.4 结论页

- 目录栏:全部 / 各项目 / 个人。**默认落在「全部」**——卡片折叠态很轻,一次渲染全部不卡;不再「默认不加载」。
- 顶栏:搜索 + 「筛选」(关联项目 / 阶段)+「新建结论」。搜索连历史版本一起找,命中旧版时由后端返回 `matchedRev`。
- 卡片展开(`ConclusionCardBody`):左栏四节正文(结论/决策、关键数据、待办/未决、代码/文件位置),右栏来源、演进时间线与操作;内容区 ≥896px 并排,否则堆叠。
- 正文显示哪一版:用户点过的版本 > 搜索命中的版本 > 最新版。正在看旧版时顶部明示并可「回到最新」;卡片收起再展开回到默认。
- 空态(`ConclusionEmptyState`):还没有结论(带「按会话归档」的说明,出路「新建结论」)/ 没有匹配的结论(清除搜索 / 清除筛选)/ 这个范围还没有结论(查看全部)/ 连不上后端(重试)。

### 11.5 知识库与思维导图

- 知识库接入外壳:顶栏(标题 / 搜索 / 导入导出)+ 目录栏。窄屏下在顶栏输入搜索词时自动打开抽屉,焦点留在搜索框。刷新与「新建笔记」在目录栏顶部,按钮带文字。
- 思维导图列表接入外壳。**删除可撤销**:后端是硬删除,前端在删除前取整份文档快照,提示条里给「撤销」;撤销按快照重建(新 id、创建时间重置、版本号从 1 起)。重建失败会清掉残留的空图,并留一个「重试」。
- 编辑器顶栏显示保存状态:保存中 / 有未保存的修改 / 保存失败 / 已自动保存。首次出帧的尺寸回调与节点选中不再被当成修改——打开文档不会自动产生一个版本。

### 11.6 设置

- 设置从右侧滑入(`SettingsSheet`),按组分栏:模型配置 / Claude 配置 / 存储与备份 / 关于与隐私;市场版隐藏「Claude 配置」(它会读写用户的 `~/.claude/settings.json`)。
- 弹窗与侧滑面板的关闭按钮,无障碍文案统一为「关闭」。

### 11.7 与原型不一致的取舍

| 原型 | 实际 | 原因 |
|------|------|------|
| 版本旁的「给 AI 的指令」、空态里的「复制这句话」 | 不做 | MCP 工具自带说明,AI 自己用 `list_programs` / `list_versions` 查 id;怎么配合看「AI 使用指南」 |
| 「最近」的计数显示总数 | 显示会列出的条数(最多 12) | 与版本行「N 条」同口径;总数写在列表底部 |
| 搜索限定在当前范围 | 保持全局搜索 | 保留原有行为:想看某个功能点是怎么做的,一次搜到 |
| 右栏的 diff 直接铺开 | 默认收起,点开才渲染 | 真实 diff 可达数千行,「全部展开」时一次全渲染会卡 |
| 各处的删除都改成撤销 | 只有导图可撤销;工作记录的删除保留确认 | 工作记录的删除本来就有自动快照备份,删除主题或版本的影响面也大 |
| 多语言 | 只做中文 | 个人工具 |

### 11.8 验证方式

- 纯函数(过滤、按天分组、小节切分、diff 行数统计)与组件交互都有测试。
- 页面验证不连真实数据:用临时数据目录另起一个后端,在 1440 与 802(uTools 主窗)两个宽度、深浅两种主题下逐项检查;完事停掉进程并复核真实数据目录未被写入。
- ZCode 内嵌浏览器在后台不出帧,真实点击、焦点事件、动画收尾都不可靠;验证改用页面内合成事件与 DOM 测量。

### 11.9 遗留(不在本轮范围)

- 市场版 extension 的类型检查不过(任务派发下线时的遗留);CI 的 Node 20 与 `write-file-atomic@8` 的引擎要求不符。
- 旧测试里为绕开「两份 React」加的打桩已没有存在的理由,可逐步清理。
- 备份恢复 UI(见 §9)。
