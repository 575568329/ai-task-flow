// 详细说明按小节拆分:条目卡折叠时只露前两节。模板固定用 ### 标题分隔。
import { describe, it, expect } from 'vitest';
import { splitDetailSections } from '../detailSections';

describe('splitDetailSections', () => {
  it('splits on headings and keeps each heading with its section', () => {
    const detail = '### 需求\n要支持撤销\n\n### 方案\n删除前取快照\n\n### 验证\n测试全绿';

    expect(splitDetailSections(detail)).toEqual([
      '### 需求\n要支持撤销\n',
      '### 方案\n删除前取快照\n',
      '### 验证\n测试全绿',
    ]);
  });

  it('treats text before the first heading as its own section', () => {
    expect(splitDetailSections('一句话背景\n\n### 方案\n细节')).toEqual(['一句话背景\n', '### 方案\n细节']);
  });

  it('keeps the whole text as one section when there is no heading', () => {
    expect(splitDetailSections('改了 A\n改了 B')).toEqual(['改了 A\n改了 B']);
  });

  it('does not split on heading-like lines inside a code block', () => {
    const detail = '### 方案\n```md\n### 这不是小节\n```\n### 实现\n写代码';

    expect(splitDetailSections(detail)).toEqual([
      '### 方案\n```md\n### 这不是小节\n```',
      '### 实现\n写代码',
    ]);
  });

  it('returns an empty list for blank input', () => {
    expect(splitDetailSections('  \n')).toEqual([]);
  });
});
