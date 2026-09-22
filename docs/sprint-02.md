# Sprint 2：本机双平台面经检索

## 当前结果

2026-09-17 09:28（Asia/Shanghai），通过本机 Node 脚本请求 `/api/research`，由 API 启动本机 Python crawler：

- 输入：`company=阿里云`，`jobTitle=产品经理`。
- 约 16.0 秒完成，小红书和牛客均为 `success`。
- 早期技术验收曾使用每平台 5 篇正文预算；该历史结果不代表当前正式验证上限。
- 小红书及本次牛客 Discuss 均有作者和发布时间；本次 Feed 未获得可确认的作者/发布时间，保持 `null`。

验证链路是本机 Node → 本机 Next.js API → 两个本机 Python 子进程 → 原 crawler 的 HTTP 请求。没有使用 Codex Web Search/Web Fetch 或浏览器直接访问牛客采集。

此前 Adapter 额外加入的 robots 预检已按用户要求移除，旧记录中的 `robots_disallowed` 是该预检产生的结果，不是原 crawler 的运行失败。产品状态不再包含 `robots_*`；Codex 工具自身的网络限制不进入产品响应。

## 基线与改动边界

实施目录：`C:\Users\User\Documents\Codex\2026-07-01\interview-copilot`。
实施前工作区干净，`HEAD db34110` 与远端 `main` 一致，包含 Sprint 1 完成提交 `bef0406`。
回滚参考快照：`work/sprint-2-before-db34110.zip`，不含 Cookie 或环境文件。

不做 JD analysis、LLM 总结、问题抽取、OCR、图片内容、评论、视频、数据库、历史或部署架构优化。没有提交或推送，外部爬虫仓库未修改。

## 接入方式

- `/api/research` 使用 Node.js runtime，通过 `spawn` 启动本机 Python 子进程，不经 shell 拼接用户输入。
- `research-adapter.py` 从现有爬虫目录导入 `scrape_nowcoder.py` / `scrape_xhs.py`，复用搜索、详情请求和小红书签名逻辑。
- Adapter 仅在当前平台子进程内替换 crawler 的 `requests` 引用，保留响应及原函数可能吞掉的错误；补齐 metadata、正文提取和统一字段。不改 upstream，不调用写文件的 `run()` 或 MCP 报告流程。
- 两平台通过 `Promise.allSettled` 并行；平台内部串行，搜索翻页与详情间隔 0.8 秒。正式覆盖验证每平台最多保留 15 篇可读取正文，最多尝试 45 个详情、搜索 3 页候选；候选重复会在详情前去重。可读正文是否为有效相关面经，仍由后续证据分析决定；不为凑满数量纳入无关或备考内容。
- 固定检索词：`公司 岗位 面经`，没有复杂 query expansion。
- 单个 HTTP 请求最长 12 秒，Adapter 软期限 180 秒，子进程硬期限 195 秒；超时保留已验证正文。Windows 超时/取消同时结束签名子进程。
- 只请求固定平台域名，拒绝非 HTTPS 或意外重定向；不绕过登录、验证码、拒绝访问或限流，不轮换身份或入口。
- 每请求在内存中处理，不缓存或落盘帖子；响应 `Cache-Control: no-store`。

## API 与数据契约

```json
{"company":"阿里云","jobTitle":"产品经理"}
```

两字段均为 1–100 字必填文本；只接收这两个字段，额外 `jd` 等字段返回 400。

`InterviewPost` 包含：

| 字段 | 说明 |
| --- | --- |
| `source` | `nowcoder` / `xiaohongshu` |
| `source_post_id` | 平台帖子 ID |
| `source_post_type?` | 牛客内部标识 `feed` / `discuss` |
| `url` | 规范化原帖链接，不返回小红书访问令牌 |
| `title`, `content_text` | 标题和可读取的文字正文 |
| `author` | 作者名称或 `null` |
| `published_at` | 有来源依据的 UTC ISO 时间或 `null` |
| `retrieved_at` | 正文获取时间，UTC ISO |
| `search_query` | 本次实际检索词 |
| `content_type` | `text` / `image_text`，后者只使用图文帖的文字 |

