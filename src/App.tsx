import { useState } from 'react';
import { Bus, MapPin, Navigation, Search } from 'lucide-react';

type Tab = 'favorites' | 'nearby' | 'route';

/**
 * Phase 0 基礎架構殼層：驗證 Quiet-Luxury Design System 與 iPhone PWA 安全區排版。
 */
export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('favorites');

  return (
    <div className="min-h-dvh flex flex-col bg-[#f5f4f2] text-[#17161a]">
      {/* Top Floating Chrome */}
      <header className="pt-safe px-5 pb-3 bg-[#f5f4f2]/95 backdrop-blur-sm sticky top-0 z-20 border-b border-[#e3e1dd]/70">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#8a2233] font-bold">
              LIVE · TAIWAN BUS
            </span>
            <span className="font-mono-label text-[11px] text-[#6b6a72]">
              PHASE 0 READY
            </span>
          </div>

          <h1 className="font-serif-display text-[32px] leading-[1.1] font-medium text-[#17161a] mb-3">
            我的乘車
          </h1>

          {/* Search Bar Trigger */}
          <button
            type="button"
            className="w-full card-embedded rounded-lg px-3.5 py-2.5 flex items-center gap-2.5 text-left active:scale-[0.99] transition-transform"
          >
            <Search className="w-4 h-4 text-[#6b6a72] shrink-0" />
            <span className="text-[14px] text-[#6b6a72]">
              搜尋公車路線、站牌或起訖點
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-5 py-4 pb-28 max-w-md w-full mx-auto">
        <div className="card-embedded rounded-xl p-5">
          <p className="font-mono-label text-[11px] uppercase tracking-[0.1em] text-[#8a2233] mb-1.5">
            SYSTEM INITIALIZED
          </p>
          <h2 className="font-serif-display text-[22px] font-medium mb-2">
            Quiet-Luxury PWA 就緒
          </h2>
          <p className="text-[14px] text-[#6b6a72] leading-relaxed">
            已完成 Vite + React + Tailwind CSS、iPhone Standalone PWA 設定與 Vercel Serverless API 代理層。接下來將依序實作 IndexedDB 靜態快取、客製化公車鍵盤與即時動態。
          </p>
        </div>
      </main>

      {/* Bottom Floating Navigation Pill */}
      <nav className="fixed bottom-0 inset-x-0 pb-safe px-5 pointer-events-none z-30">
        <div className="max-w-md mx-auto card-embedded rounded-xl p-1.5 flex items-center justify-around pointer-events-auto">
          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'favorites'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <Bus className="w-4 h-4" />
            <span>收藏</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('nearby')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'nearby'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>附近 / YouBike</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('route')}
            className={`flex-1 py-2 rounded-lg flex flex-col items-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeTab === 'route'
                ? 'text-[#8a2233] bg-[#f5f4f2]'
                : 'text-[#6b6a72]'
            }`}
          >
            <Navigation className="w-4 h-4" />
            <span>路線規劃</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
