# Tasks: 台灣極簡公車查詢 PWA 實作計畫

> **狀態**：Phase 0 ~ Phase 3 全部功能開發完成（待部署至 Vercel 進行 Phase 4 iPhone 實機驗收）

---

## Phase 0：專案初始化與 Vercel 基礎建設

- [x] **0.1 建立 Vite + React + TypeScript + Tailwind CSS 專案**
  - 設定 Google Fonts（`Newsreader`、`Inter`、`Space Mono`）與 CSS Design Tokens（依據 `design-system.md`）。
- [x] **0.2 設定 iPhone PWA (`manifest.webmanifest` & iOS Meta Tags)**
  - 設定 `display: "standalone"`、`theme_color: "#f5f4f2"`、`viewport-fit=cover` 與 App Icon。
- [x] **0.3 建立 Vercel Serverless Functions 代理層 (`/api/`)**
  - `/api/tdx-token`：自動管理與快取 TDX OAuth 2.0 Token（24h 記憶體快取）。
  - `/api/tdx/[...path]`：安全轉發 TDX API 請求，隱藏 `TDX_CLIENT_ID` / `TDX_CLIENT_SECRET`。
  - `/api/resolve-gmap`：接收 Google Maps 分享短網址，跟隨 Redirect 解析出經緯度座標與地名。
- [x] **0.4 本地環境變數與 Vercel 部署測試**
  - 建立 `.env.example`，並已透過 `.env.local` 驗證 TDX OAuth Token 取得與路線 API 回應正常。

---

## Phase 1：TDX 資料層、客製化鍵盤與核心動態頁（含環狀線修正）

- [x] **1.1 建立 IndexedDB 本地資料庫 (`idb`)**
  - 實作靜態路線、站序與站牌座標的本地快取機制（支援雙北、嘉義與公路客運，減少 API 呼叫）。
- [x] **1.2 實作客製化公車專用鍵盤**
  - 支援路線前綴快選（紅、藍、綠、棕、橘、小、幹線、F、數字 0–9、地區常用快選字）。
  - 支援一鍵切換為 iPhone 系統鍵盤（搜尋中文站名或起訖點）與縣市篩選器。
- [x] **1.3 實作路線即時動態頁**
  - 顯示去／返程切換、站序清單、到站秒數、車牌號碼與車輛位置。
  - **環狀線／總站待發修正**：整合 `NextBusTime`、`Schedule` 班表與 `A1/A2` 車機位置，正確顯示「預計 HH:MM 發車」。
- [x] **1.4 站牌互動選單**
  - 點擊站牌可收藏至分群、查看本站其他公車路線、或預留查看附近 YouBike。

---

## Phase 2：首頁自訂分群、自由排序與 YouBike 整合

- [x] **2.1 首頁分群系統（全可編輯與排序）**
  - 實作分群新增、重新命名、刪除與**調整分群順序**（包含預設「最愛」）。
  - 實作分群內「路線＋站牌」項目的新增、移除與**調整順序**。
- [x] **2.2 桌面快速開啟指定分群**
  - 支援 `/?group=<id>` URL 參數自動切換至對應分群，並提供一鍵複製直達網址，供 iOS 捷徑／書籤使用。
- [x] **2.3 設定備份與還原**
  - 實作分群設定 JSON 匯出／匯入功能。
- [x] **2.4 附近站牌與 YouBike 2.0 整合**
  - 透過瀏覽器 Geolocation 取得位置，於地圖（Leaflet + 國土測繪中心圖磚）與列表顯示附近站牌與 YouBike 2.0 即時可借／可還數。

---

## Phase 3：智慧路線規劃與 Google Maps 連結帶入

- [x] **3.1 Google Maps 分享連結解析器**
  - 支援在路線規劃頁一鍵貼上 `maps.app.goo.gl/...` 或座標，並支援 `/route?gmap=...` URL 參數（搭配 iOS 捷徑使用）。
- [x] **3.2 公車導航與即時車況排序**
  - 串接 TDX 旅運規劃 API（MaaS Routing），並於結果卡片呈現出發／抵達時間、票價與轉乘明細，依最快抵達排序。

---

## Phase 4：iPhone 實機打磨與驗收

- [ ] **4.1 iPhone Safari PWA 實機測試**
  - 驗證動態島／底部安全區間距、加入主畫面獨立 App 切換體驗、觸控滑動與拖曳流暢度。
- [ ] **4.2 TDX 配額消耗健檢**
  - 確認靜態快取與 OData `$filter` 生效，確保單日與單月流量符合預期。
