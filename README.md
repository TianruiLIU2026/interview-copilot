# Interview Copilot

**Interview Intelligence Agent / 面经研究助手**：输入目标公司和岗位，研究多个公开来源的面试经历，输出可追溯的流程、问题、知识主题和考察重点。

## 产品方向与当前状态

2026-09-15 调整产品方向。Phase 1 优先自动面经研究，Phase 2 再加入 JD/Resume 交叉分析，Phase 3 形成个人面试策略。

当前代码仍为 Sprint 1 的 Resume/JD 文本分析原型，已有 Groq/OpenAI 服务端调用和四模块结果页。新公司/岗位检索与六模块研究报告尚未实现，本次仅更新文档，等待 review。

## 产品文档

- [Product Brief](docs/product-brief.md)：定位、交互、输出、证据规则和 MVP 验证标准。
- [Roadmap](docs/roadmap.md)：Sprint 2 获取证据、Sprint 3 综合情报，以及后续阶段门槛。
- [技术架构建议](docs/technical-architecture.md)：数据契约、研究流程、引用、预算和部署约束。
- [Sprint 1](docs/sprint-01.md)：历史原型范围，不作为新方向的优先级依据。

## 本地运行现有原型

技术栈：Next.js App Router、TypeScript、Tailwind CSS；当前无数据库和登录。

安装依赖：`pnpm install`。在 `.env.local` 中配置 `GROQ_API_KEY`，或使用 `OPENAI_API_KEY`；可用 `AI_MODEL` 指定模型。配置 Groq 时现有代码优先使用 Groq。密钥仅供服务端读取，不提交环境文件。

运行 `pnpm dev`，打开 http://localhost:3000。当前入口仍需 Resume/JD 文本，新面经研究入口尚未开发。

检查：`pnpm lint`、`pnpm build`。先停止开发服务器再进行生产构建，完成后重新启动开发服务器，避免共享 `.next` 目录导致缓存冲突。

## 开发优先级

先验证公开来源获取、去重和引用，再开发聚类与六模块报告。用户价值验证通过后才加入个性化分析。投递跟踪、简历润色、求职 CRM、Dashboard 和 Workspace 暂缓。

Repository: https://github.com/TianruiLIU2026/interview-copilot.git
