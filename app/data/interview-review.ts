export type Relevance = "A" | "B" | "C" | "excluded";
export type ExperienceType = "firsthand" | "reference";

export type ReviewEntry = { id: string; title: string; body: string; url: string; platform: "nowcoder" | "xiaohongshu"; relevance: Relevance; experienceType: ExperienceType; exclusionReason?: string; sourceFiles: string[]; stage?: string; seniority?: string };
export type ReviewQuestion = { topic: string; question: string; sourceIds: string[]; relevance: Exclude<Relevance, "excluded"> };

// 仅保留人工复核所需片段与公开 URL；完整抓取数据不进入项目仓库。
export const reviewEntries: ReviewEntry[] = [
  { id: "aliyun-pm-round-2", title: "阿里云产品经理二面面经", body: "二面约 40 分钟，看重简历深挖：自我介绍、电商与内容实习经历、使用过的 AI 产品及其优点、最想做的互联网方向。", url: "https://www.nowcoder.com/discuss/628558252044840960", platform: "nowcoder", relevance: "A", experienceType: "firsthand", sourceFiles: ["aliyun-ai-pm.json", "nc2.json"], stage: "二面" },
  { id: "lingyang-ai-pm", title: "阿里云瓴羊产品经理", body: "作者记录约 40 分钟面试：智能替代、个人角色、AI 产品和传统产品迭代差异、算法协作、平台产品与 ToB 产品差异，以及 AI 产品商业化。", url: "https://www.nowcoder.com/feed/main/detail/4c7751325be34aa2a237894dfc252347", platform: "nowcoder", relevance: "B", experienceType: "firsthand", sourceFiles: ["aliyun-nowcoder.json"] },
  { id: "aliyun-pm-round-1", title: "阿里云产品岗一面面经", body: "作者记录一场约一小时半的面试：项目或工作内容、竞品选择、行业内商业化较好的竞品、运营效果与指标、产品经理动机及个人特质。", url: "https://www.nowcoder.com/discuss/653624538072166400", platform: "nowcoder", relevance: "A", experienceType: "firsthand", sourceFiles: ["aliyun-ai-pm.json"] },
  { id: "aliyun-pm-hr", title: "阿里云产品经理 HR 面面经", body: "作者记录 HR 面主要关注个人发展与岗位匹配，包括投递动机、产品思维、职业规划、期望城市、性格与兴趣。", url: "https://www.nowcoder.com/discuss/628558702332735488", platform: "nowcoder", relevance: "A", experienceType: "firsthand", sourceFiles: ["aliyun-ai-pm.json"] },
  { id: "bytedance-cloud-pm", title: "字节云平台产品实习一二面面经", body: "作者记录云平台面试：云计算了解、项目中数据准确率如何验证、个人角色、产品开发跟进流程、产品经理与项目经理区别。", url: "https://www.nowcoder.com/discuss/357142666809708544", platform: "nowcoder", relevance: "C", experienceType: "firsthand", sourceFiles: ["aliyun-pm.json"], seniority: "实习" },
  { id: "baidu-ai-pm", title: "百度产品经理岗面经：AI 搜索与商业化", body: "帖子描述百度产品经理面试，涉及 AI 搜索对广告模式的影响、广告主 AI 工具、AI 对话式搜索满意度指标，以及生成内容引用错误的风险。", url: "https://www.nowcoder.com/discuss/927013780859416576", platform: "nowcoder", relevance: "C", experienceType: "firsthand", sourceFiles: ["nc5.json"] },
  { id: "aigc-collection", title: "5 家大厂 AIGC 产品面经汇总", body: "帖子是培训材料对多家公司问题的汇总，包含 AI 与普通产品差异、竞品优势、职业规划、B/C 端 AI 落地，但不是作者亲历的单次面试。", url: "https://www.nowcoder.com/discuss/544892074110324736", platform: "nowcoder", relevance: "C", experienceType: "reference", sourceFiles: ["aliyun-pm.json"] },
  { id: "lingyang-question-list", title: "阿里云瓴羊 AI 产品经理面试题梳理", body: "帖子以准备建议形式讨论 AI 场景取舍、数据与工作流、企业产品指标、评测集、引用证据、权限隔离和客户诉求收敛；并非作者亲历面经。", url: "https://www.xiaohongshu.com/explore/6a77d5af000000003501738a", platform: "xiaohongshu", relevance: "B", experienceType: "reference", sourceFiles: ["aliyun-xhs.json"], seniority: "校招" },
  { id: "irrelevant-java", title: "美云智数 Java 软件开发二面面经", body: "内容为 Java 开发项目、JVM、MySQL 与分布式锁等技术面题目，不是目标公司的产品岗位经历。", url: "https://www.nowcoder.com/discuss/860474085652844544", platform: "nowcoder", relevance: "excluded", experienceType: "firsthand", exclusionReason: "公司与岗位均不相近，且正文为 Java 开发技术面。", sourceFiles: ["aliyun-pm.json"] },
];

export const reviewQuestions: ReviewQuestion[] = [
  { topic: "项目深挖与指标", question: "请介绍你负责的项目，并说明如何判断运营或产品效果。", sourceIds: ["aliyun-pm-round-1"], relevance: "A" },
  { topic: "AI 产品体验", question: "你常用或关注哪些 AI 产品？如何评价它们的优缺点？", sourceIds: ["aliyun-pm-round-1", "aliyun-pm-round-2"], relevance: "A" },
  { topic: "AI 与传统产品差异", question: "AI 产品与传统产品在迭代和能力要求上有什么区别？", sourceIds: ["lingyang-ai-pm"], relevance: "B" },
  { topic: "AI 商业化", question: "如果这个 AI 产品需要商业化，你会如何设计？", sourceIds: ["lingyang-ai-pm", "baidu-ai-pm"], relevance: "B" },
  { topic: "ToB / 平台产品差异", question: "平台产品与 ToB 产品有什么区别？", sourceIds: ["lingyang-ai-pm"], relevance: "B" },
  { topic: "产品动机与职业规划", question: "为什么想做产品经理？你的职业规划是什么？", sourceIds: ["aliyun-pm-round-1", "aliyun-pm-hr"], relevance: "B" },
  { topic: "跨团队协作", question: "你与算法或研发同学如何协作，并说明自己的角色？", sourceIds: ["lingyang-ai-pm"], relevance: "B" },
  { topic: "Agent / Workflow 取舍", question: "什么场景需要 AI，数据、模型、工作流和人工兜底如何配合？", sourceIds: ["lingyang-question-list"], relevance: "B" },
  { topic: "上下文与评测", question: "面对模型幻觉，如何设计评测集、引用证据、权限隔离和人工复核？", sourceIds: ["lingyang-question-list"], relevance: "B" },
  { topic: "客户定制与标品冲突", question: "客户诉求分散、研发资源有限时，如何收敛范围并交付首个可验证版本？", sourceIds: ["lingyang-question-list"], relevance: "B" },
  { topic: "云计算基础", question: "你对云计算有哪些了解？", sourceIds: ["bytedance-cloud-pm"], relevance: "C" },
  { topic: "技术基础", question: "AI 项目的数据准确率如何验证？", sourceIds: ["bytedance-cloud-pm"], relevance: "C" },
];

export const getEntryById = (id: string) => reviewEntries.find((entry) => entry.id === id);
