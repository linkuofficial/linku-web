# TASK: seo-fasti-copy-alignment（v2）
狀態: review（M1 實作完成，待跨家族審查）
建立: 2026-12-02 ｜ v1 秘書層: Antigravity (Gemini) ｜ v2＋實作: Claude Opus 5.5
Repo: web
Base: main (dbf28d7)
Required verification: node scripts/check.mjs ＋ 本機 http 三語實看（＋proof／proof-dynamics／ux-interaction 三支測試）
風險等級: 中（文案＋check.mjs；不動 vercel.json／.vercelignore）

> 總藍圖：`D:\LINKU\docs\tasks\2026-12-02-linku-architecture-seo-brand-integration.md`（v2，D1–D14）。v1 的寫法被 v2 取代，差異：Fasti 連結改連今天就存在的語系首頁（繁中 `/`、英文與日文 `/en/`），不連 v1 的 `/zh/`；Fasti 卡片排第 03、控制研究維持 02；Details 標籤改「公開專案」；台灣用語護欄改用共用字表而不是自寫清單。
> 文案來源：`D:\LINKU\linku-company-facts.md`（2026-12-02 版：About 段落、Project card copy、Structured data contract）。

## 目標
母站正式納入並連結 Fasti、Organization 實體照三站契約、修台灣用語，並加機器護欄。

## 範圍（已做）
1. 九頁 Organization JSON-LD：`logo` 改 `ImageObject` `https://linku.tech/assets/icon-512.png`（512×512）；`sameAs` 加 `https://fasti.linku.tech/`，Neblux 網址補結尾斜線。`@id` 原本就是 `#org`。
2. 三語首頁 Work 加 03 Fasti（文案照 facts「Project card copy」），01 Neblux、02 控制研究不動。
3. 三語 About 第三段與 Details 照 facts；`ja/` 新段落加 HTML 註解「AI 翻訳、ネイティブ校正待ち」。
4. `zh/index.html`「閉環控制」→「閉迴路控制」。
5. `&text=` 用 `node scripts/sync-font-text.mjs` 同步；`sitemap.xml` 九個 `<lastmod>` → 2026-12-02。
6. 新增 `llms.txt`（英文，內容取自 facts），登錄 §13 `PUBLIC_ROOT_FILES`。
7. `scripts/check.mjs` ＋ `AGENTS.md`：
   - §7 加三站實體契約：`@id`＝`https://linku.tech/#org`、`logo`＝`ImageObject` `icon-512`（512×512）、`sameAs`（必為陣列）含 Neblux 與 Fasti、不含 Instagram、任何頁面不得出現 `linku.tech/#organization`、`assets/icon-512.png` 要存在。
   - 新 §14 台灣用語：`scripts/zh-tw-terms.json`＝Neblux／Fasti 共用字表原樣複製；驗證字表結構、非空 `rules` 與正則可編譯且無控制字元；掃 zh 三頁（可見文字、title、meta content、aria-label／title／alt、JSON-LD 字串）與 404 最外層 `lang="zh-Hant"` 段落（含屬性且不重複掃巢狀子元素），排除 `<link>`（含 `&text=`）；例外以全文位置對照檢查 `context`（支援任意長度片語）且錯誤摘要不截斷代理對；本機讀得到 `../Neblux/config/zh-tw-terms.json` 時比對內容，不同或損毀即 FAIL。例外寫在字表 exceptions，`file` 用 `web/<路徑>`。
   - `AGENTS.md` 同步補列 §14 檢查規則說明。

## 邊界
- 不動 `vercel.json`、`.vercelignore`、`assets/render.js`、`assets/main.js`、`assets/styles.css`、`404.html`。
- 不 commit、不 push、不部署。

## 驗收條件
- [x] `node scripts/check.mjs` 全 PASS（32 項）。
- [x] `proof.test.cjs`、`proof-dynamics.test.cjs`、`ux-interaction.test.cjs` 全過。
- [x] 改 check.mjs 後做變異測試並還原；`grep -P '[\x00-\x08]'` 無控制字元。
- [x] 本機 http（`python -m http.server 8081 --directory D:/LINKU/web`）實看三語首頁 Work、About、手機寬度 About Details；主控台零錯誤。
- [x] 三語頁面文案與 facts 一致。

## Questions
- （無；日文母語校稿屬總 brief QD）

