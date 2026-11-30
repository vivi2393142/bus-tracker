<div align="center">
  <img src="./public/icons/icon.svg" alt="Bus Tracker Logo" width="72" height="72" />
  <h1>Bus Tracker</h1>
  <p>專為 iPhone Safari PWA 設計的台灣公車即時動態與 YouBike 查詢應用</p>
</div>

---

## 畫面預覽

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="./docs/screenshots/home.png" alt="首頁自訂分群" width="240" /><br />
        <sub>首頁自訂分群</sub>
      </td>
      <td align="center">
        <img src="./docs/screenshots/route.png" alt="路線即時動態" width="240" /><br />
        <sub>路線即時動態</sub>
      </td>
    </tr>
  </table>
</div>

## 功能特色

- 自訂分群與排序：所有分群與站牌皆可拖曳調整順序，支援 JSON 匯出與還原
- 公車專用鍵盤：內建紅藍綠棕橘、幹線與數字快選，可切換系統鍵盤輸入站名
- 即時路線動態：垂直線軸標示公車位置與車號，支援下拉更新與每 20 秒自動刷新
- 離你最近站牌：自動定位並捲動至最近站牌，滑離時可一鍵跳回
- 時刻表與動態地圖：查看路線發車時刻，並於地圖追蹤即時車輛座標
- 站牌整合操作：一鍵收藏、查詢同站其他公車、開啟 Google Maps 位置或步行導航
- 附近站牌與 YouBike：依目前位置顯示周邊站牌與即時可借可還車數
- 路線規劃：串接 TDX 旅運規劃，支援貼上 Google Maps 地點或導航分享連結
- iPhone PWA：支援跟隨系統深色模式、獨立視窗執行與分群直達網址

## iPhone 安裝與使用

1. 使用 iPhone Safari 開啟站點 → 分享 → 加入主畫面
2. 若後端已設定存取權限，首次開啟時依畫面指示完成登入或密碼驗證即可
3. 桌面直達分群：於編輯分群頁面複製專屬連結，搭配 iOS 捷徑即可一鍵開啟指定分群

## Tech Stack

- Frontend: React, Vite, TypeScript, Tailwind CSS, Leaflet, IndexedDB
- Serverless Proxy: Vercel Functions
- Data & Map: 交通部 TDX 平台, CartoDB 圖磚

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Environment Variables

- `TDX_CLIENT_ID` (required)
- `TDX_CLIENT_SECRET` (required)
- `GOOGLE_CLIENT_ID` (optional, for Google OAuth)
- `GOOGLE_CLIENT_SECRET` (optional, for Google OAuth)
- `ALLOWED_EMAILS` (optional, comma-separated whitelist)
- `APP_ACCESS_KEY` (optional, simple passcode fallback)
