import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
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

function moveItem<T>(arr: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= arr.length) return arr;
  const copy = [...arr];
  const [removed] = copy.splice(index, 1);
  copy.splice(target, 0, removed);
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
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(
    groups[0]?.id ?? null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const id = `grp_${Date.now().toString(36)}`;
    const next = [...groups, { id, name: trimmed, items: [] }];
    onSaveGroups(next);
    setNewGroupName('');
    setExpandedGroupId(id);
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
    const next = groups.filter((g) => g.id !== groupId);
    onSaveGroups(next);
    if (expandedGroupId === groupId) {
      setExpandedGroupId(next[0]?.id ?? null);
    }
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

  return (
    <div className="fixed inset-0 z-50 bg-ground flex flex-col">
      {/* Header */}
      <header className="pt-safe px-5 pb-3 border-b border-hairline bg-ground sticky top-0 z-10">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div>
            <span className="font-mono-label text-[10px] uppercase tracking-[0.12em] text-oxblood">
              GROUP &amp; BACKUP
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

          {/* 分群列表（全部可調順序與改名） */}
          <div className="space-y-2.5">
            {groups.map((group, gIdx) => {
              const isExpanded = expandedGroupId === group.id;
              const isEditing = editingGroupId === group.id;

              return (
                <div key={group.id} className="card-embedded rounded-xl overflow-hidden">
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleCommitRename(group.id)}
                          autoFocus
                          className="flex-1 border border-oxblood rounded-md px-2.5 py-1 text-[14px] focus:outline-none"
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
                        onClick={() => setExpandedGroupId(isExpanded ? null : group.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-medium text-ink truncate">
                            {group.name}
                          </span>
                          <span className="font-mono-label text-[11px] text-muted">
                            {group.items.length} 站
                          </span>
                        </div>
                      </button>
                    )}

                    {/* 操作按鈕群 */}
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
                        <button
                          type="button"
                          disabled={gIdx === 0}
                          onClick={() => onSaveGroups(moveItem(groups, gIdx, -1))}
                          className="p-1.5 rounded-md text-muted disabled:opacity-25 active:bg-ground"
                          title="上移分群"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={gIdx === groups.length - 1}
                          onClick={() => onSaveGroups(moveItem(groups, gIdx, 1))}
                          className="p-1.5 rounded-md text-muted disabled:opacity-25 active:bg-ground"
                          title="下移分群"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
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

                  {/* 展開分群內站牌排序 */}
                  {isExpanded && (
                    <div className="border-t border-hairline bg-ground/50 divide-y divide-hairline">
                      {group.items.length === 0 ? (
                        <p className="px-4 py-3 text-[12px] text-muted">
                          此分群尚無站牌。
                        </p>
                      ) : (
                        group.items.map((item, iIdx) => (
                          <div
                            key={item.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-label text-[13px] font-bold text-ink mr-2">
                                {item.routeName}
                              </span>
                              <span className="text-[13px] text-ink">{item.stopName}</span>
                              <span className="text-[11px] text-muted ml-1.5">
                                ({item.directionLabel})
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={iIdx === 0}
                                onClick={() =>
                                  onSaveGroups(
                                    groups.map((g) =>
                                      g.id === group.id
                                        ? { ...g, items: moveItem(g.items, iIdx, -1) }
                                        : g
                                    )
                                  )
                                }
                                className="p-1 text-muted disabled:opacity-25"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={iIdx === group.items.length - 1}
                                onClick={() =>
                                  onSaveGroups(
                                    groups.map((g) =>
                                      g.id === group.id
                                        ? { ...g, items: moveItem(g.items, iIdx, 1) }
                                        : g
                                    )
                                  )
                                }
                                className="p-1 text-muted disabled:opacity-25"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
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
                                className="p-1 text-oxblood"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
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
