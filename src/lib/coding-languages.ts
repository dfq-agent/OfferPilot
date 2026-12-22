export type CodingLanguage = 'javascript' | 'python' | 'java' | 'cpp' | 'go';
export type CodingMode = 'core' | 'acm';

export interface CodingLanguageOption {
  id: CodingLanguage;
  label: string;
  shortLabel: string;
  monacoLanguage: string;
  supportsSandbox: boolean;
  runtimeLabel: string;
}

export const CODING_LANGUAGE_OPTIONS: CodingLanguageOption[] = [
  {
    id: 'javascript',
    label: 'JavaScript（浏览器真跑）',
    shortLabel: 'JavaScript',
    monacoLanguage: 'javascript',
    supportsSandbox: true,
    runtimeLabel: '浏览器 Web Worker（2s 超时保护）',
  },
  {
    id: 'python',
    label: 'Python（浏览器 WASM 真跑）',
    shortLabel: 'Python',
    monacoLanguage: 'python',
    supportsSandbox: true,
    runtimeLabel: '浏览器 Pyodide WASM 真实 Python 3 解释器',
  },
  {
    id: 'java',
    label: 'Java（ACM / 面试官评审）',
    shortLabel: 'Java',
    monacoLanguage: 'java',
    supportsSandbox: false,
    runtimeLabel: '标准模板 / 外置编译或面试官逐行评审',
  },
  {
    id: 'cpp',
    label: 'C++（ACM / 面试官评审）',
    shortLabel: 'C++',
    monacoLanguage: 'cpp',
    supportsSandbox: false,
    runtimeLabel: '标准模板 / 外置编译或面试官逐行评审',
  },
  {
    id: 'go',
    label: 'Go（ACM / 面试官评审）',
    shortLabel: 'Go',
    monacoLanguage: 'go',
    supportsSandbox: false,
    runtimeLabel: '标准模板 / 外置编译或面试官逐行评审',
  },
];

export function inferDefaultCodingLanguage(targetRole?: string): CodingLanguage {
  const role = targetRole || '';
  if (/(Java|Android|Spring|Kotlin)/i.test(role)) return 'java';
  if (/(C\+\+|嵌入式|Linux|底层|基础架构|系统开发)/i.test(role)) return 'cpp';
  if (/(Golang|Go\s*语言|Go\s*后端)/i.test(role)) return 'go';
  if (/(Python|算法|数据|测试开发|SDET|AI|Agent)/i.test(role) && !/(前端|React|Next\.js|Vue)/i.test(role)) {
    return 'python';
  }
  return 'javascript';
}

export function toSnakeCase(name: string): string {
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

  if (language === 'python') {
    if (problem.slug === 'lru-cache') {
      return `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache:
            return -1
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.cap:
            self.cache.popitem(last=False)
`;
    }
    return `# 题目：${problem.title}
# 支持浏览器内 Python 3 (Pyodide WASM) 直接真跑全部公开+隐藏测试！
def ${pyName}(*args):
    # 请按题意解包参数并返回结果（例如：nums, target = args）
    pass
`;
  }

  if (language === 'java') {
    if (problem.slug === 'lru-cache') {
      return `import java.util.*;

class LRUCache {
    public LRUCache(int capacity) {
        // 初始化容量与双向链表 + HashMap
    }

    public int get(int key) {
        return -1;
    }

    public void put(int key, int value) {
        // 插入或更新并维护淘汰顺序
    }
}
`;
    }
    return `import java.util.*;

class Solution {
    // 题目：${problem.title}
    public Object ${problem.functionName}(/* 按题意补全参数类型 */) {
        // 请在此处编写你的 Java 核心实现，写完后可提交给面试官逐行评审
        return null;
    }
}
`;
  }

  if (language === 'cpp') {
    if (problem.slug === 'lru-cache') {
      return `#include <unordered_map>
#include <list>
using namespace std;

class LRUCache {
public:
    LRUCache(int capacity) {
        // 初始化容量与 list + unordered_map
    }
    int get(int key) {
        return -1;
    }
    void put(int key, int value) {
        
    }
};
`;
    }
    return `#include <vector>
#include <string>
#include <unordered_map>
using namespace std;

// 题目：${problem.title}
class Solution {
public:
    // 请按题意补全参数与返回类型
    void ${problem.functionName}() {
        
    }
};
`;
  }

  // go
  if (problem.slug === 'lru-cache') {
    return `package main

type LRUCache struct {
\t// 定义容量、哈希表与双向链表
}

func Constructor(capacity int) LRUCache {
\treturn LRUCache{}
}

func (c *LRUCache) Get(key int) int {
\treturn -1
}

func (c *LRUCache) Put(key int, value int) {
\t
}
`;
  }
  return `package main

// 题目：${problem.title}
func ${problem.functionName}() {
\t
}
`;
}

