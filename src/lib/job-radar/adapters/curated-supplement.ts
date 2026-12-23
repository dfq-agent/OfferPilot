import type { AdapterSyncStat, RawFetchedJob } from '../types';

/**
 * 针对未开放免登单岗 JSON 的头部高价值目标公司（Momenta / 手机厂 OPPO vivo 华为 荣耀 / AI 四小龙 / 阿里 / 小红书 / 得物 / B站 / 米哈游 / 滴滴）：
 * 绝不丢空白首页，全部构造「预填赛道关键词 + 校招/实习筛选」的深层岗位列表直达入口，
 * 并在 UI 上明确区分 `🎯 单岗直投` 与 `🔎 定向直达`。
 */
export function getCuratedFilteredPortals(): RawFetchedJob[] {
  return [
    // === AI Agent 入门实习高命中定向直达 ===
    {
      id: 'portal:momenta:ai-agent-intern',
      company: 'Momenta',
      companyCategory: '车企与智驾',
      title: 'AI Agent 应用与自动化实习生（校招/日常实习直达）',
      directApplyUrl: 'https://momenta.jobs.feishu.cn/campus/position/list?keywords=Agent',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'intern',
      cities: ['北京', '苏州', '上海'],
      department: 'AI 平台 / C&B / 研发效能',
      description:
        '围绕业务实际场景（问询、政策检索、文档生成、报表自动化）设计并落地 AI Agent 工作流，使用 Python 与主流大模型工具（Claude/ChatGPT/Coze/FastAPI）完成日常自动化与知识库调优。',
      requirement:
        '计算机、软件工程相关专业大三/大四优先，熟悉 Python，了解 LLM 基本原理，有 Agent 工具自动化或个人项目实践，每周可实习 4 天以上。',
      sourceLabel: 'Momenta 校招定向筛选直达',
      noWrittenTestHint: true,
      writtenTestHint: '业务型 AI Agent 日常实习通常简历直推一面，免统一算法笔试',
    },
    {
      id: 'portal:zhipu:agent-intern',
      company: '智谱 AI',
      companyCategory: 'AI 独角兽',
      title: '大模型 Agent 应用开发实习生（定向筛选直达）',
      directApplyUrl: 'https://www.zhipuai.cn/joinus',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'intern',
      cities: ['北京', '上海', '杭州'],
      department: 'GLM 应用 / 智能体团队',
      description:
        '参与 GLM 智能体应用、工具调用（Function Calling / MCP）、知识库检索（RAG）与评测闭环开发，面向真实企业与开发者场景提升 Agent 任务完成率。',
      requirement:
        '熟悉 Python 或 TypeScript，对大模型 Agent 工作流、提示词工程与自动化评测有动手作品，可尽快到岗实习。',
      sourceLabel: '智谱 AI 官方招聘直达',
      noWrittenTestHint: true,
      writtenTestHint: '大模型独角兽日常实习普遍重作品与代码实战，大多免统一机试',
    },
    {
      id: 'portal:stepfun:agent-intern',
      company: '阶跃星辰',
      companyCategory: 'AI 独角兽',
      title: 'AI Agent / 多模态应用开发实习生（Moka 校招直达）',
      directApplyUrl: 'https://app.mokahr.com/campus-recruitment/step/94905#/jobs?keyword=Agent',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'intern',
      cities: ['上海', '北京'],
      department: '应用与智能体研发',
      description:
        '基于阶跃星辰多模态大模型构建 Agent 工具调用、长上下文记忆与端到端应用原型，协作优化评测集与线上 badcase。',
      requirement:
        '计算机相关专业在校生，熟悉 Python/Web 全栈开发，具备 LLM API 集成与工程落地经验。',
      sourceLabel: '阶跃星辰 Moka 校招定向直达',
      noWrittenTestHint: true,
      writtenTestHint: 'Moka 直投通道，日常实习偏重面试现场讨论工程与项目',
    },
    {
      id: 'portal:alibaba:ai-agent',
      company: '阿里云 / 通义实验室',
      companyCategory: '一线大厂',
      title: 'AI Agent 应用研发 / 全栈开发实习生（27 届校招直达）',
      directApplyUrl: 'https://talent.alibaba.com/campus/position-list?campusType=internship&lang=zh&keyword=Agent',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'intern',
      cities: ['杭州', '北京', '上海'],
      department: '通义 / 阿里云百炼',
      description:
        '参与通义与百炼平台 Agent 编排、MCP 工具生态、RAG 知识库与业务应用研发，协助建设高可用对话流式交互与评测体系。',
      requirement:
        '2027 届本科及以上计算机相关专业，熟悉 Python/Java/TypeScript 任一语言，了解大模型基础原理与工程实践。',
      sourceLabel: '阿里校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '阿里暑期/27届校招常规含在线笔试（2-3 道编程题），部分团队日常实习可直面',
    },
    {
      id: 'portal:xiaohongshu:agent-intern',
      company: '小红书',
      companyCategory: '一线大厂',
      title: 'AI 应用 / Agent 开发实习生（官方校招定向直达）',
      directApplyUrl: 'https://job.xiaohongshu.com/campus/position?keyword=Agent',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'intern',
      cities: ['上海', '北京'],
      department: '社区 AI / 搜索与推荐应用',
      description:
        '负责小红书社区内 AI 助手、内容理解 Agent 工作流及内部提效工具的工程化研发与 Prompt/评测迭代。',
      requirement:
        '熟悉 Python/TypeScript/Java 之一，有 AI 应用或 Agent 项目落地经验，逻辑清晰沟通顺畅。',
      sourceLabel: '小红书校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '小红书校招有笔试环节，日常实习常由业务组直接约面',
    },

    // === Android 27 届手机厂 / 大厂核心定向直达（为有 1 年客户端实习的同学定制） ===
    {
      id: 'portal:oppo:android-2027',
      company: 'OPPO',
      companyCategory: '手机与端侧',
      title: 'Android 系统与应用开发工程师（ColorOS 27 届校招直达）',
      directApplyUrl: 'https://careers.oppo.com/campus/positions?keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['深圳', '东莞', '成都', '上海', '南京'],
      department: 'ColorOS / 软件工程事业部',
      description:
        '负责 ColorOS 手机系统应用、Framework 层特性研发、流畅度与冷启动性能优化、ANR/OOM 稳定性专项治理以及端侧 AI 交互落地。',
      requirement:
        '2027 届计算机/软件工程本科及以上，扎实掌握 Java/Kotlin、Android 四大组件、Handler/Binder 与 View 绘制机制，有客户端大中厂实习经验优先。',
      sourceLabel: 'OPPO 校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: 'OPPO 校招研发岗含牛客在线笔试，面试高度看重 Android 底层原理与实习性能排查经历',
    },
    {
      id: 'portal:vivo:android-2027',
      company: 'vivo',
      companyCategory: '手机与端侧',
      title: 'Android 客户端 / OriginOS 开发工程师（27 届校招直达）',
      directApplyUrl: 'https://hr-campus.vivo.com/campus/jobs?keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['深圳', '东莞', '南京', '上海', '杭州'],
      department: 'OS 产品与客户端研发',
      description:
        '参与 OriginOS 核心系统应用、Kotlin/Jetpack 现代架构演进、内存泄漏治理、卡顿掉帧分析（Perfetto/Systrace）及跨端能力建设。',
      requirement:
        '2027 届应届毕业生，熟悉 Android Framework、Kotlin 协程、RecyclerView 缓存与网络优化，有完整 Android 实习交付经历者优先。',
      sourceLabel: 'vivo 校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: 'vivo 校招含线上机试，客户端技术面重点深挖实习项目与稳定性排查',
    },
    {
      id: 'portal:honor:android-2027',
      company: '荣耀',
      companyCategory: '手机与端侧',
      title: 'Android / MagicOS 客户端与系统开发工程师（27 届校招直达）',
      directApplyUrl: 'https://career.honor.com/SU60ee9e00bef57c1060b2e13c/pb/school.html',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['深圳', '北京', '南京', '西安', '上海'],
      department: 'MagicOS / 终端软件',
      description:
        '负责 MagicOS 终端系统应用、跨设备互联、端侧 AI 智能体集成以及系统级功耗与流畅度优化。',
      requirement:
        '计算机相关专业 2027 届应届生，熟悉 Java/Kotlin/C++ 与 Android 系统机制，有移动端性能调优实践者加分。',
      sourceLabel: '荣耀校招官网直达',
      noWrittenTestHint: false,
      writtenTestHint: '荣耀校招含在线机试（ACM 模式），手机厂对 Android 实习背景认可度高',
    },
    {
      id: 'portal:huawei:android-harmony-2027',
      company: '华为',
      companyCategory: '手机与端侧',
      title: '终端客户端 / Android & 鸿蒙软件开发工程师（27 届校招直达）',
      directApplyUrl: 'https://career.huawei.com/reccampportal/portal5/campus-recruitment.html',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['深圳', '上海', '南京', '西安', '杭州', '北京'],
      department: '终端 BG / 鸿蒙与端侧软件',
      description:
        '负责终端移动应用、HarmonyOS / Android 跨平台框架、图形渲染与端侧性能优化，参与千万级终端用户的核心交互研发。',
      requirement:
        '2027 届本科及以上，具备扎实的操作系统、计网与数据结构基础，熟悉 Java/Kotlin/C++ 或 ArkTS，有 Android 实习经历可直接迁移。',
      sourceLabel: '华为校园招聘官网直达',
      noWrittenTestHint: false,
      writtenTestHint: '华为校招必考牛客 ACM 机试（3 题，150 分起过线），建议提前练透字符串/BFS/贪心/DP',
    },
    {
      id: 'portal:bilibili:android-2027',
      company: '哔哩哔哩',
      companyCategory: '一线大厂',
      title: 'Android 客户端开发工程师（27 届校招 / 实习直达）',
      directApplyUrl: 'https://jobs.bilibili.com/campus/positions?name=Android&type=0&page=1',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['上海', '北京'],
      department: '主站技术 / 播放器与互动客户端',
      description:
        '参与 B 站主站 Android 客户端核心播放页、弹幕渲染、动态 Feed 流优化、Kotlin 协程与 Jetpack Compose 架构升级。',
      requirement:
        '熟悉 Java/Kotlin 与 Android 原理，对音视频播放、列表滑动流畅度或内存治理有实践经验者优先。',
      sourceLabel: 'B站校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: 'B 站校招含在线笔试，面试偏重客户端项目实战与手写代码',
    },
    {
      id: 'portal:xiaohongshu:android-2027',
      company: '小红书',
      companyCategory: '一线大厂',
      title: 'Android 客户端开发工程师（27 届校招 / 实习直达）',
      directApplyUrl: 'https://job.xiaohongshu.com/campus/position?keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['上海', '北京'],
      department: '社区客户端 / 音视频与基础架构',
      description:
        '负责小红书亿级日活 App 的图文/视频双列流体验、冷启动加速、弱网图片加载优化及跨端架构演进。',
      requirement:
        '2027 届本科及以上，掌握 Kotlin/Java、RecyclerView 缓存机制、Handler 与常见卡顿/内存泄漏定位工具，有大中厂 Android 实习经历高度加分。',
      sourceLabel: '小红书校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '小红书客户端面经高频考察 View 事件分发、Handler、LeakCanary 与中等算法题',
    },
    {
      id: 'portal:didi:android-2027',
      company: '滴滴出行',
      companyCategory: '一线大厂',
      title: 'Android 客户端开发工程师（27 届校招直达）',
      directApplyUrl: 'https://campus.didiglobal.com/campus_apply/didiglobal/6223#/jobs?keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['北京', '杭州', '上海'],
      department: '网约车 / 地图与乘客端客户端',
      description:
        '负责滴滴出行核心乘客端/司机端 Android 业务架构、弱网定位稳定性、组件化与端侧监控治理。',
      requirement:
        '2027 届计算机相关专业，熟练使用 Java/Kotlin，具备 1 段以上 Android 实习项目经验者优先。',
      sourceLabel: '滴滴校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '滴滴校招有笔试，客户端一面常问实习难点 + Java/Android 基础 + 1 道 Medium 算法',
    },
    {
      id: 'portal:mihoyo:android-2027',
      company: '米哈游',
      companyCategory: '中厂与垂类',
      title: 'Android 客户端 / 米游社 App 开发工程师（27 届校招直达）',
      directApplyUrl: 'https://jobs.mihoyo.com/#/campus/position?jobName=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['上海'],
      department: '米游社 / 社区客户端',
      description:
        '负责米游社及国际化社区 Android 客户端核心功能研发、Kotlin/Compose 演进与性能体验优化。',
      requirement:
        '2027 届本科及以上，扎实的 Android 与计算机基础，热爱技术与产品体验，有客户端实习经验加分。',
      sourceLabel: '米哈游校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '米哈游校招笔试偏中等算法 + 选择题，面试看重真实工程落地与代码洁癖',
    },
    {
      id: 'portal:dewu:android-2027',
      company: '得物',
      companyCategory: '中厂与垂类',
      title: 'Android 客户端开发工程师（27 届校招 / 实习直达）',
      directApplyUrl: 'https://campus.dewu.com/campus_apply/dewu/37645#/jobs?keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['上海', '北京'],
      department: '交易与社区客户端',
      description:
        '参与得物 App 首页瀑布流、商品详情、3D 展示与端侧性能优化，推进组件化与稳定性指标治理。',
      requirement:
        '熟悉 Java/Kotlin 与 Android 底层原理，有真实线上 App 迭代与线上问题排查实习经历者优先。',
      sourceLabel: '得物校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '得物客户端面试高频考察 RecyclerView、Bitmap/OOM 排查与实际业务场景设计',
    },
    {
      id: 'portal:alibaba:android-2027',
      company: '阿里巴巴 / 淘天 / 高德',
      companyCategory: '一线大厂',
      title: 'Android 客户端开发工程师（27 届校招 & 实习直达）',
      directApplyUrl: 'https://talent.alibaba.com/campus/position-list?campusType=freshman&lang=zh&keyword=Android',
      linkKind: 'filtered_portal',
      recruitTypeHint: 'campus_2027',
      cities: ['杭州', '北京', '上海'],
      department: '淘天 / 高德 / 钉钉 / 夸克客户端',
      description:
        '参与淘宝、高德、钉钉、夸克等超级 App 的 Android 架构研发、渲染与启动优化、跨端容器及 AI 端侧能力落地。',
      requirement:
        '2027 届应届毕业生，扎实掌握 Java/Kotlin、Android 原理、并发与网络编程，有实习项目深度沉淀者优先。',
      sourceLabel: '阿里校招官网定向直达',
      noWrittenTestHint: false,
      writtenTestHint: '阿里客户端面经重源码理解（Handler/Binder/OkHttp/Glide）与实习性能优化量化复盘',
    },
  ];
}

