// 工作记录页的空态分场景:首次使用 / 没有匹配的记录 / 版本还没有记录 / 还没有记录 / 连不上后端,
// 每种都给出路;任何一种都不出现「给 AI 的指令」。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { WorklogData, WorklogEntry } from '@ai-task-flow/shared';
import { WorklogView } from '../WorklogView';
import { worklogApi } from '@/api/worklog';

vi.mock('@/api/worklog', () => ({ worklogApi: { getTree: vi.fn() } }));
vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/components/ui/popover', async () => (await import('@/test/stubPopover')).stubPopover);

// 侧滑面板用轻量替身:只验证「开了面板、内容在里面」的接线
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children }: { open: boolean; children?: ReactNode }) => (open ? <>{children}</> : null),
  SheetContent: ({ children }: { children?: ReactNode }) => <div role="dialog">{children}</div>,
  SheetHeader: ({ children }: { children?: ReactNode }) => <header>{children}</header>,
  SheetTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
}));

vi.mock('../VersionRequirementTree', () => ({
  VersionRequirementTree: (props: { onSelect: (sel: { versionId?: string }) => void }) => (
    <div data-testid="tree">
      <button type="button" onClick={() => props.onSelect({ versionId: 'v_empty' })}>
        stub-select-empty-version
      </button>
    </div>
  ),
}));
vi.mock('../ProgramDialog', () => ({
  ProgramDialog: ({ open }: { open: boolean }) => (open ? <div data-testid="program-dialog" /> : null),
}));
vi.mock('../VersionDialog', () => ({ VersionDialog: () => null }));
vi.mock('../DeleteProgramDialog', () => ({ DeleteProgramDialog: () => null }));
vi.mock('../DeleteVersionDialog', () => ({ DeleteVersionDialog: () => null }));
vi.mock('../ProjectDictionaryDialog', () => ({ ProjectDictionaryDialog: () => null }));
vi.mock('../NewEntryForm', () => ({ NewEntryForm: () => <div data-testid="entry-form" /> }));
vi.mock('../AiGuideView', () => ({ AiGuideView: () => <div data-testid="ai-guide" /> }));

vi.mock('../EntryItem', () => ({
  EntryItem: ({ entry }: { entry: WorklogEntry }) => <div data-testid="entry-item">{entry.title}</div>,
}));

function entry(over: Partial<WorklogEntry> = {}): WorklogEntry {
  return { id: 'e_1', title: '已记录的条目', detail: 'd', date: '2026-12-07', createdAt: 1, updatedAt: 1, ...over };
}

const noScope: WorklogData = { projects: [], programs: [], versions: [] };

const scopeWithoutRecords: WorklogData = {
  projects: [
    { id: 'p_1', name: '项目A', createdAt: 1 },
    { id: 'p_2', name: '另一个项目', createdAt: 2 },
  ],
  programs: [{ id: 'g_1', name: '建设主题A', createdAt: 1 }],
  versions: [{ id: 'v_empty', name: 'V8.0.9', programId: 'g_1', createdAt: 1, entries: [] }],
};

const withRecord: WorklogData = {
  ...scopeWithoutRecords,
  versions: [{ ...scopeWithoutRecords.versions[0], entries: [entry({ project: '项目A' })] }],
};

const mockedGetTree = vi.mocked(worklogApi.getTree);

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetTree.mockResolvedValue(withRecord);
});

afterEach(cleanup);

