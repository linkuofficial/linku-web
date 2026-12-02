#!/usr/bin/env node
/**
 * check.mjs — linku.tech 靜態站機械化檢查（零依賴，Node 20+，僅用 node: 內建模組）
 *
 * 用法：node scripts/check.mjs   （任何工作目錄皆可，路徑以本檔位置推導）
 * 任一 FAIL → exit code 1（供 CI 擋下，錯誤不再靜默上線）。
 *
 * 檢查項目：
 *  1. 頁面掃描：對 repo 內所有 index.html —
 *     - <html lang> 與檔案位置一致（zh/** → zh-Hant、ja/** → ja、其餘 → en）
 *     - self-canonical：<link rel="canonical"> 與檔案位置推導的 URL 一致
 *     - hreflang 組完整：恰為 en / zh-Hant / ja / x-default 四項、無重複
 *     - 三語互指一致：hreflang 指到的每一頁都實際存在，且對方頁面的
 *       hreflang 四項與本頁完全相同（互指成環）；本頁自身語言的 hreflang
 *       必須等於自身 canonical
 *  2. sitemap.xml 與實際頁面雙向一致（沒漏頁、也沒多出不存在的頁）
 *  3. Google Fonts &text= 子集檢查（本站最容易踩的坑）：
 *     - 依 <html lang> 決定字族：zh-Hant → Noto+Sans+TC、ja → Noto+Sans+JP
 *     - 從 assets/styles.css 解析 html[lang="zh-Hant"] / html[lang="ja"] 區塊中
 *       font-family 使用 var(--cjk-display|--cjk-body) 的選擇器，支援兩種形態：
 *         html[lang=..] .class        （例：.hero-title）
 *         html[lang=..] .class tag    （例：.about-facts dd、.nav-links a）
 *       出現其他形態的選擇器時直接 FAIL（要求擴充本腳本，不靜默略過，避免漏檢）
 *     - 從 HTML 抽出這些元素的可見文字（略過 <script>/<style> 內容與註解，
 *       HTML 實體如 &copy;、&#8594; 先解碼），其中每個 CJK 字元都必須
 *       包含在該頁 &text= 參數內；缺字即 FAIL 並列出缺哪些字、在哪個選擇器
 *  4. 資源預算與引用完整性（2026-07-08 rendering-upgrade P0 新增）：
 *     - assets/*.js / *.css 的 Brotli 壓縮位元組數不得超過預算表（貼近實際傳輸成本）；
 *       預算表中標記 optional 的檔案「不存在」不算 FAIL（尚未實作的階段），
 *       但只要存在就必須守預算
 *     - 頁面上引用的本地 /assets/ 資源（script src、link href）必須實際存在
 *  5. 外部 origin 白名單（2026-07-08 rendering-upgrade P0 新增）：
 *     - 所有頁面的 <script src> / <link href> 外部 origin 僅允許
 *       fonts.googleapis.com、fonts.gstatic.com；其他一律 FAIL（守住零依賴）
 *  6. 漸進增強與語義：每頁恰有一個 main、skip link、不跳級的標題；
 *     reveal 與自訂游標只在 JS／游標確實啟動後才隱藏原生內容／游標；
 *     逐字切開的 hero 標題必須帶與可見文字一致的 aria-label（2026-11-13）；
 *     裝飾性跑馬燈必須 aria-hidden 且逐字等於該頁頁尾句（不得成為新文案）
 *  7. 對外可信度與 Organization JSON-LD 的跨語一致性
 *  8. Metadata／互動安全／i18n 細節與明示語言 URL 回歸
 *  9. Vercel 安全標頭與嚴格 CSP 相容性
 * 10. Render runtime 治理與動畫控制語意（2026-11-13 改版：首頁＝翻轉鏡片牆；
 *     reduced-motion 只給定格、不起迴圈；場景零網路／字型相依；不攔截原生捲動）
 * 11. 跨頁 View Transition 的 parser gate（vt-gate.js 緊接 styles.css、同步載入）
 * 12. 404.html（2026-11-16）：noindex、不宣告 canonical／hreflang、不進 sitemap、
 *     lang 標記的中日文段落 CJK 子集完整；§4–6、§9、§11 也涵蓋這一頁
 *     （§1–3 只掃 index.html）
 * 13. 部署範圍（2026-11-16）：repo 的每個檔案（git 追蹤中＋未追蹤但未被
 *     .gitignore 忽略）都要歸類為「公開」「平台設定」或「被 .vercelignore
 *     排除」——規則檔與工具檔不會默默上線，頁面與資源也不會被誤排除
 *     （需要 git；.vercelignore 只接受「名稱」「名稱/」兩種寫法）
 * 14. 繁中只用台灣用語（2026-12-02）：用 Neblux／Fasti 共用的字表（原樣複製在
 *     scripts/zh-tw-terms.json）掃 zh/ 三頁與 404 繁中段落；本機讀得到
 *     Neblux 那份時比對兩份內容相同
 *  （§7 另含三站實體契約：Organization @id、logo、sameAs，2026-12-02）
 *
 * 檢查範圍與已知限制（改動站台結構前先讀）：
 *  - 「CJK 字元」定義：漢字（U+4E00–9FFF、擴展A U+3400–4DBF、相容區 U+F900–FAFF）、
 *    平假名/片假名（U+3040–30FF、U+31F0–31FF）、CJK 標點（U+3000–303F，含 。、「」）、
 *    全形符號（U+FF00–FFEF，含 ，？：（）；）。em dash（——，U+2014）、中點（·，
 *    U+00B7）、×（U+00D7）、箭頭（→ ↗）等「非 CJK 區段」的字元不納入檢查——
 *    它們 fallback 的視覺差異小，納入會產生噪音。
 *  - HTML 解析為簡化實作（堆疊式標籤解析），不處理 CSS 造成的不可見
 *    （display:none 等）；本站目前無此情形。過度收集只會讓檢查偏嚴，不會漏檢。
 *  - 站台網域寫死為 https://linku.tech（canonical 推導用）。
 *  - CSS 選擇器解析僅支援上列兩種形態；若未來加入更複雜選擇器
 *    （偽類、多層 combinator 等），本腳本會 FAIL 提示擴充，而非靜默跳過。
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://linku.tech';
const HREFLANG_KEYS = ['en', 'zh-Hant', 'ja', 'x-default'];
// 三站實體契約（linku-company-facts.md「Structured data contract」）
const ORG_ID = 'https://linku.tech/#org';
const ORG_LOGO = 'https://linku.tech/assets/icon-512.png';
const ORG_PROJECTS = ['https://neblux.linku.tech/', 'https://fasti.linku.tech/'];

let passCount = 0;
let failCount = 0;
function pass(msg) { passCount++; console.log('[PASS] ' + msg); }
function fail(msg) { failCount++; console.log('[FAIL] ' + msg); }

// ---------- 通用工具 ----------

function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
}

function relOf(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  copy: '©', times: '×', middot: '·', hellip: '…',
  mdash: '—', ndash: '–', rarr: '→',
};

function decodeEntities(s) {
  return s.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (all, body) => {
    if (body[0] === '#') {
      const code = (body[1] === 'x' || body[1] === 'X')
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? all;
  });
}

function isCJK(ch) {
  const c = ch.codePointAt(0);
  return (c >= 0x3000 && c <= 0x303F)   // CJK 標點（。、「」等）
      || (c >= 0x3040 && c <= 0x30FF)   // 平假名・片假名
      || (c >= 0x31F0 && c <= 0x31FF)   // 片假名語音擴展
      || (c >= 0x3400 && c <= 0x4DBF)   // 漢字擴展 A
      || (c >= 0x4E00 && c <= 0x9FFF)   // 漢字
      || (c >= 0xF900 && c <= 0xFAFF)   // 相容漢字
      || (c >= 0xFF00 && c <= 0xFFEF);  // 全形符號・半形片假名
}

// ---------- 頁面探索 ----------

function findIndexHtml(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      findIndexHtml(path.join(dir, e.name), acc);
    } else if (e.name === 'index.html') {
      acc.push(path.join(dir, e.name));
    }
  }
  return acc;
}

function urlOf(file) {
  const relDir = path.relative(ROOT, path.dirname(file)).split(path.sep).join('/');
  return relDir === '' ? SITE + '/' : SITE + '/' + relDir + '/';
}

function expectedLangOf(file) {
  const rel = relOf(file);
  if (rel === 'zh/index.html' || rel.startsWith('zh/')) return 'zh-Hant';
  if (rel === 'ja/index.html' || rel.startsWith('ja/')) return 'ja';
  return 'en';
}

// ---------- HTML 屬性 / <link> 解析（head 中繼資料用） ----------

function attrsOfTag(tagStr) {
  const attrs = {};
  const inner = tagStr.replace(/^<[a-zA-Z][a-zA-Z0-9-]*/, '').replace(/\/?\s*>$/, '');
  const re = /([a-zA-Z][a-zA-Z0-9:_-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (const m of inner.matchAll(re)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

// Inline scripts are forbidden by the deployed CSP unless they are inert
// structured data. Whitelist only JSON-LD: `type="module"`, classic JavaScript
// MIME types, import maps, empty/unknown types, and future executable types must
// all fail closed instead of being skipped merely because `type` is present.
function inlineNonJsonScripts(html) {
  const scripts = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = attrsOfTag('<script' + match[1] + '>');
    if (attrs.src) continue;
    const type = String(attrs.type || '').trim().toLowerCase().split(';', 1)[0].trim();
    if (type === 'application/ld+json') continue;
    scripts.push({ type: type || '(classic)', code: match[2] });
  }
  return scripts;
}

function parseHead(html) {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrsOfTag(m[0]));
  const langMatch = html.match(/<html\b[^>]*\blang\s*=\s*"([^"]*)"/i);
  const lang = langMatch ? langMatch[1] : null;
  let canonical = null;
  const alternates = new Map();
  const duplicateKeys = [];
  for (const a of links) {
    const rel = (a.rel || '').toLowerCase();
    if (rel === 'canonical') canonical = decodeEntities(a.href || '');
    if (rel === 'alternate' && a.hreflang) {
      const key = a.hreflang;
      const href = decodeEntities(a.href || '');
      if (alternates.has(key)) duplicateKeys.push(key);
      alternates.set(key, href);
    }
  }
  return { lang, canonical, alternates, duplicateKeys, links };
}