/**
 * 同步 GitHub 开源 27 届笔试测评台账 (476708310zhao-svg/2027-NewGrad-Jobs-China-Global/docs/assessments.md)
 * 提取各家公司的 27 届校招批次与笔试测评核验信息，用来增强卡片的笔试参考提示。
 */
export async function fetchOpenAssessmentHints(): Promise<{
  map: Map<string, { noWrittenTest: boolean; hint: string }>;
  stat: AdapterSyncStat;
}> {
  const started = Date.now();
  const map = new Map<string, { noWrittenTest: boolean; hint: string }>();
  try {
    const res = await fetch(
      'https://raw.githubusercontent.com/476708310zhao-svg/2027-NewGrad-Jobs-China-Global/main/docs/assessments.md',
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) {
      return {
        map,
        stat: {
          source: '27届开源笔试测评台账',
          ok: false,
          fetchedCount: 0,
          keptCount: 0,
          durationMs: Date.now() - started,
          error: `HTTP ${res.status}`,
        },
      };
    }

    const md = await res.text();
    const lines = md.split('\n');
    for (const line of lines) {
      if (!line.startsWith('| **')) continue;
      const cols = line.split('|').map((c) => c.trim());
      if (cols.length < 7) continue;
      const company = cols[1].replace(/\*\*/g, '').trim();
      const batch = cols[3];
      const modules = cols[4];
      const verified = cols[6];
      if (!company) continue;

      const noTest = /免笔试|无笔试/i.test(`${batch} ${modules}`);
      const hint = `27届测评参考：${batch}${modules && modules !== '待补原始资料' ? `（${modules.slice(0, 42)}）` : ''}${verified && verified !== '-' ? ` · ${verified}` : ''}`;

      if (!map.has(company)) {
        map.set(company, { noWrittenTest: noTest, hint });
      }
    }

    return {
      map,
      stat: {
        source: '27届开源笔试测评台账',
        ok: true,
        fetchedCount: map.size,
        keptCount: map.size,
        durationMs: Date.now() - started,
      },
    };
  } catch (err) {
    return {
      map,
      stat: {
        source: '27届开源笔试测评台账',
        ok: false,
        fetchedCount: 0,
        keptCount: 0,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Assessment sync failed',
      },
    };
  }
}
