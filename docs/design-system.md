# Design System: Quiet-Luxury Editorial Mobile UI

本設計規範改編自根目錄 [style.md](../style.md) 的 **Editorial-restraint, quiet-luxury** 美學，將原本針對桌面版 SaaS 的設計語言，精準轉化為適合 **iPhone 單手操作、極簡無雜訊** 的公車查詢 PWA。

---

## 1. 核心視覺原則 (Visual Philosophy)

- **極致克制與呼吸感**：反對傳統交通 App 滿版深色塊、螢光綠與廣告穿插的擁擠感。以大量留白、細緻分隔線與高對比字體層級，讓通勤資訊像精品雜誌一樣清晰易讀。
- **單一強調色紀律**：全站僅使用一個飽和強調色（深酒紅 Oxblood `#8a2233`），嚴格限制只出現在關鍵觸發點（即將進站倒數、當前選中分群指示線、主要 CTA 按鈕、Eyebrow 小標），其餘一律保持中性色階。
- **零干擾元素**：不使用漸層（No gradients）、不使用第二種強調色、不使用多餘背景圖片或發光特效（No glow）。

---

## 2. 色彩系統 (Color Tokens)

| Token 名稱 | 色碼 | 用途說明 |
| :--- | :--- | :--- |
| `--bg-ground` | `#f5f4f2` | **Cool Porcelain Off-White**（帶冷調的瓷白底色，非暖象牙白），作為全站主背景。 |
| `--bg-surface` | `#ffffff` | 卡片表面、底部導覽膠囊、公車鍵盤底板。 |
| `--ink-primary` | `#17161a` | **Near-Black**，路線名稱、站牌主標題、主要數字。 |
| `--ink-muted` | `#6b6a72` | 次要資訊（往某方向、距離公尺數、更新時間、副標題）。 |
| `--border-hairline` | `#e3e1dd` | 1px / 0.5px 細緻分隔線、輸入框邊線。 |
| `--accent-oxblood` | `#8a2233` | **唯一強調色（Deep Claret / Oxblood）**：即將進站（≤ 3 分鐘 / 進站中）、當前分群底線標記、主 CTA 按鈕、Eyebrow 標籤。 |
| `--status-neutral` | `#ededeb` | 一般倒數膠囊底色（> 3 分鐘或尚未發車時使用，保持視覺安靜）。 |

---

## 3. 字體系統 (Three-Face Typography)

透過「字體家族對比 ＋ 字重 ＋ 級距」建立層級，而非依賴花俏的顏色：

1. **Display Serif — `Newsreader`**
   - 用途：頁面主標題（如首頁「我的乘車」、路線頁大標題、Empty State 主標）。
   - 風格：Medium (500)、緊緻字距（`-0.02em`），展現設計感與編輯雜誌質感。
2. **Grotesk Sans — `Inter`（搭配系統繁中黑體 `PingFang TC`）**
   - 用途：所有 UI 控制項、站牌名稱、方向副標題、按鈕與導覽列。
3. **Monospace — `Space Mono`**
   - 用途：**嚴格限定**於大寫 Eyebrow 微標籤（如 `LIVE · TAIPEI`、`UPDATED 15:04`）、公車路線編號、車牌號碼與到站倒數時間（等寬數字確保倒數更新時版面不跳動）。

---

## 4. 形狀與陰影語言 (Shape & Elevation)

- **圓角規範**：
  - 按鈕與標籤膠囊：`8px`（`rounded-lg`），維持俐落平坦感，避免過度圓潤的氣泡感。
  - 卡片容器：`12px`（`rounded-xl`）。
- **招牌「Embedded UI」多層柔陰影（無硬邊框）**：
  卡片不使用粗重邊框，而是透過三層細緻陰影浮於瓷白底色之上：
  ```css
  box-shadow:
    0 2px 3px -1px rgba(0, 0, 0, 0.08),
    0 0 0 0.5px rgba(23, 22, 26, 0.10),
    inset 0 1px 0 rgba(255, 255, 255, 0.9);
  ```

---

## 5. 手機版介面佈局規範 (Mobile PWA Layout)

- **頂部區域（Floating Chrome）**：
  - 極簡 Monospace 狀態列（目前定位城市與最後更新時間）。
  - 膠囊型白色搜尋列（點擊喚出「客製化公車鍵盤」）。
  - 橫向可滑動的分群標籤列（選中項下方有 `2px` `#8a2233` 強調底線，右側提供「編輯／排序」入口）。
- **公車動態卡片**：
  - 左側：等寬字體的到站時間膠囊（一般狀態為中性白底細框；`進站中` 或 `≤ 3 分` 轉為 `#8a2233` 酒紅底白字，一眼抓出重點）。
  - 中間：路線編號（`Space Mono` 粗體）＋ 往某方向（`#6b6a72`）＋ 站牌名稱（`#17161a`）。
  - 右側：簡潔操作或車牌資訊，無多餘裝飾。
- **客製化公車鍵盤**：
  - 採 `#f5f4f2` 底板搭配 `#ffffff` 平面按鍵與微細 hairline 邊框；路線顏色字樣（紅/藍/綠/棕/橘）僅以極低彩度圓點或細字標示，**不破壞整體 Quiet-Luxury 色調**。
- **底部導覽膠囊（3 個核心分頁即可）**：
  1. **收藏（首頁）**：自訂分群即時動態。
  2. **附近 / YouBike**：GPS 附近站牌與 YouBike 2.0 地圖。
  3. **路線規劃**：TDX 旅運規劃 ＋ Google Maps 連結匯入。
