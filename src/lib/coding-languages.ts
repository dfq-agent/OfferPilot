export type CodingLanguage = 'javascript' | 'java' | 'python' | 'cpp' | 'go';

export interface CodingLanguageOption {
  id: CodingLanguage;
  label: string;
  shortLabel: string;
  monacoLanguage: string;
  supportsSandbox: boolean;
}

export const CODING_LANGUAGE_OPTIONS: CodingLanguageOption[] = [
  {
    id: 'javascript',
    label: 'JavaScript（沙箱真跑）',
    shortLabel: 'JavaScript',
    monacoLanguage: 'javascript',
    supportsSandbox: true,
  },
  {
    id: 'java',
    label: 'Java（面试官评审）',
    shortLabel: 'Java',
    monacoLanguage: 'java',
    supportsSandbox: false,
  },
  {
    id: 'python',
    label: 'Python（面试官评审）',
    shortLabel: 'Python',
    monacoLanguage: 'python',
    supportsSandbox: false,
  },
  {
    id: 'cpp',
    label: 'C++（面试官评审）',
    shortLabel: 'C++',
    monacoLanguage: 'cpp',
    supportsSandbox: false,
  },
  {
    id: 'go',
    label: 'Go（面试官评审）',
    shortLabel: 'Go',
    monacoLanguage: 'go',
    supportsSandbox: false,
  },
];

export function inferDefaultCodingLanguage(targetRole?: string): CodingLanguage {
  const role = targetRole || '';
  if (/(Java|Android|Spring|Kotlin)/i.test(role)) return 'java';
  if (/(C\+\+|嵌入式|Linux|底层|基础架构|系统开发)/i.test(role)) return 'cpp';
  if (/(Golang|Go\s*语言|Go\s*后端)/i.test(role)) return 'go';
  if (/(Python|算法|数据|测试开发|SDET)/i.test(role) && !/(前端|React|Next\.js|Vue)/i.test(role)) {
    return 'python';
  }
  return 'javascript';
}

function toSnakeCase(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

export function buildStarterCodeForLanguage(
  problem: { slug: string; title: string; functionName: string; starterCode: string },
  language: CodingLanguage
): string {
  if (language === 'javascript') {
    return problem.starterCode;
  }

  const pyName = toSnakeCase(problem.functionName);

  if (language === 'java') {
    if (problem.slug === 'lru-cache') {
      return `import java.util.*;\n\nclass LRUCache {\n    public LRUCache(int capacity) {\n        // 初始化容量与双向链表 + HashMap\n    }\n\n    public int get(int key) {\n        return -1;\n    }\n\n    public void put(int key, int value) {\n        // 插入或更新并维护淘汰顺序\n    }\n}\n`;
    }
    return `import java.util.*;\n\nclass Solution {\n    // 题目：${problem.title}\n    public Object ${problem.functionName}(/* 按题意补全参数类型 */) {\n        // 请在此处编写你的 Java 核心实现，写完后点击「提交给面试官评审」\n        return null;\n    }\n}\n`;
  }

  if (language === 'python') {
    if (problem.slug === 'lru-cache') {
      return `from collections import OrderedDict\n\nclass LRUCache:\n    def __init__(self, capacity: int):\n        # 初始化容量与缓存结构\n        pass\n\n    def get(self, key: int) -> int:\n        return -1\n\n    def put(self, key: int, value: int) -> None:\n        pass\n`;
    }
    return `# 题目：${problem.title}\ndef ${pyName}(*args):\n    # 请在此处编写你的 Python 核心实现，写完后点击「提交给面试官评审」\n    pass\n`;
  }

  if (language === 'cpp') {
    if (problem.slug === 'lru-cache') {
      return `#include <unordered_map>\n#include <list>\nusing namespace std;\n\nclass LRUCache {\npublic:\n    LRUCache(int capacity) {\n        // 初始化容量与 list + unordered_map\n    }\n    int get(int key) {\n        return -1;\n    }\n    void put(int key, int value) {\n        \n    }\n};\n`;
    }
    return `#include <vector>\n#include <string>\n#include <unordered_map>\nusing namespace std;\n\n// 题目：${problem.title}\nclass Solution {\npublic:\n    // 请按题意补全参数与返回类型，写完后点击「提交给面试官评审」\n    void ${problem.functionName}() {\n        \n    }\n};\n`;
  }

  // go
  if (problem.slug === 'lru-cache') {
    return `package main\n\ntype LRUCache struct {\n\t// 定义容量、哈希表与双向链表\n}\n\nfunc Constructor(capacity int) LRUCache {\n\treturn LRUCache{}\n}\n\nfunc (c *LRUCache) Get(key int) int {\n\treturn -1\n}\n\nfunc (c *LRUCache) Put(key int, value int) {\n\t\n}\n`;
  }
  return `package main\n\n// 题目：${problem.title}\n// 请按题意补全参数与返回类型，写完后点击「提交给面试官评审」\nfunc ${problem.functionName}() {\n\t\n}\n`;
}
