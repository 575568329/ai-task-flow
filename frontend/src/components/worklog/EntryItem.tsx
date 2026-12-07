// frontend/src/components/worklog/EntryItem.tsx
// 条目卡:title/tags/date/上下文徽标 + 详细说明 + 涉及文件与改动。
// 折叠时只露详细说明的前两节,底部一行写明还有什么没露出来(涉及文件 N · diff +a −b);
// 展开后左栏是正文,右栏是文件清单与 diff——卡片够宽才并排,窄窗口上下堆叠。
// 编辑为 partial 提交:表单外字段(diff/files)不回传即保留,不会被抹掉。
// 条目直接归属版本,update 不支持跨版本搬移,卡片不再提供挪版本入口。
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, Trash2, Check, X, FileCode2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DiffViewer, DIFF_ADD_TEXT_CLASS, DIFF_DEL_TEXT_CLASS, countDiffLines } from '@/components/DiffViewer';
import { MessageContent } from '@/components/common/MessageContent';
import { WorkStageBadge } from '@/components/common/WorkStageBadge';
import { CopyIdButton } from '@/components/common/CopyIdButton';
import { WorkStageSelect } from '@/components/common/WorkStageSelect';
import { toast } from '@/components/ui/toaster';
import { COLLAPSED_SECTIONS, splitDetailSections } from './detailSections';
import { cn } from '@/lib/utils';
import type { WorklogEntry, WorklogEntryFile, WorkStage } from '@ai-task-flow/shared';

