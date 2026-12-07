// frontend/src/components/worklog/WorklogEmptyState.tsx
// 工作记录页内容区的空态:按场景给出路——首次使用 / 没有匹配的记录 / 版本还没有记录 /
// 还没有记录 / 连不上后端。不提供「给 AI 的指令」:怎么让 AI 记录统一看「AI 使用指南」。
import { BookOpenText, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadFailedState } from '@/components/common/EmptyState';

export type WorklogEmptyKind =
  | 'first-use'
  | 'no-match'
  | 'version-empty'
  | 'no-records'
  | 'load-failed';

export interface WorklogEmptyActions {
  openGuide: () => void;
  createProgram: () => void;
  createEntry: () => void;
  clearSearch: () => void;
  clearFilters: () => void;
  retry: () => void;
}

interface ResolveInput {
  creating: boolean;
  /** 当前可见的条目数 */
  visibleCount: number;
  /** 全树拉取失败 */
  loadFailed: boolean;
  /** 是否已有主题或版本(都没有 = 首次使用) */
  hasScope: boolean;
  isSearching: boolean;
  /** 阶段 / 项目 / 关联项目任一生效 */
  hasFilters: boolean;
  versionSelected: boolean;
}

/** 决定内容区该显示哪种空态;有记录可显示(或正在新建)时返回 null */
export function resolveWorklogEmptyKind(input: ResolveInput): WorklogEmptyKind | null {
  const { creating, visibleCount, loadFailed, hasScope, isSearching, hasFilters, versionSelected } = input;
  if (creating || visibleCount > 0) return null;
  // 取不到数据时不能显示「还没有记录」(会误导为数据为空)
  if (loadFailed && !hasScope) return 'load-failed';
  if (!hasScope) return 'first-use';
  if (isSearching || hasFilters) return 'no-match';
  if (versionSelected) return 'version-empty';
  return 'no-records';
}

interface Props {
  kind: WorklogEmptyKind;
  /** kind = version-empty 时的版本名 */
  versionName?: string;
  /** kind = no-match:有关键字 / 筛选才给对应的清除按钮 */
  hasKeyword?: boolean;
  hasFilters?: boolean;
  actions: WorklogEmptyActions;
}

const GUIDE_BUTTON = '看看 AI 怎么用';

export function WorklogEmptyState({
  kind, versionName = '', hasKeyword = false, hasFilters = false, actions,
}: Props) {
  switch (kind) {
    case 'load-failed':
      return <LoadFailedState onRetry={actions.retry} />;
    case 'first-use':
      return (
        <EmptyState
          title="还没有建设主题"
          description="先建「主题 → 版本」，AI 干完活会把工作记到对应版本下，你随时回到这里回溯。"
          steps={[
            { title: '建主题与版本', text: '在左侧点「新建主题」，一个主题下可以挂多个版本。' },
            { title: '让 AI 记录', text: '在终端让 AI 把改动记到这个版本下，具体话术见「AI 使用指南」。' },
            { title: '回到这里回溯', text: '默认看最近的记录；按主题、版本、项目筛选，改动直接在页面里看。' },
          ]}
          actions={(
            <>
              <Button onClick={actions.createProgram}><Plus className="size-4" />新建主题</Button>
              <Button variant="outline" onClick={actions.openGuide}>
                <BookOpenText className="size-4" />{GUIDE_BUTTON}
              </Button>
            </>
          )}
        />
      );
    case 'no-match':
      return (
        <EmptyState
          title="没有匹配的记录"
          description="换个关键词，或者把筛选清掉再看。"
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
    case 'version-empty':
      return (
        <EmptyState
          title={`版本 ${versionName} 还没有记录`}
          description="可以先手工记一条；让 AI 干完活记录后，也会出现在这里。"
          actions={<Button onClick={actions.createEntry}><Plus className="size-4" />记一条</Button>}
        />
      );
    case 'no-records':
      return (
        <EmptyState
          title="还没有记录"
          description="主题和版本已经有了，但还没有任何记录。在左侧选一个版本后点「记一条」，或者让 AI 干完活后记录。"
          actions={(
            <Button variant="outline" onClick={actions.openGuide}>
              <BookOpenText className="size-4" />{GUIDE_BUTTON}
            </Button>
          )}
        />
      );
  }
}