按平台 + 帖子类型 + ID 去重，并以规范化 URL 做第二重检查。不跨平台误合并 ID，不把牛客 Feed 与 Discuss 的 ID 混用。

返回 `posts` 和独立的 `execution`：

- 总体状态：`success | partial | failed`。
- 平台状态：`success | partial | restricted | failed`。
- 每平台包括 `reasons: [{code, message}]` 及 discovered/attempted/returned/skipped 计数。
- 正常检索但无可读正文可以是 `success` + 空列表；运行失败不得伪装为空结果。
- 一个来源失败保留另一个来源的帖子；技术计数不在产品页面展示。

错误代码保留来源请求的实际类别：`cookie_missing`、`cookie_invalid`、`rate_limited`、`captcha`、`access_denied`、`parse_error`、`timeout`、`network_error`、`upstream_error`、`post_unavailable`。运行依赖/本地配置错误另以 `dependency_missing` / `config_invalid` 返回。

`captcha` 包括验证码/安全验证；461 不直接认定 Cookie 过期。遇登录、验证、限流或拒绝访问停止该平台后续读取。错误信息为安全提示，不回显 Cookie、签名、访问令牌或原始异常文本。

## 页面

`/review` 仅提交公司和岗位，展示实时帖子的标题、正文预览/展开、作者、可得发布时间及原帖链接；缺失 metadata 如实说明。静态题目不混入实时结果。

已完成桌面/390px 移动端检查、长正文展开、HTML 转义、空结果、平台失败提示、无浏览器脚本错误检查。此前小红书 5 篇实时正文的页面展示已通过；当前 API 已验证双平台 10 篇正文，页面使用同一返回契约。

## 本地运行与验证

本机已有 Python 3.12、requests、PyExecJS、Node 和签名依赖；本轮没有安装依赖或更改系统环境。

服务端可选配置：

| 变量 | 默认 |
| --- | --- |
| `INTERVIEW_SPIDER_DIR` | 应用目录向上两级的 `interview-experience-spider` |
| `INTERVIEW_PYTHON` | Windows 用户本地安装的 Python；其他系统为 `python3` |
| `INTERVIEW_SPIDER_CONFIG` | 爬虫目录下 `config.json` |

小红书 Cookie 只由 Python 读取本地配置，不传浏览器、不放命令行参数。更新 Cookie 后下一次请求即生效，无需重启。

在上述实施目录执行：

```powershell
pnpm dev
```

开发服务器默认端口 3000 时，另一终端执行：

```powershell
node scripts/verify-research-local.mjs "阿里云" "产品经理" "http://127.0.0.1:3000"
```

本轮审阅服务器使用 3122：

```powershell
node scripts/verify-research-local.mjs "阿里云" "产品经理" "http://127.0.0.1:3122"
```

脚本只请求 localhost API；实际平台 HTTP 请求仍由本机 Python crawler 发起。脚本检查双平台、字段、正文预算、去重和执行状态，仅输出摘要。退出码 0 表示双平台均有正文；2 表示有来源没有正文（查看对应真实原因）；1 表示 API/契约/本地运行异常。

离线回归：