## HANDOFF
- Branch: `main` 工作樹（未建分支、未 commit；凜空要 commit 時建議開 `feat/seo-fasti-entity`）。
- Summary: 見「範圍（已做）」。檔案：9 個 `index.html`、`sitemap.xml`、`scripts/check.mjs`、`AGENTS.md`（新增 §14 條文）；新增 `llms.txt`、`scripts/zh-tw-terms.json`。
- Verification（2026-12-02，Claude + Antigravity M1-R 修補重驗）：
  - `scripts/zh-tw-terms.json` 查驗（F1）：SHA-256 `10acb01cf1e31c9a131af2c139a6cdcac6c31ebeb21339769b4dd807c0dccdf2` 與 `../Neblux/config/zh-tw-terms.json` 逐位元組一致；297 條規則、4 筆例外（無 `web/` 例外）、0 個壞正則、0 個控制字元（`scripts/check.mjs` 亦同）。
  - M1-R 修補後重驗（Antigravity）：
    - `node scripts/check.mjs` → 通過 32 項、失敗 0 項（exit 0；§14 297 條規則、字表與 Neblux 一致）。
    - `node scripts/proof.test.cjs` → `proof stats: PASS`。
    - `node scripts/proof-dynamics.test.cjs` → `proof dynamics: PASS — published PID 2.90 s, model-based 1.23 s; matrix 48 scenarios, model-based faster in 46`。
    - `node scripts/ux-interaction.test.cjs` → `UX interactions: PASS (paused input, global/local controls, reduced-motion changes, idle cursor, 60/120/144 Hz)`。
    - M1-R 對抗性變異測試（隔離複本測試後清除）：F3 `sameAs` 非陣列字串與純字串 `logo` 皆明確 FAIL 不崩潰；F2 超過 25 字元的 `e.context` 僅豁免匹配片語並仍抓出同頁第二處未豁免「數據」；F4 `null` 字表與壞正則 `[` 皆明確 FAIL 且跑完總結；F5 `404.html` 巢狀 `lang="zh-Hant"` 僅報 1 筆「數據」且抓出 `aria-label="網絡首頁"`（§14 恰好 FAIL 2 項）。
  - 前輪實看（Claude，九頁 HTML 文案／排版未再更動）：EN／ZH／JA 首頁第三張卡片完整、版面與前兩張一致；ZH About 第 4 段（正文第 3 段）與「公開專案 Neblux ↗ · Fasti ↗」；EN About 在 375 寬正常；`document.fonts.check` 確認 Noto Sans TC 涵蓋新字。
- Remaining risks:
  - 面板瀏覽器的 rAF 會被節流，截圖只用來看排版，針床協調沒有重新錄影；已確認 render.js 依 DOM 量測章節，理論上不受影響。
  - 正式站的 CSP（`vercel.json`）沒有在本機模擬；本批沒有新增外部資源或 inline script，風險低。
  - `llms.txt` 經 Vercel 的 Content-Type 沒有實測（預期 `text/plain`）。

## Review（審查層填；用與實作層不同的模型家族）
> 原樣備份：`D:\LINKU\tmp\2026-12-02-seo-m1-r-web-review.md`（獨立唯讀子代理 `97826986-9683-4620-8f33-9b2b13634706`，packet-only 隔離確認）

- **Reviewer**: Gemini (Antigravity / pro)
- **模式**: ②＋③（測試互寫＋對抗性驗證；只讀審查包內之 brief＋diff＋`web/AGENTS.md`）
- **觸發原因**: `scripts/check.mjs` 新增機器護欄（§14 繁中台灣用語、§13 公開清單）與跨站實體契約（§7）；屬三站結構化資料與品質護欄變更
- **Verdict**: `fix-needed`

### 合規與邊界檢查摘要
- **強制交叉路徑**：本次 diff 未更動 `vercel.json`、`.vercelignore`、`404.html`、`assets/render.js`、`assets/main.js`、`assets/styles.css` 或其他 repo 強制路徑，未違反 `web/AGENTS.md` 與容器規則的強制路徑管制。
- **brief 邊界**：工作樹未出現越界檔案修改，亦無 commit／push／部署操作（唯 `web/AGENTS.md` 有 1 行補註未寫入 brief 範圍與 HANDOFF，見 Finding 5）。
- **驗證門檻與審查盲區**：
  - 依本輪審查限制未執行本機命令與瀏覽器實看；僅依審查包靜態檢查，HTML 九頁 JSON-LD、三語 Work 03／About 文字與連結（繁中連 `/`、英日連 `/en/`、`ja/` 加校正註解）、`zh/index.html`「閉迴路控制」、`sitemap.xml` 九個 `<lastmod>`、`llms.txt` 及 §13 登錄、CJK `&text=` 子集更新均與 brief 範圍相符。
  - **無法從本包獨立驗證項目**（審查風險聲明）：(1) `scripts/zh-tw-terms.json` 被排除於審查包外（見 Finding 1）；(2) `D:\LINKU\linku-company-facts.md` 不在包內，無法逐字核對文案是否 100% 等同 `facts` 原文；(3) `scripts/check.mjs` 僅提供 diff 片段，未包含 `textOf`、`parseHTMLTree`、`§13` 全文，故無法排除 `textOf` 對 `<title>` 重複掃描或漏抓特定節點的可能性。

