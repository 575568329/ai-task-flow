// 知识库左侧树:视图切换(分类/版本/项目/阶段)、localStorage 记忆、「已关联/未关联」计数。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { KnowledgeFileNode, KnowledgeManifest, WorklogData } from '@ai-task-flow/shared';
import { buildWorklogIndex } from '@/lib/knowledgeViews';
import { useKnowledgeStore } from '@/stores/knowledgeStore';
import { KnowledgeTree } from '../KnowledgeTree';

// radix/motion 系组件在 vitest 下会解析到根 react@18(monorepo 双 React 历史),此处用轻量替身。
vi.mock('@/components/ui/multi-select', () => ({
  MultiSelect: () => <div data-testid="multi-select" />,
}));

vi.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open?: boolean; children?: ReactNode }) =>
    open ? <div>{children}</div> : null,
  DialogContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogFooter: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DialogClose: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/confirm', () => ({
  useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(false), prompt: vi.fn() }),
}));

vi.mock('@/components/context-menu/ContextMenuHost', () => ({
  ContextMenuHost: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/copyPath', () => ({ copyDiskPath: vi.fn() }));

vi.mock('@/api/knowledge', () => ({
  createDoc: vi.fn(),
  fetchManifest: vi.fn(),
  deleteDoc: vi.fn(),
}));

function fileNode(path: string, title: string, over: Partial<KnowledgeFileNode> = {}): KnowledgeFileNode {
  return { type: 'file', name: `${path.split('/').pop()}`, title, path, kind: 'md', mtime: 0, ...over };
}

const linkedDoc = fileNode('a.md', 'A 文档', {
  frontmatter: { versionId: 'v1', requirementId: 'r1', projectId: 'p1', stage: 'design' },
});
const unlinkedDoc = fileNode('b.md', 'B 文档');

const manifest: KnowledgeManifest = {
  tree: { type: 'dir', name: 'knowledge-base', title: '知识库', children: [linkedDoc, unlinkedDoc] },
  flatDocs: [linkedDoc, unlinkedDoc],
  tags: [],
  backlinks: {},
  generatedAt: 0,
  basePath: '/kb',
};

const worklogTree: WorklogData = {
  projects: [{ id: 'p1', name: 'ai-task-flow', createdAt: 0 }],
  programs: [{ id: 'g1', name: '建设主题', createdAt: 0 }],
  versions: [
    { id: 'v1', name: 'V8.0.8', programId: 'g1', createdAt: 0, entries: [] },
  ],
};

describe('KnowledgeTree 多视图', () => {
  afterEach(cleanup);

  beforeEach(() => {
    localStorage.clear();
    useKnowledgeStore.setState({
      manifest,
      currentPath: null,
      mode: 'view',
      searchQuery: '',
      selectedTags: [],
      favorites: [],
      filterFavorites: false,
      filterRecent: false,
      worklogIndex: buildWorklogIndex(worklogTree),
      loading: false,
      error: null,
    });
  });

  it('labels the rail header actions with visible text', () => {
    render(<KnowledgeTree />);

    // 目录栏宽度固定(常驻 264 / 抽屉 288),不再有需要省文字的窄面板
    expect(screen.getByRole('button', { name: '刷新' })).toHaveTextContent('刷新');
    expect(screen.getByRole('button', { name: '新建笔记' })).toHaveTextContent('新建笔记');
  });

  it('switches to version view, shows counts and groups, and remembers the choice', () => {
    render(<KnowledgeTree />);

    // 默认分类视图:目录树 + 关联统计(分类视图也显示)
    expect(screen.getByText('A 文档')).toBeTruthy();
    expect(screen.getByText('已关联 1 / 未关联 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '版本' }));

    expect(localStorage.getItem('ai-task-flow-knowledge-view')).toBe('version');
    expect(screen.getByText('已关联 1 / 未关联 1')).toBeTruthy();
    expect(screen.getByText('V8.0.8')).toBeTruthy();
    // 需求层已移除:版本视图直接 版本 → 文档,不再有需求子分组
    expect(screen.getAllByText('A 文档')).toHaveLength(1);
    expect(screen.queryByText('r1')).toBeNull();
    expect(screen.getByText('未关联')).toBeTruthy();
  });

  it('switches to project view and maps project id to name', () => {
    render(<KnowledgeTree />);

    fireEvent.click(screen.getByRole('button', { name: '项目' }));

    expect(screen.getByText('ai-task-flow')).toBeTruthy();
    expect(screen.getByText('已关联 1 / 未关联 1')).toBeTruthy();
  });

  it('marks the open document with aria-current so the drawer closes when it is tapped again', () => {
    useKnowledgeStore.setState({ currentPath: 'a.md' });
    render(<KnowledgeTree />);

    const rowOf = (title: string) => screen.getByText(title).closest('button') as HTMLElement;
    expect(rowOf('A 文档')).toHaveAttribute('aria-current', 'true');
    expect(rowOf('B 文档')).not.toHaveAttribute('aria-current');
  });

  it('shows empty hint when no doc matches in association views', () => {
    useKnowledgeStore.setState({ searchQuery: '不存在的关键词' });
    render(<KnowledgeTree />);

    fireEvent.click(screen.getByRole('button', { name: '阶段' }));

    expect(screen.getByText('无匹配文档')).toBeTruthy();
  });

  it('shows guidance when every doc in the view is unlinked', () => {
    // 文档全未关联:视图里只剩「未关联」组,提示如何补关联
    useKnowledgeStore.setState({
      manifest: {
        ...manifest,
        tree: { ...manifest.tree, children: [unlinkedDoc] },
        flatDocs: [unlinkedDoc],
      },
    });
    render(<KnowledgeTree />);

    fireEvent.click(screen.getByRole('button', { name: '版本' }));

    expect(
      screen.getByText('尚未关联任何文档。在文档详情点『编辑关联』即可按版本/项目/阶段归类。'),
    ).toBeTruthy();
  });

  it('hides the guidance when at least one doc is linked', () => {
    render(<KnowledgeTree />);

    fireEvent.click(screen.getByRole('button', { name: '版本' }));

    expect(screen.queryByText(/尚未关联任何文档/)).toBeNull();
  });

  it('restores the remembered view from localStorage', () => {
    localStorage.setItem('ai-task-flow-knowledge-view', 'stage');
    render(<KnowledgeTree />);

    expect(screen.getByText('已关联 1 / 未关联 1')).toBeTruthy();
    expect(screen.getByText('设计文档/实施计划')).toBeTruthy();
  });
});