```powershell
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -B scripts/test-research-adapter.py
node --test scripts/test-research.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

Python 10 项、Node 7 项通过。Python 测试调用原 crawler 函数、替换 HTTP 响应，覆盖 Feed/Discuss、嵌套正文、预算、过滤、metadata、Cookie、验证码、限流、JSON 解析失败与超时；明确检查牛客直接调用原搜索接口，无额外预检请求。

现有 ESLint FlatCompat 在 pnpm 结构下存在插件解析问题；使用 `work/eslint-research.config.mjs` 指向现有依赖运行同一规则，未修改依赖或配置。类型检查、独立 lint 与生产构建（`next build --no-lint`）已通过。此次只修改 Python Adapter、相应测试/验收说明并增加本地验证脚本，不需要重新构建未变更的 Next.js 代码。

## Analysis Layer（2026-09-17）

当前主流程：`/review` 输入 company + jobTitle → `/api/research` → `/api/research/analyze` → 分类问题概览。原始面经现在是次级来源视图；前面的 retrieval 验收记录描述上一阶段，不再代表主结果 UI。

### 实现与规则

- `app/api/llm.ts` 从原简历分析接口提取共用 provider 配置，沿用 GROQ_API_KEY / OPENAI_API_KEY、AI_MODEL / OPENAI_MODEL 和原默认模型；旧接口仅改用这个配置函数，其他分析逻辑保留。
- 分析接口接收本次 company、jobTitle、posts。逐帖先执行 LLM 相关性筛选，再对 relevant 帖执行 LLM 问题提取。excluded 和 uncertain 不进入问题统计。
- 帖子使用平台 + 帖子类型 + ID 关联；ID 缺失时用规范化 URL 的稳定哈希补充 post_key，不跨平台仅凭 ID 关联。
- 原文不改写。LLM 选择正文行号，程序回填 evidence_text，并验证 original_question 是证据中的连续原文。证据同时返回 UTF-16 字符偏移，可由原正文切片复核；非法分类、行号或引文使该帖提取失败，不伪装为空列表。
- 当前只使用四类一级主题（产品与业务、AI 与技术、项目与协作、职业动机与岗位认知）；不展示二级 topic。无实际提问的相关面经返回 empty；提取/服务失败返回 failed，均有独立状态。
- 聚类真实调用 LLM，输入为已校验的原始问法、标准化问题和上下文。要求每条提取记录恰好属于一个簇；类别和成员 ID 全部校验。最终题目选自该簇已有标准化问题，不让聚类模型发明新题。
- 代码按每簇不同 post_key 计算 occurrence_count/source_post_count/platform distribution，保留全部原始问法、证据与提取→簇映射。同帖重复问法不增加频次。
- 语义聚类失败时保留原帖/提取结果，但不把未归并结果冒充最终频次。单帖失败不影响其他帖。
- `/review` 默认展示分类问题和本次有效样本数，按来源帖子数降序；支持分类筛选和证据展开。原帖只在 secondary view 展示，不显示内部置信度、爬虫指标或筛选调试记录。
- 应用请求仅在内存处理；work/ 中的固定样本和验收结果是开发验证材料，不是用户历史功能。不新增依赖、数据库、答案生成、OCR、JD 或大规模采集。

### 限额与失败处理

单次模型调用 70 秒，总分析预算 300 秒；429 根据 Retry-After 至多退避重试一次，超过预算停止并说明。模型输出/证据/聚类校验失败不会由手写问题或单例假聚类顶替。40 篇及每帖 40,000 字符是分析请求保护，不是最终产品检索预算；当前正式覆盖验证每平台最多 15 篇。

### 真实固定样本验收

上一阶段没有保存完整的 10 篇响应，仅保存摘要。因此以相同公司“阿里云”和岗位“产品经理”、相同 5 篇/平台预算重新获取了 10 篇真实正文，固定在 `work/analysis-input.json` 后再执行分析，没有伪称是完全相同的历史响应。

最终固定样本运行：10 篇 → 6 篇 relevant、4 篇 excluded、0 篇 uncertain、0 篇失败；6 篇有效面经中 2 篇无具体提问，4 篇贡献 29 条实际问题 → 29 个问题簇。聚类已执行，但这批数据没有被确认的同义重复，各簇为 1 个来源帖；不能宣称得到跨平台高频题。

另对用户给出的三条职业动机语句执行真实 LLM 聚类：两条“解决方案岗位转产品”归同簇，一般“为什么想做产品”保持另一簇。它是受控语义对照，不计入真实来源/频次。

### 复跑

在项目目录执行，凭证由原 `.env.local` 加载，不输出密钥：

```powershell
node scripts/verify-analysis.mjs work/analysis-input.json work/analysis-result.json
node --test scripts/test-question-analysis.mjs
node --test scripts/test-research.mjs
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -B scripts/test-research-adapter.py
```

分析回归覆盖：平台 ID 冲突、ID 缺失稳定键、证据及偏移、无问题/失败/不确定/排除的区别、帖内去重及跨平台统计、聚类成员完整性、单帖失败隔离、聚类失败不输出伪结果。模拟数据只用于边界测试，交付的问题列表来自实际模型执行。

本阶段新增/修改：`app/api/llm.ts`、`app/api/analyze/route.ts`、`app/api/research/analysis.ts`、`app/api/research/analyze/route.ts`、`app/types/question-overview.ts`、`app/review/page.tsx`、`scripts/verify-analysis.mjs`、`scripts/test-question-analysis.mjs`、本说明。未修改 upstream crawler，未提交/推送。

### 最终浏览器端到端与服务限制

目标“阿里云 + 产品经理”。2026-09-17T05:45:50Z 的真实浏览器运行约 69.8 秒：检索 10 篇；确认相关 5 篇，其中 1 篇提取时限流，另 5 篇尚未完成筛选，共 6 篇失败；4 篇有效样本（含 2 篇无具体问题）贡献 10 条问题，实际 LLM 聚类为 10 个簇，页面展示部分结果并明确限流提示。整体 `partial`，不能称为全量端到端成功。

前文固定样本完整运行的 29 题仍保留于 `work/analysis-result.json`；最新页面运行单独保存于 `work/analysis-e2e-result.json`，不混用数量。问题卡片数量、每条证据及字符偏移、来源映射、分类筛选、原帖视图 10 篇、移动端布局及浏览器无异常检查均通过。

聚类输入已去除反复重复的长证据段，只传原始问法、标准化问题和限定上下文；完整证据仍在结果中保留。成员遗漏/重复允许一次 LLM 结构修复，二次仍无效则失败；记录 `clustering_error_code`，不伪造单例聚类结果。25 项离线回归、类型/独立 lint/生产构建通过。

已知限制：本批真实数据没有被确认的同义重复，因此没有真实多来源合并簇，不能制造多帖高频题。用户提供的三条对照句经实际 LLM 验证合并与分离边界，明确不属于真实样本统计。模型服务限流仍可能导致部分结果，页面可以使用本次原帖重试分析，不重新采集。

### 稳定性与质量收尾（待真实模型复验）

- 分析重试携带 `analysis_input_id` 与已完成的 `post_analyses`。服务端仅复用与同一目标、同一正文完全匹配且证据重新校验通过的结果；成功、排除、不确定和空问题帖子不重复调用，相关但提取失败只补提取，未筛选帖子才重做筛选，随后对全部有效提取统一重聚类。
- 429 最多重试两次并退避；支持秒数和 HTTP 日期格式的 `Retry-After`。较长等待返回 `retry_not_before`，页面在该时间前不发起重复请求。明确的账户配额错误单独标为 `quota_exhausted`，不切换服务商。
- `failed_stage` 区分筛选、提取和未开始；聚类失败保持独立状态，已提取问题仍保留。`contributing_posts` 明确贡献问题的帖子数。
- 人工审核固定输入全部 29 条提取、4 篇排除和 2 篇相关无问题帖子，发现两个问题被错误组合、两处标准化漂移及一条项目介绍漏提。已局部收紧提示词；原运行结果不手工改写，须由真实模型复跑确认。
- 固定样本没有可确认的真实跨帖同义题，真实合并案例仍是验收限制。固定输入和每篇正文 SHA-256 已保存到当前任务交付目录。
- 此轮稳定性验收时用户已要求停用 Groq，但 Huawei MaaS 地址和模型尚未配置，因此没有调用模型；该轮固定样本复跑和页面增量恢复验收尚未完成。

## Huawei MaaS 调用切换（2026-09-17）

- 共用服务端配置改为 `HUAWEI_MAAS_API_KEY`、`HUAWEI_MAAS_BASE_URL`、`HUAWEI_MAAS_MODEL`。默认地址为 `https://api-ap-southeast-1.modelarts-maas.com/openai/v1`，默认模型为 `glm-5.2`；不再使用 Groq/OpenAI 密钥或自动回退至旧提供方。
- 面经分析与旧简历分析均使用该配置。移除 Groq 专用模型回退及 reasoning_effort；使用华为文档支持的 `max_completion_tokens` 和 `chat_template_kwargs.thinking=false`。
- 华为 OpenAI 兼容接口参数表未列出 `response_format`，因此面经分析在提示中明确传入完整 JSON Schema，保持 JSON 解析、字段/证据校验和现有结构修复流程，不宣称服务端强制 Schema。
- 本地地址和模型已配置，但尚缺 `HUAWEI_MAAS_API_KEY`。离线请求契约验证不代表华为真实调用成功；凭证注入后再执行固定样本和页面验收。
- 验证：4 项华为请求契约测试与11项分析回归全部通过；TypeScript和改动代码 ESLint通过。没有调用真实模型，没有提交或推送。
- 官方接口说明：https://support.huaweicloud.com/intl/zh-cn/model-call-maas/model-call-021.html

