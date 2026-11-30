import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FavoriteGroup } from '../types/tdx';

interface GroupManagerModalProps {
  groups: FavoriteGroup[];
  onSaveGroups: (nextGroups: FavoriteGroup[]) => void;
  onClose: () => void;
}

function reorderList<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) {
    return arr;
  }
  const copy = [...arr];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

export function GroupManagerModal({
  groups,
  onSaveGroups,
  onClose,
}: GroupManagerModalProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // 預設展開所有已有站牌的分群，方便直接拖曳排序站牌
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of groups) {
      if (g.items.length > 0) initial[g.id] = true;
    }
    return initial;
  });

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Touch / Pointer Drag-to-Reorder 狀態
  const [draggingGroupIdx, setDraggingGroupIdx] = useState<number | null>(null);
  const [draggingItem, setDraggingItem] = useState<{
    groupId: string;
    index: number;
  } | null>(null);

  const groupRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const itemRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const id = `grp_${Date.now().toString(36)}`;
    const next = [...groups, { id, name: trimmed, items: [] }];
    onSaveGroups(next);
    setNewGroupName('');
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleCommitRename = (groupId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingGroupId(null);
      return;
    }
    onSaveGroups(groups.map((g) => (g.id === groupId ? { ...g, name: trimmed } : g)));
    setEditingGroupId(null);
  };

  const handleDeleteGroup = (groupId: string) => {
    if (groups.length <= 1) return;
    onSaveGroups(groups.filter((g) => g.id !== groupId));
  };

  const handleCopyQuickUrl = async (groupId: string) => {
    const url = `${window.location.origin}/?group=${encodeURIComponent(groupId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(groupId);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Fallback ignored
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ version: 1, groups }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bus-tracker-groups-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { groups?: FavoriteGroup[] } | FavoriteGroup[];
      const imported = Array.isArray(parsed) ? parsed : parsed.groups;
      if (!Array.isArray(imported) || imported.length === 0) {
        throw new Error('備份檔案格式不正確');
      }
      onSaveGroups(imported);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '匯入失敗');
    } finally {
      e.target.value = '';
    }
  };

  // 拖曳分群順序
  const handleGroupPointerMove = (e: React.PointerEvent) => {
    if (draggingGroupIdx === null) return;
    const y = e.clientY;
    for (let i = 0; i < groups.length; i++) {
      if (i === draggingGroupIdx) continue;
      const el = groupRowRefs.current[groups[i].id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        onSaveGroups(reorderList(groups, draggingGroupIdx, i));
        setDraggingGroupIdx(i);
        break;
      }
    }
  };

  // 拖曳分群內站牌順序
  const handleItemPointerMove = (e: React.PointerEvent, group: FavoriteGroup) => {
    if (!draggingItem || draggingItem.groupId !== group.id) return;
    const y = e.clientY;
    for (let i = 0; i < group.items.length; i++) {
      if (i === draggingItem.index) continue;
      const el = itemRowRefs.current[`${group.id}:${group.items[i].id}`];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        const nextItems = reorderList(group.items, draggingItem.index, i);
        onSaveGroups(
          groups.map((g) => (g.id === group.id ? { ...g, items: nextItems } : g))
        );
        setDraggingItem({ groupId: group.id, index: i });
        break;
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-ground flex flex-col">
      {/* Header */}
      <header className="pt-safe px-5 pb-3 border-b border-hairline bg-ground sticky top-0 z-10">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div>
            <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood">
              DRAG TO REORDER
            </span>
            <h2 className="font-serif-display text-[26px] font-medium text-ink">
              管理分群與排序
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-2 rounded-lg text-ink active:bg-neutral-pill"
            aria-label="完成"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 pb-12">
        <div className="max-w-md mx-auto space-y-5">
          {/* 新增分群 */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddGroup()}
              placeholder="新增分群（如：公司到球場、嘉義車站）"
              className="flex-1 card-embedded rounded-lg px-3.5 py-2.5 text-[14px] text-ink placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddGroup}
              className="px-4 py-2.5 rounded-lg bg-oxblood text-white text-[13px] font-medium flex items-center gap-1 shrink-0 active:opacity-90"
            >
              <Plus className="w-4 h-4" />
              <span>新增</span>
            </button>
          </div>

          <p className="text-[12px] text-muted">
            按住左側 <span className="font-mono-label">⋮⋮</span> 即可直接上下拖曳調整分群或站牌順序。
          </p>

          {/* 分群列表 */}
          <div className="space-y-2.5">
            {groups.map((group, gIdx) => {
              const isExpanded = Boolean(expandedIds[group.id]);
              const isEditing = editingGroupId === group.id;
              const isDraggingThis = draggingGroupIdx === gIdx;

              return (
                <div
                  key={group.id}
                  ref={(el) => {
                    groupRowRefs.current[group.id] = el;
                  }}
                  className={`card-embedded rounded-xl overflow-hidden transition-shadow ${
                    isDraggingThis ? 'ring-2 ring-oxblood opacity-90' : ''
                  }`}
                >
                  <div className="px-3 py-3 flex items-center justify-between gap-2">
                    {/* 拖曳手把 */}
                    <div
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingGroupIdx(gIdx);
                      }}
                      onPointerMove={handleGroupPointerMove}
                      onPointerUp={() => setDraggingGroupIdx(null)}
                      onPointerCancel={() => setDraggingGroupIdx(null)}
                      className="p-1.5 -ml-1 text-muted cursor-grab active:cursor-grabbing active:text-oxblood shrink-0"
                      aria-label="拖曳調整分群順序"
                    >
                      <GripVertical className="w-4 h-4" />
                    </div>

                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleCommitRename(group.id)}
                          autoFocus
                          className="flex-1 border border-oxblood rounded-md px-2.5 py-1 text-[14px] bg-ground text-ink focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitRename(group.id)}
                          className="p-1.5 rounded-md bg-oxblood text-white"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleExpand(group.id)}
                        className="flex-1 text-left min-w-0 flex items-center gap-1.5"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-muted shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                        )}
                        <span className="text-[15px] font-medium text-ink truncate">
                          {group.name}
                        </span>
                        <span className="font-mono-label text-[11px] text-muted shrink-0">
                          ({group.items.length})
                        </span>
                      </button>
                    )}

                    {/* 操作按鈕 */}
                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyQuickUrl(group.id)}
                          className="p-1.5 rounded-md text-muted active:bg-ground"
                          title="複製桌面直達連結 (?group=...)"
                        >
                          {copiedId === group.id ? (
                            <Check className="w-3.5 h-3.5 text-oxblood" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGroupId(group.id);
                            setEditingName(group.name);
                          }}
                          className="p-1.5 rounded-md text-muted active:bg-ground"
                          title="重新命名"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {groups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(group.id)}
                            className="p-1.5 rounded-md text-oxblood active:bg-ground"
                            title="刪除分群"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 展開分群內站牌（同樣支援拖曳調整順序） */}
                  {isExpanded && (
                    <div className="border-t border-hairline bg-ground/50 divide-y divide-hairline">
                      {group.items.length === 0 ? (
                        <p className="px-4 py-3 text-[12px] text-muted">
                          此分群尚無站牌。
                        </p>
                      ) : (
                        group.items.map((item, iIdx) => {
                          const isDraggingThisItem =
                            draggingItem?.groupId === group.id && draggingItem.index === iIdx;
                          return (
                            <div
                              key={item.id}
                              ref={(el) => {
                                itemRowRefs.current[`${group.id}:${item.id}`] = el;
                              }}
                              className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                                isDraggingThisItem ? 'bg-oxblood/10' : ''
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  style={{ touchAction: 'none' }}
                                  onPointerDown={(e) => {
                                    e.currentTarget.setPointerCapture(e.pointerId);
                                    setDraggingItem({ groupId: group.id, index: iIdx });
                                  }}
                                  onPointerMove={(e) => handleItemPointerMove(e, group)}
                                  onPointerUp={() => setDraggingItem(null)}
                                  onPointerCancel={() => setDraggingItem(null)}
                                  className="p-1 text-muted cursor-grab active:cursor-grabbing active:text-oxblood shrink-0"
                                  aria-label="拖曳調整站牌順序"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>

                                <div className="min-w-0">
                                  <span className="font-mono-label text-[13px] font-bold text-ink mr-2">
                                    {item.routeName}
                                  </span>
                                  <span className="text-[13px] text-ink">
                                    {item.stopName}
                                  </span>
                                  <span className="text-[11px] text-muted ml-1.5">
                                    ({item.directionLabel})
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  onSaveGroups(
                                    groups.map((g) =>
                                      g.id === group.id
                                        ? {
                                            ...g,
                                            items: g.items.filter((x) => x.id !== item.id),
                                          }
                                        : g
                                    )
                                  )
                                }
                                className="p-1.5 text-oxblood shrink-0"
                                aria-label="移除站牌"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 備份與還原 */}
          <div className="card-embedded rounded-xl p-4">
            <span className="font-mono-label text-[10px] uppercase tracking-[0.1em] text-oxblood block mb-1">
              BACKUP &amp; RESTORE
            </span>
            <p className="text-[13px] text-muted mb-3">
              所有分群皆儲存在手機本地 IndexedDB，建議定期匯出 JSON 備份。
            </p>
            {importError && (
              <p className="text-[12px] text-oxblood mb-2">{importError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 py-2 rounded-lg bg-ground border border-hairline text-[13px] font-medium text-ink flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>匯出 JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 py-2 rounded-lg bg-ground border border-hairline text-[13px] font-medium text-ink flex items-center justify-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>匯入還原</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