// ---------- HTML 樹解析（可見文字抽取用） ----------

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function parseHTMLTree(html) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  while (i < html.length) {
    if (html[i] === '<') {
      if (html.startsWith('<!--', i)) {
        const end = html.indexOf('-->', i + 4);
        i = end === -1 ? html.length : end + 3;
      } else if (html.startsWith('<!', i)) {
        const end = html.indexOf('>', i);
        i = end === -1 ? html.length : end + 1;
      } else if (html.startsWith('</', i)) {
        const end = html.indexOf('>', i);
        const name = html.slice(i + 2, end === -1 ? html.length : end).trim().toLowerCase();
        for (let s = stack.length - 1; s >= 1; s--) {
          if (stack[s].tag === name) { stack.length = s; break; }
        }
        i = end === -1 ? html.length : end + 1;
      } else {
        const end = html.indexOf('>', i);
        if (end === -1) break;
        const raw = html.slice(i + 1, end);
        const selfClose = /\/\s*$/.test(raw);
        const inner = selfClose ? raw.replace(/\/\s*$/, '') : raw;
        const nameMatch = inner.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
        if (!nameMatch) { i = end + 1; continue; }
        const tag = nameMatch[1].toLowerCase();
        const node = { tag, attrs: attrsOfTag('<' + inner + '>'), children: [] };
        top().children.push(node);
        i = end + 1;
        if (tag === 'script' || tag === 'style') {
          // raw-text 元素：內容不是可見文字，直接跳到結尾標籤
          const rest = html.slice(i);
          const m = rest.match(new RegExp('</' + tag + '\\s*>', 'i'));
          i = m ? i + m.index + m[0].length : html.length;
        } else if (!selfClose && !VOID_ELEMENTS.has(tag)) {
          stack.push(node);
        }
      }
    } else {
      const next = html.indexOf('<', i);
      const text = html.slice(i, next === -1 ? html.length : next);
      if (text.trim()) top().children.push({ text });
      i = next === -1 ? html.length : next;
    }
  }
  return root;
}

function walk(node, cb) {
  cb(node);
  if (node.children) for (const c of node.children) walk(c, cb);
}

function hasClass(node, cls) {
  return node.attrs && typeof node.attrs.class === 'string'
    && node.attrs.class.split(/\s+/).includes(cls);
}

function textOf(node) {
  const parts = [];
  walk(node, (n) => { if (n.text !== undefined) parts.push(n.text); });
  return decodeEntities(parts.join(''));
}

// ---------- CSS 解析：找出使用 CJK 字型的選擇器 ----------

function extractCssRules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let i = 0;
  let buf = '';
  while (i < css.length) {
    const ch = css[i];
    if (ch === '{') {
      const selector = buf.trim();
      buf = '';
      let depth = 1;
      let j = i + 1;
      const start = j;
      while (j < css.length && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      const body = css.slice(start, j - 1);
      if (selector.startsWith('@')) {
        if (/^@(media|supports)\b/.test(selector)) rules.push(...extractCssRules(body));
        // @keyframes 等其他 at-rule 與字型檢查無關，略過
      } else {
        rules.push({ selector, body });
      }
      i = j;
    } else if (ch === '}') {
      buf = '';
      i++;
    } else {
      buf += ch;
      i++;
    }
  }
  return rules;
}

/**
 * 回傳 { targets: [{cls, tag|null, desc}], errors: [string] }
 * targets = 在指定 lang 下 font-family 使用 var(--cjk-*) 的元素選擇器
 */
function cjkTargetsForLang(cssRules, lang) {
  const fontRuleRe = /font-family\s*:[^;]*var\(--cjk-(?:display|body)\)/;
  const targets = new Map();
  const errors = [];
  const prefixRe = new RegExp('^html\\[lang="' + lang + '"\\]\\s+(.+)$');
  for (const rule of cssRules) {
    if (!fontRuleRe.test(rule.body)) continue;
    for (const part of rule.selector.split(',').map((s) => s.trim())) {
      const m = part.match(prefixRe);
      if (!m) continue; // 其他語言或無關選擇器
      const rest = m[1].trim();
      let t = rest.match(/^\.([A-Za-z0-9_-]+)$/);
      if (t) {
        targets.set('.' + t[1], { cls: t[1], tag: null, desc: '.' + t[1] });
        continue;
      }
      t = rest.match(/^\.([A-Za-z0-9_-]+)\s+([a-zA-Z][a-zA-Z0-9-]*)$/);
      if (t) {
        targets.set('.' + t[1] + ' ' + t[2], { cls: t[1], tag: t[2].toLowerCase(), desc: '.' + t[1] + ' ' + t[2] });
        continue;
      }
      errors.push('styles.css 選擇器「' + part + '」形態不受支援，無法可靠判定檢查範圍；請擴充 scripts/check.mjs 的選擇器解析（不可靜默略過）');
    }
  }
  return { targets: [...targets.values()], errors };
}

function matchElements(tree, target) {
  const matched = [];
  walk(tree, (n) => {
    if (!hasClass(n, target.cls)) return;
    if (!target.tag) {
      matched.push(n);
    } else {
      walk(n, (d) => {
        if (d !== n && d.tag === target.tag) matched.push(d);
      });
    }
  });
  return matched;
}

// ---------- &text= 抽取 ----------

function fontSubsetOf(headLinks, familyToken) {
  for (const a of headLinks) {
    const href = decodeEntities(a.href || '');
    if (!href.includes('fonts.googleapis.com')) continue;
    if (!href.includes('family=' + familyToken)) continue;
    const m = href.match(/[?&]text=([^&]*)/);
    if (!m) return { linkFound: true, text: null };
    let val = m[1];
    try { val = decodeURIComponent(val); } catch { /* 保留原字串 */ }
    return { linkFound: true, text: val };
  }
  return { linkFound: false, text: null };
}

// =============================================================
// 主流程
// =============================================================

const pageFiles = findIndexHtml(ROOT).sort();
if (pageFiles.length === 0) {
  fail('repo 內找不到任何 index.html（掃描根目錄：' + ROOT + '）');
}

// 先全部解析（互指一致性需要跨頁比對）
const pages = pageFiles.map((file) => {
  const html = readText(file);
  const head = parseHead(html);
  return {
    file,
    rel: relOf(file),
    url: urlOf(file),
    expectedLang: expectedLangOf(file),
    html,
    ...head,
  };
});
const pageByUrl = new Map(pages.map((p) => [p.url, p]));

// 404.html：Vercel 對任何不存在的路徑回這一頁（三語並列、不收錄）。它不是
// index.html，不走 §1–3 的 canonical／hreflang／sitemap；本地資源、外部 origin、
// 語義、CSP 與 View Transition gate 則和九頁同一套標準（§4–6、§9、§11），
// noindex 與 CJK 子集在 §12。
const notFoundFile = path.join(ROOT, '404.html');
const notFound = fs.existsSync(notFoundFile)
  ? (() => { const html = readText(notFoundFile); return { file: notFoundFile, rel: '404.html', html, ...parseHead(html) }; })()
  : null;
