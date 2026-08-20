# 提示词管理器 MVP 边界访谈

## Ticket 01–11 实施计划（2026-08-20）

- [x] Ticket 01：保存第一条提示词并跨重启保留
  - [x] 建立项目级 Git 仓库与最小 TypeScript 桌面应用骨架
  - [x] 以运行中应用公开行为 seam 逐条执行 RED→GREEN
  - [x] 验证隔离真实资料库、失败原子性、重启持久化与中文界面
  - [x] 运行 typecheck、相关测试、全量测试和构建
  - [x] 对本 Ticket 运行双轴 code review，修复阻塞项并本地提交
- [x] Ticket 02：完成提示词查看、编辑和删除闭环
  - [x] 选择提示词进入直接可编辑表单，显式保存并跨重启保留
  - [x] 取消编辑放弃暂存更改，不产生自动保存或草稿
  - [x] 切换提示词与关闭窗口时对脏表单执行放弃确认
  - [x] 删除前确认，覆盖取消与永久删除
  - [x] 以可控故障验证保存和删除失败的中文错误及原子性
  - [x] 运行 typecheck、Ticket 测试、全量测试、构建、双轴 review 并提交
- [x] Ticket 03：使用分类和标签组织提示词
  - [x] 扩展本地资料库为稳定身份的分类、标签和提示词关系，并兼容 01–02 既有记录
  - [x] 以运行中应用 seam 验证内联创建、单分类、多标签和跨重启关系保留
  - [x] 验证名称整理、空名拒绝、集合内大小写不敏感唯一和跨集合同名
  - [x] 验证重命名同步反映到既有关联，未使用组织实体不会自动删除
  - [x] 验证删除分类/标签只移除对应关系且不删除提示词
  - [x] 以可控写故障验证关系保存、重命名和删除均不暴露部分状态
  - [x] 运行 typecheck、Ticket 测试、全量测试、构建、双轴 review 并提交
- [ ] Ticket 04：在管理窗口完成统一搜索
- [ ] Ticket 05：通过快捷窗口完成取用闭环
- [ ] Ticket 06：让资料库文件完整往返
- [ ] Ticket 07：安全替换非空资料库
- [ ] Ticket 08：用默认全局快捷键驱动唯一快捷窗口
- [ ] Ticket 09：完成后台桌面应用生命周期
- [ ] Ticket 10：配置快捷键与登录后自动启动
- [ ] Ticket 11：完成隐私与离线行为门禁

### 执行约束

- 严格按编号顺序执行；每张 Ticket 开始前重新调用 `implement` skill。
- 每张 Ticket 只实现自身验收标准，不提前实现后续产品行为。
- 测试只经过运行中应用的公开行为 seam；平台能力使用该 Ticket 允许的可控 adapter。
- 每张 Ticket 完成前必须通过 typecheck、相关测试、全量测试与构建。
- 每张 Ticket 单独执行双轴 code review，解决阻塞问题后形成一个本地 commit。

### Review

- Ticket 01：Electron + TypeScript 最小桌面切片完成；8 个 Playwright 场景通过真实窗口与隔离资料库验证保存、校验、正文保真、重复、重启和读写失败原子性。
- Ticket 01 门禁：`npm run typecheck`、`npm run test:ticket01`（8/8）、`npm test`（8/8）、`npm run build`、`git diff --check` 全部通过。
- Ticket 01 双轴 review：Standards 1 个 hard finding 与 2 个代码气味、Spec 3 个重要问题均已处理；最终复审 Standards 0 findings、Spec 0 findings。
- Ticket 02：查看、显式编辑、取消、脏表单离开确认和永久删除闭环完成；11 个专项 Electron 工作流覆盖窗口关闭、应用退出、渲染器加载失败、字段校验和写入失败原子性。
- Ticket 02 门禁：`npm run typecheck`、`npm run test:ticket02`（11/11）、`npm test`（19/19）、`npm run build`、`git diff --check` 全部通过。
- Ticket 02 双轴 review：首轮 Standards 2 findings、Spec 2 findings 均已处理；最终复审 Standards 0 findings、Spec 0 findings。
- Ticket 03：稳定 ID 的单分类/多标签关系、内联暂存创建、名称唯一性、重命名和删除生命周期完成；9 个专项 Electron 工作流覆盖跨重启、写失败原子性和重叠写入。
- Ticket 03 门禁：`npm run typecheck`、`npm run test:ticket03`（9/9）、`npm test`（28/28）、`npm run build`、`git diff --check` 全部通过。
- Ticket 03 双轴 review：首轮 Standards 与 Spec 各 1 个高严重度并发丢更新 finding 已处理；最终复审 Standards 0 findings、Spec 0 findings。
- 待 02–11 完成后继续记录逐票 commit、验证命令、结果和剩余平台认证边界。

