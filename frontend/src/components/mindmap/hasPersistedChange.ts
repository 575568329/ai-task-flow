// frontend/src/components/mindmap/hasPersistedChange.ts
// 判断一批 React Flow 变更里有没有需要落库的内容变化。
//
// 画布首次出帧时 React Flow 会先测量节点尺寸,回调一批 dimensions 变更;点节点 / 连线时回调 select 变更。
// 这两类只是界面状态:selected 落库前会被剥掉,measured 下次打开重新测量就有。
// 若把它们也算作编辑,文档一打开就显示「有未保存的修改」并自动存一次(版本号无故 +1),
// 自动存还会和随后的改名撞乐观锁,弹出「文档已被他处修改」。
// 例外:用缩放手柄改节点尺寸时,dimensions 变更带 resizing: true,那是要落库的。
import type { EdgeChange, NodeChange } from '@xyflow/react';

export function hasPersistedChange(changes: readonly NodeChange[] | readonly EdgeChange[]): boolean {
  return changes.some((change) => {
    if (change.type === 'select') return false;
    if (change.type === 'dimensions') return change.resizing === true;
    return true;
  });
}