const servedPages = notFound ? pages.concat(notFound) : pages;

// ---------- 1. 頁面掃描：lang / canonical / hreflang ----------
console.log('=== 1. 頁面掃描：lang / canonical / hreflang ===');

for (const p of pages) {
  const errs = [];

  if (!p.lang) {
    errs.push('<html> 缺少 lang 屬性');
  } else if (p.lang !== p.expectedLang) {
    errs.push('<html lang="' + p.lang + '"> 與檔案位置不符（預期 ' + p.expectedLang + '）');
  }

  if (!p.canonical) {
    errs.push('缺少 <link rel="canonical">');
  } else if (p.canonical !== p.url) {
    errs.push('canonical 不是 self-canonical：頁面寫 ' + p.canonical + '，檔案位置推導為 ' + p.url);
  }

  const keys = [...p.alternates.keys()];
  const missingKeys = HREFLANG_KEYS.filter((k) => !keys.includes(k));
  const extraKeys = keys.filter((k) => !HREFLANG_KEYS.includes(k));
  if (missingKeys.length) errs.push('hreflang 缺少：' + missingKeys.join('、'));
  if (extraKeys.length) errs.push('hreflang 多出未知項：' + extraKeys.join('、'));
  if (p.duplicateKeys.length) errs.push('hreflang 重複宣告：' + p.duplicateKeys.join('、'));

  // 自身語言的 hreflang 必須等於自身 canonical（即自身 URL）
  if (p.lang && HREFLANG_KEYS.includes(p.lang) && p.alternates.has(p.lang)) {
    if (p.alternates.get(p.lang) !== p.url) {
      errs.push('hreflang ' + p.lang + '（自身語言）指向 ' + p.alternates.get(p.lang) + '，應為 ' + p.url);
    }
  }

  // 互指一致：每個 hreflang 目標頁要存在，且四項 hreflang 與本頁完全相同
  for (const [key, href] of p.alternates) {
    if (!HREFLANG_KEYS.includes(key)) continue;
    const target = pageByUrl.get(href);
    if (!target) {
      errs.push('hreflang ' + key + ' 指向不存在的頁面：' + href);
      continue;
    }
    if (key !== 'x-default' && target !== p) {
      for (const k of HREFLANG_KEYS) {
        const mine = p.alternates.get(k);
        const theirs = target.alternates.get(k);
        if (mine !== undefined && theirs !== undefined && mine !== theirs) {
          errs.push('與 ' + target.rel + ' 互指不一致：hreflang ' + k + ' 本頁=' + mine + '、對方=' + theirs);
        }
      }
    }
  }

  if (errs.length === 0) {
    pass(p.rel + ' — lang=' + p.lang + '、self-canonical、hreflang 四項完整且互指一致');
  } else {
    for (const e of errs) fail(p.rel + ' — ' + e);
  }
}

// ---------- 2. sitemap.xml 雙向一致 ----------
console.log('');
console.log('=== 2. sitemap.xml 與實際頁面雙向一致 ===');

const sitemapPath = path.join(ROOT, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  fail('找不到 sitemap.xml：' + sitemapPath);
} else {
  const sitemapXml = readText(sitemapPath);
  const locs = [...sitemapXml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decodeEntities(m[1]));
  const locSet = new Set(locs);
  if (locs.length !== locSet.size) {
    fail('sitemap.xml 有重複的 <loc>');
  }
  const missingInSitemap = pages.filter((p) => !locSet.has(p.url));
  const extraInSitemap = [...locSet].filter((u) => !pageByUrl.has(u));
  for (const p of missingInSitemap) fail('sitemap 漏頁：' + p.url + '（' + p.rel + '）');
  for (const u of extraInSitemap) fail('sitemap 多出不存在的頁：' + u);
  if (missingInSitemap.length === 0 && extraInSitemap.length === 0 && locs.length === locSet.size) {
    pass('sitemap.xml 與實際頁面一致（共 ' + pages.length + ' 頁）');
  }
}

// ---------- 3. Google Fonts &text= 子集檢查 ----------
console.log('');
console.log('=== 3. Google Fonts &text= 子集檢查（zh / ja 頁） ===');

const stylesPath = path.join(ROOT, 'assets', 'styles.css');
const FAMILY_BY_LANG = { 'zh-Hant': 'Noto+Sans+TC', 'ja': 'Noto+Sans+JP' };

if (!fs.existsSync(stylesPath)) {
  fail('找不到 assets/styles.css，無法判定 CJK 字型選擇器');
} else {
  const cssRules = extractCssRules(readText(stylesPath));
  const targetsByLang = {};
  for (const lang of Object.keys(FAMILY_BY_LANG)) {
    const { targets, errors } = cjkTargetsForLang(cssRules, lang);
    targetsByLang[lang] = targets;
    for (const e of errors) fail('[' + lang + '] ' + e);
    if (targets.length === 0) {
      fail('styles.css 中找不到 html[lang="' + lang + '"] 的 CJK 字型選擇器（var(--cjk-*)），檢查無法進行');
    }
  }

  for (const p of pages) {
    const lang = p.lang && FAMILY_BY_LANG[p.lang] ? p.lang : (FAMILY_BY_LANG[p.expectedLang] ? p.expectedLang : null);
    if (!lang) continue; // en 頁不需 CJK 子集
    const family = FAMILY_BY_LANG[lang];
    const targets = targetsByLang[lang] || [];
    if (targets.length === 0) continue; // 上面已 FAIL

    const subset = fontSubsetOf(p.links, family);
    if (!subset.linkFound) {
      fail(p.rel + ' — 找不到 ' + family.replace(/\+/g, ' ') + ' 的 Google Fonts <link>');
      continue;
    }
    if (subset.text === null) {
      fail(p.rel + ' — ' + family.replace(/\+/g, ' ') + ' 的 <link> 沒有 &text= 參數（本站慣例為子集載入）');
      continue;
    }
    const subsetChars = new Set([...subset.text]);

    // 從 HTML 抽出 CJK 字型元素的可見文字
    const tree = parseHTMLTree(p.html);
    const required = new Map(); // char -> Set(selector desc)
    for (const t of targets) {
      for (const el of matchElements(tree, t)) {
        for (const ch of textOf(el)) {
          if (!isCJK(ch)) continue;
          if (!required.has(ch)) required.set(ch, new Set());
          required.get(ch).add(t.desc);
        }
      }
    }

    // These attributes become visible button text after the initial paint.
    const dynamic = [...p.html.matchAll(/\bdata-(?:play|pause)="([^"]*)"/g)]
      .map(m => decodeEntities(m[1])).join(' ');
    for (const ch of dynamic) {
      if (!isCJK(ch)) continue;
      if (!required.has(ch)) required.set(ch, new Set());
      required.get(ch).add('dynamic play/pause label');
    }
    const missing = [...required.entries()].filter(([ch]) => !subsetChars.has(ch));
    let body = null;
    walk(tree, (node) => { if (!body && node.tag === 'body') body = node; });
    const visibleBodyCJK = new Set([...(body ? textOf(body) : ''), ...dynamic].filter(isCJK));
    const stale = [...subsetChars].filter((ch) => isCJK(ch) && !visibleBodyCJK.has(ch));
    if (missing.length === 0 && stale.length === 0) {
      pass(p.rel + ' — CJK 字型子集涵蓋必要字元，且無過期 CJK 字元');
    } else if (missing.length > 0) {
      const detail = missing
        .map(([ch, descs]) => '「' + ch + '」(U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '，出現於 ' + [...descs].join('、') + ')')
        .join('；');
      fail(p.rel + ' — &text= 缺 ' + missing.length + ' 字：' + detail);
    }
    if (stale.length > 0) {
      fail(p.rel + ' — &text= 含 ' + stale.length + ' 個頁面正文已不存在的 CJK 字元：' + stale.join(''));
    }
  }
}

// ---------- 4. 資源預算與引用完整性 ----------
console.log('');
console.log('=== 4. 資源預算與本地引用完整性 ===');

// 預算為 Brotli quality 11 位元組數；比未壓縮大小更貼近實際傳輸成本，
// 並保留約 20% 維護空間。optional=true 僅供「尚未實作的未來檔案」使用——
// 已上線資產一律 optional:false（檔案消失＝FAIL，防 rename／誤刪讓功能
// 靜默蒸發而 CI 全綠）。調整門檻請同步更新任務簡報。
const ASSET_BUDGETS = [
  { rel: 'assets/render.js', maxBytes: 18 * 1024, optional: false },
  { rel: 'assets/proof.js',  maxBytes: 7 * 1024, optional: false },
  // 2026-11-13 kinetic-wall：main.js 承載排版動效與捲動編排、styles.css 承載其樣式，
  // 預算隨簡報 docs/tasks/2026-11-13-kinetic-wall.md 一併調整（仍留約 20% 空間）
  { rel: 'assets/main.js',   maxBytes: 5 * 1024, optional: false },
  { rel: 'assets/styles.css', maxBytes: 12 * 1024, optional: false },
  { rel: 'assets/vt-gate.js', maxBytes: 1024, optional: false },
];

