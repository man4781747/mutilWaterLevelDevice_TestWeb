# cloud-web（mutilWaterLevelDevice_TestWeb）

雲端管理頁面：查看所有機台目前的狀況，以及搜尋歷史資料。Vue 3 + Vite。

> **這是 GitHub 公開 repo。** 寫進這裡的內容（包含 CLAUDE.md、註解、設定）都會公開。不要加入密碼、金鑰或內部資訊。

本 repo 通常位於 meta repo `multiWaterLevel-workspace` 的 `repos/cloud-web/`。系統總覽與跨 repo 規格在 `../../CLAUDE.md`、`../../specs/`。

## 在系統中的位置

- 呼叫 `repos/api-service` 的 HTTP API（⑤，`specs/cloud-api.md`），全部集中在 `src/api/index.js`：
  - `/api/device_info`、`/api/last3data`、`/api/device_waring_in_onehour`
  - `/api/data`、`/api/device_warning/<device>`
- API 以同網域的相對路徑 `/api/...` 呼叫（網頁與 API 由同一個 Nginx 以 https 提供），不寫死伺服器位址。
- 介面以 `../../specs/cloud-api.md` 為準。
- ErrorCode 位元只在 `src/constants/errorCodes.js` 定義一次（位元定義在 `../../specs/error-code.md`，API 欄位在 `../../specs/cloud-api.md`「ErrorCode 欄位（v3）」），不要在其他地方重複定義。分兩份表、依**每一列**的 `firmware_version` 選：舊布局（韌體 < 0.2.0、`'legacy'`、null）只看 byte 12～17 有寫入點的位元，名稱採韌體擴充提案的新名稱（D-128）；v3 布局（≥ 0.2.0，X-07）位置與意義同六合一，意義沒變的位元沿用舊名稱，認不得的位元顯示成未知位元，ErrorCode_13 是檢查點數值。借用位元（index 57、63）依 DeviceID 字首選名稱。有 `errorcode_hex` 就用它，沒有時只讀 `errorcode_0..6`。
- API 呼叫（`src/api/fetchJson.js`）：HTTP 429（伺服器忙碌或限流）一律顯示「伺服器忙碌中，請稍後再試」，不自動重試，由使用者重按。逾時（總覽 30 秒、歷史查詢 120 秒）當成失敗。`/api/data` 查詢失敗時是 HTTP 200 加 `result: fail`，`getHistory()` 轉成錯誤；**查詢失敗不能顯示成「沒有資料」**。
- **請求依序送，避免觸發伺服器限流**（`src/api/overview.js`、`HomePage.vue` 的 `searchHistory()`），不要改成 `Promise.all`。
- 沒有資料（`null`、−999）與時間不可信（`time_untrusted === true`，`null`／`false` 不標）的判斷只在 `src/constants/dataQuality.js`：機台卡片的電壓、訊號沒有資料顯示「無資料」；時間不可信的列在時間欄加「時間不可信」徽章，圖表上畫白底橘框的空心點（圖例一項、提示框多一行）。
- **壓力不能寫成水位、水深或測距**：儀器沒有設定校正參數時不是水位，API 分不出來。兩版都叫「壓力式讀值」並附上看得到的說明，文字只定義在 `src/constants/dataQuality.js`（`PRESSURE_NAME`、`PRESSURE_NOTE`）。CSV 欄名不改（`distance_pressure (mm)`）。
- 低電壓警示（B-17）的門檻與判斷只在 `src/constants/battery.js`：預設低於 9.2 V，可依機台覆寫；用 `/api/device_info` 的 `voltage`，沒有資料或不合理（低於 6 V，例如 0）不警示。機台卡片依連線狀態（`src/constants/connection.js`）分「電池快用完」（仍在上傳，黃底）與「電池可能已用完」（超過 3 小時沒連線，紅底）。電壓讀值未校正，門檻只供參考。
- 用錯誤過濾機台（`src/utils/errorFilter.js`、`src/components/ErrorFilter.vue`）：資料只有 `/api/device_waring_in_onehour`，畫面要寫明是 1 小時內。同名的錯誤歸成一種（`errorCodes.js` 的 `errorGroupName()`，檢查點不分編號）。這個 API 不列出沒有錯誤的機台，所以不在結果裡時要再看最新連線時間：55 分鐘內有上傳才算「沒有錯誤」，其他是「沒有錯誤資料」（`overview.js` 的 `recentUploads()`）；讀取失敗時暫停過濾，不能當成沒有錯誤。
- 測試：`npm test`（Node 內建 test runner，會跑 `test/` 底下全部的檔；含錯誤碼舊布局、歷史圖表與改版前結果相同的比對；圖表的標準答案 `test/fixtures/history-golden.json` 是改版前的程式算出來的，輸入是自編資料，不要用新程式重新產生）。
- build：WSL 的 node 跑不了 `npm run build`（`node_modules` 是 Windows 裝的，rolldown（vite 8）只有 win32 原生模組），要從 Windows 跑（例如 `cmd.exe /c "npm run build"`）；`npm test` 在 WSL 可以跑。

## 建置

