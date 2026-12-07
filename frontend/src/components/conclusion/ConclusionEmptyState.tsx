// frontend/src/components/conclusion/ConclusionEmptyState.tsx
// 结论页内容区的空态:按场景给出路——还没有结论 / 没有匹配的结论 / 这个范围还没有结论 / 连不上后端。
// 不提供「复制一句话」这类给 AI 的指令:怎么让 AI 记录,一句话说明即可。
import { Eye, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadFailedState } from '@/components/common/EmptyState';

export type ConclusionEmptyKind = 'no-cards' | 'no-match' | 'scope-empty' | 'load-failed';

interface ResolveInput {
  /** 新建 / 追加表单开着时内容区已有东西 */
  formOpen: boolean;
  /** 当前可见的卡片数 */
  visibleCount: number;
  /** 列表拉取失败 */
  loadFailed: boolean;
  /** 全部卡片数(筛选前) */
  cardCount: number;
  /** 有关键词 */
  searching: boolean;
  /** 阶段 / 关联项目任一生效 */
  hasFilters: boolean;
}

/** 决定内容区该显示哪种空态;有卡片可显示时返回 null */
export function resolveConclusionEmptyKind(input: ResolveInput): ConclusionEmptyKind | null {
  const { formOpen, visibleCount, loadFailed, cardCount, searching, hasFilters } = input;
  if (formOpen || visibleCount > 0) return null;
  // 取不到数据时不能显示「还没有结论」(会误导为数据为空)
  if (loadFailed && !searching && !hasFilters) return 'load-failed';
  // 一张卡都没有:带着搜索或筛选时是「没匹配上」,否则是真的还没有
  if (cardCount === 0) return searching || hasFilters ? 'no-match' : 'no-cards';
  // 有卡但当前范围里没有
  return searching || hasFilters ? 'no-match' : 'scope-empty';
}

interface Props {
  kind: ConclusionEmptyKind;
  /** kind = no-match:有关键字 / 筛选才给对应的清除按钮 */
  hasKeyword?: boolean;
  hasFilters?: boolean;
  actions: {
    create: () => void;
    clearSearch: () => void;
    clearFilters: () => void;
    showAll: () => void;
    retry: () => void;
  };
}

export function ConclusionEmptyState({
  kind, hasKeyword = false, hasFilters = false, actions,
}: Props) {
  switch (kind) {
    case 'load-failed':
      return <LoadFailedState onRetry={actions.retry} />;
    case 'no-cards':
      return (
        <EmptyState
          title="还没有结论"
          description="和 AI 讨论出结论后，让它记到这里（record_conclusion），会带上项目、版本、关键数据和代码位置；也可以在页面里自己新建。结论卡按会话归档，路径只用于展示；按项目路径归属的是工作记录。"
          actions={<Button onClick={actions.create}><Plus className="size-4" />新建结论</Button>}
        />
      );
    case 'no-match':
      return (
        <EmptyState
          title="没有匹配的结论"
          description="搜索会连历史版本一起找；换个词，或者把筛选清掉再看。"
          actions={(
            <>
              {hasKeyword && (
                <Button variant="outline" onClick={actions.clearSearch}><X className="size-4" />清除搜索</Button>
              )}
              {hasFilters && (
                <Button variant="outline" onClick={actions.clearFilters}><X className="size-4" />清除筛选</Button>
              )}
            </>
          )}
        />
      );
    case 'scope-empty':
      return (
        <EmptyState
          title="这个范围还没有结论"
          description="在左侧换一个范围，或者把筛选清掉。"
          actions={<Button variant="outline" onClick={actions.showAll}><Eye className="size-4" />查看全部</Button>}
        />
      );
  }
}
