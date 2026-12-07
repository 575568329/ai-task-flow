// 结论页的默认范围与空态:默认落在「全部」;空态分场景——还没有结论 / 没有匹配的结论 /
// 这个范围还没有结论 / 连不上后端,每种都给出路;不提供「复制一句话」这类给 AI 的指令。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ConclusionSummary, WorklogData } from '@ai-task-flow/shared';
import { ConclusionView } from '../ConclusionView';
import { conclusionApi } from '@/api/conclusion';
import { stageFilterLabel } from '@/lib/workStage';

vi.mock('@/api/conclusion', () => ({
  conclusionApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    append: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  },
}));

vi.mock('@/api/worklog', () => ({
  worklogApi: { getTree: vi.fn().mockResolvedValue({ projects: [], programs: [], versions: [] } satisfies WorklogData) },
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/stores/uiStore', () => ({
  useUIStore: <T,>(selector: (state: { viewEnterTick: Record<string, number> }) => T): T =>
    selector({ viewEnterTick: {} }),
}));

// 筛选弹层用轻量替身:只验证「打开 → 改条件 → 关闭」的接线
vi.mock('@/components/ui/popover', async () => (await import('@/test/stubPopover')).stubPopover);

function summary(over: Partial<ConclusionSummary> = {}): ConclusionSummary {
  return {
    id: 'c_1', scope: 'project', project: 'ai-task-flow', title: '卡片甲', rev: 1,
    latestDate: '2026-11-18', latestDecisionExcerpt: '摘要',
    source: { tool: 'manual' }, createdAt: 1, updatedAt: 1, ...over,
  };
}

const FILTER_BUTTON = /^筛选结论/;

const mockedList = vi.mocked(conclusionApi.list);

beforeEach(() => {
  vi.clearAllMocks();
  mockedList.mockResolvedValue({ conclusions: [summary()] });
});

afterEach(cleanup);

describe('ConclusionView 的默认范围与空态', () => {
  it('opens on the all group and marks it as current', async () => {
    mockedList.mockResolvedValue({ conclusions: [summary(), summary({ id: 'c_2', title: '卡片乙' })] });
    render(<ConclusionView />);

    // 不用先在左侧挑分组,卡片直接可见
    expect(await screen.findByText('卡片甲')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^全部/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('2 张结论卡')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /还没有|没有匹配/ })).toBeNull();
    expect(screen.queryByText(/默认不加载全部/)).toBeNull();
  });

  it('invites the first conclusion without offering AI instructions to copy', async () => {
    mockedList.mockResolvedValue({ conclusions: [] });
    render(<ConclusionView />);

    const state = await screen.findByRole('region', { name: '还没有结论' });
    expect(within(state).getByText(/结论卡按会话归档/)).toBeInTheDocument();
    expect(within(state).queryByText(/复制这句话/)).toBeNull();
    // 没有卡片时顶栏不写「0 张结论卡」,只留视图名
    expect(screen.queryByText(/张结论卡/)).toBeNull();

    fireEvent.click(within(state).getByRole('button', { name: '新建结论' }));
    expect(screen.getByPlaceholderText('关联项目（逗号分隔）')).toBeInTheDocument();
  });

  it('offers a way out when nothing matches the search or the filters', async () => {
    // 搜索接口按关键词过滤:测试词匹配不到任何卡片
    mockedList.mockImplementation(async (input = {}) => ({
      conclusions: input.keyword ? [] : [summary(), summary({ id: 'c_2', title: '卡片乙' })],
    }));
    render(<ConclusionView />);
    await screen.findByText('卡片乙');

    // 搜索无结果:清除搜索
    fireEvent.change(screen.getByRole('textbox', { name: '搜索结论卡' }), { target: { value: '不存在的词' } });
    const searchMiss = await screen.findByRole('region', { name: '没有匹配的结论' });
    expect(within(searchMiss).queryByRole('button', { name: '清除筛选' })).toBeNull();

    fireEvent.click(within(searchMiss).getByRole('button', { name: '清除搜索' }));
    expect(await screen.findByText('卡片乙')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '搜索结论卡' })).toHaveValue('');

    // 筛选无结果:卡片都没标阶段,按「代码评审」筛 → 无匹配;顶栏按钮标出 1 个生效的筛选
    expect(screen.getByRole('button', { name: FILTER_BUTTON })).not.toHaveTextContent(/\d/);
    fireEvent.click(screen.getByRole('button', { name: FILTER_BUTTON }));
    const filters = screen.getByRole('dialog');
    const stageGroup = within(filters).getByRole('group', { name: '按阶段筛选' });
    fireEvent.click(within(stageGroup).getByRole('button', { name: stageFilterLabel('review') }));

    expect(screen.getByRole('button', { name: FILTER_BUTTON })).toHaveTextContent('1');
    const filterMiss = await screen.findByRole('region', { name: '没有匹配的结论' });

    fireEvent.click(within(filterMiss).getByRole('button', { name: '清除筛选' }));

    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(screen.getByRole('button', { name: FILTER_BUTTON })).not.toHaveTextContent(/\d/);
  });

  it('offers to show everything when the selected group has no cards left', async () => {
    mockedList.mockResolvedValueOnce({
      conclusions: [
        summary({ id: 'c_1', project: '甲项目', title: '甲卡' }),
        summary({ id: 'c_2', project: '乙项目', title: '乙卡' }),
      ],
    });
    render(<ConclusionView />);
    await screen.findByText('甲卡');
    fireEvent.click(screen.getByRole('button', { name: /甲项目/ }));

    // 刷新后甲项目的卡没了(被删),选择仍停在甲项目
    mockedList.mockResolvedValue({ conclusions: [summary({ id: 'c_2', project: '乙项目', title: '乙卡' })] });
    fireEvent.click(screen.getByTitle('刷新'));

    const state = await screen.findByRole('region', { name: '这个范围还没有结论' });
    fireEvent.click(within(state).getByRole('button', { name: '查看全部' }));

    expect(await screen.findByText('乙卡')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^全部/ })).toHaveAttribute('aria-current', 'true');
  });

  it('offers a retry when the backend cannot be reached', async () => {
    mockedList.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    render(<ConclusionView />);

    // 取不到数据时不能显示「还没有结论」(会误导为数据为空)
    const state = await screen.findByRole('alert');
    expect(state).toHaveTextContent('连不上后端服务');

    fireEvent.click(within(state).getByRole('button', { name: '重试' }));

    expect(await screen.findByText('卡片甲')).toBeInTheDocument();
    expect(mockedList).toHaveBeenCalledTimes(2);
  });
});