describe('WorklogView 空态', () => {
  it('walks a first-time user through building a theme and a version', async () => {
    mockedGetTree.mockResolvedValue(noScope);
    render(<WorklogView />);

    const state = await screen.findByRole('region', { name: '还没有建设主题' });
    expect(within(state).getByText('建主题与版本')).toBeInTheDocument();

    fireEvent.click(within(state).getByRole('button', { name: '新建主题' }));
    expect(screen.getByTestId('program-dialog')).toBeInTheDocument();

    fireEvent.click(within(state).getByRole('button', { name: '看看 AI 怎么用' }));
    expect(within(screen.getByRole('dialog')).getByTestId('ai-guide')).toBeInTheDocument();
  });

  it('offers a way out when nothing matches the search or the filters', async () => {
    render(<WorklogView />);
    await screen.findByTestId('tree');

    // 搜索无结果:清除搜索
    fireEvent.change(screen.getByRole('textbox', { name: '搜索工作记录' }), { target: { value: '不存在的关键词' } });
    const searchMiss = await screen.findByRole('region', { name: '没有匹配的记录' });
    expect(within(searchMiss).queryByRole('button', { name: '清除筛选' })).toBeNull();

    fireEvent.click(within(searchMiss).getByRole('button', { name: '清除搜索' }));
    expect(await screen.findByTestId('entry-item')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '搜索工作记录' })).toHaveValue('');

    // 筛选无结果:清除筛选
    fireEvent.click(screen.getByRole('button', { name: '筛选记录' }));
    fireEvent.change(screen.getByLabelText('按项目筛选'), { target: { value: '另一个项目' } });
    const filterMiss = await screen.findByRole('region', { name: '没有匹配的记录' });

    fireEvent.click(within(filterMiss).getByRole('button', { name: '清除筛选' }));

    await waitFor(() => expect(screen.getAllByTestId('entry-item')).toHaveLength(1));
    expect(screen.queryByRole('region', { name: '没有匹配的记录' })).toBeNull();
  });

  it('invites a first record on an empty version', async () => {
    mockedGetTree.mockResolvedValue(scopeWithoutRecords);
    render(<WorklogView />);
    await screen.findByTestId('tree');

    fireEvent.click(screen.getByText('stub-select-empty-version'));

    const state = await screen.findByRole('region', { name: '版本 V8.0.9 还没有记录' });
    fireEvent.click(within(state).getByRole('button', { name: '记一条' }));
    expect(screen.getByTestId('entry-form')).toBeInTheDocument();
  });

  it('points to the guide when themes exist but no record was ever written', async () => {
    mockedGetTree.mockResolvedValue(scopeWithoutRecords);
    render(<WorklogView />);

    const state = await screen.findByRole('region', { name: '还没有记录' });
    fireEvent.click(within(state).getByRole('button', { name: '看看 AI 怎么用' }));
    expect(screen.getByTestId('ai-guide')).toBeInTheDocument();
  });

  it('offers a retry when the backend cannot be reached', async () => {
    mockedGetTree.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    render(<WorklogView />);

    const state = await screen.findByRole('alert');
    expect(state).toHaveTextContent('连不上后端服务');

    fireEvent.click(within(state).getByRole('button', { name: '重试' }));

    expect(await screen.findByTestId('entry-item')).toBeInTheDocument();
    expect(mockedGetTree).toHaveBeenCalledTimes(2);
  });

  it('never offers AI instructions in any empty state', async () => {
    const visit = async (data: WorklogData, arrive: () => Promise<HTMLElement>) => {
      cleanup();
      mockedGetTree.mockResolvedValue(data);
      render(<WorklogView />);
      const state = await arrive();
      expect(within(state).queryByText(/给 AI 的指令/)).toBeNull();
    };

    await visit(noScope, () => screen.findByRole('region', { name: '还没有建设主题' }));
    await visit(scopeWithoutRecords, () => screen.findByRole('region', { name: '还没有记录' }));
    await visit(scopeWithoutRecords, async () => {
      fireEvent.click(await screen.findByText('stub-select-empty-version'));
      return screen.findByRole('region', { name: '版本 V8.0.9 还没有记录' });
    });
    await visit(withRecord, async () => {
      fireEvent.change(await screen.findByRole('textbox', { name: '搜索工作记录' }), { target: { value: '不存在' } });
      return screen.findByRole('region', { name: '没有匹配的记录' });
    });
  });
});