/**
 * 国内牛客网 / 赛码网笔试必备：ACM 标准输入输出 (stdin/stdout) 起步模板
 */
export function buildAcmStarterCode(language: CodingLanguage, problemTitle: string): string {
  if (language === 'python') {
    return `# 牛客/赛码 ACM 模式练习 · ${problemTitle}
# 说明：从 sys.stdin 读取标准输入，使用 print 输出结果（浏览器内 100% 真跑！）
import sys

def solve():
    lines = [line.strip() for line in sys.stdin.read().splitlines() if line.strip()]
    if not lines:
        return
    # 示例：读取第一行整数数组和第二行目标值
    nums = list(map(int, lines[0].split()))
    target = int(lines[1]) if len(lines) > 1 else 0
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            print(seen[target - x], i)
            return
        seen[x] = i
    print(-1)

if __name__ == "__main__":
    solve()
`;
  }

  if (language === 'javascript') {
    return `// 牛客/赛码 ACM 模式练习 · ${problemTitle}
// 说明：系统已自动注入字符串变量 STDIN（标准输入全文），请用 console.log 输出结果
const lines = STDIN.trim().split(/\\r?\\n/).filter(Boolean);
if (lines.length >= 2) {
  const nums = lines[0].trim().split(/\\s+/).map(Number);
  const target = Number(lines[1].trim());
  const map = new Map();
  let ans = '-1';
  for (let i = 0; i < nums.length; i++) {
    if (map.has(target - nums[i])) {
      ans = \`\${map.get(target - nums[i])} \${i}\`;
      break;
    }
    map.set(nums[i], i);
  }
  console.log(ans);
}
`;
  }

  if (language === 'java') {
    return `// 牛客/赛码 ACM 模式标准模板（BufferedReader 读写比 Scanner 快 5 倍）
import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        String line1 = br.readLine();
        String line2 = br.readLine();
        if (line1 == null || line2 == null) return;

        String[] parts = line1.trim().split("\\\\s+");
        int target = Integer.parseInt(line2.trim());
        Map<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < parts.length; i++) {
            int x = Integer.parseInt(parts[i]);
            if (map.containsKey(target - x)) {
                System.out.println(map.get(target - x) + " " + i);
                return;
            }
            map.put(x, i);
        }
        System.out.println(-1);
    }
}
`;
  }

  if (language === 'cpp') {
    return `// 牛客/赛码 ACM 模式标准模板（关闭同步流加速 cin/cout）
#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    string line1;
    if (!getline(cin, line1)) return 0;
    stringstream ss(line1);
    vector<int> nums;
    int x;
    while (ss >> x) nums.push_back(x);

    int target = 0;
    cin >> target;

    unordered_map<int, int> mp;
    for (int i = 0; i < (int)nums.size(); i++) {
        if (mp.count(target - nums[i])) {
            cout << mp[target - nums[i]] << " " << i << "\\n";
            return 0;
        }
        mp[nums[i]] = i;
    }
    cout << -1 << "\\n";
    return 0;
}
`;
  }

  return `// 牛客/赛码 Go ACM 模式标准模板
package main

import (
\t"bufio"
\t"fmt"
\t"os"
\t"strconv"
\t"strings"
)

func main() {
\tscanner := bufio.NewScanner(os.Stdin)
\tif !scanner.Scan() {
\t\treturn
\t}
\tparts := strings.Fields(scanner.Text())
\tnums := make([]int, len(parts))
\tfor i, p := range parts {
\t\tnums[i], _ = strconv.Atoi(p)
\t}
\ttarget := 0
\tif scanner.Scan() {
\t\ttarget, _ = strconv.Atoi(strings.TrimSpace(scanner.Text()))
\t}
\tm := map[int]int{}
\tfor i, v := range nums {
\t\tif j, ok := m[target-v]; ok {
\t\t\tfmt.Printf("%d %d\\n", j, i)
\t\t\treturn
\t\t}
\t\tm[v] = i
\t}
\tfmt.Println(-1)
}
`;
}

export function buildSampleAcmStdin(problem: {
  publicTests?: Array<{ args?: unknown[]; customExpression?: string }>;
}): string {
  const first = problem.publicTests?.find((t) => !t.customExpression && Array.isArray(t.args));
  if (first && Array.isArray(first.args) && first.args.length > 0) {
    return first.args
      .map((arg) => (Array.isArray(arg) ? arg.join(' ') : String(arg)))
      .join('\n');
  }
  return '2 7 11 15\n9';
}
