import { Delete, Keyboard } from 'lucide-react';

interface BusKeyboardProps {
  onAppend: (text: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSwitchToSystemKeyboard: () => void;
}

const QUICK_CHIPS = ['內科', '市民', '南軟', '貓空', '懷恩', 'A', 'L', 'E', '黃', '快'];

interface KeyDef {
  label: string;
  value?: string;
  dotColor?: string;
  action?: 'backspace';
}

const KEY_ROWS: KeyDef[][] = [
  [
    { label: '紅', value: '紅', dotColor: '#b83b44' },
    { label: '藍', value: '藍', dotColor: '#3b6ea5' },
    { label: '1', value: '1' },
    { label: '2', value: '2' },
    { label: '3', value: '3' },
  ],
  [
    { label: '棕', value: '棕', dotColor: '#8b6a4b' },
    { label: '綠', value: '綠', dotColor: '#3a7d5c' },
    { label: '4', value: '4' },
    { label: '5', value: '5' },
    { label: '6', value: '6' },
  ],
  [
    { label: '橘', value: '橘', dotColor: '#c97a3a' },
    { label: '小', value: '小' },
    { label: '7', value: '7' },
    { label: '8', value: '8' },
    { label: '9', value: '9' },
  ],
  [
    { label: '通勤', value: '通勤' },
    { label: '幹線', value: '幹線' },
    { label: 'F', value: 'F' },
    { label: '0', value: '0' },
    { label: '⌫', action: 'backspace' },
  ],
];

/**
 * Quiet-Luxury 風格客製化公車專用鍵盤，保留快選前綴與單手數字輸入效率。
 */
export function BusKeyboard({
  onAppend,
  onBackspace,
  onClear,
  onSwitchToSystemKeyboard,
}: BusKeyboardProps) {
  return (
    <div className="bg-[#f5f4f2] border-t border-[#e3e1dd] pb-safe select-none">
      {/* 常用路線快選橫列 */}
      <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2 border-b border-[#e3e1dd] no-scrollbar">
        <button
          type="button"
          onClick={onSwitchToSystemKeyboard}
          className="shrink-0 px-2.5 py-1 rounded-md bg-[#ffffff] border border-[#e3e1dd] text-[12px] text-[#8a2233] font-medium flex items-center gap-1 active:bg-[#ededeb]"
          title="切換系統鍵盤輸入中文站名"
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span>中文</span>
        </button>

        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onAppend(chip)}
            className="shrink-0 px-2.5 py-1 rounded-md bg-[#ffffff] border border-[#e3e1dd] text-[13px] font-medium text-[#17161a] active:bg-[#ededeb]"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* 5x4 主鍵盤區 */}
      <div className="grid grid-cols-5 gap-1.5 p-2.5">
        {KEY_ROWS.flat().map((key, idx) => {
          if (key.action === 'backspace') {
            return (
              <button
                key={`bs-${idx}`}
                type="button"
                onClick={onBackspace}
                onDoubleClick={onClear}
                className="h-12 rounded-lg bg-[#e3e1dd]/70 flex items-center justify-center text-[#17161a] active:bg-[#d5d2cd] transition-colors"
                aria-label="倒退刪除"
              >
                <Delete className="w-5 h-5" />
              </button>
            );
          }

          const isNumber = /^\d$/.test(key.label);
          return (
            <button
              key={key.label}
              type="button"
              onClick={() => key.value && onAppend(key.value)}
              className="h-12 rounded-lg card-embedded flex items-center justify-center gap-1.5 text-[#17161a] active:bg-[#ededeb] transition-colors"
            >
              {key.dotColor && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: key.dotColor }}
                />
              )}
              <span
                className={
                  isNumber
                    ? 'font-mono-label text-[18px] font-bold'
                    : key.label.length > 1
                      ? 'text-[13px] font-medium'
                      : 'text-[16px] font-medium'
                }
              >
                {key.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
