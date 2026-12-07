import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Conclusion, ConclusionSummary } from '@ai-task-flow/shared';
import { ConclusionCardItem } from '../ConclusionCardItem';

// react-markdown CJS 链在 node 层解析到根 react@18（monorepo 双 React 历史）。
// 组件测试聚焦交互，Markdown 展示由页面端到端覆盖。
vi.mock('@/components/common/MessageContent', () => ({
  MessageContent: ({ content }: { content: string }) => (
    <div data-testid="md-content">{content}</div>
  ),
}));

function summary(over: Partial<ConclusionSummary> = {}): ConclusionSummary {
  return {
    id: 'c_1', scope: 'project', project: 'ai-task-flow', title: '全局搜索方案',
    rev: 2, latestDate: '2026-11-18', latestDecisionExcerpt: '最新结论摘要',
    source: {
      tool: 'claude-code',
      conversationId: '614608ad-5990-4757-a1f6-2cdb84e83f84',
      conversationName: '话题A',
    },
    createdAt: 1, updatedAt: 2, ...over,
  };
}

function detail(): Conclusion {
  return {
    id: 'c_1', scope: 'project', project: 'ai-task-flow', title: '全局搜索方案',
    revisions: [
      {
        rev: 1, decision: '旧结论', data: '旧数据',
        source: { tool: 'claude-code' }, date: '2026-11-17', createdAt: 1,
        changeNote: '初始',
      },
      {
        rev: 2, decision: '新结论', openItems: '待办X',
        source: { tool: 'zcode', conversationName: '话题B' }, date: '2026-11-18', createdAt: 2,
        changeNote: '补数据后改结论',
      },
    ],
    createdAt: 1, updatedAt: 2,
  };
}

