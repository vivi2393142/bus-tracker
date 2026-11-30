# AGENTS.md — Bus Tracker 專案開發規範

本檔案為 AI Coding Agent（含 Antigravity）在 `bus-tracker` 專案中的通用規則與開發指引。

## 1. 專案總覽與常駐文件
本專案為專為 **iPhone Safari PWA** 設計的台灣極簡公車查詢應用，強調零廣告、Editorial Quiet-Luxury 設計風格與極低維運成本。

開發與修改前，請優先參閱 `docs/` 下的常駐文件：
- [docs/architecture.md](./docs/architecture.md)：系統架構、技術選型與 Vercel 單一平台決策
- [docs/prd.md](./docs/prd.md)：功能需求規格、環狀線發車修正與 Google Maps 連結解析規格
- [docs/design-system.md](./docs/design-system.md)：色彩 Tokens、三字體系統與 Mobile UI 規範
- [docs/tasks.md](./docs/tasks.md)：開發階段與任務進度追蹤

## 2. 技術棧與環境規範
- **前端**：React + Vite + TypeScript + Tailwind CSS（搭配 `vite-plugin-pwa`）
- **後端代理**：Vercel Serverless Functions（位於 `/api/*`）
- **本地儲存**：瀏覽器 IndexedDB（靜態路線快取與個人分群設定）
- **目標平台**：專注 iPhone Safari PWA（`display: standalone`、`safe-area-inset` 適配），暫不針對 Android 做額外相容處理。

## 3. 設計與 UI 紀律
- 嚴格遵守 [docs/design-system.md](./docs/design-system.md)（源自 [style.md](./style.md)）：
  - 底色 `#f5f4f2`（Cool Porcelain）、卡片 `#ffffff`、主字 `#17161a`、次要字 `#6b6a72`、分隔線 `#e3e1dd`。
  - **單一強調色**：僅使用 `#8a2233`（Oxblood）於關鍵觸發點（即將進站、選中分群底線、主 CTA、Eyebrow 標籤）。
  - **三字體系統**：`Newsreader`（Display Serif 標題）、`Inter` + 系統繁中黑體（UI 內文）、`Space Mono`（僅限等寬數字倒數、車號與大寫 Eyebrow）。
  - **禁止事項**：不使用漸層（No gradients）、不使用第二種強調色、不使用發光特效、不加入廣告或與公車/YouBike 無關之功能。

## 4. API 安全與 TDX 配額原則
- **金鑰保護**：`TDX_CLIENT_ID` 與 `TDX_CLIENT_SECRET` 僅能存於 Vercel 環境變數與 `/api/*` Serverless Functions 中，嚴禁寫入前端程式碼或提交至 Git。
- **Token 快取**：TDX Access Token 須於 `/api/` 端快取（效期 24 小時），避免重複申請觸發每 IP 每分鐘 20 次上限。
- **省流量策略**：靜態路線與站序快取於 IndexedDB；動態到站查詢必須搭配 OData `$filter` 與 `$select` 過濾特定路線，避免一次抓取全縣市完整動態。

## 5. Git 與工作流程規範
- **Conventional Commits**：所有 commit 訊息必須遵循 Conventional Commits 格式（例如 `docs: ...`、`feat: ...`、`fix: ...`、`chore: ...`、`refactor: ...`）。
- **進度同步**：每完成一個實作階段或重要任務，須同步更新 [docs/tasks.md](./docs/tasks.md) 中的勾選狀態。
