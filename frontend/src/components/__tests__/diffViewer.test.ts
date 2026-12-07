// diff 行数统计:条目卡上「diff +2 −1」的数字来源,口径与 DiffViewer 的行着色一致。
import { describe, it, expect } from 'vitest';
import { countDiffLines } from '../DiffViewer';

describe('countDiffLines', () => {
  it('counts added and deleted lines, leaving out file headers', () => {
    const diff = [
      'diff --git a/x.ts b/x.ts',
      '--- a/x.ts',
      '+++ b/x.ts',
      '@@ -1,2 +1,3 @@',
      ' 保持不变',
      '+新增一行',
      '+再一行',
      '-删掉一行',
    ].join('\n');

    expect(countDiffLines(diff)).toEqual({ additions: 2, deletions: 1 });
  });

  it('returns zeros when there is no diff text', () => {
    expect(countDiffLines('')).toEqual({ additions: 0, deletions: 0 });
  });
});