### Huawei MaaS 最终复验

- Huawei MaaS `glm-5.2` 已完成固定 10 篇真实复跑：6 篇相关（4 篇贡献问题、2 篇无具体问题）、4 篇排除、0 篇不确定、0 失败，最终 30 条提取和 30 个问题簇。
- 质量修正只重提首篇并重聚类，共 2 次模型调用；其余 9 篇结果逐字复用。职业动机拆分、标准化漂移、项目介绍和首篇漏提均已修正。
- 页面真实检索得到 8 篇正文，首次完成 19 条提取后聚类输出无效。恢复请求完整复用 8 篇分析，只调用一次聚类，得到 19 个簇；问题、来源和统计未重复。
- MaaS 输出允许清理 JSON 代码围栏和短前缀，随后仍执行严格 schema、原文证据和聚类成员校验。解析或成员失败只允许一次结构修复。
- 固定样本和一次少量牛客补充查询没有找到可确认的真实跨帖同义题，因此真实跨帖合并案例仍保留为验收限制，不制造数据。

### 最终产品展示

- 恢复问题级 A/B/C：综合目标公司/岗位、来源公司/岗位、问题内容和限定场景判断，与主题分类相互独立（当前已更新为四类），不使用频次评级。本次真实固定样本为 A 11、B 19、C 0。
- 新增来源级亲历性与正文证据。真实贡献问题的 4 个来源中，2 个为亲历、2 个因仅呈现考点/题目清单而无法确认；没有仅凭标题判定亲历。
- 主问题卡片仅展示标准化问题、中文主题和可直接打开原帖的来源标签。频次、平台数量、原始问法、证据和字符偏移继续保留在数据及次级原帖视图。
- 前置筛选允许其他公司的相近岗位或产品/云/AI 场景进入 C 类候选；纯备考题库及明显无关内容继续排除。当前真实样本没有符合 C 的问题，也没有双平台同义簇。

