import { useRef, useState } from 'react';
import type { Conclusion, ConclusionSummary } from '@ai-task-flow/shared';
import { Code2, Copy, Database, History, ListTodo, Pencil, Target, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toaster';
import { MessageContent } from '@/components/common/MessageContent';
import { conversationDisplay } from './conversationSource';
import { CONCLUSION_MARKDOWN_CLASS, normalizeLegacyMarkdown } from './contentFormat';
import { RevisionTimeline } from './RevisionTimeline';

/** 超过这个长度的结论默认折叠，避免一屏被长文占满 */
const LONG_TEXT_THRESHOLD = 1200;

function LongMarkdown({ content }: { content: string }) {
  const [open, setOpen] = useState(false);
  const text = normalizeLegacyMarkdown(content);

  if (text.length <= LONG_TEXT_THRESHOLD) {
    return <MessageContent allowHtml={false} content={text} className={CONCLUSION_MARKDOWN_CLASS} />;
  }

  return (
    <div>
      <div className={open ? '' : 'relative max-h-72 overflow-hidden'}>
        <MessageContent allowHtml={false} content={text} className={CONCLUSION_MARKDOWN_CLASS} />
        {!open && (
          <div className="from-card pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t to-transparent" />
        )}
      </div>
      <Button variant="ghost" size="sm" className="mt-1" onClick={() => setOpen((value) => !value)}>
        {open ? '收起' : '展开全文'}
      </Button>
    </div>
  );
}

interface Props {
  summary: ConclusionSummary;
  /** 含全部版本全文的详情 */
  detail: Conclusion;
  /** 复制卡片归属对话 ID(与折叠态头部共用同一实现) */
  onCopyConversationId: () => void;
  onEdit: () => void;
  onPatch: () => void;
  onDelete: () => void;
}

/**
 * 结论卡展开态正文:四节内容跟随「演进」里选中的版本渲染。
 */
export function ConclusionCardBody({
  summary, detail, onCopyConversationId, onEdit, onPatch, onDelete,
}: Props) {
  const revisions = detail.revisions;
  const latest = revisions[revisions.length - 1];
  const conversationId = summary.source.conversationId?.trim();
  const conversation = conversationDisplay(summary.source);
  const contentRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  // 用户点过的版本(演进条目或「回到最新」);为空表示跟随默认:搜索命中的旧版,否则最新版。
  // 命中版本不存进 state——卡片开着时再来一次搜索,正文要跟着新的命中走。
  // 选中状态放在本组件内:卡片收起时整体卸载,再展开自然回到默认版本,不需要额外的重置逻辑。
  const [pinnedRev, setPinnedRev] = useState<number | null>(null);

  if (!latest) return null;

  const active =
    revisions.find((revision) => revision.rev === pinnedRev)
    ?? revisions.find((revision) => revision.rev === summary.matchedRev)
    ?? latest;
  const viewingHistory = active.rev !== latest.rev;

  const copyCodePath = async (path: string) => {
    if (!navigator.clipboard) {
      toast.error('当前环境不支持复制');
      return;
    }
    try {
      await navigator.clipboard.writeText(path);
      toast.success('路径已复制');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(`复制失败：${message}`);
    }
  };

  /**
   * 窄屏(如 uTools 802 宽窗口)下演进列表排在正文下方,切换后正文落在视野外;
   * 此时把正文滚回视野,让「点了什么 → 什么变了」出现在同一屏。
   */
  const revealContent = () => {
    const content = contentRef.current;
    const timeline = timelineRef.current;
    if (!content || !timeline || typeof content.scrollIntoView !== 'function') return;
    if (timeline.getBoundingClientRect().top >= content.getBoundingClientRect().bottom) {
      content.scrollIntoView({ block: 'start' });
    }
  };

  const selectRevision = (rev: number) => {
    revealContent();
    setPinnedRev(rev);
  };

  return (
    <div className="mt-4 grid gap-6 @4xl:grid-cols-[minmax(0,1fr)_16rem]">
      <div ref={contentRef} className="min-w-0 space-y-5">
        {viewingHistory && (
          <div className="bg-muted/40 flex items-center gap-2 rounded-md border px-3 py-2 text-xs">
            <History className="text-muted-foreground size-3.5 shrink-0" />
            {/* 历史版正文与最新版外观一致,必须明示当前看的是旧版,避免被误当成当前结论 */}
            <span role="status" className="min-w-0 flex-1">
              正在查看 rev {active.rev}（{active.date}），最新为 rev {latest.rev}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 shrink-0 px-2 text-xs"
              onClick={() => setPinnedRev(latest.rev)}
            >
              回到最新
            </Button>
          </div>
        )}

        <section>
          <h4 className="flex items-center gap-2 border-b pb-1 text-sm font-semibold">
            <Target className="size-4" />结论/决策
          </h4>
          <div className="mt-2"><LongMarkdown content={active.decision} /></div>
        </section>

        {active.data && (
          <details className="bg-muted/20 rounded-lg border">
            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
              <Database className="size-4" />关键数据
            </summary>
            <div className="mt-2 max-h-96 overflow-y-auto px-3 pb-3 pr-2">
              <MessageContent
                allowHtml={false}
                content={normalizeLegacyMarkdown(active.data)}
                className={CONCLUSION_MARKDOWN_CLASS}
              />
            </div>
          </details>
        )}

        {active.openItems && (
          <details className="bg-muted/20 rounded-lg border">
            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
              <ListTodo className="size-4" />待办/未决
            </summary>
            <div className="mt-2 max-h-96 overflow-y-auto px-3 pb-3 pr-2">
              <MessageContent
                allowHtml={false}
                content={normalizeLegacyMarkdown(active.openItems)}
                className={CONCLUSION_MARKDOWN_CLASS}
              />
            </div>
          </details>
        )}

        {active.codeRefs?.length ? (
          <details className="bg-muted/20 rounded-lg border">
            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
              <Code2 className="size-4" />代码/文件位置
            </summary>
            <ul className="max-h-96 divide-y overflow-y-auto px-3 pb-3 text-xs">
              {active.codeRefs.map((ref, index) => {
                const range = ref.startLine
                  ? `:${ref.startLine}${ref.endLine ? `-${ref.endLine}` : ''}`
                  : '';
                return (
                  <li key={`${ref.path}:${ref.startLine ?? ''}:${index}`} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-start gap-2">
                      <code className="min-w-0 break-all font-mono text-xs">{ref.path}{range}</code>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground mt-0.5 shrink-0"
                        title="复制路径"
                        onClick={() => void copyCodePath(ref.path)}
                      >
                        <Copy className="size-3" />
                      </button>
                    </div>
                    {ref.note && (
                      <p className="text-muted-foreground mt-1 text-xs leading-5">{ref.note}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        ) : null}
      </div>

      <aside className="space-y-4 border-t pt-4 @4xl:border-t-0 @4xl:border-l @4xl:pl-5 @4xl:pt-0">
        <div className="rounded-lg border p-3">
          <h4 className="text-xs font-semibold">来源</h4>
          <dl className="text-muted-foreground mt-2 space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt>工具</dt>
              <dd>{summary.source.tool}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>对话</dt>
              <dd className="truncate text-right" title={conversation.label}>{conversation.label}</dd>
            </div>
            {conversationId && conversation.shortId && (
              <div className="flex justify-between gap-2">
                <dt>ID</dt>
                <dd>
                  <button
                    type="button"
                    className="hover:text-foreground inline-flex items-center gap-1 font-mono"
                    title={conversationId}
                    onClick={onCopyConversationId}
                  >
                    {conversation.shortId}
                    <Copy className="size-3" />
                  </button>
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt>日期</dt>
              <dd>{summary.latestDate}</dd>
            </div>
          </dl>
        </div>

        <div ref={timelineRef}>
          <h4 className="mb-2 text-xs font-semibold">演进 ({summary.rev})</h4>
          <RevisionTimeline
            revisions={revisions}
            activeRev={active.rev}
            onSelect={selectRevision}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="mr-1 size-3.5" />编辑（追加新版）
          </Button>
          <Button variant="outline" size="sm" onClick={onPatch}>
            改信息
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete}>
            <Trash2 className="mr-1 size-3.5" />删除
          </Button>
        </div>
      </aside>
    </div>
  );
}
