// 工作记录页的「AI 使用指南」以侧滑面板打开:不再顶替内容区,当前页面保持原样。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { WorklogData } from '@ai-task-flow/shared';
import { WorklogView } from '../WorklogView';
import { worklogApi } from '@/api/worklog';

vi.mock('@/api/worklog', () => ({
  worklogApi: { getTree: vi.fn(), deleteProgram: vi.fn(), deleteVersion: vi.fn() },
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/stores/uiStore', () => ({
  useUIStore: <T,>(selector: (state: { viewEnterTick: Record<string, number> }) => T): T =>
    selector({ viewEnterTick: {} }),
}));

// 未在本文件关注、但会拉入 radix / 虚拟列表 / 重依赖的子组件
vi.mock('../VersionRequirementTree', () => ({ VersionRequirementTree: () => <div data-testid="tree" /> }));
vi.mock('../ProgramDialog', () => ({ ProgramDialog: () => null }));
vi.mock('../VersionDialog', () => ({ VersionDialog: () => null }));
vi.mock('../DeleteProgramDialog', () => ({ DeleteProgramDialog: () => null }));
vi.mock('../DeleteVersionDialog', () => ({ DeleteVersionDialog: () => null }));
vi.mock('../ProjectDictionaryDialog', () => ({ ProjectDictionaryDialog: () => null }));
vi.mock('../EntryItem', () => ({ EntryItem: () => null }));
vi.mock('../NewEntryForm', () => ({ NewEntryForm: () => null }));
vi.mock('../AiGuideView', () => ({ AiGuideView: () => <div data-testid="ai-guide" /> }));

// 侧滑面板用轻量替身:只验证「开了面板、内容在里面」的接线
vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children }: { open: boolean; children?: ReactNode }) => (open ? <>{children}</> : null),
  SheetContent: ({ children }: { children?: ReactNode }) => <div role="dialog">{children}</div>,
  SheetHeader: ({ children }: { children?: ReactNode }) => <header>{children}</header>,
  SheetTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
}));

const tree: WorklogData = {
  projects: [],
  programs: [{ id: 'g_1', name: '建设主题A', createdAt: 1 }],
  versions: [{ id: 'v_1', name: 'V8.0.8', programId: 'g_1', createdAt: 1, entries: [] }],
};

const GUIDE_BUTTON = 'AI 使用指南(什么时候让 AI 调用什么工具)';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(worklogApi.getTree).mockResolvedValue(tree);
});

afterEach(cleanup);

describe('WorklogView 的 AI 使用指南', () => {
  it('is not shown until the rail button is clicked', () => {
    render(<WorklogView />);

    expect(screen.queryByTestId('ai-guide')).toBeNull();
  });

  it('opens in a side panel without replacing the page', async () => {
    render(<WorklogView />);

    fireEvent.click(await screen.findByRole('button', { name: GUIDE_BUTTON }));

    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: 'AI 使用指南' })).toBeTruthy();
    expect(within(panel).getByTestId('ai-guide')).toBeTruthy();
    // 当前页面还在:顶栏的搜索与「记一条」没有被指南顶掉
    expect(screen.getByRole('textbox', { name: '搜索工作记录' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '记一条' })).toBeTruthy();
  });
});