- [x] 读取访谈、领域建模与仓库工作流规则
- [x] 明确目标用户与核心使用场景：单个用户、单台设备、本地离线取用
- [x] 明确提示词、分类、标签的领域含义与约束
- [x] 明确快捷唤起后的最短使用流程：选中后复制完整内容并关闭窗口
- [x] 明确搜索范围、匹配、优先级、排序与命中展示方式
- [x] 明确新增、查看、编辑、确认删除的最小管理能力
- [x] 明确整库 JSON 导入导出的用途、格式、覆盖策略与失败保护
- [x] 明确 Windows 与 macOS 的自用构建产物、系统版本及 CPU 支持边界
- [x] 列出 MVP 功能、明确非目标及验收标准
- [x] 复核边界已最小、完整且可供开发

## 开发 Spec 整理

- [x] 读取 `CONTEXT.md`、`docs/MVP_SPEC.md` 与仓库现状
- [x] 整理功能范围、用户故事、关键行为与边界条件
- [x] 明确最少测试接缝、测试边界与验收标准
- [x] 生成可直接用于开发的 Spec
- [x] 验证 Spec 未重新讨论需求、未扩展范围、无未决项
- [x] 核对 Issue Tracker 发布条件

## Review

已完成 46 个逐项边界决定，并对最终规格进行冲突与待定项扫描。

- 核心闭环：全局快捷键唤出、搜索、复制正文、关闭窗口。
- 管理闭环：提示词及分类标签的添加、编辑、显式删除。
- 数据闭环：本机固定存储、整库 JSON 导出、校验与备份保护的整库导入。
- 交付边界：开发者自用的 Windows x64 `.exe` 与 macOS Apple Silicon `.app`。
- 非目标和十项验收标准已写入 `docs/MVP_SPEC.md`。
- `CONTEXT.md` 只保留领域词汇，不混入界面和实现规则。
- 最终扫描未保留功能待定项；产品边界已最小、完整且可供开发。

### 开发 Spec 整理结果

- 已生成 `docs/DEVELOPMENT_SPEC.md`，包含功能范围、58 条用户故事、实现契约、关键行为、边界条件、测试决策、测试边界、18 条验收标准和非目标。
- 测试采用一个“运行中桌面应用边界”主接缝；真实 Windows/macOS 只认证无法由平台替身证明的系统集成。
- 已修正现有文档中的三处一致性表述：取用仅复制完整正文；只有正文命中时摘要才定位命中位置；空资料库导入不创建或显示备份路径。
- 已扫描待定标记、尾随空格和关键范围词，未发现未决产品需求或范围扩张。
- 当前目录不是 Git 仓库，且没有 Issue Tracker 与 `ready-for-agent` 标签配置，因此未发布 Issue；需先运行 `/setup-matt-pocock-skills`。

## Ticket 拆分审核

- [x] 读取 `docs/DEVELOPMENT_SPEC.md`、领域词汇与仓库现状
- [x] 判断是否存在必须前置的基础重构：当前无代码，因此无重构
- [x] 按可独立验证的纵向功能切片设计 12 个 Ticket
- [x] 为每个 Ticket 写明验收标准与 `Blocked by`
- [x] 审查每个 Ticket 可在全新 Context 中独立完成
- [x] 向用户提交完整拆分方案
- [x] 用户确认后发布 Ticket；本任务不 implement

