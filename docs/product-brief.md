# Product Brief

更新：2026-09-16。Sprint 1 已完成；真实检索仍未接入。

## 产品定位

Interview Copilot 第一阶段定位为 **Interview Intelligence Agent / 面经研究助手**。

用户输入公司和岗位，系统研究多个公开来源的候选人面试经历，清洗、去重、聚类并输出可追溯的面试情报，替代用户在牛客、小红书等平台反复搜索和整理的工作。

目标用户是已有明确目标公司与岗位、准备一次具体面试的候选人。核心价值是缩短面经研究时间。公开帖子是作者自述，不等于经过独立核实的公司事实。

## Sprint 1：已完成的问题结果原型

Sprint 1 固定了产品核心：用户消费的对象是**真实面试问题**，面经文章只是问题的 Evidence / Source。结果页不展示抓取记录、URL 去重数、provider 状态、内部置信度或人工审阅工作流。

## Phase 1：面经抓取与总结

### 输入与主流程

- Company、Job title 必填；JD 可选。
- 不要求 Location、Seniority、Department 或时间范围。
- Seniority 仅在原始来源能可靠识别实习、校招、社招时，作为问题来源的轻量标签展示。

Company + Job title + JD（可选）→ 面经获取 → 正文提取 → 问题提取 → 相似问题合并 → 问题级 A/B/C 分类 → Evidence 绑定 → 结果页。

当前使用本地静态样本验证这一结果结构；Sprint 2 才替换为真实获取流程。

### 证据与问题规则

- 每个标准化问题必须保留 `normalized_question`、原始问题或支持片段、来源标题、原始 URL，以及可得的面试轮次与 seniority。
- 相似问法可以合并，但不能为制造高频题过度合并；用户始终可以打开每一条原始证据。
- A / B / C 在**问题级**判断：综合来源公司/岗位、问题本身和目标 JD 的关系。A 为强相关，B 为相关，C 为补充参考；明显无关的问题不展示。
- 亲历性、平台、获取状态与内部相关性分数可以保留在后台，但不构成主要用户界面。

### Sprint 1 结果页

页面顶部仅说明整理出的相关问题数和强相关问题数。可补充来源说明，但不展示抓取、去重、provider 或 crawler 信息。

| 模块 | 输出与证据要求 |
| --- | --- |
| Interview Questions | 标准化问题，按 A 强相关、B 相关、C 补充参考分组；每张卡片显示可点击 Evidence |

来源贯穿展示：每条问题附来源标题、原始链接、平台和可可靠识别的轻量标签。事实性结论没有可定位证据时不发布为事实。

### UI 边界

- 不展示面经文章作为主体，也不提供用户修改 A/B/C、亲历性或保留状态的人工审阅工作区。
- 不生成原始证据中没有的问题，不将搜索摘要冒充正文证据。

## Sprint 1 完成标准

核心问题是：“针对我要面试的这个岗位，别人实际被问过什么？”Sprint 1 已完成输入形态、问题中心结果结构、问题级 A/B/C 分类和证据可追溯性的原型验证。

真实 Nowcoder / Xiaohongshu 获取、正文提取和自动问题抽取未在 Sprint 1 实现，属于 Sprint 2。

## 后续阶段

Phase 2：加入 JD 与 Resume，交叉分析 JD 明示要求、面经实际重点、JD 强调但样本少见的内容、JD 未强调但样本频繁出现的内容、匹配经历与准备 Gap。“样本未出现”不能推断为“不考”。

Phase 3：基于上述证据形成 Personal Interview Strategy，包括经历优先级、项目 Story、问题与经历映射、个人定位、知识补齐和 Interview Preparation Plan。

## 明确暂缓

Job application tracking、自动投递、Resume polishing、Cover letter、Job recommendation、Offer tracking、Interview outcome tracking、求职 CRM、Dashboard / Workspace、历史记录和登录。Phase 1 不新增数据库或复杂文件解析系统。

## 现有原型的处理

已有 Resume/JD 文本分析、Groq 调用和四模块结果页属于 Sprint 1 原型，可复用工程基础。它尚未实现自动面经研究。本次仅调整文档；后续批准开发后首页才切换到公司与岗位研究入口，Resume/JD 能力等待 Phase 2 重新评估。
