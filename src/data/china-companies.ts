import type { ExternalResourceLink } from '@/lib/client-settings';

export type CompanyTier =
  | 'big_tech'
  | 'ai_unicorn'
  | 'device_mobile'
  | 'auto_hardware'
  | 'gaming'
  | 'mid_star'
  | 'global_tech'
  | 'state_fintech'
  | 'small_startup';

export type InterviewStyleKey = 'strict' | 'balanced' | 'pragmatic';
export type CodingFormatKey = 'leetcode' | 'acm' | 'practical';

export interface ChinaCompanySeed {
  id: string;
  canonicalName: string;
  aliases: string[];
  tier: Exclude<CompanyTier, 'small_startup'>;
  interviewStyle?: InterviewStyleKey;
  codingFormat?: CodingFormatKey;
  algoBar?: string;
  typicalRounds?: string;
  traits?: string[];
  resumeBias?: string[];
}

export interface ResolvedCompanyProfile {
  id: string;
  canonicalName: string;
  aliases: string[];
  tier: CompanyTier;
  tierLabel: string;
  isKnownCompany: boolean;
  interviewStyle: InterviewStyleKey;
  interviewStyleLabel: string;
  codingFormat: CodingFormatKey;
  algoBar: string;
  typicalRounds: string;
  traits: string[];
  resumeBias: string[];
}

interface TierDefaults {
  tierLabel: string;
  interviewStyle: InterviewStyleKey;
  interviewStyleLabel: string;
  codingFormat: CodingFormatKey;
  algoBar: string;
  typicalRounds: string;
  traits: string[];
  resumeBias: string[];
}

export const TIER_DEFAULTS: Record<CompanyTier, TierDefaults> = {
  big_tech: {
    tierLabel: '一线互联网大厂',
    interviewStyle: 'strict',
    interviewStyleLabel: '大厂高压深挖面',
    codingFormat: 'leetcode',
    algoBar: '高频手撕 1–2 道 Medium（偶有 Hard），极重最优复杂度与代码一次写对',
    typicalRounds: '2–3 轮技术面 + 1 轮 HR 面（校招通常含在线 ACM 笔试）',
    traits: [
      '极度看重项目真实性与 3 层连续深挖（不仅问做了什么，必问为什么选型、边界并发和线上故障排查）',
      '每轮技术面几乎必带现场手撕算法或核心手写题，容错率较低',
      '对八股（计网、OS、MySQL、Redis、语言底层）要求串联到真实场景，反感纯背诵',
    ],
    resumeBias: [
      '拒绝「赋能/显著提升」空话，必须突出你独立负责的工程难点、边界校验与真实量化数据',
      '尽量把高并发、一致性、稳定性排查或有公网可访问/开源代码的项目置顶展示',
    ],
  },
  ai_unicorn: {
    tierLabel: '大模型 / AI 独角兽',
    interviewStyle: 'strict',
    interviewStyleLabel: 'AI 独角兽工程深挖面',
    codingFormat: 'leetcode',
    algoBar: 'Medium 算法 + Python/TS 工程手写（流式解析、异步并发、评测脚本）',
    typicalRounds: '2–3 轮研发/架构面 + 创始人或技术负责人面',
    traits: [
      '极度看重动手上线速度和真实 AI 作品（Agent 工作流、RAG 检索、Eval 评测、流式交互与防幻觉兜底）',
      '不迷信死记传统旧框架，但对 Prompt 工程化、工具调用可靠性、延迟与成本优化问得很细',
      '非常加分 GitHub 真实代码质量与上线可体验 Demo',
    ],
    resumeBias: [
      '简历顶部直接亮出可访问的 AI 在线作品与 GitHub 仓库，写清你的评测基准、防幻觉校验与踩坑复盘',
      '突出把大模型接进真实业务闭环的工程细节，而不是「调了个 API 做聊天框」',
    ],
  },
  device_mobile: {
    tierLabel: '手机与端侧大厂',
    interviewStyle: 'balanced',
    interviewStyleLabel: '端侧大厂技术深挖面',
    codingFormat: 'acm',
    algoBar: '牛客 ACM 笔试 + 面试现场 1 道 Easy/Medium（数组、链表、二叉树、DP）',
    typicalRounds: '笔试 + 2 轮技术面 + 1 轮主管/HR 面',
    traits: [
      '客户端岗位高度聚焦系统底层与稳定性：Android 四大组件、Handler/Looper、Binder、ANR/OOM 排查、启动/滑动流畅度优化',
      '注重扎实的计算机基础（OS 线程/进程/内存管理、计网 HTTP/TCP、Java/Kotlin 并发与 JVM）',
      '实习或跳槽面试官会细挖上一段实习的性能排查过程与线上监控手段',
    ],
    resumeBias: [
      '客户端简历重点突出弱网优化、内存泄漏/ANR 排查、卡顿帧率治理或跨端 WebView/Flutter 通信一致性',
      '明确写清用过哪些实测排查工具（如 Profiler、LeakCanary、Systrace、Perfetto、Charles）',
    ],
  },
  auto_hardware: {
    tierLabel: '智驾 / 机器人 / 硬核硬件厂',
    interviewStyle: 'strict',
    interviewStyleLabel: '硬核工程与底层深挖面',
    codingFormat: 'acm',
    algoBar: '偏重牛客/赛码 ACM 笔试（C++/Python/Java）+ 面试手撕数据结构与内存题',
    typicalRounds: '在线笔试 + 2–3 轮技术深挖面 + HR 面',
    traits: [
      '极度看重操作系统、多线程并发、内存安全、网络通信及工程代码鲁棒性',
      '对车机/端侧/嵌入式岗位会深入追问生命周期、低延迟通信、资源受限优化与真实测试回归',
    ],
    resumeBias: [
      '强调软硬件联调、性能延迟/内存占用实测数据、边界异常兜底与自动化回归脚本',
    ],
  },
  gaming: {
    tierLabel: '游戏与互动娱乐大厂',
    interviewStyle: 'strict',
    interviewStyleLabel: '游戏大厂硬核技术面',
    codingFormat: 'acm',
    algoBar: '笔试难度较高（ACM 风格常见）+ 面试常考数据结构、状态同步与手撕',
    typicalRounds: '高难度笔试 + 2–3 轮研发面 + 制作人/HR 面',
    traits: [
      '注重底层基本功（内存、并发、网络协议 UDP/TCP、图形/渲染或高并发状态同步）与对产品的真实热情',
      '项目追问极其深入，会考察边界条件下的极端状态机处理',
    ],
    resumeBias: [
      '突出帧率/延迟优化、状态同步防作弊/防重放、复杂交互状态机设计与自研工具链',
    ],
  },
  mid_star: {
    tierLabel: '明星中厂 / 垂类独角兽',
    interviewStyle: 'balanced',
    interviewStyleLabel: '明星中厂务实深挖面',
    codingFormat: 'leetcode',
    algoBar: '1 道高频 Easy/Medium（力扣 Hot 100 高频）+ 业务场景设计',
    typicalRounds: '2 轮技术面 + 1 轮主管/HR 面',
    traits: [
      '兼顾核心八股基础与真实业务交付能力，常结合自家业务出真实场景题',
      '看重候选人上手快、踩坑复盘扎实、写代码规范可维护',
    ],
    resumeBias: [
      '把与该司业务场景最贴近的项目排第一，写清楚需求背景、技术取舍和上线验证方式',
    ],
  },
  global_tech: {
    tierLabel: '外企研发中心',
    interviewStyle: 'strict',
    interviewStyleLabel: '外企标准编码与系统设计面',
    codingFormat: 'leetcode',
    algoBar: '极度看重 LeetCode Medium/Hard 代码洁净度、边界单测与英文沟通表达',
    typicalRounds: 'OA 在线编程 + 3–4 轮 Coding / System Design / Behavioral 面',
    traits: [
      '重算法代码规范、测试用例自检（主动举例空值/极值边界）与 STAR 行为面',
      '不考偏门死背八股，更看重计算机通识、系统设计权衡与英语读写/沟通能力',
    ],
    resumeBias: [
      '简历结构克制清晰，突出工程规范、单元测试覆盖、Clean Code 与协作文档能力',
    ],
  },
  state_fintech: {
    tierLabel: '金融科技 / 国央企软开',
    interviewStyle: 'balanced',
    interviewStyleLabel: '稳健基础与高可靠技术面',
    codingFormat: 'acm',
    algoBar: '重视统一笔试（行测 + 408 选择题 + 2 道中等偏易 ACM 编程题）',
    typicalRounds: '统一笔试 + 1–2 轮技术与综合面',
    traits: [
      '高度重视计算机 408 基础、数据库事务 ACID / 锁 / 幂等性 / 安全合规与系统稳定性',
      '对学历/证书/项目规范性较看重，面试重稳健、逻辑清晰、不浮夸',
    ],
    resumeBias: [
      '强调数据一致性、权限安全、事务与幂等防重设计，措辞严谨规范，不写夸大营销词',
    ],
  },
  small_startup: {
    tierLabel: '中小厂 / 成长型团队',
    interviewStyle: 'pragmatic',
    interviewStyleLabel: '中小厂务实一面',
    codingFormat: 'practical',
    algoBar: '以高频基础题 / 现场业务代码或项目源码讲解为主，较少考冷门 Hard 算法',
    typicalRounds: '1–2 轮研发负责人/技术主管直面（节奏快、重动手落地）',
    traits: [
      '不爱搞花架子，最关心你「简历里的项目是不是亲手写的、进组一周能不能干活、遇到报错会不会排查」',
      '会直接对照岗位 JD 的技术栈逐项核对你的真实上手程度',
    ],
    resumeBias: [
      '直接贴合 JD 关键词排好技能顺序，突出完整跑通上线、能现场演示的项目与真实踩坑解决经历',
    ],
  },
};