### 14 个 Ticket 修订草案

- [x] 按用户确认的 11 项修正重写 Ticket 边界
- [x] 将原 09、12 拆分为单一完成目标
- [x] 消除默认快捷键、后台生命周期和设置之间的隐藏循环
- [x] 逐条核对 18 条验收标准覆盖
- [x] 扫描新增产品行为与非目标冲突
- [x] 提交完整修订草案供最终确认；确认前不发布、不 implement

#### Review

- 完整草案保存在 `tasks/ticket-draft.md`，共 14 张纵向 Ticket 和 18 行 Spec 验收覆盖映射。
- 最终硬依赖为：`01→02→03`；`03→04→05→08→09→10`；`03→06→07`；`07+10→11`；`11→12/13`；`12+13→14`。
- Ticket 11 先完成隐私与离线门禁，避免 Windows/macOS 认证基于门禁修复前的过期产物；12、13 在门禁后仍可并行。
- 用户列出的 11 项修订已全部落实；精确空状态按用户决定归 Ticket 06。
- 机械检查确认 14 个 Ticket 标题、14 个 `Blocked by` 和 18 条验收映射；独立覆盖审计与依赖审计均无遗留问题。
- 未发现 `docs/DEVELOPMENT_SPEC.md` 范围遗漏或新增产品功能；真实 Windows/macOS 环境只作为执行前提。
- 草案经用户最终确认后已发布到本地 Issue Tracker；本任务没有开始 implement。

### Ticket 发布

- [x] 读取 Local Markdown Issue Tracker 规范
- [x] 按依赖顺序发布 14 个独立 `ready-for-agent` Ticket
- [x] 核对文件编号、状态和 `Blocked by` 引用
- [x] 复核每张票可在单个全新 Context 中领取
- [x] 对照完整功能范围、18 条验收标准、测试边界和非目标
- [x] 补齐 Windows/macOS 真实认证中的默认自动启动状态、搜索框焦点和未签名产物运行证据
- [x] 完成最终发布复核并记录结果

#### Review

- 已在 `.scratch/prompt-manager-mvp/issues/` 发布 14 个独立 Markdown Ticket，编号 `01` 至 `14`，状态均为 `ready-for-agent`。
- 机械校验通过：14 个文件、14 个标题、14 个状态行、14 个 `Blocked by` 声明；无待定标记。
- 依赖审计通过：无自环、循环、缺边或传递冗余边；当前 frontier 只有 Ticket 01。
- 覆盖审计通过：完整功能范围、关键边界、18 条验收标准、测试边界和非目标均有落点，未新增产品功能。
- 单 Context 审计通过：每张票包含独立交付、依赖、验收、测试接缝或真实环境前提及可复现证据要求。
- Windows/macOS 认证票明确覆盖自动启动默认关闭、快捷窗口搜索框自动聚焦，以及未签名（macOS 同时未公证）产物的实际运行。
- 本次只发布 Ticket，没有开始 implement。

### 12 个 Ticket 二次自检

- [x] 逐票核对能否在单个全新 Context 内独立理解、实现和验证
- [x] 核对 Ticket 粒度，识别过大、过碎及可安全合并项
- [x] 重新计算 `Blocked by`，只保留真正硬依赖
- [x] 将 `docs/DEVELOPMENT_SPEC.md` 的功能、边界、验收和测试要求映射到 Ticket
- [x] 扫描 Ticket 是否引入 Spec 之外的产品要求
- [x] 汇总修订建议；用户确认前不发布、不 implement

#### Review

