import type { AutofillProfile } from './schema';

/**
 * 极简零依赖标准 ZIP（Stored / STORE 模式）打包器，在浏览器端直接生成
 * 开源、透明、永久免费无限次的 Manifest V3 Chrome / Edge 通用网申自动填表插件包！
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function createSimpleZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name + data)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    result.set(part, pos);
    pos += part.length;
  }
  return result;
}

const CORE_FILL_SCRIPT = `
function offerpilotRunAutofill(profile) {
  if (!profile || !profile.basic) return { filled: 0, matchedFields: [] };
  const b = profile.basic || {};
  const p = profile.preferences || {};
  const e = profile.education || {};
  const firstProj = (profile.projects && profile.projects[0]) || {};
  const firstIntern = (profile.internships && profile.internships[0]) || {};

  const rules = [
    { re: /(姓名|真实姓名|full.?name|your.?name)/i, val: b.name, label: '姓名' },
    { re: /(手机|电话|mobile|phone|tel)/i, val: b.phone, label: '手机号' },
    { re: /(邮箱|邮件|email|e-mail)/i, val: b.email, label: '邮箱' },
    { re: /(微信|wechat)/i, val: b.wechat, label: '微信' },
    { re: /(现居|居住地|所在城市|current.?city)/i, val: b.currentCity, label: '现居城市' },
    { re: /(籍贯|户籍|生源地)/i, val: b.hometown, label: '籍贯' },
    { re: /(政治面貌)/i, val: b.politicalStatus, label: '政治面貌' },
    { re: /(证件号|身份证)/i, val: b.idNumber, label: '证件号' },
    { re: /(github|代码仓库|gitee)/i, val: b.github, label: 'GitHub' },
    { re: /(个人网站|作品集|博客|homepage|portfolio|website)/i, val: b.website, label: '个人网站' },
    { re: /(紧急联系人)/i, val: b.emergencyContact, label: '紧急联系人' },
    { re: /(内推码|推荐码|referral)/i, val: p.referralCode, label: '内推码' },
    { re: /(期望城市|意向城市|工作地点|工作城市)/i, val: p.expectedCities, label: '期望城市' },
    { re: /(期望职位|意向岗位|求职意向)/i, val: p.targetRole, label: '期望岗位' },
    { re: /(期望薪资|薪资要求)/i, val: p.expectedSalary, label: '期望薪资' },
    { re: /(到岗时间|入职时间)/i, val: p.availableDate, label: '到岗时间' },
    { re: /(实习时长|实习周期)/i, val: p.internshipDuration, label: '实习时长' },
    { re: /(学校|毕业院校|就读院校|university|school)/i, val: e.school, label: '学校' },
    { re: /(学院|院系|faculty)/i, val: e.college, label: '学院' },
    { re: /(专业|major)/i, val: e.major, label: '专业' },
    { re: /(成绩|gpa|绩点|排名)/i, val: e.gpaOrRank, label: '成绩/GPA' },
    { re: /(英语|四六级|外语|语言)/i, val: e.englishLevel, label: '英语水平' },
    { re: /(项目名称|project.?name)/i, val: firstProj.name, label: '项目名称' },
    { re: /(项目链接|project.?url)/i, val: firstProj.link, label: '项目链接' },
    { re: /(项目描述|项目职责|项目经历|project.?desc)/i, val: firstProj.highlights, label: '项目经历' },
    { re: /(实习公司|公司名称|工作单位)/i, val: firstIntern.company, label: '实习公司' },
    { re: /(实习描述|工作描述|工作职责)/i, val: firstIntern.summary, label: '实习经历' },
    { re: /(技能|专业技能|技术栈|skill)/i, val: profile.skillsSummary, label: '专业技能' },
    { re: /(自我介绍|自我评价|个人优势|个人简介|summary|about)/i, val: profile.selfIntro, label: '自我介绍' }
  ];

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function getFieldContext(el) {
    const parts = [
      el.getAttribute('placeholder') || '',
      el.getAttribute('aria-label') || '',
      el.getAttribute('name') || '',
      el.id || ''
    ];
    if (el.id) {
      const lbl = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (lbl) parts.push(lbl.textContent || '');
    }
    let parent = el.parentElement;
    for (let i = 0; i < 4 && parent; i++) {
      const lbl = parent.querySelector('label, .form-label, .atsx-form-item-label, .ant-form-item-label, [class*="label"]');
      if (lbl && lbl.textContent) {
        parts.push(lbl.textContent.slice(0, 60));
        break;
      }
      parent = parent.parentElement;
    }
    return parts.join(' ').replace(/\\s+/g, ' ');
  }

  const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), textarea'));
  let filled = 0;
  const matchedFields = [];

  for (const el of inputs) {
    if (el.disabled || el.readOnly) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if ((el.value || '').trim().length > 0) continue;

    const ctx = getFieldContext(el);
    if (!ctx.trim()) continue;

    for (const rule of rules) {
      if (rule.val && rule.re.test(ctx)) {
        setNativeValue(el, rule.val);
        filled++;
        matchedFields.push(rule.label);
        break;
      }
    }
  }
  return { filled, matchedFields };
}
`;

/**
 * 打包生成可直接加载到 Chrome / Edge（开发者模式）的免费无限次网申自动填表插件 ZIP
 */
