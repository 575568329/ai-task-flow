import type { Conclusion, ConclusionSummary } from '@ai-task-flow/shared';
import { ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/toaster';
import { WorkStageBadge } from '@/components/common/WorkStageBadge';
import { CopyIdButton } from '@/components/common/CopyIdButton';
import { conversationDisplay } from './conversationSource';
import { plainTextExcerpt } from './contentFormat';
import { ConclusionCardBody } from './ConclusionCardBody';

interface Props {
  summary: ConclusionSummary;
  expanded: boolean;
  detail?: Conclusion;
  /** 主项目展示名(已按 id 映射 + 快照兜底解析);缺省用 summary.project */
  projectLabel?: string;
  /** 主项目引用已失效(项目已删除) */
  projectDeleted?: boolean;
  /** 关联项目展示名(已按 id 映射 + 快照兜底);缺省用 summary.relatedProjects 快照 */
  relatedProjectLabels?: string[];
  /** 点击关联项目徽标(按该项目名筛选);不传则徽标不可交互 */
  onRelatedClick?: (name: string) => void;
  onToggle: () => void;
  onEdit: () => void;
  onPatch: () => void;
  onDelete: () => void;
}

export function ConclusionCardItem({
  summary, expanded, detail,
  projectLabel, projectDeleted, relatedProjectLabels, onRelatedClick,
  onToggle, onEdit, onPatch, onDelete,
}: Props) {
  const conversationId = summary.source.conversationId?.trim();
  const conversation = conversationDisplay(summary.source);
  const relatedLabels = relatedProjectLabels ?? summary.relatedProjects ?? [];
  const hasRevisions = (detail?.revisions.length ?? 0) > 0;

  const copyConversationId = async () => {
    if (!conversationId) return;
    if (!navigator.clipboard) {
      toast.error('当前环境不支持复制');
      return;
    }
    try {
      await navigator.clipboard.writeText(conversationId);
      toast.success('对话 ID 已复制');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(`复制失败：${message}`);
    }
  };

  return (
    <article className="bg-card overflow-hidden rounded-lg border p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold">{summary.title}</h3>
            <span className="text-muted-foreground text-xs">rev {summary.rev}</span>
            {summary.matchedRev && (
              <Badge variant="secondary" className="text-[10px]">命中 rev {summary.matchedRev}</Badge>
            )}
          </div>
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span>{projectLabel ?? summary.project ?? '个人'}</span>
            {projectDeleted && (
              <span className="opacity-70" title="关联的项目已不存在，仅展示名称快照">项目已删除</span>
            )}
            {summary.version && <span>{summary.version}</span>}
            {relatedLabels.length > 0 && (
              <Badge variant="outline" className="text-[10px]">
                关联:
                {relatedLabels.map((name) => (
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
            )}
            <span>{summary.latestDate}</span>
            <WorkStageBadge stage={summary.stage} />
            <span>{summary.source.tool}</span>
            <CopyIdButton id={summary.id} />
            {summary.tags?.map((tag) => <Badge key={tag} variant="outline" className="text-[10px]">{tag}</Badge>)}
          </div>
          {!expanded && (
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span>对话：{conversation.label}</span>
              {conversationId && conversation.shortId && (
                <button
                  type="button"
                  className="hover:text-foreground inline-flex items-center gap-1 font-mono"
                  title={conversationId}
                  onClick={() => void copyConversationId()}
                >
                  ID {conversation.shortId}
                  <Copy className="size-3" />
                </button>
              )}
            </div>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={onToggle} title="展开/收起">
          {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          <span className="ml-1 text-xs">演进 ({summary.rev})</span>
        </Button>
      </div>

      {!expanded && (
        <p className="text-muted-foreground mt-3 line-clamp-3 text-sm">
          {plainTextExcerpt(summary.latestDecisionExcerpt)}
        </p>
      )}

      {expanded && detail && hasRevisions && (
        <ConclusionCardBody
          summary={summary}
          detail={detail}
          onCopyConversationId={() => void copyConversationId()}
          onEdit={onEdit}
          onPatch={onPatch}
          onDelete={onDelete}
        />
      )}

      <div className="-mx-4 -mb-4 mt-3 border-t">
        <Button
          variant="ghost"
          className="text-muted-foreground hover:text-foreground h-10 w-full rounded-none text-xs"
          onClick={onToggle}
        >
          {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          {expanded ? '收起' : '展开全文'}
        </Button>
      </div>
    </article>
  );
}
