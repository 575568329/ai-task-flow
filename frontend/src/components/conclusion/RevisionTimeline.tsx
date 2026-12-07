import type { ConclusionRevision } from '@ai-task-flow/shared';
import { WorkStageBadge } from '@/components/common/WorkStageBadge';
import { cn } from '@/lib/utils';
import { conversationDisplay } from './conversationSource';

interface Props {
  revisions: ConclusionRevision[];
  /** 正文当前展示的版本号 */
  activeRev: number;
  onSelect: (rev: number) => void;
}

/**
 * 版本演进列表:每一版是一个可点击条目,点中即把卡片正文切到该版。
 * 正文当前展示的那版高亮,并以 aria-current 标记(不只靠颜色)。
 */
export function RevisionTimeline({ revisions, activeRev, onSelect }: Props) {
  const newestFirst = [...revisions].sort((a, b) => b.rev - a.rev);

  return (
    <ol className="mt-3 space-y-1 border-l pl-3">
      {newestFirst.map((revision) => {
        const conversation = conversationDisplay(revision.source);
        const active = revision.rev === activeRev;

        return (
          <li key={revision.rev} className="relative">
            <span
              aria-hidden="true"
              className={cn(
                'bg-background absolute top-3 -left-[1.22rem] size-2 rounded-full border',
                active && 'border-primary bg-primary',
              )}
            />
            <button
              type="button"
              aria-current={active ? 'true' : undefined}
              aria-label={`rev ${revision.rev}，${revision.date}${revision.changeNote ? `，${revision.changeNote}` : ''}`}
              className={cn(
                'hover:bg-muted/50 w-full rounded-md px-2 py-1.5 text-left transition-colors',
                active && 'bg-muted/60',
              )}
              onClick={() => onSelect(revision.rev)}
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className={cn('font-medium', active ? 'text-primary' : 'text-foreground')}>
                  rev {revision.rev}
                </span>
                <span className="text-muted-foreground">{revision.date}</span>
                <WorkStageBadge stage={revision.stage} />
              </span>
              <span className="text-muted-foreground mt-0.5 block text-[11px] leading-5">
                {revision.source.tool} · {conversation.label}
                {conversation.shortId && (
                  <span title={revision.source.conversationId}> · ID {conversation.shortId}</span>
                )}
              </span>
              {revision.changeNote && (
                <span className="mt-0.5 block text-[11px] leading-5">变更：{revision.changeNote}</span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