- 原 01–08 中，03/04 偏大但规则内聚，仍适合作为单票；原 09 与 12 各包含两类独立完成目标，应分别拆开，建议调整为 14 票。
- 原 08/09 存在隐藏依赖循环：登录启动行为依赖后台生命周期，而后台票中的快捷键行为又依赖快捷键能力；修订后先完成默认快捷键驱动的唯一快捷窗口，再分别完成后台生命周期与可配置设置。
- 明确漏项：快捷窗口打开管理窗口；空资料库有效导入也必须先确认；Windows/macOS 产物均需验证简体中文界面。
- 明确越界：删除“管理窗口提供打开快捷窗口入口”和“导出时显示未加密警告”；两者均未由 `docs/DEVELOPMENT_SPEC.md` 要求。
- 首次正常启动管理窗口归入首个纵向切片；按用户确认，精确空状态归 Ticket 06，使“添加”和“导入”入口在该切片完成后均可用。
- Windows 与 macOS 的真实设备/系统是执行环境前置，不写成 Ticket 依赖；环境不足时必须报告阻塞证据，不得伪称认证完成。
- 用户确认前仍不发布 Ticket、不 implement。

## Engineering skills 仓库设置

- [x] 只读检查 Git 远端、Agent 指令文件、领域文档与现有配置
- [x] 检查 triage skill 是否已安装及单/多上下文信号
- [x] 逐项确认 Issue Tracker 与 triage 标签方案（Local Markdown；默认标签）
- [x] 展示 Agent skills 配置及 `docs/agents/*.md` 完整草稿
- [x] 用户确认后写入配置文件
- [x] 验证文件内容、路径与重复区块
- [x] 在本节补充 Review 结果

### Review

- 已创建 `AGENTS.md`，其中 `## Agent skills` 及三个子区块均唯一。
- Issue Tracker 使用 `.scratch/<feature>/` 下的 Local Markdown 文件。
- triage 使用五个默认角色标签。
- 领域文档采用根级 `CONTEXT.md` 与 `docs/adr/` 的 single-context 布局。
- 三个 `docs/agents/*.md` 文件均与技能种子模板逐字一致，且所有引用路径存在。

## Ticket 04：管理窗口统一搜索

- [x] 固定 Ticket 04 基线并建立可控时间的隔离资料库测试数据入口
- [x] TDD：验证单一搜索框、四个互斥范围、默认“全部”及实时字面筛选
- [x] TDD：验证四种范围的字段边界、查询首尾去空格、英文大小写不敏感与无结果状态
- [x] TDD：验证非空查询的最高命中字段优先级，以及已取用/未取用的精确排序
- [x] TDD：验证空查询按最近取用时间与创建时间排序全部提示词
- [x] TDD：验证标题、分类、标签、正文摘要展示及所有可见字面命中高亮
- [x] TDD：验证正文摘要围绕首次命中，空查询摘要从正文开头生成
- [x] TDD：验证选择管理结果只打开编辑区域，不复制且不更新最近取用时间
- [x] 将匹配、排序、摘要和高亮投影收敛到可供后续快捷窗口复用的单一搜索模块
- [x] 运行 Ticket 04 专项测试、完整测试、类型检查与构建
- [x] 并行执行 Standards 与 Spec 独立代码审查，修复全部有效发现后重新审查
- [x] 更新 Ticket 状态与本节 Review，确认工作树范围后创建一个本地提交

### Ticket 04 Review

- 新增统一 `searchLibrary` 深模块，一次生成入选、最高命中字段、时间排序、正文摘要和安全高亮片段；管理 renderer 不重复实现搜索规则。
- 四范围、字面包含、查询整理、ASCII 英文大小写、中文多行、特殊字符、无结果、字段优先级、空/非空时间排序均由隔离真实资料库的应用行为测试覆盖。
- 结果只展示标题、可选分类、标签和正文摘要；所有可见字面命中由文本节点与 `mark` 渲染，超长查询也完整覆盖首次正文命中。
- 点击管理结果只打开编辑表单；剪贴板哨兵和持久化 `lastUsedAt` 均证明不会发生取用。
- 首轮 review 的有效发现均已修复：去除关闭表单的重复异步搜索，补齐长查询与中文多行测试，并让空库从首帧开始隐藏搜索控件。
- 最终门禁：Ticket 04 6/6，全量 34/34，typecheck/build/diff-check 通过；最终 Standards 与 Spec 均 0 findings。
- 一次并行门禁运行曾因资源竞争使 Ticket 02 用例触发总时限；该用例独立 1/1、随后串行全量 34/34 均通过，未修改产品行为或测试时限。
