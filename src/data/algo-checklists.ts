import type { ResolvedCompanyProfile, RoleTrackProfile } from '@/data/china-companies';

export interface CuratedAlgoProblem {
  id: string;
  code: string; // e.g. LC 146 / 牛客 HJ1
  title: string;
  difficulty: '简单' | '中等' | '困难';
  category: string;
  url: string;
  platform: '力扣中国' | '牛客网';
  tracks: string[]; // 'all' | 'big_tech' | 'ai-agent' | 'android-mobile' | 'java-backend' | 'frontend' | 'huawei-acm' | 'starter'
  whyAsk: string;
  keyPattern: string;
}

/**
 * 36 道国内计算机校招/实习/跳槽最高命中率真题清单（全部直达力扣中国 / 牛客原题页，不造站内玩具编辑器！）
 */
export const CURATED_ALGO_PROBLEMS: CuratedAlgoProblem[] = [
  // ============ 全场霸榜必刷（大厂/中厂/中小厂通杀） ============
  {
    id: 'lc-146',
    code: 'LC 146',
    title: 'LRU 缓存',
    difficulty: '中等',
    category: '数据结构设计',
    url: 'https://leetcode.cn/problems/lru-cache/',
    platform: '力扣中国',
    tracks: ['all', 'big_tech', 'ai-agent', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '全网命中率第 1！字节、美团、小米、腾讯、小红书一面手撕常客，同时考哈希表 + 双向链表编码基本功',
    keyPattern: 'HashMap + 双向链表（带哑头尾节点）O(1) 读写',
  },
  {
    id: 'lc-206',
    code: 'LC 206',
    title: '反转链表',
    difficulty: '简单',
    category: '链表',
    url: 'https://leetcode.cn/problems/reverse-linked-list/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'big_tech', 'ai-agent', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '零基础热身与客户端/后端一面高频考题，常作为「K 个一组反转链表」的前置追问',
    keyPattern: '三指针迭代（prev / curr / next），注意别断链',
  },
  {
    id: 'lc-1',
    code: 'LC 1',
    title: '两数之和',
    difficulty: '简单',
    category: '哈希表',
    url: 'https://leetcode.cn/problems/two-sum/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'ai-agent', 'android-mobile', 'frontend'],
    whyAsk: '中小厂和热身面最常考的哈希空间换时间入门题，要能顺口说出 O(n) 空间复杂度',
    keyPattern: '单次遍历 + 哈希表存 value -> index',
  },
  {
    id: 'lc-3',
    code: 'LC 3',
    title: '无重复字符的最长子串',
    difficulty: '中等',
    category: '滑动窗口',
    url: 'https://leetcode.cn/problems/longest-substring-without-repeating-characters/',
    platform: '力扣中国',
    tracks: ['all', 'big_tech', 'ai-agent', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '字节跳动、美团、小米高频 Top 3，考察双指针滑动窗口收缩边界处理',
    keyPattern: '左右指针 + Map 记录字符最新下标，left 只增不减',
  },
  {
    id: 'lc-20',
    code: 'LC 20',
    title: '有效的括号',
    difficulty: '简单',
    category: '栈',
    url: 'https://leetcode.cn/problems/valid-parentheses/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'ai-agent', 'android-mobile', 'frontend'],
    whyAsk: '解析 JSON/代码语法、前端/Agent/客户端一面最爱考的栈基础题',
    keyPattern: '栈遇左入、遇右匹配弹栈，结尾判栈空',
  },
  {
    id: 'lc-21',
    code: 'LC 21',
    title: '合并两个有序链表',
    difficulty: '简单',
    category: '链表',
    url: 'https://leetcode.cn/problems/merge-two-sorted-lists/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '小米、OPPO、vivo、美团基础面极高频，写干净 dummy 哑节点能直接体现代码规范',
    keyPattern: '虚拟头节点 dummy + 双指针归并',
  },
  {
    id: 'lc-102',
    code: 'LC 102',
    title: '二叉树的层序遍历',
    difficulty: '中等',
    category: '二叉树 BFS',
    url: 'https://leetcode.cn/problems/binary-tree-level-order-traversal/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'big_tech', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: 'BFS 队列模板鼻祖！常变体为锯齿形遍历（LC 103）或右视图（LC 199）',
    keyPattern: '队列每轮先锁定当前层 size，循环弹出收集本层',
  },
  {
    id: 'lc-121',
    code: 'LC 121',
    title: '买卖股票的最佳时机',
    difficulty: '简单',
    category: '贪心 / DP',
    url: 'https://leetcode.cn/problems/best-time-to-buy-and-sell-stock/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'android-mobile', 'ai-agent', 'frontend'],
    whyAsk: '一次遍历贪心最经典题，常用来考察边界空数组和状态转移清晰度',
    keyPattern: '维护历史最低价 minPrice 与最大利润 maxProfit',
  },
  {
    id: 'lc-53',
    code: 'LC 53',
    title: '最大子数组和',
    difficulty: '中等',
    category: '动态规划',
    url: 'https://leetcode.cn/problems/maximum-subarray/',
    platform: '力扣中国',
    tracks: ['all', 'starter', 'big_tech', 'android-mobile', 'java-backend'],
    whyAsk: '动态规划 Kadane 算法必会入门，代码仅 6 行但面试官最爱问「全负数怎么办」',
    keyPattern: 'dp = max(x, dp + x)，初始化为 nums[0]',
  },
  {
    id: 'lc-56',
    code: 'LC 56',
    title: '合并区间',
    difficulty: '中等',
    category: '排序与区间',
    url: 'https://leetcode.cn/problems/merge-intervals/',
    platform: '力扣中国',
    tracks: ['all', 'big_tech', 'ai-agent', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '字节、美团、小红书、华为高频，极贴近真实业务（时间段合并/排班/切片合并）',
    keyPattern: '按左端点升序排，逐个与结果尾区间比右端点合并',
  },

  // ============ 字节 / 腾讯 / 美团 / 阿里一线大厂高频 ============
  {
    id: 'lc-215',
    code: 'LC 215',
    title: '数组中的第 K 个最大元素',
    difficulty: '中等',
    category: '堆 / 快速选择',
    url: 'https://leetcode.cn/problems/kth-largest-element-in-an-array/',
    platform: '力扣中国',
    tracks: ['big_tech', 'java-backend', 'android-mobile', 'ai-agent'],
    whyAsk: '字节/腾讯 Top 5 真题！要求讲出小顶堆 O(n log k) 与快速选择 O(n) 两种思路及海量数据 TopK 扩展',
    keyPattern: '快速选择（随机 pivot 防退化）或容量 K 小顶堆',
  },
  {
    id: 'lc-25',
    code: 'LC 25',
    title: 'K 个一组翻转链表',
    difficulty: '困难',
    category: '链表',
    url: 'https://leetcode.cn/problems/reverse-nodes-in-k-group/',
    platform: '力扣中国',
    tracks: ['big_tech', 'java-backend'],
    whyAsk: '字节跳动标志性镇店手撕题，专门测指针细节与一次写对（bug-free）能力',
    keyPattern: '虚拟头节点 + 每次探测 k 步 + 局部反转再无缝接回前后节点',
  },
  {
    id: 'lc-15',
    code: 'LC 15',
    title: '三数之和',
    difficulty: '中等',
    category: '双指针',
    url: 'https://leetcode.cn/problems/3sum/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '大中厂极爱考「怎么优雅去重不超时」，很容易在跳过重复元素处写越界 Bug',
    keyPattern: '排序 + 固定 i + 双指针 L/R + 三处去重',
  },
  {
    id: 'lc-42',
    code: 'LC 42',
    title: '接雨水',
    difficulty: '困难',
    category: '双指针 / 单调栈',
    url: 'https://leetcode.cn/problems/trapping-rain-water/',
    platform: '力扣中国',
    tracks: ['big_tech', 'java-backend'],
    whyAsk: '字节/快手/美团冲高薪二面最经典 Hard 题，双指针 O(1) 空间写出来直接加分拉满',
    keyPattern: '双指针维护 leftMax / rightMax，矮的一侧结算雨水量',
  },
  {
    id: 'lc-200',
    code: 'LC 200',
    title: '岛屿数量',
    difficulty: '中等',
    category: '图 / DFS / BFS',
    url: 'https://leetcode.cn/problems/number-of-islands/',
    platform: '力扣中国',
    tracks: ['big_tech', 'ai-agent', 'android-mobile', 'java-backend'],
    whyAsk: '网格图搜索第一母题，字节/华为/美团高频，也常用来考递归栈溢出怎么改 BFS',
    keyPattern: '遍历遇 1 计数+1 并 DFS/BFS 淹没相邻陆地',
  },
  {
    id: 'lc-141',
    code: 'LC 141',
    title: '环形链表（及 LC 142 找入口）',
    difficulty: '简单',
    category: '快慢指针',
    url: 'https://leetcode.cn/problems/linked-list-cycle/',
    platform: '力扣中国',
    tracks: ['starter', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '客户端与后端极高频，顺带必追问「快慢指针相遇后怎么找环入口（数学推导）」',
    keyPattern: 'Floyd 判圈：相遇后一指针回 head 同速走再相遇即入口',
  },
  {
    id: 'lc-236',
    code: 'LC 236',
    title: '二叉树的最近公共祖先',
    difficulty: '中等',
    category: '二叉树递归',
    url: 'https://leetcode.cn/problems/lowest-common-ancestor-of-a-binary-tree/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'java-backend'],
    whyAsk: '考后序递归思维最优雅的一道题，小米/字节/腾讯客户端和后端均高频',
    keyPattern: '后序递归左右子树：两边都非空则当前节点即 LCA',
  },
  {
    id: 'lc-33',
    code: 'LC 33',
    title: '搜索旋转排序数组',
    difficulty: '中等',
    category: '二分查找',
    url: 'https://leetcode.cn/problems/search-in-rotated-sorted-array/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'java-backend'],
    whyAsk: '二分变体天花板，专门筛查死背模板却不会写边界等号的同学',
    keyPattern: '每次切一半必有一侧有序，判断 target 是否落在有序区间内',
  },
  {
    id: 'lc-46',
    code: 'LC 46',
    title: '全排列',
    difficulty: '中等',
    category: '回溯',
    url: 'https://leetcode.cn/problems/permutations/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'ai-agent', 'frontend'],
    whyAsk: '回溯标准模板题（选择 → 递归 → 撤销选择），掌握后子集/组合全通',
    keyPattern: 'path 数组 + used 布尔标记数组标准回溯',
  },
  {
    id: 'lc-322',
    code: 'LC 322',
    title: '零钱兑换',
    difficulty: '中等',
    category: '完全背包 DP',
    url: 'https://leetcode.cn/problems/coin-change/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'java-backend'],
    whyAsk: '完全背包最经典面试题，比冷门 DP 实用十倍',
    keyPattern: 'dp[i] = min(dp[i], dp[i - coin] + 1)，注意不可达返回 -1',
  },

  // ============ AI Agent / 图编排 / 前端全栈高频专项 ============
  {
    id: 'lc-207',
    code: 'LC 207',
    title: '课程表（有向图判环 / 拓扑排序）',
    difficulty: '中等',
    category: '图与拓扑排序',
    url: 'https://leetcode.cn/problems/course-schedule/',
    platform: '力扣中国',
    tracks: ['ai-agent', 'android-mobile', 'big_tech'],
    whyAsk: 'AI Agent 工作流编排（DAG 判死循环）+ Android 冷启动任务拓扑初始化的直接底层算法原型！',
    keyPattern: 'Kahn 算法：统计入度数组，入度 0 入队逐个剥离，最后看已访问数是否等于总节点数',
  },
  {
    id: 'lc-155',
    code: 'LC 155',
    title: '最小栈',
    difficulty: '中等',
    category: '数据结构设计',
    url: 'https://leetcode.cn/problems/min-stack/',
    platform: '力扣中国',
    tracks: ['starter', 'ai-agent', 'android-mobile', 'frontend'],
    whyAsk: '双栈辅助设计题，简单直观、极适合零基础快速拿稳一面手撕分',
    keyPattern: '主栈 + 同步最小值辅助栈 O(1) getMin',
  },
  {
    id: 'lc-415',
    code: 'LC 415',
    title: '字符串相加（大数加法）',
    difficulty: '简单',
    category: '字符串模拟',
    url: 'https://leetcode.cn/problems/add-strings/',
    platform: '力扣中国',
    tracks: ['starter', 'frontend', 'android-mobile', 'ai-agent'],
    whyAsk: '前端/客户端高频模拟题，专门测边界进位处理和代码洁净度',
    keyPattern: '双指针从尾部遍历 + carry 进位，末尾别忘判断 carry > 0',
  },
  {
    id: 'lc-165',
    code: 'LC 165',
    title: '比较版本号',
    difficulty: '中等',
    category: '字符串解析',
    url: 'https://leetcode.cn/problems/compare-version-numbers/',
    platform: '力扣中国',
    tracks: ['starter', 'frontend', 'android-mobile', 'ai-agent'],
    whyAsk: 'App 版本升级检测、前端 SDK 兼容判断最真实的工程手写题，小米/字节/小红书客户端高频！',
    keyPattern: '按点拆段转整型逐段比较，短的补 0',
  },
  {
    id: 'lc-394',
    code: 'LC 394',
    title: '字符串解码',
    difficulty: '中等',
    category: '栈解析',
    url: 'https://leetcode.cn/problems/decode-string/',
    platform: '力扣中国',
    tracks: ['ai-agent', 'frontend', 'big_tech'],
    whyAsk: '考察嵌套结构解析（类比 JSON / Prompt 模板 / DOM 解析），AI 应用与前端高频',
    keyPattern: '双栈存倍数与前缀字符串，遇 [ 入栈、遇 ] 弹出拼接',
  },
  {
    id: 'lc-160',
    code: 'LC 160',
    title: '相交链表',
    difficulty: '简单',
    category: '链表双指针',
    url: 'https://leetcode.cn/problems/intersection-of-two-linked-lists/',
    platform: '力扣中国',
    tracks: ['starter', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '客户端与中小厂极高频！浪漫双指针「走过彼此的路」只需 6 行代码 O(1) 空间',
    keyPattern: 'pA = pA ? pA.next : headB，两指针走等长路径必在交点相遇',
  },
  {
    id: 'lc-704',
    code: 'LC 704',
    title: '二分查找',
    difficulty: '简单',
    category: '二分基础',
    url: 'https://leetcode.cn/problems/binary-search/',
    platform: '力扣中国',
    tracks: ['starter', 'ai-agent', 'android-mobile', 'frontend'],
    whyAsk: '零基础必须闭眼写对的区间不变量基础题（注意 left + (right - left) / 2 防溢出）',
    keyPattern: '左闭右闭 [left, right]，while (left <= right)',
  },
  {
    id: 'lc-226',
    code: 'LC 226',
    title: '翻转二叉树',
    difficulty: '简单',
    category: '二叉树',
    url: 'https://leetcode.cn/problems/invert-binary-tree/',
    platform: '力扣中国',
    tracks: ['starter', 'android-mobile', 'frontend', 'ai-agent'],
    whyAsk: '二叉树递归最经典热身题，常追问「怎么用队列迭代实现防爆栈」',
    keyPattern: '交换左右子树后递归，或 BFS 逐节点交换',
  },

  // ============ Android / Java 并发与工程高频手写 ============
  {
    id: 'lc-1114',
    code: 'LC 1114',
    title: '按序打印（及 LC 1115 交替打印 FooBar）',
    difficulty: '简单',
    category: '多线程并发手写',
    url: 'https://leetcode.cn/problems/print-in-order/',
    platform: '力扣中国',
    tracks: ['android-mobile', 'java-backend', 'big_tech'],
    whyAsk: 'Android 与 Java 后端面试极爱考现场手写多线程同步（synchronized/ReentrantLock/CountDownLatch/Semaphore）！',
    keyPattern: 'CountDownLatch / Semaphore / Condition 精准控序',
  },
  {
    id: 'lc-232',
    code: 'LC 232',
    title: '用栈实现队列',
    difficulty: '简单',
    category: '栈与队列',
    url: 'https://leetcode.cn/problems/implement-queue-using-stacks/',
    platform: '力扣中国',
    tracks: ['starter', 'android-mobile', 'java-backend', 'frontend'],
    whyAsk: '摊还复杂度 O(1) 必考解释题，手机厂与中厂一面极高频',
    keyPattern: '输入栈 + 输出栈，仅当输出栈空时一次性倒腾',
  },
  {
    id: 'lc-19',
    code: 'LC 19',
    title: '删除链表的倒数第 N 个结点',
    difficulty: '中等',
    category: '链表双指针',
    url: 'https://leetcode.cn/problems/remove-nth-node-from-end-of-list/',
    platform: '力扣中国',
    tracks: ['android-mobile', 'java-backend', 'frontend', 'big_tech'],
    whyAsk: '快慢指针隔 N 步一次遍历解决，专门测删除头节点时是否会写 dummy 节点防空指针',
    keyPattern: 'dummy 头节点 + fast 先走 n+1 步再同步走',
  },
  {
    id: 'lc-70',
    code: 'LC 70',
    title: '爬楼梯',
    difficulty: '简单',
    category: '动态规划入门',
    url: 'https://leetcode.cn/problems/climbing-stairs/',
    platform: '力扣中国',
    tracks: ['starter', 'ai-agent', 'frontend', 'android-mobile'],
    whyAsk: '零基础学动态规划与滚动数组 O(1) 空间优化的最佳起点',
    keyPattern: '滚动变量 a, b = b, a + b',
  },

  // ============ 牛客 ACM 笔试专项（华为/美团/拼多多/手机厂/银行软开必刷） ============
  {
    id: 'nc-acm-io',
    code: '牛客 IO 专项',
    title: '牛客网 ACM 输入输出练习场（11 道标准输入模板）',
    difficulty: '简单',
    category: 'ACM 笔试防爆零',
    url: 'https://ac.nowcoder.com/acm/contest/5657',
    platform: '牛客网',
    tracks: ['huawei-acm', 'android-mobile', 'java-backend'],
    whyAsk: '华为、小米、美团、拼多多、银行软开笔试全是 ACM 模式，考前花 30 分钟练熟 stdin/stdout 读写直接避开 0 分惨案',
    keyPattern: 'Python 用 sys.stdin.read()；Java 用 BufferedReader；C++ 关闭同步流',
  },
  {
    id: 'nc-hj1',
    code: '华为 HJ 题库',
    title: '牛客 · 华为机试官方真题库（字符串 / 模拟 / 滑窗）',
    difficulty: '中等',
    category: '华为 / 荣耀机试',
    url: 'https://www.nowcoder.com/exam/oj/ta?tpId=37',
    platform: '牛客网',
    tracks: ['huawei-acm'],
    whyAsk: '华为与荣耀机试 100+100+200 分题型高度集中在此，优先刷中等难度的字符串解析、进制转换与 BFS/滑窗题',
    keyPattern: '先稳拿前两道 100 分模拟题，第 3 题靠 BFS/贪心/DP 拿高分',
  },
  {
    id: 'lc-23',
    code: 'LC 23',
    title: '合并 K 个升序链表',
    difficulty: '困难',
    category: '堆 / 分治',
    url: 'https://leetcode.cn/problems/merge-k-sorted-lists/',
    platform: '力扣中国',
    tracks: ['big_tech', 'java-backend'],
    whyAsk: '字节/阿里/拼多多高频，考分治合并或最小堆 PriorityQueue 掌控力',
    keyPattern: '小顶堆维护 k 个链表头 O(N log k) 或两两归并分治',
  },
  {
    id: 'lc-199',
    code: 'LC 199',
    title: '二叉树的右视图',
    difficulty: '中等',
    category: '二叉树 BFS',
    url: 'https://leetcode.cn/problems/binary-tree-right-side-view/',
    platform: '力扣中国',
    tracks: ['big_tech', 'android-mobile', 'frontend'],
    whyAsk: '字节/快手/小米极高频层序遍历变体，10 分钟内必须写完',
    keyPattern: '层序遍历记录每层最后一个元素，或根-右-左 DFS',
  },
];

export function buildDynamicAlgoChecklist(
  companyProfile: ResolvedCompanyProfile | null,
  track: RoleTrackProfile | null
): {
  headline: string;
  subtitle: string;
  problems: CuratedAlgoProblem[];
} {
  const trackId = track?.id || 'starter';
  const isBigTech =
    companyProfile?.tier === 'big_tech' ||
    companyProfile?.tier === 'global_tech' ||
    companyProfile?.tier === 'ai_unicorn';
  const isAcmHeavy =
    companyProfile?.codingFormat === 'acm' ||
    companyProfile?.id === 'huawei' ||
    companyProfile?.id === 'honor';
  const isSmallOrUnset = !companyProfile || !companyProfile.isKnownCompany;

  const scored = CURATED_ALGO_PROBLEMS.map((p) => {
    let score = 0;
    if (p.tracks.includes(trackId)) score += 35;
    if (isBigTech && p.tracks.includes('big_tech')) score += 30;
    if (isAcmHeavy && p.tracks.includes('huawei-acm')) score += 85;
    if (isSmallOrUnset && p.tracks.includes('starter')) score += 30;
    if (p.tracks.includes('all')) score += 15;
    // 中小厂/小白不过度塞困难题
    if (isSmallOrUnset && p.difficulty === '困难') score -= 40;
    if (trackId === 'android-mobile' && p.tracks.includes('android-mobile')) score += 25;
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const count = isBigTech ? 20 : isSmallOrUnset ? 14 : 18;
  const chosen = scored.slice(0, count).map((s) => s.p);

  if (!companyProfile) {
    return {
      headline: '通用高性价比保底刷题清单（14 题起步）',
      subtitle: '不用盲目刷 500 题！先把这 14 道最常考的原题在力扣中国跑通并打勾；设定上方「目标公司」后会自动按该司难度重排。',
      problems: chosen,
    };
  }

  return {
    headline: `为「${companyProfile.canonicalName} · ${track?.label || '研发岗'}」精选的 ${chosen.length} 道必刷原题`,
    subtitle: isAcmHeavy
      ? `${companyProfile.canonicalName}笔试偏向 ACM 模式，清单已置顶牛客输入输出专项与高频真题，点击题目直达力扣/牛客原站提交，刷完回来打勾记 1 句思路即可！`
      : isBigTech
      ? `${companyProfile.canonicalName}属于${companyProfile.tierLabel}，清单按真实手撕频次精选核心中高频题（含常考 Hard），建议限时 20 分钟在力扣原站一次写通。`
      : `针对${companyProfile.canonicalName}（${companyProfile.tierLabel}）精选性价比最高的 ${chosen.length} 道高频基础与工程题，省去冷门偏题的时间浪费。`,
    problems: chosen,
  };
}