/**
 * 108 家中国大陆计算机/互联网/AI/手机/智驾/游戏/外企/金融科技热门求职企业考情库
 */
export const CHINA_COMPANIES: ChinaCompanySeed[] = [
  // ============ 一、一线互联网大厂（18 家） ============
  {
    id: 'bytedance',
    canonicalName: '字节跳动',
    aliases: ['字节', 'bytedance', '抖音', '今日头条', '头条', '飞书', '剪映', '火山引擎', '懂车帝', '西瓜视频', '扣子', 'coze', 'tiktok'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    algoBar: '每轮几乎必手撕 1–2 道中高等难度题（CodeTop 字节高频命中率极高：LRU、反转链表、接雨水、快排/归并、二叉树、滑窗、DP），要求 20 分钟内写出 bug-free 最优解',
    typicalRounds: '3 轮技术面 + 1 轮 HR 面（节奏极快，部分岗 1 天连面）',
    traits: [
      '全网最爱考现场手撕算法 + 高强度项目三连追问，绝不客套拍马屁',
      '计网（HTTP/TCP/HTTPS）、操作系统（线程/协程/内存）与项目底层细节交叉轰炸',
      'AI/Agent 岗位重点深挖流式架构、工具调用编排、评测体系与线上坏例定位',
    ],
    resumeBias: [
      '字节面试官看简历极快，每条要点前 15 字必须直接亮出工程难点与结果',
      '切忌写不敢被深挖的黑话；有上线演示链接和量化延迟/准确率对比极度加分',
    ],
  },
  {
    id: 'tencent',
    canonicalName: '腾讯',
    aliases: ['鹅厂', 'tencent', '微信', 'wxg', 'pcg', 'csig', 'ieg', 'ieg游戏', '腾讯云', 'qq', '腾讯音乐', 'tme', '腾讯视频', '元宝'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    algoBar: '基础数据结构 + 链表/树/数组 Medium + 常结合场景考海量数据/TopK/位图',
    typicalRounds: '2–3 轮技术面 + 面委/总监面 + HR 面',
    traits: [
      '极度看重计算机底层内功：计网（TCP 拥塞控制/三次握手四次挥手/粘包）、OS（虚拟内存/epoll/零拷贝）、数据结构与 C++/Go/Java 基础',
      'WXG/PCG 非常看重工程品味和海量数据场景题，面委面重视综合潜力与抗压',
    ],
  },
  {
    id: 'alibaba-taobao',
    canonicalName: '阿里巴巴 / 淘天集团',
    aliases: ['阿里', 'alibaba', '淘宝', '天猫', '淘天', '闲鱼', '1688', '菜鸟', '阿里国际', 'aidc', '通义'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    algoBar: '笔试偏 ACM + 面试 1 道中等算法或手写多线程/设计模式/业务建模',
    typicalRounds: '笔试 + 2–3 轮技术面 + 交叉面 + HR 面',
    traits: [
      '最爱深挖 Java/前端/客户端源码底层（JUC、JVM、Spring、MySQL 事务索引、Redis 集群）与复杂业务架构',
      '交叉面非常看重项目思考深度、架构取舍（为什么不用 B 方案）与复盘意识',
    ],
  },
  {
    id: 'aliyun',
    canonicalName: '阿里云',
    aliases: ['阿里云', 'alicloud', '通义千问', '百炼', 'dashscope'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: [
      '强聚焦分布式系统、云原生（K8s/Docker）、网络与高可用架构，AI 方向重视推理加速与 Agent 平台稳定性',
    ],
  },
  {
    id: 'ant',
    canonicalName: '蚂蚁集团',
    aliases: ['蚂蚁', '支付宝', 'antgroup', 'oceanbase', '网商银行'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: [
      '金融级高并发与强一致性极致要求：分布式事务、幂等防重、MySQL 锁与 MVCC、资金安全与高可用容灾',
    ],
  },
  {
    id: 'meituan',
    canonicalName: '美团',
    aliases: ['美团', 'meituan', '点评', '大众点评', '美团优选', '小象超市', '美团买菜'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    algoBar: '美团校招笔试 5 道 ACM 题非常经典；面试必考 1 道力扣 Hot 100 高频 Medium',
    traits: [
      '既重扎实八股（Java/MySQL/Redis/计网/OS 或 Android 底层）又重业务场景落地（秒杀、订单状态机、定位配送）',
      '非常看重候选人沟通表达清晰度与对简历项目每个细节的诚实掌握',
    ],
  },
  {
    id: 'pdd',
    canonicalName: '拼多多',
    aliases: ['拼多多', 'pdd', '多多', '多多买菜'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    algoBar: '笔试 4 道高难 ACM 题（图论/DP/贪心常考）；技术面必手撕 1–2 道偏难 Medium/Hard',
    traits: [
      '算法门槛高、面试节奏紧凑务实，后端/客户端强问高并发、内存/数据库底层及 SQL 优化',
    ],
  },
  {
    id: 'jd',
    canonicalName: '京东',
    aliases: ['京东', 'jd', '京东科技', '京东物流', '京东零售', '京东健康'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: [
      '重 Java/后端/电商交易链路基础（MySQL、Redis、MQ 削峰、分布式锁）与项目实用性',
    ],
  },
  {
    id: 'baidu',
    canonicalName: '百度',
    aliases: ['百度', 'baidu', '文心一言', '萝卜快跑', '爱奇艺', '百度网盘'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: [
      '重基础数据结构算法、C++/Go/Python/PHP/前端基础，大模型与搜索推荐方向常问 RAG、召回排序与工程优化',
    ],
  },
  {
    id: 'huawei',
    canonicalName: '华为',
    aliases: ['华为', 'huawei', '海思', '华为云', '2012实验室', '华为终端', '鸿蒙', 'harmonyos', '华为od'],
    tier: 'device_mobile',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    algoBar: '硬门槛：牛客华为机试 3 道 ACM 题（100+100+200 分，字符串/模拟/BFS/DFS/滑窗/DP 极高频），技术面现场也要手撕并跑通自测用例',
    typicalRounds: '牛客机试 + 性格测试 + 2 轮技术面 + 1 轮主管面',
    traits: [
      '极度看重 ACM 机试编程能力、代码规范与边界处理（必须熟练自己写 stdin/stdout 解析）',
      '终端/鸿蒙/客户端方向深挖 OS 进程线程、内存管理、渲染流畅度与网络协议；主管面重抗压与团队协作',
    ],
  },
  {
    id: 'kuaishou',
    canonicalName: '快手',
    aliases: ['快手', 'kuaishou', '磁力引擎'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: [
      '短视频音视频/推荐/高并发业务场景多，手撕频率仅次于字节，重基本功与实战排查',
    ],
  },
  {
    id: 'netease',
    canonicalName: '网易',
    aliases: ['网易', 'netease', '网易云音乐', '网易有道', '网易严选'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'didi',
    canonicalName: '滴滴出行',
    aliases: ['滴滴', 'didi', '滴滴出行', '青桔'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: [
      '后端 Go/Java 占比高，常考高并发派单/地理位置索引、缓存一致性与 Hot 100 高频手撕',
    ],
  },
  {
    id: 'trip',
    canonicalName: '携程',
    aliases: ['携程', 'ctrip', 'trip.com', '去哪儿'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
    traits: [
      '面试友好务实，注重工程落地、基础八股与高并发机酒库存一致性，外语/混合办公文化浓',
    ],
  },
  {
    id: 'xiaohongshu',
    canonicalName: '小红书',
    aliases: ['小红书', 'xhs', 'rednote', 'red'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    algoBar: '笔试 3 道 ACM 中等偏难题；面试重手撕 + 社区高并发/Feeds流/端侧体验/AI应用深挖',
    traits: [
      '校招门槛高且紧跟业务痛点：内容社区高并发缓存、客户端首屏秒开与弱网体验、多模态/Agent 内容理解',
    ],
  },
  {
    id: 'bilibili',
    canonicalName: '哔哩哔哩 (B站)',
    aliases: ['b站', 'bilibili', '哔哩哔哩'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: [
      'Go/Java/前端/客户端均热门，重视弹幕/直播/视频播放等高并发与端侧渲染实践',
    ],
  },
  {
    id: 'weibo',
    canonicalName: '新浪微博',
    aliases: ['微博', '新浪', 'weibo'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'dewu',
    canonicalName: '得物',
    aliases: ['得物', '毒app', 'poizon'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: [
      '技术栈现代，Java/Android/iOS/前端面试深挖度接近一线大厂，重视电商交易与客户端性能体验',
    ],
  },

  // ============ 二、大模型与 AI 独角兽（16 家） ============
  {
    id: 'deepseek',
    canonicalName: 'DeepSeek (深度求索)',
    aliases: ['deepseek', '深度求索', '幻方'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['极客导向、极度看重第一性原理、算法/Infra/工程代码硬实力与真实技术深度，不看虚头巴脑的履历包装'],
  },
  {
    id: 'moonshot',
    canonicalName: '月之暗面 (Kimi)',
    aliases: ['月之暗面', 'kimi', 'moonshot'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['重视长上下文、Agent 工具链、前端流式丝滑体验与极快产品迭代工程能力'],
  },
  {
    id: 'zhipu',
    canonicalName: '智谱 AI',
    aliases: ['智谱', 'zhipu', 'chatglm', '智谱清言'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'minimax',
    canonicalName: 'MiniMax (稀宇科技)',
    aliases: ['minimax', '稀宇', '海螺ai', '星野'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'stepfun',
    canonicalName: '阶跃星辰',
    aliases: ['阶跃星辰', 'stepfun', '跃问'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'lingyi',
    canonicalName: '零一万物',
    aliases: ['零一万物', '01.ai'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'baichuan',
    canonicalName: '百川智能',
    aliases: ['百川', '百川智能', 'baichuan'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'modelbest',
    canonicalName: '面壁智能',
    aliases: ['面壁', '面壁智能', 'minicpm'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'sensetime',
    canonicalName: '商汤科技',
    aliases: ['商汤', 'sensetime'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'megvii',
    canonicalName: '旷视科技',
    aliases: ['旷视', 'megvii'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'iflytek',
    canonicalName: '科大讯飞',
    aliases: ['科大讯飞', '讯飞', '星火', 'iflytek'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: '4paradigm',
    canonicalName: '第四范式',
    aliases: ['第四范式', '4paradigm'],
    tier: 'ai_unicorn',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'shengshu',
    canonicalName: '生数科技',
    aliases: ['生数', 'vidu'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'manus-butterfly',
    canonicalName: '蝴蝶效应 / AI Agent 初创独角兽',
    aliases: ['蝴蝶效应', 'manus', 'monica', 'dify', 'langgenius', 'fastgpt'],
    tier: 'ai_unicorn',
    interviewStyle: 'strict',
    codingFormat: 'practical',
    traits: ['极度看重全栈 Agent 动手落地、浏览器/沙箱工具调用、上下文工程与产品交互品味'],
  },
  {
    id: 'tuya',
    canonicalName: '涂鸦智能',
    aliases: ['涂鸦', '涂鸦智能', 'tuya'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'unitree',
    canonicalName: '宇树科技',
    aliases: ['宇树', 'unitree'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },

  // ============ 三、手机与端侧大厂（10 家，深度适配 Android/客户端） ============
  {
    id: 'xiaomi',
    canonicalName: '小米',
    aliases: ['小米', 'xiaomi', 'redmi', '红米', '米家', '澎湃os', '小米汽车'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    algoBar: '笔试含选择题 + 2 道 ACM 编程题；面试常考 1 道力扣高频 Easy/Medium（反转链表、合并区间、LRU、二叉树层序等）',
    traits: [
      'Android/客户端岗位高频深挖：Handler/Looper/MessageQueue、Activity 启动模式与生命周期、View 事件分发与绘制、OkHttp 拦截器、OOM/ANR 排查',
      '面试整体务实友好但重基础原理，常结合你实习里解决过的线上崩溃或性能问题追问',
    ],
    resumeBias: [
      'Android 实习生/跳槽简历务必突出：稳定性指标（Crash/ANR 排查）、页面启动/流畅度优化、跨端通信与架构解耦（MVVM/组件化）',
    ],
  },
  {
    id: 'oppo',
    canonicalName: 'OPPO',
    aliases: ['oppo', 'coloros', '欢太', '一加', 'oneplus'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: [
      '重视 Android Framework/应用开发基础（Binder、AMS/WMS 概念、Handler、RecyclerView 缓存、Kotlin 协程）与 Java/OS 功底',
    ],
  },
  {
    id: 'vivo',
    canonicalName: 'vivo',
    aliases: ['vivo', 'originos', 'iqoo'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: [
      '极重计算机基础（OS、计网、数据结构）与客户端底层原理（内存优化、冷启动优化、多线程同步）',
    ],
  },
  {
    id: 'honor',
    canonicalName: '荣耀',
    aliases: ['荣耀', 'honor', 'magicos'],
    tier: 'device_mobile',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: ['笔试与面试风格接近华为，重视 ACM 机试代码通过率、OS 底层与客户端架构规范'],
  },
  {
    id: 'meizu',
    canonicalName: '星纪魅族',
    aliases: ['魅族', '星纪魅族', 'flyme'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'transsion',
    canonicalName: '传音控股',
    aliases: ['传音', 'transsion'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: ['出海手机巨头，客户端岗位重视低端机弱网/低内存优化、APK 瘦身与海外多语言适配'],
  },
  {
    id: 'lenovo',
    canonicalName: '联想',
    aliases: ['联想', 'lenovo'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'realme',
    canonicalName: 'realme 真我',
    aliases: ['realme', '真我'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'huaqin',
    canonicalName: '华勤技术',
    aliases: ['华勤', 'huaqin'],
    tier: 'device_mobile',
    interviewStyle: 'pragmatic',
    codingFormat: 'acm',
  },
  {
    id: 'anker',
    canonicalName: '安克创新',
    aliases: ['安克', 'anker'],
    tier: 'device_mobile',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },

  // ============ 四、新能源智驾与硬核硬件（15 家） ============
  {
    id: 'dji',
    canonicalName: '大疆创新 (DJI)',
    aliases: ['大疆', 'dji'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: ['硬核工程师文化，极度看重 C++/Android/嵌入式底层原理、手撕质量与对技术细节的钻研深度'],
  },
  {
    id: 'insta360',
    canonicalName: '影石 Insta360',
    aliases: ['影石', 'insta360'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['客户端（Android/iOS/音视频）与图像算法岗位极火，重端侧渲染性能、OpenGL/音视频链路与基础功底'],
  },
  {
    id: 'nio',
    canonicalName: '蔚来汽车',
    aliases: ['蔚来', 'nio'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
    traits: ['智能座舱（Android Automotive）、车联网后端与智驾岗位需求大，重并发通信与端侧稳定性'],
  },
  {
    id: 'lixiang',
    canonicalName: '理想汽车',
    aliases: ['理想', '理想汽车', 'li auto'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'xiaopeng',
    canonicalName: '小鹏汽车',
    aliases: ['小鹏', '小鹏汽车', 'xpeng'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'byd',
    canonicalName: '比亚迪研发',
    aliases: ['比亚迪', 'byd'],
    tier: 'auto_hardware',
    interviewStyle: 'pragmatic',
    codingFormat: 'acm',
  },
  {
    id: 'yinwang',
    canonicalName: '华为引望 / 车 BU',
    aliases: ['引望', '车bu', '华为车bu', '乾崑'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },
  {
    id: 'horizon',
    canonicalName: '地平线',
    aliases: ['地平线', 'horizon'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },
  {
    id: 'momenta',
    canonicalName: 'Momenta',
    aliases: ['momenta'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'weride',
    canonicalName: '文远知行',
    aliases: ['文远', '文远知行', 'weride'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'pony',
    canonicalName: '小马智行',
    aliases: ['小马智行', 'pony.ai', 'pony'],
    tier: 'auto_hardware',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'hesai',
    canonicalName: '禾赛科技',
    aliases: ['禾赛', 'hesai'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'hikvision',
    canonicalName: '海康威视',
    aliases: ['海康', '海康威视', 'hikvision'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'dahua',
    canonicalName: '大华股份',
    aliases: ['大华', 'dahua'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'zte',
    canonicalName: '中兴通讯',
    aliases: ['中兴', 'zte'],
    tier: 'auto_hardware',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },

  // ============ 五、游戏与泛娱乐大厂（10 家） ============
  {
    id: 'mihoyo',
    canonicalName: '米哈游',
    aliases: ['米哈游', 'mihoyo', '原神', '崩铁', '绝区零'],
    tier: 'gaming',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: ['极重数据结构算法、图形/客户端底层、游戏社区高并发及对产品体验的极致打磨'],
  },
  {
    id: 'netease-games',
    canonicalName: '网易雷火 / 网易互娱',
    aliases: ['雷火', '网易雷火', '网易游戏', '网易互娱'],
    tier: 'gaming',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },
  {
    id: 'hypergryph',
    canonicalName: '鹰角网络',
    aliases: ['鹰角', '明日方舟'],
    tier: 'gaming',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },
  {
    id: 'kuro',
    canonicalName: '库洛游戏',
    aliases: ['库洛', '鸣潮'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'lilith',
    canonicalName: '莉莉丝游戏',
    aliases: ['莉莉丝', 'lilith'],
    tier: 'gaming',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'papergames',
    canonicalName: '叠纸游戏',
    aliases: ['叠纸', '暖暖'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'seasun',
    canonicalName: '西山居',
    aliases: ['西山居', '剑网3'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: '37games',
    canonicalName: '三七互娱',
    aliases: ['三七', '三七互娱'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'perfectworld',
    canonicalName: '完美世界',
    aliases: ['完美世界'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'taptap',
    canonicalName: '心动网络 / TapTap',
    aliases: ['心动', 'taptap'],
    tier: 'gaming',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },

  // ============ 六、明星中厂与垂类赛道（18 家） ============
  {
    id: 'shein',
    canonicalName: 'SHEIN (希音)',
    aliases: ['shein', '希音'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'temu',
    canonicalName: 'Temu',
    aliases: ['temu'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
  },
  {
    id: 'amap',
    canonicalName: '高德地图',
    aliases: ['高德', 'amap'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['端侧定位导航、地图渲染与大规模路径规划高并发场景，客户端和后端均重基础'],
  },
  {
    id: 'eleme',
    canonicalName: '饿了么',
    aliases: ['饿了么', 'eleme'],
    tier: 'big_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'quark',
    canonicalName: '夸克 / UC',
    aliases: ['夸克', 'uc', '阿里智能信息'],
    tier: 'big_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['AI 搜索、超级框与移动端浏览器渲染优化，非常看重 AI 应用落地与客户端性能'],
  },
  {
    id: 'yuanfudao',
    canonicalName: '猿辅导',
    aliases: ['猿辅导', '斑马', '小猿'],
    tier: 'mid_star',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['素有「小字节」之称，算法手撕要求高，技术氛围扎实'],
  },
  {
    id: 'zuoyebang',
    canonicalName: '作业帮',
    aliases: ['作业帮'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'wps',
    canonicalName: '金山办公 (WPS)',
    aliases: ['金山', '金山办公', 'wps'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
    traits: ['重 C++/前端/客户端文档渲染基础与 WPS AI 应用工程落地'],
  },
  {
    id: 'yonyou',
    canonicalName: '用友网络',
    aliases: ['用友'],
    tier: 'mid_star',
    interviewStyle: 'pragmatic',
    codingFormat: 'leetcode',
  },
  {
    id: 'qianxin',
    canonicalName: '奇安信',
    aliases: ['奇安信'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'sangfor',
    canonicalName: '深信服',
    aliases: ['深信服', 'sangfor'],
    tier: 'mid_star',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: ['重 C/C++/Go/网络安全与操作系统底层，笔试和面试基础拷打严格'],
  },
  {
    id: '360',
    canonicalName: '360 集团',
    aliases: ['360', '奇虎360'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'ke',
    canonicalName: '贝壳找房',
    aliases: ['贝壳', '链家', '贝壳找房'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'huolala',
    canonicalName: '货拉拉',
    aliases: ['货拉拉'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'manbang',
    canonicalName: '满帮集团',
    aliases: ['满帮', '运满满'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'bosszhipin',
    canonicalName: 'BOSS 直聘 (看准科技)',
    aliases: ['boss直聘', '看准', '看准科技'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'zhihu',
    canonicalName: '知乎',
    aliases: ['知乎', 'zhihu'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'ximalaya',
    canonicalName: '喜马拉雅',
    aliases: ['喜马拉雅'],
    tier: 'mid_star',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },

  // ============ 七、知名外企研发中心（10 家） ============
  {
    id: 'microsoft',
    canonicalName: '微软中国 (STCA)',
    aliases: ['微软', 'microsoft', 'stca'],
    tier: 'global_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    algoBar: '3–4 轮每轮几乎都有英文/中文 LeetCode Medium-Hard 手撕 + 主动写边界 Case + 架构权衡',
  },
  {
    id: 'amazon',
    canonicalName: '亚马逊 (AWS China)',
    aliases: ['亚马逊', 'amazon', 'aws'],
    tier: 'global_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['极度看重 Amazon Leadership Principles（LP 行为面 STAR 故事）+ 干净的算法编码'],
  },
  {
    id: 'google',
    canonicalName: 'Google 中国',
    aliases: ['谷歌', 'google'],
    tier: 'global_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'shopee',
    canonicalName: 'Shopee (虾皮)',
    aliases: ['shopee', '虾皮'],
    tier: 'global_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
    traits: ['技术栈偏 Go/Java/React/客户端，面试重八股 + 高频力扣手撕 + 高并发场景'],
  },
  {
    id: 'paypal',
    canonicalName: 'PayPal 中国',
    aliases: ['paypal', '贝宝'],
    tier: 'global_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'sap',
    canonicalName: 'SAP 研究院',
    aliases: ['sap'],
    tier: 'global_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'nvidia',
    canonicalName: 'NVIDIA (英伟达)',
    aliases: ['英伟达', 'nvidia'],
    tier: 'global_tech',
    interviewStyle: 'strict',
    codingFormat: 'leetcode',
  },
  {
    id: 'amd',
    canonicalName: 'AMD 中国',
    aliases: ['amd'],
    tier: 'global_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'qualcomm',
    canonicalName: '高通 (Qualcomm)',
    aliases: ['高通', 'qualcomm'],
    tier: 'global_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'intel',
    canonicalName: 'Intel (英特尔)',
    aliases: ['英特尔', 'intel'],
    tier: 'global_tech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },

  // ============ 八、金融科技与国央企软开（12 家） ============
  {
    id: 'webank',
    canonicalName: '微众银行',
    aliases: ['微众', '微众银行', 'webank'],
    tier: 'state_fintech',
    interviewStyle: 'strict',
    codingFormat: 'acm',
    traits: ['金融科技头部，技术要求接近腾讯/蚂蚁，重分布式一致性、MySQL 事务锁与基础算法'],
  },
  {
    id: 'cmbnt',
    canonicalName: '招银网络科技',
    aliases: ['招银', '招银网络', '招商银行'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'pingan',
    canonicalName: '平安科技',
    aliases: ['平安', '平安科技'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'duxiaoman',
    canonicalName: '度小满',
    aliases: ['度小满'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'leetcode',
  },
  {
    id: 'cicc',
    canonicalName: '中金科技',
    aliases: ['中金', 'cicc'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'ccbft',
    canonicalName: '建信金科',
    aliases: ['建信', '建信金科', '建设银行'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'icbc',
    canonicalName: '工商银行软件开发中心',
    aliases: ['工行软开', '工商银行'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'abc',
    canonicalName: '农业银行研发中心',
    aliases: ['农行研发', '农业银行'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'cmcc',
    canonicalName: '中国移动研发 / 移动云',
    aliases: ['中国移动', '移动云', '苏研', '杭研'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'chinatelecom',
    canonicalName: '中国电信 / 天翼云',
    aliases: ['中国电信', '天翼云'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'chinaunicom',
    canonicalName: '中国联通软研院',
    aliases: ['中国联通', '联通软研院'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
  {
    id: 'unionpay',
    canonicalName: '中国银联',
    aliases: ['银联', '中国银联'],
    tier: 'state_fintech',
    interviewStyle: 'balanced',
    codingFormat: 'acm',
  },
];

function hydrateCompany(seed: ChinaCompanySeed): ResolvedCompanyProfile {
  const def = TIER_DEFAULTS[seed.tier];
  const style = seed.interviewStyle || def.interviewStyle;
  const styleLabel =
    style === 'strict'
      ? `${def.tierLabel} · 高压深挖面`
      : style === 'balanced'
      ? `${def.tierLabel} · 均衡深挖面`
      : '中小厂务实一面';

  return {
    id: seed.id,
    canonicalName: seed.canonicalName,
    aliases: seed.aliases,
    tier: seed.tier,
    tierLabel: def.tierLabel,
    isKnownCompany: true,
    interviewStyle: style,
    interviewStyleLabel: styleLabel,
    codingFormat: seed.codingFormat || def.codingFormat,
    algoBar: seed.algoBar || def.algoBar,
    typicalRounds: seed.typicalRounds || def.typicalRounds,
    traits: seed.traits && seed.traits.length > 0 ? seed.traits : def.traits,
    resumeBias: seed.resumeBias && seed.resumeBias.length > 0 ? seed.resumeBias : def.resumeBias,
  };
}

/**
 * 确定性识别 100+ 中国热门计算机企业（按最长别名优先匹配，避免子串误判）
 * 未命中时返回 null，交由调用方按中小厂务实处理，绝不伪造考情。
 */
export function matchChinaCompany(rawText: string): ResolvedCompanyProfile | null {
  const q = (rawText || '').trim().toLowerCase();
  if (!q) return null;

  let best: { seed: ChinaCompanySeed; score: number } | null = null;
  for (const seed of CHINA_COMPANIES) {
    const candidates = [seed.canonicalName.toLowerCase(), ...seed.aliases.map((a) => a.toLowerCase())];
    for (const term of candidates) {
      if (term.length < 2) continue;
      if (q.includes(term)) {
        const score = term.length + (term === q ? 100 : 0);
        if (!best || score > best.score) {
          best = { seed, score };
        }
      }
    }
  }
  return best ? hydrateCompany(best.seed) : null;
}

export function resolveCompanyOrSmallStartup(companyInput: string, fallbackContext = ''): ResolvedCompanyProfile {
  const matched =
    matchChinaCompany(companyInput) || (fallbackContext ? matchChinaCompany(fallbackContext) : null);
  if (matched) return matched;

  const def = TIER_DEFAULTS.small_startup;
  return {
    id: 'small-startup',
    canonicalName: companyInput.trim() || '目标中小厂/团队',
    aliases: companyInput.trim() ? [companyInput.trim().toLowerCase()] : [],
    tier: 'small_startup',
    tierLabel: def.tierLabel,
    isKnownCompany: false,
    interviewStyle: 'pragmatic',
    interviewStyleLabel: def.interviewStyleLabel,
    codingFormat: def.codingFormat,
    algoBar: def.algoBar,
    typicalRounds: def.typicalRounds,
    traits: def.traits,
    resumeBias: def.resumeBias,
  };
}

export type RoleTrackId =
  | 'ai-agent'
  | 'android-mobile'
  | 'java-backend'
  | 'frontend'
  | 'cpp-system'
  | 'go-backend'
  | 'python-algo'
  | 'general';

export interface RoleTrackProfile {
  id: RoleTrackId;
  label: string;
  searchKeyword: string;
  coreCardIds: string[];
  recommendedSlugs: string[];
}

export function detectRoleTrack(role: string, jd = ''): RoleTrackProfile {
  const text = `${role}\n${jd}`;
  if (/(Android|安卓|客户端|Kotlin|Flutter|鸿蒙|移动端)/i.test(text)) {
    return {
      id: 'android-mobile',
      label: 'Android / 客户端开发',
      searchKeyword: 'Android 客户端',
      coreCardIds: [
        'android-lifecycle',
        'android-handler-looper',
        'android-binder-ipc',
        'android-anr-oom',
        'android-okhttp-webview',
        'android-mvvm-coroutine',
        'android-view-dispatch',
        'android-recyclerview-cache',
        'android-launch-mode',
        'android-cold-start',
        'android-compose-recompose',
        'android-gradle-crossplatform',
        'internship-jump-story',
        'http-https',
        'tcp-udp',
        'os-process-thread',
      ],
      recommendedSlugs: ['lru-cache', 'reverse-linked-list', 'two-sum', 'valid-parentheses', 'merge-intervals'],
    };
  }
  if (/(Agent|大模型|LLM|RAG|AI\s*应用|Prompt|LangGraph|多智能体)/i.test(text)) {
    return {
      id: 'ai-agent',
      label: 'AI 应用 / Agent 开发',
      searchKeyword: '大模型 Agent',
      coreCardIds: [
        'llm-api',
        'prompt-system',
        'agent-vs-workflow',
        'tool-calling',
        'rag-embedding',
        'sse-abort',
        'structured-zod',
        'context-window',
        'eval-hallucination',
        'state-machine',
      ],
      recommendedSlugs: ['lru-cache', 'two-sum', 'promise-concurrency', 'debounce', 'valid-parentheses'],
    };
  }
  if (/(前端|React|Vue|Next\.js|TypeScript|Web\s*开发|全栈)/i.test(text)) {
    return {
      id: 'frontend',
      label: '前端 / 全栈开发',
      searchKeyword: '前端',
      coreCardIds: [
        'js-event-loop',
        'react-hooks',
        'nextjs-ssr',
        'web-worker',
        'http-https',
        'cookie-jwt',
        'cors-csrf',
        'sse-abort',
      ],
      recommendedSlugs: ['debounce', 'promise-concurrency', 'deep-clone', 'lru-cache', 'two-sum'],
    };
  }
  if (/(Java|Spring|后端|服务端|微服务)/i.test(text) && !/(Go|Golang|C\+\+)/i.test(role)) {
    return {
      id: 'java-backend',
      label: 'Java 后端开发',
      searchKeyword: 'Java 后端',
      coreCardIds: [
        'jvm-gc',
        'mysql-index',
        'mysql-transaction',
        'redis-cache',
        'redis-lock',
        'http-https',
        'tcp-udp',
        'os-process-thread',
        'idempotency',
      ],
      recommendedSlugs: ['lru-cache', 'two-sum', 'merge-intervals', 'reverse-linked-list', 'binary-search'],
    };
  }
  if (/(Go|Golang)/i.test(text)) {
    return {
      id: 'go-backend',
      label: 'Go 后端开发',
      searchKeyword: 'Go 后端',
      coreCardIds: [
        'os-process-thread',
        'mysql-index',
        'mysql-transaction',
        'redis-cache',
        'redis-lock',
        'tcp-udp',
        'http-https',
        'idempotency',
      ],
      recommendedSlugs: ['lru-cache', 'merge-intervals', 'two-sum', 'binary-search', 'valid-parentheses'],
    };
  }
  if (/(C\+\+|嵌入式|系统开发|音视频|底层)/i.test(text)) {
    return {
      id: 'cpp-system',
      label: 'C++ / 系统底层开发',
      searchKeyword: 'C++',
      coreCardIds: [
        'os-process-thread',
        'tcp-udp',
        'http-https',
        'mysql-index',
        'redis-cache',
      ],
      recommendedSlugs: ['lru-cache', 'reverse-linked-list', 'merge-intervals', 'binary-search', 'two-sum'],
    };
  }
  if (/(算法|机器学习|Python|推荐|NLP)/i.test(text)) {
    return {
      id: 'python-algo',
      label: 'Python / 算法工程',
      searchKeyword: '算法 Python',
      coreCardIds: ['llm-api', 'rag-embedding', 'eval-hallucination', 'context-window', 'os-process-thread'],
      recommendedSlugs: ['two-sum', 'lru-cache', 'merge-intervals', 'binary-search', 'max-subarray'],
    };
  }
  return {
    id: 'general',
    label: '计算机软件研发',
    searchKeyword: '软件开发',
    coreCardIds: ['http-https', 'tcp-udp', 'mysql-index', 'redis-cache', 'os-process-thread', 'cookie-jwt'],
    recommendedSlugs: ['two-sum', 'lru-cache', 'valid-parentheses', 'reverse-linked-list', 'merge-intervals'],
  };
}

/**
 * 动态生成精准外部刷题链接（力扣 Hot 100 / 剑指 Offer / 面试经典 150 / CodeTop / 牛客 ACM）
 */
export function buildExternalAlgoLinks(
  profile: ResolvedCompanyProfile,
  track: RoleTrackProfile
): ExternalResourceLink[] {
  const links: ExternalResourceLink[] = [];

  if (profile.tier === 'big_tech' || profile.tier === 'ai_unicorn' || profile.tier === 'global_tech') {
    links.push({
      title: `CodeTop · 按「${profile.canonicalName}」查真题高频榜`,
      url: 'https://codetop.cc/home',
      platform: 'CodeTop',
      reason: '直接按目标公司+部门筛选最近半年面试官真实出过的高频力扣原题，命中率最高',
    });
    links.push({
      title: '力扣 Hot 100（大厂校招/跳槽必刷核心题单）',
      url: 'https://leetcode.cn/studyplan/top-100-liked/',
      platform: '力扣中国',
      reason: '字节、腾讯、美团、小米、小红书一面手撕覆盖度最高的 100 题',
    });
  } else if (profile.isKnownCompany) {
    links.push({
      title: '力扣 Hot 100（优先刷前 50 道高频题）',
      url: 'https://leetcode.cn/studyplan/top-100-liked/',
      platform: '力扣中国',
      reason: '覆盖哈希、链表、双指针、二叉树、滑窗等 80% 中大厂面试原题',
    });
    links.push({
      title: 'CodeTop 企业真题频次检索',
      url: 'https://codetop.cc/home',
      platform: 'CodeTop',
      reason: `查看「${profile.canonicalName}」及同赛道企业的真实手撕频次排行`,
    });
  } else {
    links.push({
      title: '力扣 Hot 100（优先刷简单 + 中等高频 30 题）',
      url: 'https://leetcode.cn/studyplan/top-100-liked/',
      platform: '力扣中国',
      reason: '中小厂较少考冷门 Hard，吃透链表/哈希/双指针/二叉树基础题性价比最高',
    });
  }

  if (profile.codingFormat === 'acm' || profile.id === 'huawei' || profile.id === 'meituan' || profile.id === 'pdd') {
    links.push({
      title: '牛客网 ACM 输入输出专项练习（笔试防 0 分必刷）',
      url: 'https://ac.nowcoder.com/acm/contest/5657',
      platform: '牛客网',
      reason: `${profile.canonicalName}笔试为 ACM 模式，必须提前练熟 stdin/stdout 读写避免爆零`,
    });
  }

  if (profile.id === 'huawei' || profile.id === 'honor') {
    links.push({
      title: '牛客网 · 华为机试官方题库（HJ 系列）',
      url: 'https://www.nowcoder.com/exam/oj/ta?tpId=37',
      platform: '牛客网',
      reason: '华为/荣耀机试字符串、模拟、滑窗、DFS/BFS 题型最贴近真题',
    });
  } else if (track.id === 'frontend' || track.id === 'ai-agent') {
    links.push({
      title: '力扣 · 面试经典 150 / 剑指 Offer 专项',
      url: 'https://leetcode.cn/studyplan/coding-interviews/',
      platform: '力扣中国',
      reason: '题目短小精悍、边界清晰，适合快速建立代码手感',
    });
  } else {
    links.push({
      title: '力扣 · 剑指 Offer (LCR) 校招经典题单',
      url: 'https://leetcode.cn/studyplan/coding-interviews/',
      platform: '力扣中国',
      reason: '国内大中厂面试官最熟悉的经典数据结构与边界题集合',
    });
  }

  return links;
}

/**
 * 动态生成精准外部八股与面经检索链接（牛客面经直达 / 小林 coding / JavaGuide / 面试鸭 / 掘金专题）
 */
export function buildExternalBaguLinks(
  profile: ResolvedCompanyProfile,
  track: RoleTrackProfile,
  roleInput: string
): ExternalResourceLink[] {
  const links: ExternalResourceLink[] = [];
  const cleanRole = roleInput.trim() || track.searchKeyword;

  const currentYear = new Date().getFullYear();

  if (profile.isKnownCompany) {
    const ncQuery = encodeURIComponent(`${currentYear} ${profile.canonicalName} ${cleanRole} 面经`);
    links.push({
      title: `牛客网 · 「${currentYear} ${profile.canonicalName} ${cleanRole}」最新面经`,
      url: `https://www.nowcoder.com/search/all?query=${ncQuery}`,
      platform: '牛客网',
      reason: '直达牛客搜索今年最新一手面经，看最近 30 天真实面试原题与挂点（可复制贴回本面板拆题）',
    });

    const xhsQuery = encodeURIComponent(`${currentYear} ${profile.canonicalName} ${cleanRole} 面经`);
    links.push({
      title: `小红书 · 「${currentYear} ${profile.canonicalName}」近期一手面经`,
      url: `https://www.xiaohongshu.com/search_result?keyword=${xhsQuery}`,
      platform: '小红书',
      reason: '看最近几天刚面完同学的一手速记与避坑提醒（复制正文贴进下方即可 1 秒辨真伪拆题）',
    });
  }

  links.push({
    title: '小林 coding（图解计网 / OS / MySQL / Redis）',
    url: 'https://xiaolincoding.com/',
    platform: '小林 coding',
    reason: '图解极清晰，小白到冲大厂都能看懂的 408 与数据库/缓存第一站',
  });

  if (track.id === 'android-mobile') {
    const jjQuery = encodeURIComponent(`${profile.isKnownCompany ? profile.canonicalName + ' ' : ''}Android 面试 Handler Binder 性能优化`);
    links.push({
      title: '稀土掘金 · Android 高频源码与性能优化专题',
      url: `https://juejin.cn/search?query=${jjQuery}`,
      platform: '稀土掘金',
      reason: '覆盖 Handler、Activity 生命周期、Binder、View 绘制、ANR/OOM 排查与 Kotlin 协程',
    });
    links.push({
      title: 'JavaGuide（Java 集合 / JUC 并发 / JVM 底层必看）',
      url: 'https://javaguide.cn/',
      platform: 'JavaGuide',
      reason: '客户端一面必考 Java 并发锁、HashMap 与 JVM 内存回收',
    });
  } else if (track.id === 'java-backend' || track.id === 'go-backend') {
    links.push({
      title: 'JavaGuide（后端系统性核心八股与场景题）',
      url: 'https://javaguide.cn/',
      platform: 'JavaGuide',
      reason: '涵盖集合、并发、JVM、Spring、分布式事务与高并发场景设计',
    });
    links.push({
      title: '面试鸭 · 程序员高频面试刷题库',
      url: 'https://www.mianshiya.com/',
      platform: '面试鸭',
      reason: '按公司与岗位分类的高频题及参考答法，适合碎片时间查漏补缺',
    });
  } else if (track.id === 'ai-agent') {
    const jjQuery = encodeURIComponent(`${profile.isKnownCompany ? profile.canonicalName + ' ' : ''}大模型 Agent RAG 面经`);
    links.push({
      title: '稀土掘金 · 大模型 Agent / RAG 工程面经精选',
      url: `https://juejin.cn/search?query=${jjQuery}`,
      platform: '稀土掘金',
      reason: '紧跟 2026 最新 Agent 编排、MCP、RAG 评测、流式交互与防幻觉真题',
    });
    links.push({
      title: '面试鸭 · AI 应用与全栈高频面试题',
      url: 'https://www.mianshiya.com/',
      platform: '面试鸭',
      reason: '补齐大模型工程化与前后端联调常考问答',
    });
  } else if (track.id === 'frontend') {
    const jjQuery = encodeURIComponent(`${profile.isKnownCompany ? profile.canonicalName + ' ' : ''}前端 面试 React 事件循环 性能优化`);
    links.push({
      title: '稀土掘金 · 前端高频原理与手写专题',
      url: `https://juejin.cn/search?query=${jjQuery}`,
      platform: '稀土掘金',
      reason: 'React/Vue 底层、事件循环、浏览器渲染、首屏优化与工程化高频面经',
    });
    links.push({
      title: '面试鸭 · 前端高频八股与场景题',
      url: 'https://www.mianshiya.com/',
      platform: '面试鸭',
      reason: '针对性刷高频前端问答与浏览器原理',
    });
  } else {
    links.push({
      title: '面试鸭 · 计算机校招高频八股与场景题',
      url: 'https://www.mianshiya.com/',
      platform: '面试鸭',
      reason: '覆盖后端、前端、客户端、C++ 与 AI 应用高频考点',
    });
  }

  return links;
}
