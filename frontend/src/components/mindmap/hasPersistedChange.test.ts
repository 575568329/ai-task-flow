// 节点 / 连线变更分级:React Flow 的尺寸测量与「选中」只是界面状态,不应把文档标成「未保存」。
import { describe, it, expect } from 'vitest';
import type { NodeChange } from '@xyflow/react';
import { hasPersistedChange } from './hasPersistedChange';

const measured = (id: string): NodeChange => ({ id, type: 'dimensions', dimensions: { width: 120, height: 40 } });
/** 缩放手柄拖动时发出的变更(resizing: true) */
const resized = (id: string): NodeChange => ({
  id,
  type: 'dimensions',
  resizing: true,
  setAttributes: true,
  dimensions: { width: 160, height: 40 },
});
const node = { id: 'n1', position: { x: 0, y: 0 }, data: { label: '中心主题' } };
const edge = { id: 'e1', source: 'n1', target: 'n2' };

describe('hasPersistedChange', () => {
  it('ignores node measurement so an untouched document stays saved', () => {
    const releasedHandle: NodeChange = { id: 'n2', type: 'dimensions', resizing: false, dimensions: { width: 90, height: 30 } };
    expect(hasPersistedChange([measured('n1'), releasedHandle])).toBe(false);
  });

  it('counts resizing a node as a change', () => {
    expect(hasPersistedChange([resized('n1')])).toBe(true);
  });

  it('ignores selecting nodes and edges', () => {
    expect(hasPersistedChange([{ id: 'n1', type: 'select', selected: true }])).toBe(false);
    expect(hasPersistedChange([{ id: 'e1', type: 'select', selected: true }])).toBe(false);
  });

  it('counts moving, adding, removing and replacing nodes', () => {
    expect(hasPersistedChange([{ id: 'n1', type: 'position', position: { x: 1, y: 2 } }])).toBe(true);
    expect(hasPersistedChange([{ type: 'add', item: node }])).toBe(true);
    expect(hasPersistedChange([{ id: 'n1', type: 'remove' }])).toBe(true);
    expect(hasPersistedChange([{ id: 'n1', type: 'replace', item: node }])).toBe(true);
  });

  it('counts adding, removing and replacing edges', () => {
    expect(hasPersistedChange([{ type: 'add', item: edge }])).toBe(true);
    expect(hasPersistedChange([{ id: 'e1', type: 'remove' }])).toBe(true);
    expect(hasPersistedChange([{ id: 'e1', type: 'replace', item: edge }])).toBe(true);
  });

  it('reports a change when a batch mixes measurement with a real edit', () => {
    expect(hasPersistedChange([measured('n1'), { id: 'n1', type: 'position', position: { x: 3, y: 4 } }])).toBe(true);
  });
});