### 獨立驗收測試設計（依 brief 規格獨立撰寫）

```js
// 依 brief 目標、範圍與驗收條件寫出（不假設實作細節）
// 1. 審查包與交付完整度：working tree 所有本任務新增/修改檔案（含 scripts/zh-tw-terms.json）皆應納入審查驗證；
//    check.mjs 本身及字表正則不得含有 [\x00-\x08] 控制字元，且所有 find 正則皆可編譯。
// 2. 九頁 JSON-LD 三站實體契約：9 個 index.html 皆只有 1 個 Organization JSON-LD，
//    @id === 'https://linku.tech/#org'、無任何頁面殘留 'linku.tech/#organization'、
//    logo 為 ImageObject 且 url === 'https://linku.tech/assets/icon-512.png'、width === 512、height === 512、
//    assets/icon-512.png 存在、sameAs 含 GitHub + Neblux('/') + Fasti('/') 且不含 Instagram；
//    傳入錯誤型別（例如 sameAs 為字串、logo 為字串或錯誤尺寸）時 check.mjs 應明確 FAIL 而非崩潰或放行。
// 3. 三語頁面與 Fasti 連結／文案：EN/ZH/JA 首頁 Work 皆為 01 Neblux、02 控制研究、03 Fasti；
//    EN/JA 連 https://fasti.linku.tech/en/、ZH 連 https://fasti.linku.tech/；
//    zh/index.html 不含「閉環控制」；ja/index.html 與 ja/about/index.html 含「AI 翻訳、ネイティブ校正待ち」；
//    CJK 四頁更改文案之新字皆包含於 Google Fonts &text=；sitemap.xml 9 個 <lastmod> 為 2026-12-02。
// 4. llms.txt 與部署範圍：llms.txt 內容為英文、無對外禁用承諾、Fasti 連結指向實際存在路徑；
//    check.mjs §13 同時將 llms.txt 歸為公開檔、scripts/zh-tw-terms.json 歸為 .vercelignore 排除檔。
// 5. check.mjs §14 台灣用語護欄對抗測試：
//    - zh/ 三頁可見文字、<title>、meta content、aria-label/title/alt、JSON-LD 字串與 404.html zh-Hant 段落
//      若含非台灣用語皆應 FAIL；<link href="...&text=..."> 不得誤報。
//    - 字表 exceptions（file 為 'web/<路徑>'）若 context 為完整詞句（>18 字元）仍應正確豁免，且不豁免同頁他處違規。
//    - 字表為 null／缺 rules／壞正則時，§14 應明確 FAIL 而不應靜默 PASS 或讓整個 check.mjs 崩潰。
```

### Findings（依嚴重度排序）

#### 1. [High] 審查包遺漏本次核心交付檔案 `scripts/zh-tw-terms.json`
- **檔案**：`scripts/zh-tw-terms.json`（見審查包 `PACKET PROVENANCE` → `Excluded paths`）
- **行為**：審查包範圍漏列 `scripts/zh-tw-terms.json`，使該檔在 `Excluded paths present in the working tree but NOT in this packet` 中被過濾掉。
- **觸發條件**：凡依賴本審查包對 `2026-12-02-seo-fasti-copy-alignment` 進行跨家族審查時，皆會發生交付物與審查標的缺漏。依審查包聲明（*If any excluded path looks like it belongs to the brief under review, treat that as a finding*）與 brief「範圍 #7」、「HANDOFF Summary」，`scripts/zh-tw-terms.json` 是本任務明確新增的規則檔，`check.mjs` §14 直接讀取其 `rules[].find` 與 `exceptions[]`，缺少此檔即無法驗證規則格式、正則安全性、是否含有字面控制字元，以及是否為 `web/` 寫入例外條目。
- **獨立驗收測試**：
  ```js
  // 重新產包時應將 scripts/zh-tw-terms.json 納入 path scope，並驗證：
  // 1. JSON 格式合法且包含 rules（非空陣列）與 exceptions（陣列）；
  // 2. 每條 rules[i].find 皆可通過 new RegExp(r.find, 'gu') 且不含 [\x00-\x08]；
  // 3. 若本機存在 ../Neblux/config/zh-tw-terms.json，兩份內容一致；
  // 4. 審查包 Excluded paths 不得出現本任務 brief 新增／修改的檔案。
  ```