// script src 抽取共用 helper：走 attrsOfTag（與 <link> 解析同一條路），
// 單引號／無引號屬性一樣抓得到——§4 與 §5 必須對「頁面載入了什麼」
// 有同一份答案，否則白名單會漏
function scriptSrcsOf(p) {
  return [...p.html.matchAll(/<script\b[^>]*>/gi)]
    .map((m) => attrsOfTag(m[0]))
    .filter((a) => a.src)
    .map((a) => decodeEntities(a.src));
}

for (const b of ASSET_BUDGETS) {
  const file = path.join(ROOT, ...b.rel.split('/'));
  if (!fs.existsSync(file)) {
    if (b.optional) pass(b.rel + ' — 尚未存在（optional，跳過預算檢查）');
    else fail(b.rel + ' — 檔案不存在（必要資產）');
    continue;
  }
  const size = brotliCompressSync(fs.readFileSync(file), {
    params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
  }).length;
  if (size <= b.maxBytes) {
    pass(b.rel + ' — Brotli ' + size + ' bytes ≤ 預算 ' + b.maxBytes + ' bytes');
  } else {
    fail(b.rel + ' — Brotli ' + size + ' bytes 超出預算 ' + b.maxBytes + ' bytes（效能護欄；若為刻意擴充請連同任務簡報一起調整）');
  }
}

