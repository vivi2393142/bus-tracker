<div align="center">
  <img src="./public/icons/icon.svg" alt="Bus Tracker Logo" width="72" height="72" />
  <h1>Bus Tracker — 台灣公車查詢 PWA</h1>
  <p>
    <a href="https://github.com/vivi2393142/bus-tracker/actions/workflows/ci.yml">
      <img src="https://github.com/vivi2393142/bus-tracker/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
    </a>
  </p>
  <p>專為 iPhone Safari PWA 設計的台灣跨縣市公車動態與 YouBike 查詢應用。</p>
</div>

---

## 介面與功能

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="./docs/screenshots/home.png" alt="首頁自訂分群" width="240" /><br />
        <sub><b>首頁自訂分群</b>（可自由排序、下拉更新）</sub>
      </td>
      <td align="center">
        <img src="./docs/screenshots/route.png" alt="路線即時動態" width="240" /><br />
        <sub><b>路線即時動態</b>（垂直線軸、車號標記、時刻表）</sub>
      </td>
    </tr>
  </table>
</div>

### 核心功能
- **自訂分群與排序**：所有分群（含「最愛」）與站牌皆可新增、重新命名、刪除與調整順序，支援 JSON 匯出／匯入備份。
- **公車專用鍵盤**：內建紅、藍、綠、棕、橘、小、幹線、F、數字與常用前綴，可一鍵切換為系統鍵盤輸入中文站名；支援雙北、嘉義與公路客運。
- **路線即時動態**：
  - 右側垂直線軸直接標示公車位置與車號，每 20 秒自動更新並支援下拉更新。
  - 自動標註「離你最近」站牌並捲動定位，滑離時可一鍵跳回。
  - 內建**時刻詳細資訊**、**路線動態地圖（含即時公車座標）**，並修正**環狀線**總站待發時間顯示。
- **站牌動作與 Google Maps 連動**：點擊站牌可收藏至分群、查詢同站其他公車、查看附近 YouBike，或直接開啟 Google Maps 位置與步行導航。
- **附近站牌 & YouBike 2.0**：依 GPS 顯示附近公車站牌與 YouBike 即時可借／可還數，地圖支援放大／縮小。
- **路線規劃**：串接 TDX 旅運規劃，支援貼上 Google Maps 地點或導航分享連結（自動解析起訖點座標）。
- **iPhone PWA 體驗**：支援深色模式（跟隨系統）、Safari 加入主畫面獨立執行，以及 `/?group=<id>` 直達指定分群。

---

## iPhone 安裝與使用

1. 以 iPhone **Safari** 開啟部署網址 → 點擊底部 **分享** → **加入主畫面**。
2. 若後端有設定 `APP_ACCESS_KEY`，首次開啟輸入密碼一次即可記住於本機（或直接以 `/?key=密碼` 開啟）。
3. **桌面直達特定分群**：至分群「編輯」頁面複製專屬連結（`/?group=<id>`），搭配 iOS「捷徑」或 Safari 書籤即可一鍵開啟指定分群。

---

## 本地開發與部署

### 技術棧
- **前端**：React + Vite + TypeScript + Tailwind CSS（`vite-plugin-pwa`、Leaflet、IndexedDB）
- **後端代理**：Vercel Serverless Functions（`/api/tdx`、`/api/tdx-token`、`/api/resolve-gmap`）
- **資料來源**：交通部 TDX 平台、內政部國土測繪中心圖磚

### 本地啟動
```bash
npm install
cp .env.example .env.local   # 填入 TDX_CLIENT_ID 與 TDX_CLIENT_SECRET
npm run dev
```

### Vercel 環境變數
- `TDX_CLIENT_ID`（必填）
- `TDX_CLIENT_SECRET`（必填）
- `APP_ACCESS_KEY`（選填，設定後僅允許持金鑰者呼叫 `/api/*`）

---

## 專案文件
- [`docs/architecture.md`](./docs/architecture.md) · [`docs/prd.md`](./docs/prd.md) · [`docs/design-system.md`](./docs/design-system.md) · [`docs/tasks.md`](./docs/tasks.md)