- `npm ci`、`npm run dev`、`npm run build`（Node 22，見 README；版本要與 `check.yml`、`deploy.yml` 的 `node-version` 一致）。
- `npm run dev` 的 `/api` proxy 目標讀 `API_PROXY_TARGET`（`vite.config.js`）：預設值在 `.env.development`（進版控），個人覆寫寫在 `.env.development.local`（不進版控；寫在 `.env.local` 蓋不過 `.env.development`）。
- build 的輸出路徑為 `static/indexPath/...`（`vite.config.js`）。
- 部署：跑在 GCP VM 上，與 api-service 在同一台（R-12）。
  - build 的產物放進 api-service 的 `Nginx/templates/`（`index.html`、`favicon.ico`）與 `Nginx/static/`（`indexPath/`），由同一個 Nginx 提供；兩個資料夾由 api-service 的 docker-compose 掛進 Nginx 容器，換檔案不用重啟（對照 `repos/api-service/docker-compose.yml`、`Nginx/nginx/conf.d/default.conf`）。
  - 自動部署：`.github/workflows/deploy.yml`，push 到 `main` 時先跑 `check.yml`（`npm ci`、`npm test`、編譯；不通過就不部署），再 build，以 Workload Identity Federation 登入 GCP 開 IAP 通道，再用部署專用的 SSH 金鑰（VM metadata，不使用 OS Login）傳到 VM，VM 上執行 `deploy/remote-deploy.sh`。一次性設定（GCP 服務帳號、Workload Identity Federation、GitHub Secrets）見 `deploy/README.md`。專案、VM、路徑只放在 GitHub Secrets，不要寫進 repo。

## 結構

單一路由 `/`，有兩種版面，預設 classic。頁首的「試用新版」「回舊版」或網址 `?layout=a`、`?layout=classic` 切換，選擇記在 localStorage（`src/layout.js`）：

- `classic`：`src/pages/HomePage/HomePage.vue`＋`src/components/*.vue`，用 Bootstrap 與 Font Awesome（CDN，只有這一版會載入）。
- `a`（水文刻度）：`src/pages/HomePageA/HomePageA.vue`＋`src/components/a/`＋`src/styles/a.css`。不載入 Bootstrap 與外部字型；全域樣式都放在 `html.layout-a` 底下，共用類別加 `a-` 前綴。

`HomePageA` 繼承 `HomePage`（中間經過 `withPeers.js` 加上對照機台）的資料讀取、過濾、自動更新與歷史查詢，只換畫面；**這些行為只在 `HomePage` 改一次**。數值都用同一份 `src/utils/`、`src/constants/`，兩版要一致。

兩版都分兩個頁籤（`v-show` 切換，保留查詢結果）：

- 設備總覽：過濾列＋機台卡片；點卡片切到單一機器並查詢那一台。
- 單一機器（classic）：搜尋列 → 機台卡片（不含最新 3 筆）→ 資料表（可收合）→ 錯誤碼時間軸與其他圖表。
- 單一機器（a）：頁首（摘要句、切換機台）→ 站網對照（圖表，預設摺疊）→ 本機現場 → 歷史資料與明細。

a 版面的注意事項：

- 量水尺（`src/components/a/gaugeModel.js`）用 API 原值（mm）。雷達、超聲波由上往下量到水面，數字越大水位越低，尺的底端只是刻度範圍、不是河床；壓力式由下往上畫。卡片依雷達、超聲波、壓力的順序，用最近 3 筆有正常讀值的第一個；最新一筆沒讀到或讀值不可能（測距 ≤ 0）時畫紅斜線並寫明，不換成另一個感測器。
- 站網對照的對照機台：查詢規則在 `src/components/a/peerHistory.js`，和頁面的接線在 `src/pages/HomePageA/withPeers.js`（都有單元測試）。預設不選、最多 3 台、每台最多 2000 筆；一台一台查並拉開間隔，等待中可取消；結果短暫留用，按「重新讀取」會重查；圖表收起時不查。本機的查詢永遠優先：正在查的對照馬上中斷（不算失敗），本機查完再重新排隊並照樣拉開間隔；本機遇到伺服器忙碌時不查對照。
- 有 `watch` 的 computed 會在 `created()` 之前先算一次，不能用到 `created()` 才設定的實例欄位。
- 圖表游標不要用 `echarts.connect`，也不要用提示框參數裡的值：以游標所在的時間為準自己找最近的一筆（原因寫在 `ANetworkCharts.vue`）。

計算與畫面分開，改版面時計算可以沿用：

| 路徑 | 內容 |
|---|---|
| `src/api/` | API 呼叫、逾時、錯誤訊息 |
| `src/utils/` | 純計算：`overview.js`（機台清單、過濾）、`errorFilter.js`（錯誤過濾的選項）、`chartModel.js`（圖表的點、斷線、X 範圍）、`history.js`（筆數上限提示、CSV）、`chartTooltip.js`（提示框）、`format.js` |
| `src/constants/` | 門檻與對照表：連線狀態、訊號分級、低電壓、錯誤碼、資料品質 |
| `src/components/` | 畫面元件 |

- 總覽每分鐘在背景重讀（網頁不在前景或正在查歷史資料時跳過）；自動更新失敗只在頁首提示，卡片保留上一次的資料。
- 所有機台都會列出，包含測試機（`M@-` 開頭）；長時間沒連線的機台不隱藏，避免看不到「電池可能已用完」。
- 外部資料一律用 Vue 的文字插值；ECharts 提示框是 HTML 字串，內容都在 `src/utils/chartTooltip.js` 跳脫。
- 歷史資料表超過 2000 筆時只畫捲動位置附近的列（`src/components/tableWindow.js`，兩種版面共用）；圖表與 CSV 仍用全部資料，瀏覽器的「在頁面中尋找」只找得到已畫出來的列。
- 查詢的預設日期（最近 4 天）過了台灣午夜會自動換；使用者改過日期就不動。
- 「下載」的 CSV：台灣時間、API 原值不四捨五入，沒有資料（`null`、−999）留空白。
