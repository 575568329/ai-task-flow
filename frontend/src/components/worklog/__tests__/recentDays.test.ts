// 「最近」视图的按天分组:日期标签(今天/昨天/月日)与分组保持新在前。
import { describe, it, expect } from 'vitest';
import { dayLabel, groupEntriesByDay } from '../recentDays';
import type { VisibleEntry } from '../searchFilter';

function at(iso: string): number {
  return new Date(iso).getTime();
}

/** 固定的「现在」(本地时区),断言不随运行日期漂移 */
const NOW = at('2026-12-07T15:00:00');

function item(id: string, createdAt: number): VisibleEntry {
  return {
    entry: { id, title: id, detail: 'd', date: '2026-12-07', createdAt, updatedAt: createdAt },
    version: 'V1',
  };
}

describe('dayLabel', () => {
  it('今天与昨天按日历日判断,不看间隔小时数', () => {
    expect(dayLabel(at('2026-12-07T00:30:00'), NOW)).toBe('今天');
    expect(dayLabel(at('2026-12-06T23:30:00'), NOW)).toBe('昨天'); // 才过去 15 个半小时
  });

  it('更早的日期只显示月日,跨年时带上年份', () => {
    expect(dayLabel(at('2026-12-01T10:00:00'), NOW)).toBe('12月1日');
    expect(dayLabel(at('2025-12-07T10:00:00'), NOW)).toBe('2025年12月7日');
  });

  it('无效时间不抛错,归到未知日期', () => {
    expect(dayLabel(Number.NaN, NOW)).toBe('未知日期');
  });
});

describe('groupEntriesByDay', () => {
  it('把相邻的同一天条目归为一组,顺序保持新在前', () => {
    const groups = groupEntriesByDay([
      item('e4', at('2026-12-07T14:00:00')),
      item('e3', at('2026-12-07T09:00:00')),
      item('e2', at('2026-12-06T20:00:00')),
      item('e1', at('2026-12-01T08:00:00')),
    ], NOW);

    expect(groups.map((group) => [group.day, group.items.map((entry) => entry.entry.id)])).toEqual([
      ['今天', ['e4', 'e3']],
      ['昨天', ['e2']],
      ['12月1日', ['e1']],
    ]);
  });

  it('没有条目时返回空数组', () => {
    expect(groupEntriesByDay([], NOW)).toEqual([]);
  });
});