## Sprint 2 收尾状态（2026-09-22）

Sprint 2 已完成当前验收范围：Nowcoder 本机实时检索、岗位匹配与来源资格筛选、亲历性/补充证据处理、问题抽取与质量过滤、两阶段面试准备单元归并、专业 canonical wording、四类主题、相似问法与证据来源映射，以及 Sprint 1 问题中心 `/review` 页面。

小红书直连已经实现并保留平台错误状态，但由于账号/会话反爬限制，可能返回 `cookie_invalid` 或 `captcha`。因此小红书直连不视为可靠的生产依赖，Sprint 2 不再继续解决该限制。后续 Sprint 3 的来源策略为 **Nowcoder 直连 + Web Search 来源发现**；小红书可以作为可选的公开发现来源，但不是硬依赖。本项目本轮不实现 Sprint 3。

分析结果快照写入 `work/live-analysis-snapshots/<run_id>.json`。每次运行使用唯一 run ID，并分别记录纳入、`excluded_from_primary`、真实失败/缺失及重复 ID；排除项不计入缺失。


### Sprint 1 产品基线恢复

- /review 恢复 Sprint 1 的真实面试问题标题、Company / Job Title / 可选 JD 表单、边框概述、A/B/C 分组说明、彩色徽标和卡片内 Evidence。
- 真实 retrieval 与 analysis 数据替换静态问题数据；原帖全集降为底部默认关闭的次级来源视图。JD 不进入本轮 API。
- 将基线保护和重大 UX 变更前置报告规则写入 AGENTS.md 与 docs/product-brief.md。


## 2026-09-17 问题质量与展示修订（当前规则优先）