- **信心註記**：高信心（直接載明於審查包 `PACKET PROVENANCE` 第 55–60 行與 brief 第 86、104 行）。

#### 2. [High] `scripts/check.mjs` §14 例外比對窗口僅取 `±8` 字元，長 `context` 會靜默失效
- **檔案**：`scripts/check.mjs`（§14，diff 第 467–476 行）
- **行為**：`exempt(rel, ruleId, text)` 以 `text.includes(e.context)` 判斷是否豁免，但第 474 行傳入的 `context` 僅截取 `text.slice(Math.max(0, at - 8), at + m[0].length + 8)`（總長上限為 `16 + 命中詞長度` 個 UTF-16 code units）。
- **觸發條件**：當 `scripts/zh-tw-terms.json` 的 `exceptions` 針對 `web/<路徑>` 登記了超過「命中詞前後各 8 字元」的片語或引文作為 `e.context`（例如 2 字違規詞搭配 20 字照錄引文），`context.includes(e.context)` 必定回傳 `false`，造成合法例外靜默失效、護欄誤報 FAIL；此外若 `at - 8` 或 `at + len + 8` 切到非 BMP 字元（surrogate pair）中間，亦可能截斷成孤立代理字元。
- **獨立驗收測試**：
  ```js
  // Given: zh/about/index.html 含照錄引文「……引用原著：「以網絡架構傳遞數據封包進行測試」……」
  //        zh-tw-terms.json 的 exceptions 加入：
  //        { "file": "web/zh/about/index.html", "rule": "<數據規則id>", "context": "以網絡架構傳遞數據封包進行測試" }
  //        （該 context 長 15 字，從「數據」往前只有 7 字，但若改寫為 19 字以上完整句子即超出 ±8 視窗）
  // When: 執行 node scripts/check.mjs
  // Expect: 符合該完整引文位置的「數據」應被豁免；同頁不在該引文內的「數據」仍應 FAIL。
  // Failure mode: 若 e.context 長度 > 16 + m[0].length（例如前後各取 10 字），現行實作必然誤判為未豁免而 FAIL。
  ```
- **信心註記**：高信心（直接由 diff 第 467–476 行邏輯推導可重現）。

#### 3. [Medium] `scripts/check.mjs` §7 對 `Organization.logo` 契約驗證過鬆，且 `sameAs` 為非陣列真值時會拋出未捕獲例外崩潰
- **檔案**：`scripts/check.mjs`（§7，diff 第 399–412 行）
- **行為**：
  1. 第 411–412 行只取 `typeof org.logo === 'string' ? org.logo : org.logo && org.logo.url` 比對 `ORG_LOGO`，未檢查 `org.logo` 是否為物件、`@type === 'ImageObject'`、`width === 512` 與 `height === 512`。
  2. 第 399、406 行雖有檢查 `Array.isArray(org.sameAs)`，但第 408 行卻寫 `(org.sameAs || []).some(...)` 而未檢查 `Array.isArray(org.sameAs)`。
- **觸發條件**：
  1. 任一頁面若把 `logo` 退化寫成 `"logo": "https://linku.tech/assets/icon-512.png"`（純字串），或寫成 `{ "url": "https://linku.tech/assets/icon-512.png", "width": 64, "height": 64 }`（缺 `@type` 或尺寸不符），§7 皆會通過。
  2. 任一頁面若把 `sameAs` 誤寫為單一字串（如 `"sameAs": "https://github.com/linkuofficial"`）或物件，`check.mjs` 在第 408 行直接拋出 `TypeError: (org.sameAs || []).some is not a function`，使腳本中斷而無法執行 §8–§14 與總結。
- **獨立驗收測試**：
  ```js
  // Case A (logo 契約未檢查 ImageObject 與 512x512):
  // Given: index.html 將 logo 改為 "https://linku.tech/assets/icon-512.png" 或 { "@type": "ImageObject", "url": "https://linku.tech/assets/icon-512.png", "width": 128, "height": 128 }
  // Expect: §7 應 FAIL。
  // Actual: 現行實作 PASS。

  // Case B (sameAs 型別錯誤路徑):
  // Given: index.html 將 sameAs 改為 "https://instagram.com/neblux.world"（字串而非陣列）
  // Expect: §7 記錄 fail issue 後繼續完成後續檢查並正常輸出總結，exit 1。
  // Actual: 現行實作於第 408 行拋出 TypeError 崩潰中止。
  ```