// 頁面引用的本地 /assets/ 資源必須存在（防 script/css 改名或誤刪後靜默 404）
{
  const missingRefs = [];
  for (const p of servedPages) {
    const refs = [
      ...scriptSrcsOf(p),
      ...p.links.map((a) => decodeEntities(a.href || '')),
    ];
    for (const href of refs) {
      // 只有單斜線開頭＝本地絕對路徑；「//host/...」是 protocol-relative
      // 外部 URL，歸 §5 白名單管
      if (!href.startsWith('/') || href.startsWith('//')) continue;
      const clean = href.split(/[?#]/)[0];
      const file = path.join(ROOT, ...clean.split('/').filter(Boolean));
      if (!fs.existsSync(file)) missingRefs.push(p.rel + ' 引用了不存在的 ' + clean);
    }
  }
  if (missingRefs.length === 0) {
    pass(servedPages.length + ' 頁（九頁＋404）引用的本地資源全部存在');
  } else {
    for (const m of missingRefs) fail(m);
  }
}

// ---------- 5. 外部 origin 白名單 ----------
console.log('');
console.log('=== 5. 外部 origin 白名單（script src / link href） ===');

const ALLOWED_ORIGINS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
// 只檢查「會觸發資源抓取／連線」的 link rel；canonical、alternate 等純中繼資料
// 指向本站 URL，屬 §1 的檢查範圍，不在資源白名單管轄內。
const FETCHING_RELS = new Set([
  'stylesheet', 'icon', 'shortcut icon', 'apple-touch-icon', 'manifest',
  'preload', 'prefetch', 'modulepreload', 'preconnect', 'dns-prefetch',
]);
{
  const offenders = [];
  for (const p of servedPages) {
    const urls = [
      ...scriptSrcsOf(p),
      ...p.links
        .filter((a) => FETCHING_RELS.has((a.rel || '').toLowerCase()))
        .map((a) => decodeEntities(a.href || '')),
    ];
    for (const href of urls) {
      const m = href.match(/^(?:https?:)?\/\/([^/]+)/i);
      if (!m) continue;                              // 本地路徑
      const host = m[1].toLowerCase();
      if (!ALLOWED_ORIGINS.has(host)) offenders.push(p.rel + ' 引用了白名單外的 origin：' + host + '（' + href + '）');
    }
  }
  if (offenders.length === 0) {
    pass('所有頁面的外部 origin 僅限 fonts.googleapis.com / fonts.gstatic.com');
  } else {
    for (const o of offenders) fail(o);
  }
}

// ---------- 6. 漸進增強與語義 ----------
console.log('');
console.log('=== 6. 漸進增強與語義結構 ===');
{
  const issues = [];
  for (const p of servedPages) {
    const mainCount = (p.html.match(/<main\b/gi) || []).length;
    if (mainCount !== 1) issues.push(p.rel + ' — <main> 數量為 ' + mainCount + '（預期 1）');
    if (!/<a\b[^>]*class=["'][^"']*\bskip-link\b[^"']*["'][^>]*href=["']#top["']/i.test(p.html)) {
      issues.push(p.rel + ' — 缺少指向 #top 的 skip link');
    }
    const levels = [...p.html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
    if (levels[0] !== 1) issues.push(p.rel + ' — 第一個標題不是 h1');
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] > levels[i - 1] + 1) issues.push(p.rel + ' — 標題層級由 h' + levels[i - 1] + ' 跳至 h' + levels[i]);
    }
  }
  const css = readText(stylesPath);
  const mainJs = readText(path.join(ROOT, 'assets', 'main.js'));
  if (!/\.js\s+\.reveal\s*\{/.test(css)) issues.push('styles.css — reveal 未受 .js enhancement gate 保護');
  if (!/\.cursor-ready\s+body\s*\{/.test(css)) issues.push('styles.css — cursor:none 未受 .cursor-ready gate 保護');
  if (!/document\.documentElement\.classList\.add\(['"]js['"]\)/.test(mainJs.slice(0, 400))) {
    issues.push('main.js — 啟動區未設定 html.js enhancement gate');
  }
  // 逐字切開的 hero 標題：螢幕閱讀器讀 aria-label，字元 span 一律 aria-hidden；
  // label 必須與可見文字一致（防改了字卻忘了 label）。跑馬燈為頁尾句的裝飾性
  // 重複：必須 aria-hidden，且文字逐字等於該頁頁尾最後一句。
  const squash = (t) => t.replace(/\s+/g, '');
  for (const p of servedPages) {
    const tree = parseHTMLTree(p.html);
    walk(tree, (node) => {
      if (hasClass(node, 'hero-title')) {
        const lines = node.children.filter((c) => c.tag === 'span');
        let split = false;
        walk(node, (d) => { if (hasClass(d, 'c')) split = true; });
        const label = node.attrs['aria-label'];
        const masked = lines.some((c) => c.attrs['aria-hidden'] === 'true');
        // 切字、aria-label、行 span 的 aria-hidden 三者同進同出：只剩其中一兩樣
        //（例如文案貼回純文字卻沒拿掉 label）螢幕閱讀器就會唸到舊句子。
        if (!split && !label && !masked) return;
        if (!split) {
          issues.push(p.rel + ' — .hero-title 帶 aria-label／aria-hidden 卻沒有逐字 .c：三者必須同時存在或同時移除');
          return;
        }
        const norm = (t) => t.replace(/\s+/g, ' ').trim();
        const parts = lines.map((c) => norm(textOf(c)));
        const said = label ? norm(decodeEntities(label)) : '';
        // label＝各行文字相接：拉丁語系以空白相接、CJK 直接相接（不接受其他空白差異）
        if (!said || (said !== parts.join(' ') && said !== parts.join(''))) {
          issues.push(p.rel + ' — 逐字切開的 .hero-title 缺少與可見文字一致的 aria-label');
        }
        for (const child of lines) {
          if (child.attrs['aria-hidden'] !== 'true') {
            issues.push(p.rel + ' — .hero-title 的行 span 必須 aria-hidden="true"（由 aria-label 承載讀音）');
          }
        }
      }
      if (hasClass(node, 'marquee')) {
        if (node.attrs['aria-hidden'] !== 'true') issues.push(p.rel + ' — .marquee 必須 aria-hidden="true"');
        let footerLine = null;
        walk(tree, (f) => {
          if (f.tag !== 'footer') return;
          const spans = f.children.filter((c) => c.tag === 'span');
          if (spans.length) footerLine = textOf(spans[spans.length - 1]).trim();
        });
        const items = [];
        walk(node, (item) => { if (hasClass(item, 'marquee-item')) items.push(item); });
        if (!footerLine) {
          issues.push(p.rel + ' — 找不到 .marquee 要對照的頁尾句（<footer> 最後一個 span）');
        } else if (items.length < 2 || items.length % 2) {
          // main.js 以軌道一半寬度循環：兩半必須相同
          issues.push(p.rel + ' — .marquee 需要偶數個（至少 2 個）.marquee-item');
        } else if (items.some((item) => textOf(item).trim() !== footerLine)) {
          issues.push(p.rel + ' — .marquee-item 文字必須逐字等於頁尾句「' + footerLine + '」');
        } else if (squash(textOf(node)) !== squash(footerLine).repeat(items.length)) {
          issues.push(p.rel + ' — .marquee 內不得有 .marquee-item 以外的文字（新文案不進跑馬燈）');
        }
      }
    });
  }
  if (issues.length === 0) pass('九頁＋404 main／skip link／標題層級、no-JS enhancement gates、hero aria-label 與跑馬燈文字一致');
  else for (const issue of issues) fail(issue);
}

// ---------- 7. 對外可信度與結構化資料 ----------
console.log('');
console.log('=== 7. 對外可信度與結構化資料一致性 ===');
{
  const issues = [];
  const descriptions = new Map();
  const banned = [
    /improving over time/i, /keeps learning/i, /data remains on-site/i,
    /performance beyond its spec/i, /越用越強/, /資料亦始終留存本地/,
    /使うほど賢く/, /データは手元に留まります/,
  ];
  if (!fs.existsSync(path.join(ROOT, 'assets', 'icon-512.png'))) issues.push('assets/icon-512.png 不存在（Organization.logo 指向它）');
  for (const p of pages) {
    for (const pattern of banned) {
      if (pattern.test(p.html)) issues.push(p.rel + ' — 仍含未加條件的對外承諾：' + pattern);
    }
    if (p.html.includes('linku.tech/#organization')) issues.push(p.rel + ' — 舊的實體 ID「#organization」：一律用 ' + ORG_ID);
    const ldScripts = [...p.html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    if (ldScripts.length !== 1) {
      issues.push(p.rel + ' — Organization JSON-LD 數量為 ' + ldScripts.length + '（預期 1）');
      continue;
    }
    try {
      const data = JSON.parse(ldScripts[0][1]);
      const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data];
      const org = nodes.find((node) => node && node['@type'] === 'Organization');
      if (!org) throw new Error('缺少 Organization node');
      if (org.foundingDate !== '2026') issues.push(p.rel + ' — JSON-LD foundingDate 應為 inception year 2026');
      if (!Array.isArray(org.sameAs) || !org.sameAs.includes('https://github.com/linkuofficial')) {
        issues.push(p.rel + ' — JSON-LD sameAs 缺少官方 GitHub');
      }
      // 三站共用的實體契約（facts「Structured data contract」，2026-12-02）：完整的 Organization 只在本站，
      // Neblux／Fasti 用同一個 @id 參照它；sameAs 列兩個公開專案；Neblux 的 Instagram 是專案帳號、不進這裡
      if (org['@id'] !== ORG_ID) issues.push(p.rel + ' — Organization @id 應為 ' + ORG_ID + '（三站共用的實體 ID）');
      for (const url of ORG_PROJECTS) {
        if (!Array.isArray(org.sameAs) || !org.sameAs.includes(url)) issues.push(p.rel + ' — JSON-LD sameAs 缺少 ' + url);
      }
      if (org.sameAs !== undefined && !Array.isArray(org.sameAs)) {
        issues.push(p.rel + ' — Organization.sameAs 應為陣列');
      } else if ((org.sameAs || []).some((url) => typeof url === 'string' && /instagram\.com/i.test(url))) {
        issues.push(p.rel + ' — Organization.sameAs 不放 Instagram（neblux.world 是 Neblux 的專案帳號）');
      }
      const logoOk = Boolean(
        org.logo && typeof org.logo === 'object'
        && org.logo['@type'] === 'ImageObject'
        && org.logo.url === ORG_LOGO
        && org.logo.width === 512
        && org.logo.height === 512,
      );
      if (!logoOk) {
        issues.push(p.rel + ' — Organization.logo 應為 ' + ORG_LOGO + ' 的 512×512 ImageObject 物件');
      }
      const lang = p.expectedLang;
      if (!descriptions.has(lang)) descriptions.set(lang, new Map());
      const byDescription = descriptions.get(lang);
      byDescription.set(org.description, [...(byDescription.get(org.description) || []), p.rel]);
    } catch (error) {
      issues.push(p.rel + ' — JSON-LD 無法解析：' + error.message);
    }
  }
  for (const [lang, variants] of descriptions) {
    if (variants.size !== 1) {
      issues.push(lang + ' — 三頁 Organization description 不一致：'
        + [...variants.values()].map((files) => files.join(', ')).join(' / '));
    }
  }
  const inceptionRules = [
    ['about/index.html', /<dt>Since<\/dt><dd>2026<\/dd>/],
    ['zh/about/index.html', /<dt>起步於<\/dt><dd>2026<\/dd>/],
    ['ja/about/index.html', /<dt>活動開始<\/dt><dd>2026<\/dd>/],
  ];
  for (const [rel, pattern] of inceptionRules) {
    const page = pages.find((p) => p.rel === rel);
    if (!page || !pattern.test(page.html)) issues.push(rel + ' — 對外起始年份用字不符 facts 決議');
  }
  if (issues.length === 0) pass('三語承諾用字、活動起始年份與 Organization JSON-LD 一致（@id、logo、sameAs 照三站實體契約）');
  else for (const issue of issues) fail(issue);
}

// ---------- 8. Metadata／互動安全／明示語言 URL ----------
console.log('');
console.log('=== 8. Metadata、互動安全與明示語言 URL 回歸 ===');
{
  const issues = [];
  const langLabel = { en: 'Language', 'zh-Hant': '語言', ja: '言語' };

  for (const p of pages) {
    const titles = [...p.html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)];
    if (titles.length !== 1 || !decodeEntities(titles[0]?.[1] || '').trim()) {
      issues.push(p.rel + ' — title 必須恰有一個且不可為空');
    }

    const meta = [...p.html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrsOfTag(m[0]));
    function metaValues(kind, key) {
      return meta.filter((a) => (a[kind] || '').toLowerCase() === key).map((a) => a.content || '');
    }
    const descriptions = metaValues('name', 'description');
    if (descriptions.length !== 1 || !descriptions[0].trim()) {
      issues.push(p.rel + ' — meta description 必須恰有一個且不可為空');
    }
    for (const [kind, key] of [
      ['property', 'og:image'], ['property', 'og:image:alt'],
      ['name', 'twitter:image'], ['name', 'twitter:image:alt'],
    ]) {
      const values = metaValues(kind, key);
      if (values.length !== 1 || !values[0].trim()) issues.push(p.rel + ' — 缺少或重複 ' + key);
    }

    const tree = parseHTMLTree(p.html);
    const ids = new Map();
    let switchNode = null;
    walk(tree, (node) => {
      if (node.attrs?.id) ids.set(node.attrs.id, (ids.get(node.attrs.id) || 0) + 1);
      if (hasClass(node, 'lang-switch')) switchNode = node;
      if (node.tag === 'a' && (node.attrs?.target || '').toLowerCase() === '_blank') {
        const rel = (node.attrs.rel || '').toLowerCase().split(/\s+/);
        if (!rel.includes('noopener')) issues.push(p.rel + ' — target="_blank" 外連缺少 rel="noopener"');
      }
    });
    for (const [id, count] of ids) {
      if (count > 1) issues.push(p.rel + ' — 重複 id="' + id + '"（' + count + ' 次）');
    }
    if (!switchNode || switchNode.attrs['aria-label'] !== langLabel[p.expectedLang]) {
      issues.push(p.rel + ' — 語言切換 aria-label 應為「' + langLabel[p.expectedLang] + '」');
    }
    if (switchNode) {
      const switchLinks = [];
      walk(switchNode, (node) => {
        if (node.tag === 'a' && node.attrs?.hreflang) switchLinks.push(node);
      });
      const expectedSwitch = new Map();
      for (const lang of ['en', 'zh-Hant', 'ja']) {
        const alternate = p.alternates.get(lang);
        if (alternate) expectedSwitch.set(lang, new URL(alternate).pathname);
      }
      if (switchLinks.length !== expectedSwitch.size) {
        issues.push(p.rel + ' — 語言切換器必須恰有 en／zh-Hant／ja 三個連結');
      }
      for (const [lang, href] of expectedSwitch) {
        const matches = switchLinks.filter((node) => node.attrs.hreflang === lang);
        if (matches.length !== 1 || decodeEntities(matches[0]?.attrs.href || '') !== href) {
          issues.push(p.rel + ' — 語言切換 ' + lang + ' 必須指向同頁型的 ' + href);
          continue;
        }
        const isCurrent = lang === p.expectedLang;
        const hasCurrent = matches[0].attrs['aria-current'] === 'page';
        if (hasCurrent !== isCurrent || hasClass(matches[0], 'active') !== isCurrent) {
          issues.push(p.rel + ' — 語言切換 ' + lang + ' 的目前頁狀態不一致');
        }
      }
    }

    const inlineScripts = inlineNonJsonScripts(p.html);
    if (inlineScripts.length !== 0) {
      issues.push(p.rel + ' — CSP 僅允許外部 script 與 inline JSON-LD；發現 ' +
        inlineScripts.map((script) => script.type).join('、'));
    }
  }

  // Mutation controls: keep the detector fail-closed for typed executable
  // scripts while continuing to permit the site's JSON-LD data blocks.
  for (const fixture of [
    ['classic', '<script>location.replace("/zh/")<\/script>', 1],
    ['module', '<script type="module">location.replace("/zh/")<\/script>', 1],
    ['JavaScript MIME', '<script type="text/javascript">location.replace("/zh/")<\/script>', 1],
    ['import map', '<script type="importmap">{}</script>', 1],
    ['JSON-LD', '<script type="application/ld+json">{}</script>', 0],
    ['external', '<script type="module" src="/assets/main.js"></script>', 0],
  ]) {
    const actual = inlineNonJsonScripts(fixture[1]).length;
    if (actual !== fixture[2]) issues.push('inline script detector mutation control 失效：' + fixture[0]);
  }

  const runtimeSources = pages.map((p) => [p.rel, p.html]);
  const assetsDir = path.join(ROOT, 'assets');
  for (const name of fs.readdirSync(assetsDir).filter((name) => name.endsWith('.js')).sort()) {
    runtimeSources.push(['assets/' + name, readText(path.join(assetsDir, name))]);
  }
  const legacyLanguageSignals = [
    ['linku_lang', /\blinku_lang\b/],
    ['navigator.languages', /\bnavigator\.languages\b/],
    ['navigator.language', /\bnavigator\.language\b/],
    ['location.replace()', /\blocation\.replace\s*\(/],
  ];
  for (const [rel, source] of runtimeSources) {
    for (const [label, pattern] of legacyLanguageSignals) {
      if (pattern.test(source)) issues.push(rel + ' — 明示語言 URL 不得恢復舊導向訊號：' + label);
    }
  }

  const css = readText(stylesPath);
  const mobileStart = css.search(/@media\s*\(max-width:\s*520px\)/i);
  const mobileCss = mobileStart >= 0 ? css.slice(mobileStart) : '';
  const brandMobile = mobileCss.match(/\.brand\s*\{([^}]*)\}/i)?.[1] || '';
  const langMobile = mobileCss.match(/\.lang-switch\s+a\s*\{([^}]*)\}/i)?.[1] || '';
  if (!/min-height:\s*44px/i.test(brandMobile)) {
    issues.push('styles.css — 520px 窄屏品牌連結缺少 44px 最小高度');
  }
  if (!/min-width:\s*44px/i.test(langMobile) || !/min-height:\s*44px/i.test(langMobile)) {
    issues.push('styles.css — 520px 窄屏語言切換缺少 44×44px 觸控區');
  }

  if (issues.length === 0) pass('九頁 metadata／ID／外連／i18n、語言切換與明示 URL 行為完整');
  else for (const issue of issues) fail(issue);
}

// ---------- 9. 安全標頭／CSP 相容性 ----------
console.log('');
console.log('=== 9. Vercel 安全標頭與嚴格 CSP 相容性 ===');
{
  const issues = [];
  const vercelPath = path.join(ROOT, 'vercel.json');
  const mainPath = path.join(ROOT, 'assets', 'main.js');
  const renderPath = path.join(ROOT, 'assets', 'render.js');
  const proofPath = path.join(ROOT, 'assets', 'proof.js');

  const expectedCsp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
    "script-src 'self'",
    "script-src-attr 'none'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'none'",
    "media-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
  ].join('; ');
  const expectedHeaders = new Map([
    ['content-security-policy', expectedCsp],
    ['x-content-type-options', 'nosniff'],
    ['referrer-policy', 'strict-origin-when-cross-origin'],
    ['x-frame-options', 'DENY'],
    ['permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=()'],
  ]);

  for (const p of servedPages) {
    const conflicts = inlineNonJsonScripts(p.html);
    if (conflicts.length) {
      issues.push(p.rel + ' — CSP 無 inline allowance，但頁面含 inline script：' +
        conflicts.map((script) => script.type).join('、'));
    }
  }

  if (!fs.existsSync(vercelPath)) {
    issues.push('缺少 vercel.json，正式站無法取得版本控管的安全標頭');
  } else {
    try {
      const config = JSON.parse(readText(vercelPath));
      const rule = Array.isArray(config.headers)
        ? config.headers.find((entry) => entry && entry.source === '/(.*)')
        : null;
      if (!rule || !Array.isArray(rule.headers)) {
        issues.push('vercel.json — 缺少 source="/(.*)" 的全站 headers 規則');
      } else {
        const actual = new Map(rule.headers.map((header) => [
          String(header?.key || '').toLowerCase(), String(header?.value || ''),
        ]));
        for (const [key, value] of expectedHeaders) {
          if (actual.get(key) !== value) issues.push('vercel.json — ' + key + ' 與受測安全政策不一致');
        }
      }
    } catch (error) {
      issues.push('vercel.json — JSON 無法解析：' + error.message);
    }
  }

  const main = readText(mainPath);
  const render = readText(renderPath);
  const proof = readText(proofPath);
  const css = readText(stylesPath);
  if (/speculationrules/i.test(main)) issues.push('assets/main.js — 嚴格 CSP 下不得動態注入 speculation rules');
  if (/style\.cssText/.test(render) || /style\.cssText/.test(proof)) {
    issues.push('render.js／proof.js — #still 路徑不得依賴 style.cssText');
  }
  if (!/\.proof-still-image\s*\{/.test(css)) {
    issues.push('styles.css — 缺少 proof CSP-safe snapshot class');
  }

  if (issues.length === 0) pass('安全標頭、無 inline script 的 CSP、資源來源與 CSP-safe 快照路徑一致');
  else for (const issue of issues) fail(issue);
}

// ---------- 10. Render runtime 治理與動畫控制語意 ----------
console.log('');
console.log('=== 10. Render runtime 治理與動畫控制語意 ===');
{
  const issues = [];
  const render = readText(path.join(ROOT, 'assets', 'render.js'));
  const proof = readText(path.join(ROOT, 'assets', 'proof.js'));

  if (!/MODE\s*=\s*INNER\s*\?\s*['"]direct['"]\s*:\s*['"]pipe['"]/.test(render)) {
    issues.push('assets/render.js — 內頁 WebGL2 未固定走 direct starfield path');
  }
  // 首頁（機械針床）：reduced-motion／#reduce／#still 只渲染一張定格，不得啟動迴圈。
  // 兩個分支各自取出來驗（分支內不得有巢狀大括號）：定格分支裡出現 startLoop／
  // running = true 就是違規，不能只驗 token 的先後順序。
  const boot = /if\s*\(reduce\)\s*\{([^{}]*)\}\s*else\s*\{([^{}]*)\}/.exec(render);
  if (!boot
    || !/classList\.add\(['"]motion-paused['"]\);[\s\S]*renderStill\(\);[\s\S]*if\s*\(!STILL\)\s*injectToggle\(\);/.test(boot[1])
    || /startLoop\s*\(|running\s*=\s*true/.test(boot[1])
    || !/running\s*=\s*true;[\s\S]*startLoop\(\);/.test(boot[2])) {
    issues.push('assets/render.js — 首頁 reduced-motion 必須只渲染定格＋播放鈕，不得直接啟動動畫迴圈');
  }
  // 內頁 reduced-motion：零 GL poster，可手動播放
  if (!/if\s*\(INNER\s*&&\s*reduce\)\s*\{[\s\S]*?staticPoster\(\);[\s\S]*?if\s*\(!STILL\)\s*prebootToggle\(\);/.test(render)) {
    issues.push('assets/render.js — 內頁 reduced-motion 必須維持零 GL poster＋播放鈕');
  }
  if (!/HASH\s*===\s*['"]#still['"]/.test(render) || !/HASH\s*===\s*['"]#reduce['"]/.test(render)) {
    issues.push('assets/render.js — dev 旗標必須精確匹配（#still／#reduce），不可用子字串比對');
  }
  // 場景不得有網路／字型相依（CSP connect-src 'none'；字形為內建點陣）
  for (const [label, pattern] of [
    ['fetch()', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['new Image', /new\s+Image\b/],
    ['document.fonts', /document\.fonts/], ['importScripts／Worker', /\bWorker\s*\(|importScripts/],
  ]) {
    if (pattern.test(render)) issues.push('assets/render.js — 場景不得依賴 ' + label);
  }
  if (!/document\.hidden\)\s*stopLoop\(\)/.test(render)) {
    issues.push('assets/render.js — 分頁隱藏時必須停止迴圈');
  }
  // Q3 裁決（2026-07-07）：不採慣性／劫持捲動 —— 編排只能讀取原生捲動
  // 先去掉註解再比對：一句「// never call scrollTo()」不該讓檢查誤判
  const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const mainSrc = code(readText(path.join(ROOT, 'assets', 'main.js')));
  const renderSrc = code(render);
  for (const [label, pattern] of [
    ["'wheel'／'touchmove' 監聽", /addEventListener\(\s*['"](?:wheel|mousewheel|touchmove)['"]|\.on(?:wheel|touchmove)\s*=/],
    ['非 passive 監聽', /passive\s*:\s*false/],
    ['scrollTo／scrollBy／scrollIntoView', /\bscroll(?:To|By|IntoView)\s*\(/],
    ['scrollTop／scrollLeft 寫入', /\.scroll(?:Top|Left)\s*[-+*/]?=[^=]/],
  ]) {
    if (pattern.test(mainSrc) || pattern.test(renderSrc)) issues.push('main.js／render.js — 不得攔截或改寫原生捲動：' + label);
  }
  if (!/introT\s*=\s*Math\.min\(INTRO,\s*introT\s*\+\s*rawDt\)/.test(render)) {
    issues.push('assets/render.js — intro 未使用 unclamped visible elapsed time');
  }
  if (/introT\s*\+=\s*dt/.test(render) || /introT\s*>\s*3/.test(render)) {
    issues.push('assets/render.js — intro 仍依賴 clamped dt 或不可達的治理門檻');
  }
  // 治理量的是 rAF 回呼的節拍（不論該幀有沒有畫）：閒置節流跳過的幀不能把量測關掉，
  // 否則跑不動的裝置在訪客不碰頁面時永遠退不到定格（Codex 2026-11-14 F2）
  if (!/var\s+beat\s*=\s*beatTs\s*\?\s*\(ts\s*-\s*beatTs\)\s*\/\s*1000\s*:\s*0/.test(render)
    || !/var\s+fps\s*=\s*1\s*\/\s*Math\.max\(0\.001,\s*beat\)/.test(render)) {
    issues.push('assets/render.js — FPS 治理未量測真實 frame cadence（rAF 回呼節拍）');
  }
  if (/aria-pressed/.test(render) || /aria-pressed/.test(proof)) {
    issues.push('render.js／proof.js — 動態 Play/Pause action label 不得混用 aria-pressed');
  }

  if (issues.length === 0) pass('首頁場景定格降級、內頁直繪、零網路相依、原生捲動、runtime 治理與 Play/Pause 語意一致');
  else for (const issue of issues) fail(issue);
}

// ---------- 11. 跨頁 View Transition 的 parser gate ----------
// Chromium 在 parser 插入 <body> 時決定新頁的 @view-transition opt-in；styles.css
// 尚未載入（正式站 max-age=0，每次導覽都要 revalidate）就會整個轉場被跳過並丟
// InvalidStateError。<head> 內緊接 styles.css 的同步外部 script 會等樣式表，
// 所以它必須存在、位置正確、且不可 async／defer／module。
console.log('');
console.log('=== 11. 跨頁 View Transition parser gate ===');
{
  const issues = [];
  const css = readText(stylesPath);
  const optsIn = /@view-transition\s*\{[^}]*navigation\s*:\s*auto/.test(css);
  for (const p of servedPages) {
    const head = p.html.split(/<body\b/i)[0];
    const tags = [...head.matchAll(/<(link|script)\b[^>]*>/gi)].map((m) => ({
      tag: m[1].toLowerCase(), attrs: attrsOfTag(m[0]), raw: m[0],
    }));
    const cssAt = tags.findIndex((t) => t.tag === 'link' && t.attrs.href === '/assets/styles.css');
    const gateAt = tags.findIndex((t) => t.tag === 'script' && t.attrs.src === '/assets/vt-gate.js');
    if (!optsIn) continue; // 沒有 opt-in 就不需要 gate
    if (gateAt === -1) { issues.push(p.rel + ' — <head> 缺少 /assets/vt-gate.js'); continue; }
    if (cssAt === -1 || gateAt !== cssAt + 1) issues.push(p.rel + ' — vt-gate.js 必須緊接在 styles.css 的 <link> 之後');
    const gate = tags[gateAt];
    if (/\b(async|defer)\b/i.test(gate.raw.replace(/"[^"]*"/g, '')) || 'type' in gate.attrs) {
      issues.push(p.rel + ' — vt-gate.js 必須是同步 classic script（不可 async／defer／type）');
    }
  }
  if (issues.length === 0) pass('九頁＋404 的 View Transition parser gate 位置與載入方式正確');
  else for (const issue of issues) fail(issue);
}

// ---------- 12. 404 頁 ----------
// 一頁服務所有語言：不收錄、不宣告正本；lang 標記的中日文段落，每個 CJK 字元
// 都要在對應 Noto 子集的 &text= 內（頁面本身是 lang="en"，§3 管不到它）。
console.log('');
console.log('=== 12. 404 頁（不收錄、三語並列） ===');
{
  const issues = [];
  if (!notFound) {
    issues.push('缺少 404.html（Vercel 會回預設的白底錯誤頁）');
  } else {
    const meta = [...notFound.html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrsOfTag(m[0]));
    if (!meta.some((a) => (a.name || '').toLowerCase() === 'robots' && /\bnoindex\b/i.test(a.content || ''))) {
      issues.push('404.html — 必須有 <meta name="robots" content="noindex">');
    }
    if (notFound.canonical || notFound.alternates.size) {
      issues.push('404.html — 不可宣告 canonical／hreflang（錯誤頁不是任何網址的正本）');
    }
    if (/404/.test(readText(path.join(ROOT, 'sitemap.xml')))) issues.push('sitemap.xml — 不可列入 404 頁');
    const family = { 'zh-Hant': 'Noto+Sans+TC', ja: 'Noto+Sans+JP' };
    const seen = new Set();
    walk(parseHTMLTree(notFound.html), (node) => {
      const lang = node.attrs && node.attrs.lang;
      if (!family[lang]) return;
      seen.add(lang);
      const subset = fontSubsetOf(notFound.links, family[lang]);
      if (!subset.linkFound || subset.text === null) {
        issues.push('404.html — lang="' + lang + '" 的段落缺少 ' + family[lang] + ' 的 &text= 子集 <link>');
        return;
      }
      const missing = [...new Set([...textOf(node)].filter((ch) => isCJK(ch) && !subset.text.includes(ch)))];
      if (missing.length) issues.push('404.html — ' + family[lang] + ' 的 &text= 缺字：' + missing.join(''));
    });
    for (const lang of Object.keys(family)) {
      if (!seen.has(lang)) issues.push('404.html — 缺少 lang="' + lang + '" 的段落（一頁服務三種語言）');
    }
  }
  if (issues.length === 0) pass('404.html 不收錄、無正本宣告、未進 sitemap，三語段落的 CJK 子集完整');
  else for (const issue of issues) fail(issue);
}

// ---------- 13. 部署範圍 ----------
// Vercel 從 Git 部署時上傳所有追蹤中的檔案（.vercelignore 排除的除外），
// 所以 repo 裡的每個檔案都要歸類：公開的（頁面、assets、站台根檔）、Vercel
// 會讀但不提供下載的設定檔（2026-11-16 正式站實測 404），或被 .vercelignore
// 排除的。未追蹤但未被 .gitignore 忽略的檔案一起列，commit 前就會看到 FAIL。
// .vercelignore 是 .gitignore 語法；這裡只實作「名稱」（任何深度的檔案或
// 目錄）與「名稱/」（任何深度的目錄）——本站在 Vercel 上實證過的就是這種
// 寫法。其他寫法直接 FAIL，要求擴充本檢查，不讓這裡和 Vercel 的解讀分岔。
console.log('');
console.log('=== 13. 部署範圍（哪些檔案會出現在 linku.tech） ===');
{
  const issues = [];
  const rules = [];
  for (const raw of readText(path.join(ROOT, '.vercelignore')).split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (line === '' || line.startsWith('#')) continue;
    const m = /^(\.?[A-Za-z0-9_-][A-Za-z0-9._-]*)(\/?)$/.exec(line);
    if (!m) issues.push('.vercelignore — 不支援的寫法「' + line + '」：本檢查只認「名稱」與「名稱/」，要用路徑、萬用字元或否定請先擴充 §13');
    else rules.push({ name: m[1], dirOnly: m[2] === '/' });
  }
  const excludedBy = (rel) => {
    const parts = rel.split('/');
    const dirs = parts.slice(0, -1);
    return rules.find((r) => (r.dirOnly ? dirs : parts).includes(r.name));
  };
  const PUBLIC_ROOT_FILES = new Set(['404.html', 'favicon.ico', 'apple-touch-icon.png', 'robots.txt', 'sitemap.xml', 'llms.txt']);
  const PLATFORM_FILES = new Set(['vercel.json', '.vercelignore', '.gitignore']);
  const isPublic = (rel) => PUBLIC_ROOT_FILES.has(rel) || rel.startsWith('assets/') || /(^|\/)index\.html$/.test(rel);

  let files = null;
  try {
    files = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0').filter(Boolean))].sort();
  } catch (err) {
    issues.push('無法用 git 列出 repo 檔案（' + err.message.split('\n')[0] + '）——本項需要在 git 工作樹內執行');
  }
  let publicCount = 0;
  let excludedCount = 0;
  for (const rel of files || []) {
    const rule = excludedBy(rel);
    if (isPublic(rel) || PLATFORM_FILES.has(rel)) {
      if (rule) issues.push(rel + ' — 被 .vercelignore 的「' + rule.name + (rule.dirOnly ? '/' : '') + '」排除，正式站會少了它');
      else if (isPublic(rel)) publicCount++;
    } else if (rule) {
      excludedCount++;
    } else {
      issues.push(rel + ' — 會被部署成 ' + SITE + '/' + rel + '：不該公開就加進 .vercelignore，該公開就加進 §13 的公開清單');
    }
  }
  if (files && issues.length === 0) {
    pass('repo 的 ' + files.length + ' 個檔案都已歸類：' + publicCount + ' 個公開、' + excludedCount + ' 個被 .vercelignore 排除、其餘為平台設定');
  } else for (const issue of issues) fail(issue);
}

// ---------- 14. 繁中只用台灣用語（2026-12-02） ----------
// 凜空 2026-11-24：「未來再也不能出現採用中國用語」。字表是 Neblux 與 Fasti 共用的那一份，
// 原樣複製在 scripts/zh-tw-terms.json（scripts/ 不部署）；本機讀得到 Neblux 那份就比對內容，
// 不同即 FAIL（三份要一起改）。CI 只有本 repo，讀不到就略過比對。
// 掃描範圍：zh/ 三頁的可見文字、<title>、meta content、aria-label／title／alt 屬性、JSON-LD 的字串值，
// 以及 404.html 的 lang="zh-Hant" 段落。<link> 的 href（含 &text= 字集）不掃。
// 例外寫在字表的 exceptions，file 寫成「web/<相對路徑>」（字表裡其他例外屬於 Neblux／Fasti）。
console.log('');
console.log('=== 14. 繁中台灣用語（共用字表） ===');
{
  const issues = [];
  let table = null;
  let loaded = false;
  try {
    table = JSON.parse(readText(path.join(__dirname, 'zh-tw-terms.json')));
    loaded = true;
  } catch (err) {
    issues.push('scripts/zh-tw-terms.json 讀不到或不是 JSON：' + err.message);
  }
  let compared = false;
  let validRuleCount = 0;
  if (loaded) {
    if (!table || typeof table !== 'object' || Array.isArray(table) || !Array.isArray(table.rules) || table.rules.length === 0) {
      issues.push('scripts/zh-tw-terms.json 格式無效或缺少非空 rules 陣列');
    } else if (table.exceptions !== undefined && !Array.isArray(table.exceptions)) {
      issues.push('scripts/zh-tw-terms.json 的 exceptions 必須為陣列');
    } else {
      const shared = path.resolve(ROOT, '..', 'Neblux', 'config', 'zh-tw-terms.json');
      if (fs.existsSync(shared)) {
        compared = true;
        let otherParsed = false;
        let other = null;
        try {
          other = JSON.parse(readText(shared));
          otherParsed = true;
        } catch (err) {
          issues.push('Neblux 共用字表 ' + shared + ' 不是合法 JSON：' + err.message);
        }
        if (otherParsed && JSON.stringify(other) !== JSON.stringify(table)) {
          issues.push('scripts/zh-tw-terms.json 與 ' + shared + ' 內容不同：共用字表改了要 Neblux、Fasti、web 三份一起改');
        }
      }
      const rules = [];
      for (const r of table.rules) {
        if (!r || typeof r.id !== 'string' || typeof r.find !== 'string' || !r.find) {
          issues.push('scripts/zh-tw-terms.json 含無效規則項目：' + JSON.stringify(r));
          continue;
        }
        if (/[\x00-\x08]/.test(r.find)) {
          issues.push('scripts/zh-tw-terms.json 規則 ' + r.id + ' 含控制字元');
          continue;
        }
        try {
          rules.push({ id: r.id, tw: r.tw, re: new RegExp(r.find, 'gu') });
        } catch (err) {
          issues.push('scripts/zh-tw-terms.json 規則 ' + r.id + ' 正則無效：' + err.message);
        }
      }
      validRuleCount = rules.length;
      const exceptions = table.exceptions || [];
      const safeSlice = (str, start, end) => {
        let s = Math.max(0, start);
        let e = Math.min(str.length, end);
        if (s > 0 && s < str.length) {
          const c = str.charCodeAt(s);
          if (c >= 0xDC00 && c <= 0xDFFF) s--;
        }
        if (e > 0 && e < str.length) {
          const c = str.charCodeAt(e - 1);
          if (c >= 0xD800 && c <= 0xDBFF) e++;
        }
        return str.slice(s, e);
      };
      const exempt = (rel, ruleId, fullText, at, len) => exceptions.some((e) => {
        if (!e || e.file !== 'web/' + rel || e.rule !== ruleId || typeof e.context !== 'string' || !e.context) return false;
        let pos = fullText.indexOf(e.context);
        while (pos !== -1) {
          if (pos <= at && pos + e.context.length >= at + len) return true;
          pos = fullText.indexOf(e.context, pos + 1);
        }
        return false;
      });
      const scan = (rel, text) => {
        for (const r of rules) {
          r.re.lastIndex = 0;
          for (const m of text.matchAll(r.re)) {
            const at = m.index;
            if (exempt(rel, r.id, text, at, m[0].length)) continue;
            const snippet = safeSlice(text, at - 8, at + m[0].length + 8);
            issues.push(rel + ' — 「' + m[0] + '」不是台灣用語（規則 ' + r.id + (r.tw ? '，台灣寫法「' + r.tw + '」' + (r.tw.includes('{') ? '（{1} 指第一個括號）' : '') : '，需人工改') + '）：…' + snippet + '…');
          }
        }
      };
      const SCANNED_ATTRS = ['content', 'aria-label', 'title', 'alt'];
      const collectSubtreeParts = (rootNode) => {
        const parts = [textOf(rootNode)];
        walk(rootNode, (node) => {
          if (!node.attrs || node.tag === 'link') return;
          for (const name of SCANNED_ATTRS) if (typeof node.attrs[name] === 'string') parts.push(decodeEntities(node.attrs[name]));
        });
        return parts;
      };
      const stringsOf = (value, out) => {
        if (typeof value === 'string') out.push(value);
        else if (Array.isArray(value)) value.forEach((v) => stringsOf(v, out));
        else if (value && typeof value === 'object') Object.values(value).forEach((v) => stringsOf(v, out));
        return out;
      };
      for (const p of pages.filter((pg) => pg.expectedLang === 'zh-Hant')) {
        const tree = parseHTMLTree(p.html);
        const parts = collectSubtreeParts(tree);
        const title = p.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        if (title) parts.push(decodeEntities(title[1]));
        for (const m of p.html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
          try { parts.push(...stringsOf(JSON.parse(m[1]), [])); } catch { /* §7 會報 JSON-LD 解析錯誤 */ }
        }
        scan(p.rel, parts.join('\n'));
      }
      if (notFound) {
        const scanTopZhNodes = (node) => {
          if (node.attrs && node.attrs.lang === 'zh-Hant') {
            scan('404.html', collectSubtreeParts(node).join('\n'));
            return;
          }
          if (node.children) for (const c of node.children) scanTopZhNodes(c);
        };
        scanTopZhNodes(parseHTMLTree(notFound.html));
      }
    }
  }
  if (issues.length === 0) {
    pass('繁中頁與 404 繁中段落沒有非台灣用語（' + validRuleCount + ' 條規則' + (compared ? '；字表與 Neblux 那份相同' : '；本機無 Neblux，未比對字表') + '）');
  } else for (const issue of issues) fail(issue);
}

// ---------- 總結 ----------
console.log('');
console.log('=== 總結 ===');
console.log('通過 ' + passCount + ' 項，失敗 ' + failCount + ' 項。');
if (failCount > 0) {
  console.log('存在 FAIL，exit code 1。');
  process.exitCode = 1;
}
