// frontend/src/components/views/MindmapView.tsx
// 思维导图视图：列表页（空态/新建/打开/删除/复制）+ 编辑页（顶栏 + 画布），都接在工作区外壳上。
// keep-alive 架构下本视图常驻（hidden 切换）；有 current 显示编辑器，否则列表。
// 删除是硬删：点一下立即生效，提示条里给「撤销」，按删除前取的整份文档重建。
import { useEffect, useState } from 'react';
import { Network, Plus, Trash2, Copy, ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import type { MindmapDocDTO, MindmapMetaDTO } from '@ai-task-flow/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { useMindmapStore, type MindmapSaveStatus } from '@/stores/mindmapStore';
import { MindmapEditor } from '@/components/mindmap/MindmapEditor';
import { WorkspaceLayout, WorkspaceToolbar } from '@/components/layout/WorkspaceLayout';

export function MindmapView() {
  const current = useMindmapStore((s) => s.current);
  return current ? <EditorPage /> : <ListPage />;
}

// ============ 列表页 ============

function ListPage() {
  const list = useMindmapStore((s) => s.list);
  const loading = useMindmapStore((s) => s.listLoading);
  const fetchList = useMindmapStore((s) => s.fetchList);
  const createDoc = useMindmapStore((s) => s.createDoc);
  const openDoc = useMindmapStore((s) => s.openDoc);
  const deleteDoc = useMindmapStore((s) => s.deleteDoc);
  const restoreDoc = useMindmapStore((s) => s.restoreDoc);
  const duplicateDoc = useMindmapStore((s) => s.duplicateDoc);
  // 删除要连发「取快照 + 删除」两个请求，期间锁住这一张卡，免得连点弹出一条「不存在」
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const handleCreate = async () => {
    const id = await createDoc();
    if (id) void openDoc(id);
  };

  /** 撤销删除：按快照重建。失败时带上原因并留一个「重试」，别让用户对着报错无路可走 */
  const undoDelete = async (snapshot: MindmapDocDTO): Promise<void> => {
    try {
      await restoreDoc(snapshot);
      toast.success(`已恢复「${snapshot.title}」`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      toast.error(`撤销失败，「${snapshot.title}」没有恢复：${reason}`, {
        action: { label: '重试', onClick: () => void undoDelete(snapshot) },
      });
    }
  };

  const handleDelete = async (meta: MindmapMetaDTO) => {
    setDeletingId(meta.id);
    try {
      const snapshot = await deleteDoc(meta.id);
      if (snapshot) {
        toast.success(`已删除「${meta.title}」`, {
          action: { label: '撤销', onClick: () => void undoDelete(snapshot) },
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <WorkspaceLayout
      toolbar={
        <WorkspaceToolbar
          title={
            <>
              思维导图
              <span className="text-muted-foreground ml-2 text-sm font-normal">{list.length} 张</span>
            </>
          }
          actions={
            <Button size="sm" onClick={() => void handleCreate()}>
              <Plus className="size-3.5" />
              新建
            </Button>
          }
        />
      }
    >
      <div className="p-4 @min-[1180px]/app:px-6">
        {loading && list.length === 0 ? (
          <div
            role="status"
            aria-label="正在加载"
            className="text-muted-foreground flex items-center justify-center py-20"
          >
            <Loader2 className="mr-2 size-4 animate-spin" />
            加载中…
          </div>
        ) : list.length === 0 ? (
          <EmptyState onCreate={() => void handleCreate()} />
        ) : (
          // 列数随内容区宽度自适应，不依赖视口断点（嵌入场景下视口比内容区宽）
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
            {list.map((m) => (
              <DocCard
                key={m.id}
                meta={m}
                deleting={deletingId === m.id}
                onOpen={() => void openDoc(m.id)}
                onDelete={() => void handleDelete(m)}
                onDuplicate={() => void duplicateDoc(m.id)}
              />
            ))}
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      <Network className="text-muted-foreground/50 size-12" />
      <div>
        <p className="text-lg font-medium">还没有思维导图</p>
        <p className="text-muted-foreground text-sm">
          适合把一个主题的结论摊开来看：先建一张，再双击空白处加节点
        </p>
      </div>
      <Button onClick={onCreate}>
        <Plus className="size-4" /> 新建思维导图
      </Button>
    </div>
  );
}

function DocCard({
  meta,
  deleting,
  onOpen,
  onDelete,
  onDuplicate,
}: {
  meta: MindmapMetaDTO;
  deleting: boolean;
  onOpen: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  return (
    <article
      aria-label={meta.title}
      className="bg-card hover:border-ring flex min-h-32 flex-col gap-1.5 rounded-lg border p-4 transition-colors"
    >
      <h3 className="text-[15px] leading-normal font-semibold">
        <button
          type="button"
          className="w-full wrap-anywhere text-left hover:underline hover:underline-offset-3"
          onClick={onOpen}
        >
          {meta.title}
        </button>
      </h3>
      <p className="text-muted-foreground text-xs">
        {meta.nodeCount} 个节点 · 更新于 {formatDate(meta.updatedAt)}
      </p>
      {/* 操作常驻：只在悬停时出现的话，键盘和触屏用户找不到 */}
      <div className="mt-auto flex items-center gap-2 pt-2">
        <Button size="sm" variant="outline" onClick={onOpen}>
          打开
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="ml-auto size-8"
          aria-label={`复制「${meta.title}」`}
          onClick={onDuplicate}
        >
          <Copy className="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="text-muted-foreground hover:text-destructive size-8"
          aria-label={`删除导图「${meta.title}」，可以撤销`}
          onClick={onDelete}
          disabled={deleting}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </article>
  );
}

// ============ 编辑页 ============

function EditorPage() {
  const current = useMindmapStore((s) => s.current)!;
  const isDirty = useMindmapStore((s) => s.isDirty);
  const saveStatus = useMindmapStore((s) => s.saveStatus);
  const closeDoc = useMindmapStore((s) => s.closeDoc);
  const renameCurrent = useMindmapStore((s) => s.renameCurrent);
  const triggerAutoLayout = useMindmapStore((s) => s.triggerAutoLayout);
  const [title, setTitle] = useState(current.title);

  // 文档切换时同步标题输入框
  useEffect(() => {
    setTitle(current.title);
  }, [current.id]);

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== current.title) {
      void renameCurrent(trimmed);
    } else if (!trimmed) {
      setTitle(current.title); // 空标题回退
    }
  };

  return (
    <WorkspaceLayout
      toolbar={
        <WorkspaceToolbar
          title={
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground size-8 shrink-0"
                aria-label="返回列表"
                onClick={closeDoc}
              >
                <ArrowLeft className="size-4" />
              </Button>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                aria-label="文档标题"
                className="h-8 min-w-0 max-w-xs border-none bg-transparent text-base font-semibold shadow-none hover:bg-accent focus-visible:bg-background md:text-base"
                placeholder="文档标题"
              />
              <span className="text-muted-foreground shrink-0 text-sm">{current.nodeCount} 个节点</span>
            </div>
          }
          actions={
            <>
              <SaveBadge isDirty={isDirty} status={saveStatus} />
              <Button variant="outline" size="sm" onClick={triggerAutoLayout}>
                <Sparkles className="size-3.5" /> 自动布局
              </Button>
            </>
          }
        />
      }
    >
      {/* key=current.id：文档切换时整体重新挂载，受控 state 从新 current 重新初始化 */}
      <MindmapEditor key={current.id} />
    </WorkspaceLayout>
  );
}

function SaveBadge({ isDirty, status }: { isDirty: boolean; status: MindmapSaveStatus }) {
  // role=status：保存状态变了要能被读屏播报，它就在用户看不见的后台发生
  if (status === 'saving') {
    return (
      <span role="status" className="text-muted-foreground flex items-center gap-1 text-xs">
        <Loader2 className="size-3 animate-spin" /> 保存中…
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span role="status" className="text-destructive text-xs">
        保存失败
      </span>
    );
  }
  if (isDirty) {
    return (
      <span role="status" className="text-muted-foreground text-xs">
        有未保存的修改
      </span>
    );
  }
  return (
    <span role="status" className="text-muted-foreground text-xs">
      已自动保存
    </span>
  );
}

/** 相对时间格式化 */
function formatDate(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return d.toLocaleDateString();
}