- **信心註記**：高信心（直接見 diff 第 399–412 行）。註：因 `linku-company-facts.md` 不在審查包內，對比對象為本 brief 範圍 #1（明定 `ImageObject` 512×512）與 §7 第 412 行錯誤訊息。

#### 4. [Medium] `scripts/check.mjs` §14 對髒／空字表（`null`、缺 `rules`、壞正則）缺乏防禦，極端情形下會靜默 PASS 或整支腳本崩潰
- **檔案**：`scripts/check.mjs`（§14，diff 第 449–466、507–509 行）
- **行為**：
  1. 若 `scripts/zh-tw-terms.json` 內容為 JSON `null` 或 `false`，`JSON.parse` 不會丟錯，第 456 行 `if (table)` 被略過（連 Neblux 比對也略過），`issues` 保持空陣列，第 508 行回報 **PASS（0 條規則）**。
  2. 若 `table` 為 `{}` 或 `table.rules` 非陣列或內含語法錯誤的 `r.find`，第 466 行 `table.rules.map(... new RegExp(...))` 直接拋出未捕獲 `TypeError`／`SyntaxError` 中斷執行。
  3. 第 461–462 行若本機 `../Neblux/config/zh-tw-terms.json` 存在但為壞 JSON，`other` 會被設為 `null`，進而報出「內容不同：共用字表改了要 Neblux、Fasti、web 三份一起改」，掩蓋 Neblux 端 JSON 損壞的事實。
- **獨立驗收測試**：
  ```js
  // Case A: 暫將 scripts/zh-tw-terms.json 設為 "null" -> 執行 node scripts/check.mjs
  // Expect: §14 應 FAIL（字表格式無效）。Actual: §14 回報 PASS（0 條規則）。
  // Case B: 暫將 scripts/zh-tw-terms.json 設為 "{}" 或含 "find": "[" -> 執行 node scripts/check.mjs
  // Expect: §14 記錄 fail issue，其餘章節與總結正常執行。Actual: 腳本中斷崩潰。
  ```
- **信心註記**：高信心（直接見 diff 第 449–466、507–509 行）。

#### 5. [Low] `404.html` 繁中掃描漏掃屬性且遇巢狀 `lang="zh-Hant"` 會重複報錯；`web/AGENTS.md` 修改未列入 brief 紀錄
- **檔案**：
  - `scripts/check.mjs`（§14，diff 第 501–505 行）
  - `AGENTS.md`（`web/AGENTS.md`）與 `docs/tasks/2026-12-02-seo-fasti-copy-alignment.md`
- **行為與觸發條件**：
  1. `404.html` 的掃描（第 502–504 行）只對 `node.attrs.lang === 'zh-Hant'` 節點呼叫 `scan('404.html', textOf(node))`：若繁中區塊內含巢狀 `lang="zh-Hant"` 子元素，同一錯誤會被重複掃描與報錯；且該節點內若有 `aria-label`、`title`、`alt` 等屬性含非台灣用語（例如無障礙連結標籤），不會被掃到（與 `zh/` 三頁掃描 `SCANNED_ATTRS` 的規則不一致）。
  2. Working tree 修改了 `web/AGENTS.md`（第 152 行新增 §14 規則說明），雖屬合理文件同步且未違反 brief 邊界，但 brief「範圍（已做）」與「HANDOFF Summary」漏列 `AGENTS.md`。
- **獨立驗收測試**：
  ```js
  // Given: 404.html 加入 <section lang="zh-Hant"><a href="/zh/" aria-label="網絡首頁"><span lang="zh-Hant">數據</span></a></section>
  // Expect: (1)「數據」只回報 1 筆；(2) aria-label 中的「網絡」應被 §14 抓出。
  // Actual:「數據」重複回報 2 筆；aria-label 的「網絡」未檢出。
  ```
- **信心註記**：高信心（直接見 diff 第 128、144–152、501–505、770–806 行）。

### 實際讀取檔案清單
- `D:\LINKU\tmp\2026-12-02-seo-m1-web-packet.txt`

## 裁決（凜空）
- 2026-12-02 Q1=A（`llms.txt` 納入）。v2 由 Claude 依凜空同日授權代定（見總 brief）。
- 2026-12-02 M1-R 產出 `fix-needed`；凜空回覆「該做的擬直接做」，授權 Antigravity 直接完成 F1–F5 修補與重驗（待授權 commit）。
