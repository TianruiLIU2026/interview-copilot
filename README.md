# Interview Copilot

**Interview Intelligence Agent / 面经研究助手**：输入目标公司和岗位，研究多个公开来源的面试经历，输出可追溯的流程、问题、知识主题和考察重点。

## 产品方向与当前状态

2026-09-15 调整产品方向。Phase 1 优先自动面经研究，Phase 2 再加入 JD/Resume 交叉分析，Phase 3 形成个人面试策略。

当前 Sprint 2 已接入 Nowcoder 直连、小红书受限直连、问题抽取、质量过滤、两阶段准备题归并和问题中心 `/review`。小红书因账号/会话反爬限制不作为可靠生产依赖；Web Search 来源发现属于 Sprint 3。

## 产品文档

- [Product Brief](docs/product-brief.md)：定位、交互、输出、证据规则和 MVP 验证标准。
- [Roadmap](docs/roadmap.md)：Sprint 2 获取证据、Sprint 3 综合情报，以及后续阶段门槛。
- [技术架构建议](docs/technical-architecture.md)：数据契约、研究流程、引用、预算和部署约束。
- [Sprint 1](docs/sprint-01.md)：历史原型范围，不作为新方向的优先级依据。

## 本地运行现有原型

技术栈：Next.js App Router、TypeScript、Tailwind CSS；当前无数据库和登录。

安装依赖：`pnpm install`。模型调用使用 Huawei MaaS，在 `.env.local` 中配置以下变量。密钥仅供服务端读取，不提交环境文件；旧 Groq/OpenAI 配置不再用于模型调用。

```dotenv
HUAWEI_MAAS_API_KEY=your_api_key_here
HUAWEI_MAAS_BASE_URL=https://api-ap-southeast-1.modelarts-maas.com/openai/v1
HUAWEI_MAAS_MODEL=glm-5.2
```

修改环境变量后重新启动开发服务器。

运行 `pnpm dev`，打开 http://localhost:3000。当前入口为 `/review`，输入公司和岗位后执行 Sprint 2 面经研究流程；JD/Resume 交叉分析属于后续阶段。

检查：`pnpm lint`、`pnpm build`。先停止开发服务器再进行生产构建，完成后重新启动开发服务器，避免共享 `.next` 目录导致缓存冲突。

## 开发优先级

先验证公开来源获取、去重和引用，再开发聚类与六模块报告。用户价值验证通过后才加入个性化分析。投递跟踪、简历润色、求职 CRM、Dashboard 和 Workspace 暂缓。

Repository: https://github.com/TianruiLIU2026/interview-copilot.git
