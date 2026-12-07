// 导图状态:后端是硬删除,撤销全靠删除前取的整份文档快照。
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MindmapDocDTO, MindmapFlowNode, MindmapMetaDTO } from '@ai-task-flow/shared';
import { mindmapApi } from '@/api/mindmap';
import { useMindmapStore } from '../mindmapStore';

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

const node: MindmapFlowNode = {
  id: 'n1',
  type: 'mindmap',
  position: { x: 0, y: 0 },
  data: { label: '中心主题' },
};

const doc: MindmapDocDTO = {
  id: 'm1',
  title: '发布计划',
  docMode: 'canvas',
  version: 3,
  nodeCount: 1,
  nodes: [node],
  edges: [],
  viewport: { x: 12, y: -30, zoom: 1.5 },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
};

const meta: MindmapMetaDTO = {
  id: doc.id,
  title: doc.title,
  docMode: 'canvas',
  nodeCount: 1,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
};

/** create 只建得出空图,内容靠随后的 update 灌入 */
const shell: MindmapDocDTO = { ...doc, id: 'm2', version: 0, nodes: [], edges: [], viewport: undefined };

const store = () => useMindmapStore.getState();

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(mindmapApi.list).mockResolvedValue({ items: [], total: 0 });
  vi.mocked(mindmapApi.remove).mockResolvedValue(undefined);
  useMindmapStore.setState({ list: [meta], current: null, draft: null, isDirty: false, saveStatus: 'idle' });
});

describe('mindmapStore 删除与撤销', () => {
  it('snapshots the whole document before deleting and hands it back for undo', async () => {
    vi.mocked(mindmapApi.get).mockResolvedValue(doc);

    const snapshot = await store().deleteDoc('m1');

    expect(mindmapApi.remove).toHaveBeenCalledWith('m1');
    expect(snapshot).toEqual(doc);
    expect(store().list).toEqual([]);
  });

  it('keeps the document when the snapshot cannot be taken', async () => {
    vi.mocked(mindmapApi.get).mockRejectedValue(new Error('文档读取失败'));

    const snapshot = await store().deleteDoc('m1');

    expect(snapshot).toBeNull();
    expect(mindmapApi.remove).not.toHaveBeenCalled();
    expect(store().list).toEqual([meta]);
  });

  it('rebuilds the document from a snapshot on undo', async () => {
    vi.mocked(mindmapApi.create).mockResolvedValue(shell);
    vi.mocked(mindmapApi.update).mockResolvedValue({ ...shell, version: 1, nodeCount: 1 });
    vi.mocked(mindmapApi.list).mockResolvedValue({ items: [meta], total: 1 });

    const restoredId = await store().restoreDoc(doc);

    expect(mindmapApi.create).toHaveBeenCalledWith({ title: '发布计划', docMode: 'canvas' }, true);
    expect(mindmapApi.update).toHaveBeenCalledWith(
      'm2',
      { nodes: doc.nodes, edges: doc.edges, viewport: doc.viewport },
      true,
    );
    expect(restoredId).toBe('m2');
    expect(store().list).toEqual([meta]);
  });

  it('removes the half-built document when its content fails to come back', async () => {
    vi.mocked(mindmapApi.create).mockResolvedValue(shell);
    vi.mocked(mindmapApi.update).mockRejectedValue(new Error('图数据校验失败'));

    await expect(store().restoreDoc(doc)).rejects.toThrow('图数据校验失败');
    expect(mindmapApi.remove).toHaveBeenCalledWith('m2', true);
  });
});
