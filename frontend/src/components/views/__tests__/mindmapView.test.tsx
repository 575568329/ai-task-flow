// 思维导图视图:列表页 / 编辑页接入工作区外壳;删除立即生效,可撤销,撤销失败可重试。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MindmapDocDTO, MindmapFlowNode, MindmapMetaDTO } from '@ai-task-flow/shared';
import { mindmapApi } from '@/api/mindmap';
import { MindmapView } from '../MindmapView';
import { Toaster, useToastStore } from '@/components/ui/toaster';
import { useMindmapStore } from '@/stores/mindmapStore';

// 画布依赖 React Flow 与真实尺寸,这里只验证页面的进出与顶栏
vi.mock('@/components/mindmap/MindmapEditor', () => ({
  MindmapEditor: () => <div data-testid="editor" />,
}));

vi.mock('@/api/mindmap', () => ({
  mindmapApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    duplicate: vi.fn(),
  },
}));

const nodes: MindmapFlowNode[] = ['中心主题', '发布', '复盘'].map((label, index) => ({
  id: `n${index}`,
  type: 'mindmap',
  position: { x: index * 100, y: 0 },
  data: { label },
}));

const doc: MindmapDocDTO = {
  id: 'm1',
  title: '发布计划',
  docMode: 'canvas',
  version: 3,
  nodeCount: 3,
  nodes,
  edges: [],
  viewport: { x: 12, y: -30, zoom: 1.5 },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
};

const metaOf = (id: string, title: string): MindmapMetaDTO => ({
  id,
  title,
  docMode: 'canvas',
  nodeCount: 3,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});
const plan = metaOf('m1', '发布计划');
const retro = metaOf('m9', '季度复盘');
const metas = [plan, retro];

/** 撤销时 create 只建得出空图,内容靠随后的 update 灌入 */
const shell: MindmapDocDTO = { ...doc, id: 'm2', version: 0, nodes: [], edges: [], viewport: undefined };

const DELETE_PLAN = '删除导图「发布计划」，可以撤销';

const renderView = () =>
  render(
    <>
      <MindmapView />
      <Toaster />
    </>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(mindmapApi.list).mockResolvedValue({ items: metas, total: metas.length });
  vi.mocked(mindmapApi.get).mockResolvedValue(doc);
  vi.mocked(mindmapApi.remove).mockResolvedValue(undefined);
  useMindmapStore.setState({
    list: metas,
    listLoading: false,
    current: null,
    draft: null,
    isDirty: false,
    saveStatus: 'idle',
  });
});

afterEach(() => {
  cleanup();
  for (const item of [...useToastStore.getState().toasts]) useToastStore.getState().dismiss(item.id);
  useMindmapStore.setState({ current: null, draft: null });
});

const deletePlan = async () => {
  fireEvent.click(screen.getByRole('button', { name: DELETE_PLAN }));
  await waitFor(() => expect(mindmapApi.remove).toHaveBeenCalledWith('m1'));
};

describe('MindmapView 列表页', () => {
  it('shows the mindmaps with the count and the create action in the toolbar', async () => {
    renderView();

    expect(await screen.findByRole('heading', { name: '季度复盘' })).toBeTruthy();
    expect(screen.getByText('2 张')).toBeTruthy();
    expect(screen.getByRole('button', { name: '新建' })).toBeTruthy();
  });

  it('deletes right away and offers undo', async () => {
    renderView();
    await screen.findByRole('button', { name: DELETE_PLAN });

    await deletePlan();

    expect(screen.queryByRole('button', { name: DELETE_PLAN })).toBeNull();
    expect(screen.getByText('已删除「发布计划」')).toBeTruthy();
    expect(screen.getByRole('button', { name: '撤销' })).toBeTruthy();
  });

  it('restores the deleted mindmap on undo', async () => {
    vi.mocked(mindmapApi.create).mockResolvedValue(shell);
    vi.mocked(mindmapApi.update).mockResolvedValue({ ...shell, version: 1, nodeCount: 3 });
    renderView();
    await screen.findByRole('button', { name: DELETE_PLAN });
    await deletePlan();

    fireEvent.click(screen.getByRole('button', { name: '撤销' }));

    await waitFor(() => expect(mindmapApi.update).toHaveBeenCalledWith('m2', { nodes, edges: [], viewport: doc.viewport }, true));
    expect(await screen.findByText('已恢复「发布计划」')).toBeTruthy();
    expect(screen.getByRole('button', { name: DELETE_PLAN })).toBeTruthy();
  });

  it('explains a failed undo and offers a retry', async () => {
    vi.mocked(mindmapApi.create).mockRejectedValue(new Error('请求失败 (500)'));
    renderView();
    await screen.findByRole('button', { name: DELETE_PLAN });
    await deletePlan();

    fireEvent.click(screen.getByRole('button', { name: '撤销' }));

    expect(await screen.findByText('撤销失败，「发布计划」没有恢复：请求失败 (500)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(mindmapApi.create).toHaveBeenCalledTimes(2));
  });
});

describe('MindmapView 编辑页', () => {
  beforeEach(() => {
    useMindmapStore.setState({ current: doc, isDirty: false, saveStatus: 'saved' });
  });

  it('shows the title, the node count and the save state in the toolbar', () => {
    renderView();

    expect(screen.getByTestId('editor')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: '文档标题' }) as HTMLInputElement).value).toBe('发布计划');
    expect(screen.getByText('3 个节点')).toBeTruthy();
    expect(screen.getByRole('status')).toHaveTextContent('已自动保存');
  });

  it('asks the editor to auto-layout from the toolbar', () => {
    const tickBefore = useMindmapStore.getState().autoLayoutTick;
    renderView();

    fireEvent.click(screen.getByRole('button', { name: '自动布局' }));

    expect(useMindmapStore.getState().autoLayoutTick).toBe(tickBefore + 1);
  });

  it('goes back to the list', async () => {
    renderView();

    fireEvent.click(screen.getByRole('button', { name: '返回列表' }));

    expect(screen.queryByTestId('editor')).toBeNull();
    expect(await screen.findByRole('heading', { name: '发布计划' })).toBeTruthy();
  });
});
