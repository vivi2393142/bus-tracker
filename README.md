<div align="center">
  <img src="./public/icons/icon.svg" alt="Bus Tracker Logo" width="72" height="72" />
  <h1>Bus Tracker — 台灣極簡公車查詢 PWA</h1>
  <p>
    <a href="https://github.com/vivi2393142/bus-tracker/actions/workflows/ci.yml">
      <img src="https://github.com/vivi2393142/bus-tracker/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
    </a>
    <a href="https://bus-tracker-lake-six.vercel.app/">
      <img src="https://img.shields.io/badge/Live%20PWA-Vercel-17161a?style=flat" alt="Live PWA" />
    </a>
  </p>
</div>

專為 **iPhone Safari PWA** 設計的台灣跨縣市公車即時動態與 YouBike 查詢應用。零廣告、無多餘雜訊，採用 Quiet-Luxury 編輯排版美學，並以單一 Vercel 平台零成本託管。

* **線上網址**：[https://bus-tracker-lake-six.vercel.app/](https://bus-tracker-lake-six.vercel.app/)

---

## 核心特色

- **iPhone 獨立 App 體驗**：透過 Safari「加入主畫面」以 `standalone` 模式開啟，上滑多工為獨立 App，支援 `/?group=<id>` 桌面一鍵開啟指定分群。
- **全自由自訂分群**：所有分群（包含「最愛」）與站牌皆可自由調整順序與編輯，資料存於本地 IndexedDB（支援 JSON 匯出備份）。
- **客製化公車專用鍵盤**：內建紅、藍、綠、棕、橘、小、幹線、F、數字與常用快選前綴，並可一鍵切換為系統中文鍵盤；支援雙北、嘉義與公路客運。
- **環狀線發車時間修正**：整合 TDX 預估到站（`NextBusTime`）、時刻表（`Schedule`）與車機即時位置，解決環狀線在總站待發時看不到發車時間的問題。
- **TDX 極省流量架構**：靜態路線與站序快取於本地 IndexedDB，動態查詢使用 OData `$filter` 精準過濾；Serverless 代理層自動快取 24 小時 Token。

---

## 本地開發啟動指南

### 1. 安裝相依套件
```bash
npm install
```

### 2. 設定 TDX API 金鑰
前往 [TDX 運輸資料流通服務平臺](https://tdx.transportdata.tw/) 註冊會員並建立應用程式，取得 `Client ID` 與 `Client Secret`。

複製範本建立本地環境變數檔（此檔案已被 `.gitignore` 忽略，不會上傳至 Git）：
```bash
cp .env.example .env.local
```
編輯 `.env.local` 填入你的金鑰：
```env
TDX_CLIENT_ID=你的_TDX_CLIENT_ID
TDX_CLIENT_SECRET=你的_TDX_CLIENT_SECRET
```

### 3. 啟動本地開發伺服器
```bash
npm run dev
```
打開瀏覽器前往 `http://localhost:5173`（建議使用瀏覽器開發者工具切換成 iPhone 手機版檢視）。

### 4. 類型檢查與建置驗證
```bash
npm run build
```

---

## 部署至 Vercel（免費託管）

本專案採用 Vercel 單一平台同時託管前端靜態頁面與 `/api/*` Serverless Functions：

1. 將此專案推送至你的 GitHub Repository。
2. 至 [Vercel](https://vercel.com/) 匯入該 GitHub 專案（Framework Preset 選擇 **Vite**）。
3. 在 Vercel 專案的 **Settings → Environment Variables** 新增以下兩個變數：
   - `TDX_CLIENT_ID`
   - `TDX_CLIENT_SECRET`
4. 點擊 **Deploy** 即可完成上線。

---

## iPhone 安裝為獨立 App（PWA）

1. 使用 iPhone **Safari** 開啟你部署好的 Vercel 網址。
2. 點擊底部工具列的 **「分享」圖示** → 選擇 **「加入主畫面」**。
3. 從桌面圖示開啟後，即為無網址列、獨立於 Safari 之外的 App 體驗。

> **小技巧（桌面一鍵直達特定分群）**：
> 在瀏覽網址後方加上 `?group=<分群ID>`（例如 `?group=work` 或 `?group=home`），再透過 iOS「捷徑」或 Safari 加入主畫面，即可在桌面建立「一鍵打開上班／下班公車」的專屬按鈕。

---

## 專案目錄與文件索引

- [`api/`](./api)：Vercel Serverless Functions（TDX OAuth Token 快取、API 安全代理、Google Maps 短網址座標解析）
- [`src/`](./src)：React + TypeScript 前端程式碼與 IndexedDB 資料層
- [`docs/architecture.md`](./docs/architecture.md)：系統架構與技術選型決策
- [`docs/prd.md`](./docs/prd.md)：產品需求規格書
- [`docs/design-system.md`](./docs/design-system.md)：Quiet-Luxury 色彩與字體設計規範
- [`docs/tasks.md`](./docs/tasks.md)：開發階段與進度追蹤清單
- [`AGENTS.md`](./AGENTS.md)：AI Coding Agent 開發規範