export function buildAutofillExtensionZip(profile: AutofillProfile): Uint8Array {
  const manifest = JSON.stringify(
    {
      manifest_version: 3,
      name: 'OfferPilot 网申极速自动填表助手（免费无限次）',
      version: '1.0.0',
      description:
        '完全免费、不限次数、数据 100% 留本地：一键将 OfferPilot 校招/实习网申档案自动填入飞书招聘、Moka、北森、腾讯、美团等网申表单。',
      permissions: ['activeTab', 'scripting', 'storage'],
      action: {
        default_title: 'OfferPilot 一键网申填表',
        default_popup: 'popup.html',
      },
    },
    null,
    2
  );

  const defaultProfileJson = JSON.stringify(profile, null, 2);

  const popupHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>OfferPilot 网申填表助手</title>
  <style>
    body { width: 350px; margin: 0; padding: 14px; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; background: #F7F6F1; color: #14261E; }
    h1 { font-size: 15px; margin: 0 0 4px; color: #0F3D2E; }
    p { font-size: 12px; color: #5A6B62; margin: 0 0 10px; line-height: 1.5; }
    button { width: 100%; border: none; border-radius: 10px; padding: 10px 12px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .primary { background: #0F3D2E; color: #E8F7B4; margin-bottom: 8px; }
    .primary:hover { background: #164A39; }
    .secondary { background: #fff; color: #0F3D2E; border: 1px solid #CBE0D5; margin-top: 6px; }
    textarea { width: 100%; box-sizing: border-box; height: 110px; border-radius: 8px; border: 1px solid #D9D6CA; padding: 8px; font-size: 11px; font-family: monospace; background: #fff; color: #14261E; }
    .status { margin-top: 8px; padding: 8px 10px; border-radius: 8px; font-size: 12px; background: #EBF4F0; color: #0F3D2E; display: none; }
  </style>
</head>
<body>
  <h1>OfferPilot 免费网申自动填表</h1>
  <p>当前内置档案已打包进来。打开任意大厂网申页（飞书/Moka/北森/腾讯/美团等）点下方按钮即可无限次自动填表，数据 100% 留本地。</p>
  <button id="fillBtn" class="primary">⚡ 一键填充当前网申表单</button>
  <div id="status" class="status"></div>
  <details style="margin-top:10px;">
    <summary style="font-size:12px;font-weight:700;cursor:pointer;color:#3D5248;">更新 / 粘贴新版 OfferPilot 档案 JSON</summary>
    <textarea id="jsonBox" style="margin-top:6px;"></textarea>
    <button id="saveBtn" class="secondary">保存档案到插件本地</button>
  </details>
  <script src="default-profile.js"></script>
  <script src="popup.js"></script>
</body>
</html>`;

  const defaultProfileJs = `window.OFFERPILOT_DEFAULT_PROFILE = ${defaultProfileJson};`;

  const popupJs = `${CORE_FILL_SCRIPT}

const statusEl = document.getElementById('status');
const jsonBox = document.getElementById('jsonBox');

function showStatus(msg) {
  statusEl.style.display = 'block';
  statusEl.textContent = msg;
}

async function getSavedProfile() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['offerpilotProfile'], (res) => {
      resolve(res.offerpilotProfile || window.OFFERPILOT_DEFAULT_PROFILE);
    });
  });
}

(async () => {
  const current = await getSavedProfile();
  jsonBox.value = JSON.stringify(current, null, 2);
})();

document.getElementById('saveBtn').addEventListener('click', () => {
  try {
    const parsed = JSON.parse(jsonBox.value);
    chrome.storage.local.set({ offerpilotProfile: parsed }, () => {
      showStatus('✓ 已保存最新网申档案到本机插件！');
    });
  } catch {
    showStatus('× JSON 格式有误，请从 OfferPilot 复制完整档案 JSON。');
  }
});

document.getElementById('fillBtn').addEventListener('click', async () => {
  const profile = await getSavedProfile();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    showStatus('× 未检测到当前网页标签');
    return;
  }
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: offerpilotRunAutofill,
      args: [profile],
    });
    const out = results && results[0] && results[0].result;
    if (out && out.filled > 0) {
      showStatus('✓ 成功自动填充 ' + out.filled + ' 个字段：' + out.matchedFields.slice(0, 8).join('、'));
    } else {
      showStatus('未检测到空白可填输入框（可能已有内容或需先展开表单区块）。');
    }
  } catch (e) {
    showStatus('无法在当前页面注入脚本（请在真实招聘网站网申表单页点击）。');
  }
});
`;

  const readmeTxt = `OfferPilot 免费无限次网申自动填表插件（Chrome / Edge 通用）
================================================================
1. 解压本压缩包到任意文件夹（例如桌面 offerpilot-autofill 文件夹）；
2. 打开 Edge (edge://extensions) 或 Chrome (chrome://extensions)；
3. 打开右上角「开发人员模式 / 开发者模式」开关；
4. 点击「加载解压缩的扩展 / 加载已解压的扩展程序」，选中刚才解压的文件夹；
5. 以后打开任意校招/实习网申页面（字节/小米/蔚来/小鹏/Moka/北森/腾讯/美团等），点击浏览器右上角插件图标 → 点「一键填充当前网申表单」即可！

隐私承诺：
- 插件代码完全开源透明，仅包含本文件夹内 5 个纯文本文件；
- 你的简历与个人信息 100% 保存在本机浏览器，绝不联网上传任何第三方服务器；
- 永久免费，零次数上限（可在插件弹窗内随时粘贴替换你在 OfferPilot 里更新的档案 JSON）。
`;

  return createSimpleZip([
    { name: 'offerpilot-autofill/manifest.json', content: manifest },
    { name: 'offerpilot-autofill/popup.html', content: popupHtml },
    { name: 'offerpilot-autofill/default-profile.js', content: defaultProfileJs },
    { name: 'offerpilot-autofill/popup.js', content: popupJs },
    { name: 'offerpilot-autofill/README.txt', content: readmeTxt },
  ]);
}

/**
 * 免安装方案：生成可保存为浏览器书签的 JavaScript Bookmarklet
 */
export function buildAutofillBookmarklet(profile: AutofillProfile): string {
  const compactProfile = JSON.stringify(profile);
  const code = `(()=>{${CORE_FILL_SCRIPT}const r=offerpilotRunAutofill(${compactProfile});alert(r.filled>0?'OfferPilot 已自动填充 '+r.filled+' 个字段：'+r.matchedFields.join('、'):'当前页面未检测到空白可填输入框');})();`;
  return `javascript:${encodeURIComponent(code)}`;
}