/** 展开态卡片;scope 限定本次 render 的容器(本文件未开全局 cleanup,DOM 会累积) */
function renderExpanded(summaryOverride: Partial<ConclusionSummary> = {}) {
  const view = render(
    <ConclusionCardItem
      summary={summary(summaryOverride)}
      expanded
      detail={detail()}
      onToggle={vi.fn()}
      onEdit={vi.fn()}
      onPatch={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  return { ...view, scope: within(view.container) };
}

describe('ConclusionCardItem', () => {
  it('should show latest excerpt when collapsed and latest content when expanded', () => {
    const props = {
      summary: summary(),
      onToggle: vi.fn(),
      onEdit: vi.fn(),
      onPatch: vi.fn(),
      onDelete: vi.fn(),
    };
    const { rerender } = render(<ConclusionCardItem {...props} expanded={false} />);
    expect(screen.getByText('最新结论摘要')).toBeTruthy();
    expect(screen.getByText(/话题A/)).toBeTruthy();
    expect(screen.getByText(/614608ad/)).toBeTruthy();
    expect(screen.queryByText('新结论')).toBeNull();

    rerender(<ConclusionCardItem {...props} expanded detail={detail()} />);
    // 最新版正文与演进时间线都可能出现同一段文字，用 getAllByText 断言存在
    expect(screen.getAllByText('新结论').length).toBeGreaterThan(0);
    expect(screen.getAllByText('待办X').length).toBeGreaterThan(0);
    expect(screen.getByText(/补数据后改结论/)).toBeTruthy();
    // changeNote 与「变更：」同处一个 <p>，RTL 按元素整体文本精确匹配，故与上一行一致用正则
    expect(screen.getByText(/初始/)).toBeTruthy();
  });

  it('should show the clicked earlier revision in the main content instead of opening a drawer', () => {
    const { scope } = renderExpanded();
    // 默认展示最新一版;「查看本版全文」按钮与抽屉已移除
    expect(scope.getByText('新结论')).toBeTruthy();
    expect(scope.queryByText('旧结论')).toBeNull();
    expect(scope.queryByText('查看本版全文')).toBeNull();

    fireEvent.click(scope.getByRole('button', { name: /^rev 1\b/ }));

    // 正文四节整体切到所选版本,最新版内容不再出现
    expect(scope.getByText('旧结论')).toBeTruthy();
    expect(scope.getByText('旧数据')).toBeTruthy();
    expect(scope.queryByText('新结论')).toBeNull();
    expect(scope.queryByText('待办X')).toBeNull();
  });

  it('should mark only the selected revision as current', () => {
    const { scope } = renderExpanded();
    expect(scope.getByRole('button', { name: /^rev 2\b/ })).toHaveAttribute('aria-current', 'true');

    fireEvent.click(scope.getByRole('button', { name: /^rev 1\b/ }));

    expect(scope.getByRole('button', { name: /^rev 1\b/ })).toHaveAttribute('aria-current', 'true');
    expect(scope.getByRole('button', { name: /^rev 2\b/ })).not.toHaveAttribute('aria-current');
  });

  it('should flag history viewing and return to latest when 回到最新 is clicked', () => {
    const { scope } = renderExpanded();
    expect(scope.queryByText(/正在查看 rev 1/)).toBeNull();

    fireEvent.click(scope.getByRole('button', { name: /^rev 1\b/ }));
    expect(scope.getByText(/正在查看 rev 1/)).toBeTruthy();

    fireEvent.click(scope.getByRole('button', { name: '回到最新' }));
    expect(scope.queryByText(/正在查看 rev 1/)).toBeNull();
    expect(scope.getByText('新结论')).toBeTruthy();
  });

  it('should reset to the latest revision after collapsing and expanding again', () => {
    const props = {
      summary: summary(), detail: detail(),
      onToggle: vi.fn(), onEdit: vi.fn(), onPatch: vi.fn(), onDelete: vi.fn(),
    };
    const { rerender, container } = render(<ConclusionCardItem {...props} expanded />);
    fireEvent.click(within(container).getByRole('button', { name: /^rev 1\b/ }));
    expect(within(container).getByText('旧结论')).toBeTruthy();

    rerender(<ConclusionCardItem {...props} expanded={false} />);
    rerender(<ConclusionCardItem {...props} expanded />);

    expect(within(container).getByText('新结论')).toBeTruthy();
    expect(within(container).queryByText('旧结论')).toBeNull();
  });

  it('should open on the matched revision when the search hit an earlier revision', () => {
    const { scope } = renderExpanded({ matchedRev: 1 });

    expect(scope.getByText('旧结论')).toBeTruthy();
    expect(scope.getByText(/正在查看 rev 1/)).toBeTruthy();
  });

  it('should move to the matched revision when a search arrives while the card is open', () => {
    const props = {
      summary: summary(), detail: detail(),
      onToggle: vi.fn(), onEdit: vi.fn(), onPatch: vi.fn(), onDelete: vi.fn(),
    };
    const { rerender, container } = render(<ConclusionCardItem {...props} expanded />);
    expect(within(container).getByText('新结论')).toBeTruthy();

    // 卡片开着时输入只命中旧版的关键词:正文要跟到命中的版本,而不是停在最新版
    rerender(<ConclusionCardItem {...props} summary={summary({ matchedRev: 1 })} expanded />);

    expect(within(container).getByText('旧结论')).toBeTruthy();
    expect(within(container).getByText(/正在查看 rev 1/)).toBeTruthy();
  });

  it('should stay on the latest revision after 回到最新 while the search keeps matching an earlier one', () => {
    const props = {
      summary: summary({ matchedRev: 1 }), detail: detail(),
      onToggle: vi.fn(), onEdit: vi.fn(), onPatch: vi.fn(), onDelete: vi.fn(),
    };
    const { rerender, container } = render(<ConclusionCardItem {...props} expanded />);
    fireEvent.click(within(container).getByRole('button', { name: '回到最新' }));
    expect(within(container).getByText('新结论')).toBeTruthy();

    // 同一份搜索结果重渲染(例如列表刷新):仍停在最新版
    rerender(<ConclusionCardItem {...props} expanded />);

    expect(within(container).getByText('新结论')).toBeTruthy();
    expect(within(container).queryByText('旧结论')).toBeNull();
  });

  it('should render mapped project name and related project badges', () => {
    render(
      <ConclusionCardItem
        summary={summary({ project: '旧快照名' })}
        expanded={false}
        projectLabel="映射后的项目名"
        relatedProjectLabels={['题库', '资源加工']}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onPatch={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('映射后的项目名')).toBeTruthy();
    expect(screen.queryByText('旧快照名')).toBeNull();
    // 关联项目徽标改为按钮(可点击筛选),每个名称一个按钮
    expect(screen.getByRole('button', { name: '题库' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '资源加工' })).toBeTruthy();
  });

  it('should invoke onRelatedClick with the clicked related project name', () => {
    const onRelatedClick = vi.fn();
    // 本文件未开全局 cleanup,DOM 会累积;限定本次 render 的容器,避免命中上一个用例的按钮
    const { container } = render(
      <ConclusionCardItem
        summary={summary()}
        expanded={false}
        relatedProjectLabels={['题库', '资源加工']}
        onRelatedClick={onRelatedClick}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onPatch={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: '资源加工' }));
    expect(onRelatedClick).toHaveBeenCalledWith('资源加工');
  });

  it('should show deleted hint when project reference is gone', () => {
    render(
      <ConclusionCardItem
        summary={summary()}
        expanded={false}
        projectLabel="旧快照名"
        projectDeleted
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onPatch={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('旧快照名')).toBeTruthy();
    expect(screen.getByText(/项目已删除/)).toBeTruthy();
  });
});
