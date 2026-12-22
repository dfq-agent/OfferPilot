export interface SampleTrackPreset {
  id: string;
  label: string;
  targetRole: string;
  githubUrl: string;
  resume: string;
  jd: string;
}

export const SAMPLE_TRACKS: SampleTrackPreset[] = [
  {
    id: 'ai-fullstack',
    label: 'AI 全栈 / 前端',
    targetRole: 'AI 全栈 / 前端开发工程师',
    githubUrl: 'https://github.com/dfq-agent/OfferPilot',
    resume: `姓名：张同学 | 河北师范大学 软件工程 本科（2023.09 - 2027.06）
意向岗位：前端开发 / AI 全栈开发工程师（上海 / 杭州 / 深圳）
英语水平：CET-4（已通过）

【专业技能】
- 熟悉 JavaScript、TypeScript、HTML5、CSS3，了解 ES6+ 异步编程
- 熟悉 React、Next.js、Tailwind CSS，了解 Vue 3 基本开发
- 熟悉 Node.js、PostgreSQL、Prisma ORM，能独立完成前后端联调与上线
- 了解大模型 API 接入、Prompt 设计、RAG 知识库与 Agent 工具调用

【项目经历】
1. 校园二手书与学习资料共享平台（课程项目）
- 使用 React 和 Node.js 开发了一个校园二手书网站，实现了登录注册、商品发布、列表展示和搜索功能。
- 负责前端页面编写和后端接口开发，用数据库保存了用户和商品数据。
- 优化了页面加载速度，修复了一些 Bug，项目运行比较稳定。

2. 智能问答小助手（个人练习）
- 调用大模型 API 做了一个网页聊天机器人，用户可以在输入框里提问并获得回复。
- 接入了流式输出，支持查看历史聊天记录，界面比较美观。`,
    jd: `岗位：前端 / AI 全栈开发工程师（2027 校招 / 实习可转正）
地点：上海 / 杭州 / 深圳
岗位职责：
1. 负责核心 Web 产品与 AI 交互界面研发（React / Next.js / TypeScript），保障复杂交互流畅度与工程质量；
2. 参与 Node.js 服务端接口设计、数据库建模、鉴权安全与接口性能优化；
3. 参与大模型应用工程落地（流式响应、结构化输出校验、工具调用或 RAG 检索）与自动化评测。
任职要求：
1. 计算机相关专业本科及以上，扎实的 JS/TS 基础与常见算法数据结构能力；
2. 有独立可运行的完整项目，能讲清架构取舍、异常边界兜底与可验证的性能数据。`,
  },
  {
    id: 'java-backend',
    label: 'Java 后端',
    targetRole: 'Java 后端开发工程师',
    githubUrl: '',
    resume: `姓名：王同学 | 软件工程 本科（2023.09 - 2027.06）| 英语四级（CET-4）
意向岗位：Java 后端开发工程师（杭州 / 深圳 / 上海）

【专业技能】
- 熟悉 Java SE 基础、集合框架、多线程与 JVM 内存模型基础
- 熟悉 Spring Boot、Spring MVC、MyBatis-Plus 常用开发框架
- 熟悉 MySQL 基本增删改查与索引概念，了解 Redis 常用数据结构
- 熟悉 Git、Maven、Linux 常用命令，了解 Docker 基本使用

【项目经历】
1. 校园在线点餐与秒杀优惠券系统（个人项目）
- 使用 Spring Boot + MyBatis-Plus + MySQL 开发了后台接口，实现了菜品管理、购物车、下单和优惠券领取功能。
- 使用 Redis 缓存了热门商品信息，提高了查询速度，防止了部分超卖问题。
- 编写了接口文档，通过 Postman 进行了功能测试，系统运行正常。

2. 图书借阅管理系统（课程设计）
- 负责后端登录认证、图书借还记录和逾期提醒模块开发，使用 JWT 做登录态校验。`,
    jd: `岗位：Java 后端开发工程师（校招 / 实习）
地点：杭州 / 上海 / 深圳
岗位职责：
1. 参与核心业务后端服务的设计与研发（Java / Spring Boot / MySQL / Redis）；
2. 负责高并发场景下的数据一致性保障、SQL 慢查询排查优化与缓存架构治理；
3. 参与接口安全设计、分布式锁/消息队列异步解耦及单元测试建设。
任职要求：
1. 计算机相关专业本科及以上，扎实的 Java 基础（集合、JUC 并发、JVM）；
2. 深入理解 MySQL 事务隔离级别与索引原理、Redis 缓存穿透/击穿/雪崩防护方案；
3. 具备良好代码规范与线上问题定位排查意识。`,
  },
  {
    id: 'cpp-system',
    label: 'C++ 系统开发',
    targetRole: 'C++ 后端 / 系统开发工程师',
    githubUrl: '',
    resume: `姓名：李同学 | 计算机科学与技术 本科（2023.09 - 2027.06）| 英语六级（CET-6）
意向岗位：C++ 后台开发 / 基础架构工程师（深圳 / 上海）

【专业技能】
- 熟悉 C/C++（C++11/17），了解智能指针、STL 容器与面向对象编程
- 了解 Linux 常用系统调用、Socket 网络编程、多线程与锁机制
- 了解操作系统进程调度、虚拟内存及 TCP/IP 网络协议基础

【项目经历】
1. 基于 Linux 的轻量级 HTTP Web 服务器（个人项目）
- 使用 C++ 和 epoll 写了一个简易 Web 服务器，可以处理浏览器的静态网页请求。
- 自己写了一个线程池来处理并发连接，还加了简单的日志输出功能。
- 用压测工具测了一下并发能力，感觉比单线程快了不少，没有出现崩溃。`,
    jd: `岗位：C++ 后台 / 基础架构开发工程师（校招 / 实习）
地点：深圳 / 上海 / 北京
岗位职责：
1. 负责高性能后台服务、网络框架或存储引擎模块的设计与 C++ 实现；
2. 排查并优化高并发场景下的内存泄漏、锁竞争、CPU 热点与网络 I/O 延迟问题。
任职要求：
1. 计算机相关专业，扎实的 C++11/17 功底（内存模型、RAII、移动语义、STL 底层实现）；
2. 熟悉 Linux 多线程编程、I/O 多路复用（epoll ET/LT）、TCP 状态机与网络抓包排查；
3. 熟练使用 GDB、Valgrind / AddressSanitizer 或 perf 等性能诊断工具。`,
  },
  {
    id: 'python-ai',
    label: 'Python 算法与数据',
    targetRole: 'Python AI 应用 / 算法工程实习生',
    githubUrl: '',
    resume: `姓名：赵同学 | 数据科学与大数据技术 本科（2023.09 - 2027.06）| 英语四级（CET-4）
意向岗位：Python 开发 / 大模型应用与算法工程实习生（杭州 / 上海）

【专业技能】
- 熟悉 Python、NumPy、Pandas、Scikit-learn，了解 PyTorch 基础建模流程
- 熟悉 FastAPI 后端接口开发与 SQL 基础查询
- 了解大模型 Prompt 工程、向量检索（FAISS / Chroma）与 LangChain 基本用法

【项目经历】
1. 电商评论情感分析与商品洞察系统（竞赛项目）
- 爬取了若干条电商评论数据，用 Python 做了清洗、分词和特征提取，训练了分类模型预测好评和差评。
- 用 FastAPI 封装了预测接口，做了一个简单页面展示分析结果，准确率还不错。

2. 文档知识库问答 Demo（课程实验）
- 用 Python + LangChain + 向量数据库做了一个 PDF 文档问答脚本，能够根据提问检索相关段落并让大模型回答。`,
    jd: `岗位：AI 应用工程 / Python 后端与算法实习生
地点：杭州 / 上海 / 深圳
岗位职责：
1. 基于 Python（FastAPI）构建数据处理管线、模型推理服务或 RAG / Agent 工作流；
2. 设计可复现的离线评测集与消融实验，持续优化召回率、准确率与推理耗时（P95/TTFT）；
3. 负责脏数据清洗、特征工程及线上模型服务稳定性与成本监控。
任职要求：
1. 计算机/数学/数据科学相关专业，扎实的 Python 编程与数据结构算法能力；
2. 具备严谨的实验对比思维（划分训练/验证/测试集防泄露、Bad Case 归因分析）。`,
  },
  {
    id: 'qa-sdet',
    label: '测试开发 (SDET)',
    targetRole: '测试开发工程师（SDET）',
    githubUrl: '',
    resume: `姓名：陈同学 | 软件工程 本科（2023.09 - 2027.06）| 英语四级（CET-4）
意向岗位：测试开发工程师（上海 / 杭州 / 深圳）

【专业技能】
- 熟悉 Python、JavaScript 基础，能够编写自动化测试脚本
- 了解软件测试基础理论（等价类、边界值、黑盒/白盒测试），会用 Postman、Fiddler 抓包
- 了解 Pytest、Playwright / Selenium、JMeter 与 MySQL 基础查询

【项目经历】
1. 校园教务选课系统接口与 UI 自动化测试（课程实践）
- 针对选课和成绩查询模块编写了测试用例，用 Pytest 写了接口自动化脚本并用 Playwright 跑通了主要页面流程。
- 使用 JMeter 对选课接口做了一次简单压力测试，发现了几个并发报错的问题并反馈给了开发同学。`,
    jd: `岗位：测试开发工程师（校招 / 实习）
地点：上海 / 杭州 / 深圳
岗位职责：
1. 负责 Web/后端核心系统的测试方案设计、接口与 UI 自动化测试框架建设；
2. 开展性能压测、稳定性与安全边界测试（越权、限流、弱网、并发竞争），推动缺陷闭环；
3. 将自动化测试集成至 CI/CD 流水线，建设质量度量看板与缺陷归因体系。
任职要求：
1. 计算机相关专业，至少熟练掌握一门编程语言（Python / JS / Java）；
2. 熟悉 HTTP 协议、抓包分析、SQL 校验、Pytest/Playwright/JMeter 等主流工具，逻辑严谨。`,
  },
  {
    id: 'android-mobile',
    label: 'Android / 移动开发',
    targetRole: 'Android 客户端开发实习生',
    githubUrl: '',
    resume: `姓名：林同学 | 软件工程 本科（2023.09 - 2027.06）| 英语四级（CET-4）
意向岗位：Android 客户端开发实习生（上海 / 杭州 / 北京）

【专业技能】
- 熟悉 Java / Kotlin 基础、面向对象与多线程并发，了解常用数据结构与算法
- 熟悉 Android 四大组件、Activity/Fragment 生命周期、RecyclerView 与 WebView 混合开发
- 熟悉 OkHttp / Retrofit 网络请求封装与 SQLite 本地数据存储，了解基础抓包与内存排查

【项目经历】
1. 跨端诗词学习与在线对战 App（毕业设计）
- 负责 Android 原生端页面开发、倒计时答题界面与 WebView 研读页集成，对接 Node.js 后端完成双人对战。
- 实现了房间号匹配、接口轮询同步题目状态和防重复提交逻辑，支持断网提示与赛后错题复盘。`,
    jd: `岗位：Android 客户端开发工程师（校招 / 实习）
地点：上海 / 杭州 / 北京 / 深圳
岗位职责：
1. 参与核心 Android App 业务模块设计与开发，保障界面流畅度、弱网稳定性与机型兼容性；
2. 负责客户端网络层封装、本地缓存一致性、页面生命周期管理与 WebView 混合交互优化；
3. 参与线上崩溃（ANR / OOM）排查与启动耗时、包体积等专项性能优化。
任职要求：
1. 计算机相关专业本科及以上，扎实的 Java / Kotlin 基础与 Android 核心组件原理；
2. 熟悉常见网络协议、多线程通信（Handler / 协程）与移动端常见性能排查方法。`,
  },
];

export const SAMPLE_RESUME = SAMPLE_TRACKS[0].resume;
export const SAMPLE_JD = SAMPLE_TRACKS[0].jd;