- 上文 A/B/C 分组、默认 Evidence 片段及 30 题数量为上一轮历史快照，不作为当前契约。
- 当前按四类主题组织列表，A/B/C 为问题标签；来源公司仅辅助，核心能力与正文场景决定等级。具体职业转换通常为 C，空泛提问 excluded。
- 卡片仅标准化问题 + 相关性 + 平台链接 + 亲历性；unknown 前台显示非亲历。平台与亲历性逐原帖相邻，只有平台标签可点击。
- 次级来源视图仅显示最终问题关联帖子。频次及处理统计保留后台，主页面不展示。
- 新规则版本参与输入标识与成功结果复用判断；旧判断必须重新分析。新规则内增量重试仍只补失败步骤，排除问题与失败问题独立记录，聚类原始成员保留供恢复。

本轮固定样本真实重跑完成：10 篇获取，6 篇相关（4 篇贡献题、2 篇无题），4 篇排除，失败 0；提取 30 条，问题级排除 4 条，最终 26 簇（A 12/B 4/C 10）。主题 8/6/6/6。完整逐题对照与证据验收见 sprint2/outputs/quality-v2-acceptance-report.md 及 quality-v2-comparison.md。32 项 Node + 10 项 Python 测试、类型、lint、构建通过。真实多来源簇仍未确认，标签布局使用独立标注的界面测试数据，不混入真实结果。

## 2026-09-18 双平台覆盖验证

- 每平台最多保留 15 篇可读取文本正文；候选搜索最多 3 页，详情尝试最多 45 次。可读取正文是采集条件，不代表已经通过真实经历和岗位相关性筛选。
- 详情仍串行并保留间隔；平台并行且独立报错。Python 软期限 180 秒，应用子进程硬期限 195 秒；登录、Cookie、验证码及访问限制原样返回，不绕过。
- 三组固定输入：阿里云 + 产品经理（30 篇），腾讯云 + AI 产品经理（22 篇），字节跳动 + 后端开发工程师（30 篇）。均由本机 API 启动现有 Python crawler 获取；不使用 Codex 网页抓取。后续分析复跑复用这 82 篇正文。
- 扩样发现逐帖 300 秒期限与聚类共用，逐帖超时会使已提取问题无法归并。聚类改用独立 150 秒阶段期限（单次调用 120 秒，至多一次结构修复），批量聚类输出上限为 16000 token。真实长帖出现 incomplete_output 后，逐帖提取/展示输出上限改为 8000 token，筛选仍为 500；证据校验、重试次数及凭证配置不变。外部取消仍终止全部阶段。
- `scripts/run-coverage-validation.mjs` 分别保存检索和分析结果，支持原有增量重试；`analysis-runtime` 复用产品函数并保存分析阶段检查点，用于本机质量核验。它不替代页面/API 验收。
- 覆盖输入完成不等于分析质量验收通过；最终结果及未解决状态以本轮覆盖报告为准。
- 本轮已返回检查点：阿里云 122 条提取、腾讯云 66 条提取；字节增量分析阶段保存 213 条提取。三组尚未全部完成有效聚类与展示，不能将这些数量作为最终问题数。真实错误包括 timeout、incomplete_output、invalid_output、invalid_evidence；没有确认账户配额不足。
- 扩样抽查还发现「介绍实习项目，讲一下平台输入到输出完整链路」被过度过滤，以及抽象考点可能被扩写为问题的风险，仍需局部复验。依据项目累计等待 10 分钟门槛停止追加模型重试，保留限时运行检查点与未完成状态。第三平台验收门槛尚未通过。

## 2026-09-18 岗位匹配与分批聚类修正

- 新增结构化岗位族判断：`exact`、`adjacent`、`mismatch` 及简短理由。`mismatch` 在提取前排除，不能成为问题、来源标签或次级来源材料。候选数、岗位匹配后相关面经数和最终问题来源数分开保留于内部验收数据。
- 为复用固定 82 篇正文，旧版已校验证据可在正文、目标公司和目标岗位一致时复用；本轮仍重新执行岗位匹配和展示审定。旧版全量聚类结果不复用。
- 全量聚类改为候选小组：先在同主题内检查所有基础文本相似对并形成连通候选组，因而可能跨初始场景桶的重复会进入同一候选组；逐组模型判断，每组最多 24 条。成功组保存成员与结果，重试仅调用失败组。失败组明确状态，不输出未经验证的单例或来源统计。
- 本轮不扩大搜索源或每平台正文预算，不接入第三平台，不提交或推送。最终三组真实运行与页面验收结果以覆盖报告为准。