interface EntryItemProps {
  entry: WorklogEntry;
  /** 上下文徽标文本(如「最近」里的「主题 / 版本」、全局搜索结果里的版本名),不传则不显示 */
  contextLabel?: string;
  /** 全局展开/收起信号：true=全部展开，false=全部收起，null/undefined=各卡自管 */
  expandAll?: boolean | null;
  onSave: (id: string, patch: { title?: string; detail?: string; tags?: string[]; stage?: WorkStage }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** 点击关联项目徽标(按该项目名筛选);不传则徽标不可交互 */
  onRelatedClick?: (name: string) => void;
}

/** 折叠态底部那一行:先说还有什么没露出来;只有正文被截断时才写「展开全文」 */
function describeHidden(fileCount: number, diffCounts: { additions: number; deletions: number } | null): string {
  const parts: string[] = [];
  if (fileCount > 0) parts.push(`涉及文件 ${fileCount}`);
  if (diffCounts) {
    const hasChanges = diffCounts.additions > 0 || diffCounts.deletions > 0;
    parts.push(hasChanges ? `diff +${diffCounts.additions} −${diffCounts.deletions}` : 'diff');
  }
  return parts.join(' · ') || '展开全文';
}

/** 文件引用的行号区间,如 :12-40;没有行号时为空 */
function lineRange(file: WorklogEntryFile): string {
  if (!file.startLine) return '';
  const end = file.endLine && file.endLine !== file.startLine ? `-${file.endLine}` : '';
  return `:${file.startLine}${end}`;
}

/** 贴着卡片底边的整行按钮(展开 / 收起) */
function BottomBar({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="-mx-4 -mb-4 mt-3 border-t">
      <Button
        variant="ghost"
        className="text-muted-foreground hover:text-foreground h-10 w-full rounded-none text-xs"
        onClick={onClick}
      >
        {children}
      </Button>
    </div>
  );
}

export function EntryItem({
  entry, contextLabel, expandAll, onSave, onDelete, onRelatedClick,
}: EntryItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  // 编辑态(partial:title/detail/tags/stage)
  const [title, setTitle] = useState(entry.title);
  const [detail, setDetail] = useState(entry.detail);
  const [tagsText, setTagsText] = useState((entry.tags ?? []).join(', '));
  const [stage, setStage] = useState<WorkStage | ''>(entry.stage ?? '');

  useEffect(() => {
    if (expandAll !== null && expandAll !== undefined) setExpanded(expandAll);
  }, [expandAll]);

  // tags 渲染去重稳定 key
  const uniqueTags = useMemo(() => [...new Set(entry.tags ?? [])], [entry.tags]);
  const sections = useMemo(() => splitDetailSections(entry.detail), [entry.detail]);
  const diffCounts = useMemo(() => (entry.diff ? countDiffLines(entry.diff) : null), [entry.diff]);
  const fileCount = entry.files?.length ?? 0;
  const hasSide = fileCount > 0 || diffCounts !== null;
  const hasHiddenSections = sections.length > COLLAPSED_SECTIONS;
  const toggleExpanded = () => setExpanded((value) => !value);

  const startEdit = () => {
    setExpanded(true);
    setTitle(entry.title);
    setDetail(entry.detail);
    setTagsText((entry.tags ?? []).join(', '));
    setStage(entry.stage ?? '');
    setEditing(true);
  };

  const save = async () => {
    if (!title.trim()) { toast.error('标题不能为空'); return; }
    setSaving(true);
    try {
      const tags = [...new Set(tagsText.split(/[,，]/).map((t) => t.trim()).filter(Boolean))];
      await onSave(entry.id, {
        title: title.trim(),
        detail,
        tags,
        ...(stage ? { stage } : {}),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); }
    if (e.key === 'Escape') { e.preventDefault(); setEditing(false); }
  };

  return (
    // @container/entry:正文与右栏是否并排,按卡片自己的宽度定(内容列变窄、窄窗口时自动堆叠)
    <article className="group bg-card border overflow-hidden rounded-lg p-4 space-y-3 @container/entry">
      {editing ? (
        <div className="space-y-3" onKeyDown={onKeyDown}>
          <div className="space-y-1.5">
            <Label htmlFor={`et-title-${entry.id}`} className="text-xs">标题(一句话功能点)</Label>
            <Input
              id={`et-title-${entry.id}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="font-medium"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`et-stage-${entry.id}`} className="text-xs">阶段（唯一标签；缺陷修改用 fix 标签）</Label>
            <WorkStageSelect
              value={stage}
              onChange={(value) => setStage(value as WorkStage | '')}
              className="w-56"
              ariaLabel="选择阶段"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`et-detail-${entry.id}`} className="text-xs">详细说明(建议格式:改了什么 1.2.3. → 为什么改 → 影响面)</Label>
            <Textarea
              id={`et-detail-${entry.id}`}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              rows={6}
              className="font-mono text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`et-tags-${entry.id}`} className="text-xs">标签(逗号分隔:feat/fix/refactor/docs)</Label>
            <div className="flex items-center gap-2">
              <Input
                id={`et-tags-${entry.id}`}
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="text-sm"
              />
              <Button size="sm" onClick={save} disabled={saving || !title.trim()}>
                <Check className="size-4" /> 保存
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                <X className="size-4" /> 取消
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              仅更新表单内字段;diff 与文件引用保持原样(可由 AI 用 update_work 补充)。Ctrl+Enter 保存,Esc 取消。
            </p>
          </div>
        </div>
      ) : (
        <>
          <header className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="truncate text-sm font-semibold" title={entry.title}>{entry.title}</h3>
              </div>
              <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span>{entry.date}</span>
                <CopyIdButton id={entry.id} />
                <WorkStageBadge stage={entry.stage} />
                {/* 条目实际改动项目(路径归属或显式传入);无项目时不占位 */}
                {entry.project && (
                  <Badge variant="outline" className="text-xs" title="本条实际改动的项目">
                    {entry.project}
                  </Badge>
                )}
                {entry.relatedProjects?.length ? (
                  <Badge variant="outline" className="text-muted-foreground text-xs">
                    关联:
                    {entry.relatedProjects.map((name) => (
                      <button
                        key={name}
                        type="button"
                        title="筛选该关联项目"
                        className="hover:text-foreground cursor-pointer transition-colors hover:underline"
                        onClick={() => onRelatedClick?.(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </Badge>
                ) : null}
                {entry.pathUnmatched && (
                  <span className="text-muted-foreground/80" title="记录时的路径未匹配任何已绑定项目,可在左栏为项目绑定路径">
                    当前路径未归属项目
                  </span>
                )}
                {contextLabel && (
                  <Badge variant="outline" className="text-xs">{contextLabel}</Badge>
                )}
                {uniqueTags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <div
                className={cn(
                  'flex shrink-0 items-center gap-1 transition-opacity',
                  confirmDelete
                    ? 'opacity-100'                            // 确认删除进行中:常驻
                    : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100', // hover/键盘聚焦才显示
                )}
              >
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={startEdit}>
                  <Pencil className="size-3" /> 编辑
                </Button>
                {confirmDelete ? (
                  <>
                    <Button variant="destructive" size="sm" className="h-6 px-2 text-xs" onClick={() => onDelete(entry.id)}>
                      <Check className="size-3" /> 确认删除
                    </Button>
                    <Button variant="ghost" size="sm" className="size-6 p-0" title="取消删除" onClick={() => setConfirmDelete(false)}>
                      <X className="size-3" />
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" className="text-destructive h-6 px-2 text-xs" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="size-3" /> 删除
                  </Button>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 shrink-0 px-2 text-xs"
                onClick={toggleExpanded}
              >
                {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                {expanded ? '收起' : '展开'}
              </Button>
            </div>
          </header>

          {expanded ? (
            <div className="grid grid-cols-1 gap-4 @min-[720px]/entry:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
              <div className="min-w-0 text-sm leading-relaxed">
                <MessageContent content={entry.detail} />
              </div>
              {hasSide && (
                <aside
                  aria-label="涉及的文件与改动"
                  className="bg-sidebar min-w-0 self-start rounded-md border p-3 text-xs"
                >
                  {fileCount > 0 && (
                    <>
                      <h4 className="text-muted-foreground mb-2 font-medium">涉及的文件 · {fileCount}</h4>
                      <ul className="space-y-1.5">
                        {entry.files?.map((file, index) => (
                          <li
                            key={`${file.path}:${file.startLine ?? index}`}
                            title={`${file.path}${lineRange(file)}`}
                            className="bg-card flex items-start gap-1.5 rounded border px-2 py-1.5 font-mono"
                          >
                            <FileCode2 className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                            <span className="min-w-0 break-all">
                              {file.path}
                              <span className="text-muted-foreground">{lineRange(file)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {entry.diff && (
                    <div className={fileCount > 0 ? 'mt-3' : undefined}>
                      {/* 真实 diff 可能有几千行,默认收起;点开才渲染,「全部展开」时不会一次铺满 */}
                      <button
                        type="button"
                        aria-expanded={diffOpen}
                        onClick={() => setDiffOpen((value) => !value)}
                        className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs"
                      >
                        {diffOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                        {diffOpen ? '收起 diff' : '展开 diff'}
                        <span className={DIFF_ADD_TEXT_CLASS}>+{diffCounts?.additions}</span>
                        <span className={DIFF_DEL_TEXT_CLASS}>−{diffCounts?.deletions}</span>
                      </button>
                      {diffOpen && (
                        <div className="mt-2 max-h-96 overflow-auto rounded-md border">
                          <DiffViewer text={entry.diff} className="p-2 text-xs" />
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              )}
            </div>
          ) : (
            <>
              {/* 折叠:只露前两节,每节最多四行 */}
              {sections.length === 0 ? (
                <p className="text-muted-foreground text-sm">无详细说明</p>
              ) : (
                <div className="space-y-3 text-sm leading-relaxed">
                  {sections.slice(0, COLLAPSED_SECTIONS).map((section, index) => (
                    <div key={index} className="line-clamp-4">
                      <MessageContent content={section} />
                    </div>
                  ))}
                </div>
              )}
              {/* 正文还有后文、或有文件与改动没露出来,才给这一行;全看得到时标题行的开关即可 */}
              {(hasHiddenSections || hasSide) && (
                <BottomBar onClick={toggleExpanded}>
                  <ChevronRight className="size-3.5" />
                  {describeHidden(fileCount, diffCounts)}
                </BottomBar>
              )}
            </>
          )}

          {expanded && (
            <BottomBar onClick={toggleExpanded}>
              <ChevronDown className="size-3.5" />
              收起
            </BottomBar>
          )}
        </>
      )}
    </article>
  );
}
