// 知识库接入工作区外壳:搜索在顶栏、目录在上下文栏。
// 窄屏下在顶栏搜索时打开抽屉但不抢焦点,选中文档后收起。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { KnowledgeManifest } from '@ai-task-flow/shared';
import { fetchManifest } from '@/api/knowledge';
import { worklogApi } from '@/api/worklog';
import { useKnowledgeStore } from '@/stores/knowledgeStore';
import { KnowledgeView } from '../KnowledgeView';

vi.mock('@/components/knowledge/KnowledgeTree', () => ({
  KnowledgeTree: () => <div data-testid="tree" />,
}));

vi.mock('@/components/knowledge/KnowledgeViewer', () => ({
  KnowledgeViewer: () => <div data-testid="viewer" />,
}));

vi.mock('@/api/knowledge', () => ({
  fetchManifest: vi.fn(),
  importKnowledgeFiles: vi.fn(),
  exportKnowledge: vi.fn(),
}));

vi.mock('@/api/worklog', () => ({
  worklogApi: { getTree: vi.fn() },
}));

vi.mock('@/stores/uiStore', () => ({
  useUIStore: <T,>(selector: (state: { localAccess: boolean }) => T): T =>
    selector({ localAccess: true }),
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children?: ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

const manifest: KnowledgeManifest = {
  tree: { type: 'dir', name: 'knowledge-base', title: '知识库', children: [] },
  flatDocs: [{ type: 'file', name: 'a.md', title: '写协议', path: 'a.md', kind: 'md', mtime: 1 }],
  tags: [],
  backlinks: {},
  generatedAt: 0,
  basePath: '/kb',
};

const toggleOfRail = () => screen.getByRole('button', { name: /^(打开|收起)目录$/ });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchManifest).mockResolvedValue(manifest);
  vi.mocked(worklogApi.getTree).mockResolvedValue({ projects: [], programs: [], versions: [] });
  useKnowledgeStore.setState({ manifest, currentPath: null, searchQuery: '' });
});

afterEach(() => {
  cleanup();
  useKnowledgeStore.setState({ currentPath: null, searchQuery: '' });
});

describe('KnowledgeView 外壳', () => {
  it('puts the document search in the toolbar, outside the rail named 目录', () => {
    render(<KnowledgeView />);
    const rail = screen.getByRole('complementary', { name: '目录' });
    expect(within(rail).queryByRole('textbox', { name: '搜索文档' })).toBeNull();
    expect(screen.getByRole('textbox', { name: '搜索文档' })).toBeTruthy();
  });

  it('opens the rail while searching without leaving the search box', () => {
    render(<KnowledgeView />);
    const search = screen.getByRole('textbox', { name: '搜索文档' });
    search.focus();
    fireEvent.change(search, { target: { value: '锁' } });
    expect(useKnowledgeStore.getState().searchQuery).toBe('锁');
    expect(screen.getByRole('button', { name: '收起目录' }).getAttribute('aria-expanded')).toBe('true');
    expect(search).toHaveFocus();
  });

  it('closes the rail once a document is picked', () => {
    render(<KnowledgeView />);
    fireEvent.click(screen.getByRole('button', { name: '打开目录' }));
    act(() => useKnowledgeStore.getState().setCurrentPath('a.md'));
    expect(toggleOfRail().getAttribute('aria-expanded')).toBe('false');
  });
});
