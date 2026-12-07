// 工作记录页默认落在「最近」:跨版本取最新几条、按天分组、每条带「主题 / 版本」;
// 选了版本则看该版本的全部记录(不分组、不带面包屑);超出上限时写明只显示了一部分。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WorklogData, WorklogEntry } from '@ai-task-flow/shared';
import { WorklogView } from '../WorklogView';
import { worklogApi } from '@/api/worklog';
import { RECENT_LIMIT } from '../searchFilter';

vi.mock('@/api/worklog', () => ({ worklogApi: { getTree: vi.fn() } }));
vi.mock('@/components/ui/toaster', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

vi.mock('../VersionRequirementTree', () => ({
  VersionRequirementTree: (props: {
    selection: { versionId?: string };
    onSelect: (sel: { versionId?: string }) => void;
  }) => (
    <div data-testid="tree" data-selection={JSON.stringify(props.selection)}>
      <button type="button" onClick={() => props.onSelect({ versionId: 'v_1' })}>stub-select-version</button>
      <button type="button" onClick={() => props.onSelect({})}>stub-select-recent</button>
    </div>
  ),
}));

// 未在本文件关注、但会拉入 radix / 重依赖的子组件
vi.mock('../ProgramDialog', () => ({ ProgramDialog: () => null }));
vi.mock('../VersionDialog', () => ({ VersionDialog: () => null }));
vi.mock('../DeleteProgramDialog', () => ({ DeleteProgramDialog: () => null }));
vi.mock('../DeleteVersionDialog', () => ({ DeleteVersionDialog: () => null }));
vi.mock('../ProjectDictionaryDialog', () => ({ ProjectDictionaryDialog: () => null }));
vi.mock('../NewEntryForm', () => ({ NewEntryForm: () => null }));
vi.mock('../AiGuideView', () => ({ AiGuideView: () => null }));

// 条目只保留「属于哪个范围」的上下文:分组与面包屑由视图决定
vi.mock('../EntryItem', () => ({
  EntryItem: ({ entry, contextLabel }: { entry: WorklogEntry; contextLabel?: string }) => (
    <div data-testid="entry-item" data-context={contextLabel ?? ''}>{entry.title}</div>
  ),
}));

function entry(id: string, title: string, createdAt: number): WorklogEntry {
  return { id, title, detail: 'd', date: '2026-12-07', createdAt, updatedAt: createdAt };
}

// 相对「今天零点」取时间,任何时刻运行都稳定落在今天 / 昨天
const START_OF_TODAY = new Date(new Date().toDateString()).getTime();
const HOUR = 3_600_000;

const tree: WorklogData = {
  projects: [],
  programs: [
    { id: 'g_1', name: '登录改造', createdAt: 1 },
    { id: 'g_2', name: '检索优化', createdAt: 2 },
  ],
  versions: [
    {
      id: 'v_1', name: 'V8.0.8', programId: 'g_1', createdAt: 1,
      entries: [
        entry('e_2', '今天上午的改动', START_OF_TODAY + 2 * HOUR),
        entry('e_1', '昨天的改动', START_OF_TODAY - HOUR),
      ],
    },
    {
      id: 'v_2', name: 'V8.0.9', programId: 'g_2', createdAt: 2,
      entries: [
        entry('e_4', '刚刚记的', START_OF_TODAY + 4 * HOUR),
        entry('e_3', '今天凌晨的改动', START_OF_TODAY + HOUR),
      ],
    },
  ],
};

const mockedGetTree = vi.mocked(worklogApi.getTree);

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetTree.mockResolvedValue(tree);
});

afterEach(cleanup);

describe('WorklogView 的「最近」', () => {
  it('opens on the recent view: newest entries across versions, grouped by day, with a breadcrumb', async () => {
    render(<WorklogView />);
    await screen.findByTestId('tree');

    // 未选版本 = 最近;标题随之变化
    expect(screen.getByTestId('tree')).toHaveAttribute('data-selection', '{}');
    expect(screen.getByText('最近记录')).toBeInTheDocument();

    const today = screen.getByRole('region', { name: '今天的记录' });
    const yesterday = screen.getByRole('region', { name: '昨天的记录' });
    // 组内新在前
    expect(within(today).getAllByTestId('entry-item').map((item) => item.textContent))
      .toEqual(['刚刚记的', '今天上午的改动', '今天凌晨的改动']);
    expect(within(yesterday).getAllByTestId('entry-item')).toHaveLength(1);

    // 跨版本时每条带上「主题 / 版本」,才知道它属于哪件事
    expect(within(today).getByText('刚刚记的')).toHaveAttribute('data-context', '检索优化 / V8.0.9');
    expect(within(today).getByText('今天上午的改动')).toHaveAttribute('data-context', '登录改造 / V8.0.8');
  });

  it('lists every entry of the selected version without day groups or breadcrumbs', async () => {
    render(<WorklogView />);
    await screen.findByTestId('tree');

    fireEvent.click(screen.getByText('stub-select-version'));

    await waitFor(() => expect(screen.getAllByTestId('entry-item')).toHaveLength(2));
    expect(screen.getByText('登录改造 / V8.0.8')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /的记录$/ })).toBeNull();
    expect(screen.getAllByTestId('entry-item').every((item) => item.getAttribute('data-context') === '')).toBe(true);
  });

  it('returns to the recent view when the recent row is selected again', async () => {
    render(<WorklogView />);
    await screen.findByTestId('tree');
    fireEvent.click(screen.getByText('stub-select-version'));
    await waitFor(() => expect(screen.getByText('登录改造 / V8.0.8')).toBeInTheDocument());

    fireEvent.click(screen.getByText('stub-select-recent'));

    await waitFor(() => expect(screen.getByText('最近记录')).toBeInTheDocument());
    expect(screen.getByRole('region', { name: '今天的记录' })).toBeInTheDocument();
  });

  it('tells when the recent view leaves older entries out', async () => {
    const many: WorklogData = {
      ...tree,
      versions: [{
        id: 'v_1', name: 'V8.0.8', programId: 'g_1', createdAt: 1,
        entries: Array.from({ length: RECENT_LIMIT + 3 }, (_, index) =>
          entry(`e_${index}`, `条目${index}`, START_OF_TODAY + index)),
      }],
    };
    mockedGetTree.mockResolvedValue(many);
    render(<WorklogView />);
    await screen.findByTestId('tree');

    expect(await screen.findAllByTestId('entry-item')).toHaveLength(RECENT_LIMIT);
    expect(screen.getByText(`共 ${RECENT_LIMIT + 3} 条，只显示最近 ${RECENT_LIMIT} 条。要看某个版本的全部记录，在左侧选择版本。`))
      .toBeInTheDocument();
  });

  it('does not say entries were left out when everything fits', async () => {
    render(<WorklogView />);
    await screen.findAllByTestId('entry-item');

    expect(screen.queryByText(/只显示最近/)).toBeNull();
  });
});
