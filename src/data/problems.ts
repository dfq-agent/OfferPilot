export interface TestCaseSpec {
  id: string;
  label: string;
  args: unknown[];
  expected: unknown;
  hidden?: boolean;
  /** 可选自定义表达式测试（用于闭包、防抖、深拷贝、Promise 并发等高阶题） */
  customExpression?: string;
}

export interface CodingProblemSeed {
  slug: string;
  title: string;
  category: 'algorithm' | 'frontend' | 'async';
  difficulty: 'easy' | 'medium' | 'hard';
  description: string;
  functionName: string;
  starterCode: string;
  referenceSolution: string;
  publicTests: TestCaseSpec[];
  hiddenTests: TestCaseSpec[];
  hints: string[];
  expectedComplexity: string;
  tags: string[];
}

/**
 * 15 道 2026-2027 沪杭深春招前端 / 全栈 / AI 应用开发最高频手撕题库
 * 全部支持浏览器 Web Worker 安全沙箱确定性执行与隐藏用例判题
 */
export const CODING_PROBLEMS: CodingProblemSeed[] = [
  {
    slug: 'two-sum',
    title: '两数之和（Two Sum）',
    category: 'algorithm',
    difficulty: 'easy',
    description:
      '给定整数数组 `nums` 和目标值 `target`，请找出数组中和为目标值的两个整数的下标，返回 `[i, j]`（顺序不限，保证唯一解）。请尽量用 O(n) 哈希表解法，避免 O(n²) 暴力嵌套。',
    functionName: 'twoSum',
    starterCode: `function twoSum(nums, target) {\n  // 请在此处编写你的代码\n  \n}`,
    referenceSolution: `function twoSum(nums, target) {\n  const map = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (map.has(need)) return [map.get(need), i];\n    map.set(nums[i], i);\n  }\n  return [];\n}`,
    publicTests: [
      { id: 'p1', label: '基础正数数组', args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { id: 'p2', label: '非首元素匹配', args: [[3, 2, 4], 6], expected: [1, 2] },
    ],
    hiddenTests: [
      { id: 'h1', label: '相同数值元素', args: [[3, 3], 6], expected: [0, 1], hidden: true },
      { id: 'h2', label: '包含负数与零', args: [[-3, 4, 3, 90], 0], expected: [0, 2], hidden: true },
      { id: 'h3', label: '大数组末尾命中', args: [[1, 5, 8, 12, 19, 25, 31, 40], 71], expected: [6, 7], hidden: true },
    ],
    hints: ['用 Map 记录“数值 -> 下标”', '遍历当前元素 x 时检查 Map 里是否存在 target - x'],
    expectedComplexity: '时间 O(n)，空间 O(n)',
    tags: ['哈希表', '数组', '高频'],
  },
  {
    slug: 'valid-parentheses',
    title: '有效的括号（Valid Parentheses）',
    category: 'algorithm',
    difficulty: 'easy',
    description:
      '给定只包含 `(` `)` `{` `}` `[` `]` 的字符串 `s`，判断括号是否正确闭合。空字符串返回 `true`。',
    functionName: 'isValid',
    starterCode: `function isValid(s) {\n  // 使用栈结构判断括号是否合法闭合\n  \n}`,
    referenceSolution: `function isValid(s) {\n  const pairs = { ')': '(', ']': '[', '}': '{' };\n  const stack = [];\n  for (const ch of s) {\n    if (ch in pairs) {\n      if (stack.pop() !== pairs[ch]) return false;\n    } else {\n      stack.push(ch);\n    }\n  }\n  return stack.length === 0;\n}`,
    publicTests: [
      { id: 'p1', label: '简单成对括号', args: ['()[]{}'], expected: true },
      { id: 'p2', label: '交错不匹配', args: ['(]'], expected: false },
    ],
    hiddenTests: [
      { id: 'h1', label: '多层嵌套', args: ['({[]})'], expected: true, hidden: true },
      { id: 'h2', label: '空字符串边界', args: [''], expected: true, hidden: true },
      { id: 'h3', label: '只有左括号未闭合', args: ['((('], expected: false, hidden: true },
      { id: 'h4', label: '多余右括号', args: ['()]{}'], expected: false, hidden: true },
    ],
    hints: ['遇到左括号入栈，遇到右括号弹出栈顶比对', '遍历结束后必须检查栈是否为空'],
    expectedComplexity: '时间 O(n)，空间 O(n)',
    tags: ['栈', '字符串'],
  },
  {
    slug: 'merge-sorted-arrays',
    title: '合并两个有序数组',
    category: 'algorithm',
    difficulty: 'easy',
    description:
      '给定两个升序排列的整数数组 `a` 和 `b`，返回一个新的升序合并数组。请用双指针在 O(m + n) 时间内完成，不要直接调用 `.sort()`。',
    functionName: 'mergeSorted',
    starterCode: `function mergeSorted(a, b) {\n  // 双指针合并两个升序数组\n  \n}`,
    referenceSolution: `function mergeSorted(a, b) {\n  const res = [];\n  let i = 0, j = 0;\n  while (i < a.length && j < b.length) {\n    if (a[i] <= b[j]) res.push(a[i++]);\n    else res.push(b[j++]);\n  }\n  while (i < a.length) res.push(a[i++]);\n  while (j < b.length) res.push(b[j++]);\n  return res;\n}`,
    publicTests: [
      { id: 'p1', label: '常规合并', args: [[1, 3, 5], [2, 4, 6]], expected: [1, 2, 3, 4, 5, 6] },
      { id: 'p2', label: '包含重复元素', args: [[1, 2, 2], [2, 3]], expected: [1, 2, 2, 2, 3] },
    ],
    hiddenTests: [
      { id: 'h1', label: '其中一个为空数组', args: [[], [1, 2, 3]], expected: [1, 2, 3], hidden: true },
      { id: 'h2', label: '全为负数', args: [[-5, -2], [-6, -1, 0]], expected: [-6, -5, -2, -1, 0], hidden: true },
      { id: 'h3', label: '两个空数组', args: [[], []], expected: [], hidden: true },
    ],
    hints: ['维护两个指针 i 和 j 分别指向 a、b 开头', '循环结束后把剩余尾巴全部追加进去'],
    expectedComplexity: '时间 O(m + n)，空间 O(m + n)',
    tags: ['双指针', '数组'],
  },
  {
    slug: 'max-subarray',
    title: '最大子数组和（Kadane 算法）',
    category: 'algorithm',
    difficulty: 'medium',
    description:
      '给定整数数组 `nums`（至少包含一个元素），找出一个具有最大和的连续子数组（子数组最少包含一个元素），返回其最大和。',
    functionName: 'maxSubArray',
    starterCode: `function maxSubArray(nums) {\n  // 动态规划 / Kadane 一次遍历\n  \n}`,
    referenceSolution: `function maxSubArray(nums) {\n  let cur = nums[0], best = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    cur = Math.max(nums[i], cur + nums[i]);\n    best = Math.max(best, cur);\n  }\n  return best;\n}`,
    publicTests: [
      { id: 'p1', label: '混合正负数', args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], expected: 6 },
      { id: 'p2', label: '单元素数组', args: [[5]], expected: 5 },
    ],
    hiddenTests: [
      { id: 'h1', label: '全为负数（极易出错边界）', args: [[-3, -2, -5, -1]], expected: -1, hidden: true },
      { id: 'h2', label: '全为正数', args: [[1, 2, 3, 4]], expected: 10, hidden: true },
      { id: 'h3', label: '含零波动', args: [[-1, 0, -2]], expected: 0, hidden: true },
    ],
    hints: ['初始值不能设为 0，必须设为 nums[0]，否则全负数数组会答错！'],
    expectedComplexity: '时间 O(n)，空间 O(1)',
    tags: ['动态规划', '贪心'],
  },
  {
    slug: 'longest-unique-substring',
    title: '无重复字符的最长子串',
    category: 'algorithm',
    difficulty: 'medium',
    description:
      '给定一个字符串 `s`，请你找出其中不含有重复字符的最长子串的长度。请使用滑动窗口实现 O(n) 解法。',
    functionName: 'lengthOfLongestSubstring',
    starterCode: `function lengthOfLongestSubstring(s) {\n  // 滑动窗口 + 哈希记录最后出现位置\n  \n}`,
    referenceSolution: `function lengthOfLongestSubstring(s) {\n  const lastSeen = new Map();\n  let left = 0, best = 0;\n  for (let right = 0; right < s.length; right++) {\n    const ch = s[right];\n    if (lastSeen.has(ch) && lastSeen.get(ch) >= left) {\n      left = lastSeen.get(ch) + 1;\n    }\n    lastSeen.set(ch, right);\n    best = Math.max(best, right - left + 1);\n  }\n  return best;\n}`,
    publicTests: [
      { id: 'p1', label: '常规重复', args: ['abcabcbb'], expected: 3 },
      { id: 'p2', label: '全部相同', args: ['bbbbb'], expected: 1 },
    ],
    hiddenTests: [
      { id: 'h1', label: '空字符串', args: [''], expected: 0, hidden: true },
      { id: 'h2', label: '中间回退陷阱 abba', args: ['abba'], expected: 2, hidden: true },
      { id: 'h3', label: '中文与符号混合', args: ['pwwkew'], expected: 3, hidden: true },
    ],
    hints: ['左指针 left 只能向右移动，注意处理 abba 时不要把 left 往回拉'],
    expectedComplexity: '时间 O(n)，空间 O(min(n, 字符集))',
    tags: ['滑动窗口', '字符串', '高频'],
  },
  {
    slug: 'flat-to-tree',
    title: '扁平数组转树形结构（前端超高频）',
    category: 'frontend',
    difficulty: 'medium',
    description:
      '给定扁平节点数组 `items`，每项包含 `{ id, parentId, name }`（根节点 `parentId` 为 `null`）。请将其组装为树形数组，每个节点包含 `children: []` 属性，要求 O(n) 复杂度且不修改原对象。',
    functionName: 'arrayToTree',
    starterCode: `function arrayToTree(items) {\n  // 使用 Map 在 O(n) 内建立父子映射关系\n  \n}`,
    referenceSolution: `function arrayToTree(items) {\n  const map = new Map();\n  const roots = [];\n  for (const item of items) {\n    map.set(item.id, { ...item, children: [] });\n  }\n  for (const item of items) {\n    const node = map.get(item.id);\n    if (item.parentId === null || !map.has(item.parentId)) {\n      roots.push(node);\n    } else {\n      map.get(item.parentId).children.push(node);\n    }\n  }\n  return roots;\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '两层部门树',
        args: [[
          { id: 1, parentId: null, name: '总公司' },
          { id: 2, parentId: 1, name: '研发部' },
        ]],
        expected: [{ id: 1, parentId: null, name: '总公司', children: [{ id: 2, parentId: 1, name: '研发部', children: [] }] }],
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '子节点排在父节点之前的乱序数据',
        args: [[
          { id: 3, parentId: 2, name: '前端组' },
          { id: 2, parentId: 1, name: '研发部' },
          { id: 1, parentId: null, name: '总公司' },
        ]],
        expected: [{
          id: 1, parentId: null, name: '总公司',
          children: [{
            id: 2, parentId: 1, name: '研发部',
            children: [{ id: 3, parentId: 2, name: '前端组', children: [] }],
          }],
        }],
        hidden: true,
      },
      { id: 'h2', label: '空数组边界', args: [[]], expected: [], hidden: true },
      {
        id: 'h3',
        label: '多个根节点',
        args: [[
          { id: 1, parentId: null, name: 'A' },
          { id: 2, parentId: null, name: 'B' },
        ]],
        expected: [
          { id: 1, parentId: null, name: 'A', children: [] },
          { id: 2, parentId: null, name: 'B', children: [] },
        ],
        hidden: true,
      },
    ],
    hints: ['先一遍循环把所有节点克隆并存入 Map，再第二遍挂接 children，就能天然兼容乱序输入'],
    expectedComplexity: '时间 O(n)，空间 O(n)',
    tags: ['树结构', '前端实战', '高频'],
  },
  {
    slug: 'deep-clone',
    title: '手写深拷贝（含循环引用处理）',
    category: 'frontend',
    difficulty: 'medium',
    description:
      '实现 `deepClone(obj)` 深拷贝任意 JS 基础值、普通对象和数组，并正确处理**循环引用**（防止栈溢出）。',
    functionName: 'deepClone',
    starterCode: `function deepClone(value, seen = new WeakMap()) {\n  // 处理基础类型、数组、对象以及循环引用\n  \n}`,
    referenceSolution: `function deepClone(value, seen = new WeakMap()) {\n  if (value === null || typeof value !== 'object') return value;\n  if (seen.has(value)) return seen.get(value);\n  const copy = Array.isArray(value) ? [] : {};\n  seen.set(value, copy);\n  for (const key of Object.keys(value)) {\n    copy[key] = deepClone(value[key], seen);\n  }\n  return copy;\n}`,
    publicTests: [
      { id: 'p1', label: '嵌套对象与数组', args: [{ a: 1, b: [2, { c: 3 }] }], expected: { a: 1, b: [2, { c: 3 }] } },
      { id: 'p2', label: 'null 与原始值', args: [null], expected: null },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '引用独立性验证（修改拷贝不影响原对象）',
        args: [],
        expected: true,
        hidden: true,
        customExpression: `(() => { const orig = { a: { x: 1 }, arr: [1, 2] }; const c = deepClone(orig); c.a.x = 99; c.arr.push(3); return orig.a.x === 1 && orig.arr.length === 2; })()`,
      },
      {
        id: 'h2',
        label: '循环引用不爆栈',
        args: [],
        expected: true,
        hidden: true,
        customExpression: `(() => { const a = { name: 'node' }; a.self = a; const c = deepClone(a); return c !== a && c.self === c && c.name === 'node'; })()`,
      },
    ],
    hints: ['typeof null === "object"，必须先判 value === null', '用 WeakMap 记录已拷贝过的对象打破循环引用'],
    expectedComplexity: '时间 O(N)，空间 O(N)',
    tags: ['JS基础', 'WeakMap', '前端高频'],
  },
  {
    slug: 'debounce',
    title: '手写防抖函数（Debounce）',
    category: 'frontend',
    difficulty: 'easy',
    description:
      '实现 `debounce(fn, delay)`：返回一个包装函数，在最后一次触发后等待 `delay` 毫秒才执行 `fn`，期间重复触发会重置计时器，并正确透传参数。',
    functionName: 'debounce',
    starterCode: `function debounce(fn, delay) {\n  // 使用闭包保存 timer，重复调用时 clearTimeout\n  \n}`,
    referenceSolution: `function debounce(fn, delay) {\n  let timer = null;\n  return function (...args) {\n    if (timer) clearTimeout(timer);\n    timer = setTimeout(() => {\n      fn.apply(this, args);\n    }, delay);\n  };\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '连续快速调用只执行最后一次',
        args: [],
        expected: ['c'],
        customExpression: `(async () => { const calls = []; const d = debounce((v) => calls.push(v), 40); d('a'); d('b'); d('c'); await new Promise(r => setTimeout(r, 90)); return calls; })()`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '间隔超过 delay 触发两次',
        args: [],
        expected: [1, 2],
        hidden: true,
        customExpression: `(async () => { const calls = []; const d = debounce((v) => calls.push(v), 30); d(1); await new Promise(r => setTimeout(r, 60)); d(2); await new Promise(r => setTimeout(r, 60)); return calls; })()`,
      },
      {
        id: 'h2',
        label: '透传多个参数',
        args: [],
        expected: 15,
        hidden: true,
        customExpression: `(async () => { let sum = 0; const d = debounce((a, b, c) => { sum = a + b + c; }, 20); d(4, 5, 6); await new Promise(r => setTimeout(r, 60)); return sum; })()`,
      },
    ],
    hints: ['闭包里用 let timer = null', '每次触发先 clearTimeout(timer) 再重新 setTimeout'],
    expectedComplexity: '时间 O(1)，空间 O(1)',
    tags: ['闭包', '前端必考', '性能优化'],
  },
  {
    slug: 'lru-cache',
    title: '实现 LRU 缓存（最近最少使用）',
    category: 'algorithm',
    difficulty: 'hard',
    description:
      '编写工厂函数 `createLRU(capacity)`，返回包含 `get(key)` 和 `put(key, value)` 方法的对象。未命中返回 `-1`；超过容量时淘汰最久未使用的键，要求 `get` 和 `put` 均为 O(1)。',
    functionName: 'createLRU',
    starterCode: `function createLRU(capacity) {\n  // 巧用 JS Map 保持插入顺序的特性实现 O(1) LRU\n  \n}`,
    referenceSolution: `function createLRU(capacity) {\n  const cache = new Map();\n  return {\n    get(key) {\n      if (!cache.has(key)) return -1;\n      const val = cache.get(key);\n      cache.delete(key);\n      cache.set(key, val);\n      return val;\n    },\n    put(key, value) {\n      if (cache.has(key)) cache.delete(key);\n      cache.set(key, value);\n      if (cache.size > capacity) {\n        const oldestKey = cache.keys().next().value;\n        cache.delete(oldestKey);\n      }\n    }\n  };\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '基础淘汰与访问刷新',
        args: [],
        expected: [1, -1, -1, 3, 4],
        customExpression: `(() => { const lru = createLRU(2); lru.put(1,1); lru.put(2,2); const r1 = lru.get(1); lru.put(3,3); const r2 = lru.get(2); lru.put(4,4); return [r1, r2, lru.get(1), lru.get(3), lru.get(4)]; })()`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '重复 put 同一个 key 更新值并刷新顺序',
        args: [],
        expected: [10, 20, -1],
        hidden: true,
        customExpression: `(() => { const lru = createLRU(2); lru.put('a', 1); lru.put('b', 2); lru.put('a', 10); lru.put('c', 20); return [lru.get('a'), lru.get('c'), lru.get('b')]; })()`,
      },
      {
        id: 'h2',
        label: '容量为 1 的边界',
        args: [],
        expected: [-1, 9],
        hidden: true,
        customExpression: `(() => { const lru = createLRU(1); lru.put(1, 5); lru.put(2, 9); return [lru.get(1), lru.get(2)]; })()`,
      },
    ],
    hints: ['JS 的 Map 按插入顺序迭代，delete 后再 set 即移动到队尾', '队头键可通过 cache.keys().next().value 拿到'],
    expectedComplexity: 'get / put 均为 O(1)',
    tags: ['缓存', 'Map', '大厂高频'],
  },
  {
    slug: 'promise-all',
    title: '手写 Promise.all',
    category: 'async',
    difficulty: 'medium',
    description:
      '实现 `myPromiseAll(promises)`：接收一个可迭代的 Promise/值数组，全部成功时按**输入顺序**返回结果数组；任意一个失败时立刻 reject；空数组立刻 resolve `[]`。',
    functionName: 'myPromiseAll',
    starterCode: `function myPromiseAll(items) {\n  // 注意：结果顺序必须与输入顺序一致，且要处理空数组\n  \n}`,
    referenceSolution: `function myPromiseAll(items) {\n  return new Promise((resolve, reject) => {\n    const list = Array.from(items);\n    if (list.length === 0) return resolve([]);\n    const results = new Array(list.length);\n    let done = 0;\n    list.forEach((p, idx) => {\n      Promise.resolve(p).then((val) => {\n        results[idx] = val;\n        done++;\n        if (done === list.length) resolve(results);\n      }, reject);\n    });\n  });\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '快慢不一仍保持输入顺序',
        args: [],
        expected: ['slow', 'fast', 'plain'],
        customExpression: `(async () => myPromiseAll([new Promise(r => setTimeout(() => r('slow'), 40)), new Promise(r => setTimeout(() => r('fast'), 10)), 'plain']))()`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '空数组边界',
        args: [],
        expected: [],
        hidden: true,
        customExpression: `(async () => myPromiseAll([]))()`,
      },
      {
        id: 'h2',
        label: '任意一个失败立刻 reject',
        args: [],
        expected: 'boom',
        hidden: true,
        customExpression: `(async () => { try { await myPromiseAll([Promise.resolve(1), Promise.reject('boom')]); return 'should-fail'; } catch (e) { return e; } })()`,
      },
    ],
    hints: ['用 results[idx] = val 按下标写入，不要用 push', '用 Promise.resolve(p) 兼容非 Promise 普通值'],
    expectedComplexity: '时间 O(n)，空间 O(n)',
    tags: ['Promise', '异步编程', '高频'],
  },
  {
    slug: 'concurrency-pool',
    title: '手写异步并发请求控制器（Pool）',
    category: 'async',
    difficulty: 'hard',
    description:
      '实现 `runWithLimit(tasks, limit)`：`tasks` 是返回 Promise 的无参函数数组，同一时刻最多并行执行 `limit` 个任务，全部完成后按输入顺序返回结果数组。',
    functionName: 'runWithLimit',
    starterCode: `async function runWithLimit(tasks, limit) {\n  // 维护固定数量的 worker 协程从共享游标取任务\n  \n}`,
    referenceSolution: `async function runWithLimit(tasks, limit) {\n  const results = new Array(tasks.length);\n  let nextIndex = 0;\n  async function worker() {\n    while (nextIndex < tasks.length) {\n      const cur = nextIndex++;\n      results[cur] = await tasks[cur]();\n    }\n  }\n  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());\n  await Promise.all(workers);\n  return results;\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '限制最大并发为 2 且顺序正确',
        args: [],
        expected: { maxActive: 2, out: [1, 2, 3, 4] },
        customExpression: `(async () => { let active = 0, maxActive = 0; const mk = (v, ms) => () => new Promise(r => { active++; maxActive = Math.max(maxActive, active); setTimeout(() => { active--; r(v); }, ms); }); const out = await runWithLimit([mk(1, 30), mk(2, 20), mk(3, 15), mk(4, 10)], 2); return { maxActive, out }; })()`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '空任务数组',
        args: [],
        expected: [],
        hidden: true,
        customExpression: `(async () => runWithLimit([], 3))()`,
      },
      {
        id: 'h2',
        label: 'limit 大于任务总数',
        args: [],
        expected: [10, 20],
        hidden: true,
        customExpression: `(async () => runWithLimit([() => Promise.resolve(10), () => Promise.resolve(20)], 5))()`,
      },
    ],
    hints: ['启动 Math.min(limit, tasks.length) 个并发 worker，每个 worker 循环取 nextIndex++'],
    expectedComplexity: '时间 O(n)，最大并发受控为 limit',
    tags: ['并发控制', '异步', 'AI工程高频'],
  },
  {
    slug: 'flatten-array',
    title: '数组扁平化（支持指定深度 depth）',
    category: 'frontend',
    difficulty: 'easy',
    description:
      '实现 `flatten(arr, depth = 1)`，将嵌套数组按指定层级 `depth` 拍平（`depth = Infinity` 时完全拍平），不得直接调用 `Array.prototype.flat`。',
    functionName: 'flatten',
    starterCode: `function flatten(arr, depth = 1) {\n  // 递归拍平嵌套数组\n  \n}`,
    referenceSolution: `function flatten(arr, depth = 1) {\n  if (depth <= 0) return arr.slice();\n  const res = [];\n  for (const item of arr) {\n    if (Array.isArray(item)) {\n      res.push(...flatten(item, depth - 1));\n    } else {\n      res.push(item);\n    }\n  }\n  return res;\n}`,
    publicTests: [
      { id: 'p1', label: '默认拍平 1 层', args: [[1, [2, [3, 4]]], 1], expected: [1, 2, [3, 4]] },
      { id: 'p2', label: '拍平 2 层', args: [[1, [2, [3, 4]]], 2], expected: [1, 2, 3, 4] },
    ],
    hiddenTests: [
      { id: 'h1', label: 'depth 为 0 不展开', args: [[1, [2]], 0], expected: [1, [2]], hidden: true },
      { id: 'h2', label: '完全拍平（depth = 99）', args: [[[[1]], [2, [3, [4]]]], 99], expected: [1, 2, 3, 4], hidden: true },
    ],
    hints: ['判断 Array.isArray(item) 且 depth > 0 时递归展开'],
    expectedComplexity: '时间 O(N)，空间 O(N)',
    tags: ['数组', '递归'],
  },
  {
    slug: 'group-by',
    title: '实现对象数组分组函数（groupBy）',
    category: 'frontend',
    difficulty: 'easy',
    description:
      '实现 `groupBy(list, keyFn)`：按 `keyFn(item)` 返回的字符串键把数组元素分组为普通对象 `{ [key]: item[] }`。',
    functionName: 'groupBy',
    starterCode: `function groupBy(list, keyFn) {\n  // 返回按 keyFn 分组后的对象\n  \n}`,
    referenceSolution: `function groupBy(list, keyFn) {\n  const result = {};\n  for (const item of list) {\n    const k = String(keyFn(item));\n    if (!result[k]) result[k] = [];\n    result[k].push(item);\n  }\n  return result;\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '按难度分组',
        args: [],
        expected: { easy: [{ id: 1, d: 'easy' }], hard: [{ id: 2, d: 'hard' }] },
        customExpression: `groupBy([{ id: 1, d: 'easy' }, { id: 2, d: 'hard' }], (x) => x.d)`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '空数组返回空对象',
        args: [],
        expected: {},
        hidden: true,
        customExpression: `groupBy([], (x) => x.id)`,
      },
      {
        id: 'h2',
        label: '按奇偶分组数字',
        args: [],
        expected: { odd: [1, 3, 5], even: [2, 4] },
        hidden: true,
        customExpression: `groupBy([1, 2, 3, 4, 5], (n) => n % 2 === 0 ? 'even' : 'odd')`,
      },
    ],
    hints: ['遍历数组，如果 result[k] 不存在先初始化为 [] 再 push'],
    expectedComplexity: '时间 O(n)，空间 O(n)',
    tags: ['数据处理', '高阶函数'],
  },
  {
    slug: 'binary-search',
    title: '标准二分查找（Binary Search）',
    category: 'algorithm',
    difficulty: 'easy',
    description:
      '给定升序不重复整数数组 `nums` 和目标值 `target`，若存在返回其下标，否则返回 `-1`。要求 O(log n) 时间复杂度。',
    functionName: 'binarySearch',
    starterCode: `function binarySearch(nums, target) {\n  // 左闭右闭区间二分查找\n  \n}`,
    referenceSolution: `function binarySearch(nums, target) {\n  let left = 0, right = nums.length - 1;\n  while (left <= right) {\n    const mid = left + ((right - left) >> 1);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) left = mid + 1;\n    else right = mid - 1;\n  }\n  return -1;\n}`,
    publicTests: [
      { id: 'p1', label: '命中中间元素', args: [[-1, 0, 3, 5, 9, 12], 9], expected: 4 },
      { id: 'p2', label: '目标不存在', args: [[-1, 0, 3, 5, 9, 12], 2], expected: -1 },
    ],
    hiddenTests: [
      { id: 'h1', label: '单元素命中', args: [[5], 5], expected: 0, hidden: true },
      { id: 'h2', label: '空数组边界', args: [[], 1], expected: -1, hidden: true },
      { id: 'h3', label: '命中首尾边界', args: [[1, 3, 5, 7], 1], expected: 0, hidden: true },
    ],
    hints: ['注意 while (left <= right) 而不是 <，避免漏掉单元素'],
    expectedComplexity: '时间 O(log n)，空间 O(1)',
    tags: ['二分查找', '算法基础'],
  },
  {
    slug: 'retry-async',
    title: '实现带退避重试的异步调用（AI 接口高频）',
    category: 'async',
    difficulty: 'medium',
    description:
      '实现 `withRetry(fn, maxRetries)`：执行异步函数 `fn()`，若抛错则自动重试最多 `maxRetries` 次；若全部失败则抛出最后一次错误。这是调用大模型 API 的核心容错写法。',
    functionName: 'withRetry',
    starterCode: `async function withRetry(fn, maxRetries = 2) {\n  // 失败自动重试，直到成功或耗尽次数\n  \n}`,
    referenceSolution: `async function withRetry(fn, maxRetries = 2) {\n  let lastErr;\n  for (let attempt = 0; attempt <= maxRetries; attempt++) {\n    try {\n      return await fn();\n    } catch (err) {\n      lastErr = err;\n    }\n  }\n  throw lastErr;\n}`,
    publicTests: [
      {
        id: 'p1',
        label: '前两次失败、第三次成功',
        args: [],
        expected: 'ok-on-3',
        customExpression: `(async () => { let n = 0; return withRetry(async () => { n++; if (n < 3) throw new Error('temp'); return 'ok-on-' + n; }, 2); })()`,
      },
    ],
    hiddenTests: [
      {
        id: 'h1',
        label: '重试耗尽后正确抛出错误',
        args: [],
        expected: 'fatal-err',
        hidden: true,
        customExpression: `(async () => { try { await withRetry(async () => { throw new Error('fatal-err'); }, 1); return 'no-err'; } catch (e) { return e.message; } })()`,
      },
      {
        id: 'h2',
        label: '首次即成功不额外重试',
        args: [],
        expected: { val: 'ok', count: 1 },
        hidden: true,
        customExpression: `(async () => { let count = 0; const val = await withRetry(async () => { count++; return 'ok'; }, 3); return { val, count }; })()`,
      },
    ],
    hints: ['总共最多尝试 maxRetries + 1 次（首次 + maxRetries 次重试）'],
    expectedComplexity: '时间 O(maxRetries)，空间 O(1)',
    tags: ['容错重试', 'AI工程', 'async/await'],
  },
];
