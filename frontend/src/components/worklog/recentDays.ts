// 「最近」视图的按天分组:跨版本的条目来自不同主题/版本,按天归拢才看得出时间线。
import type { VisibleEntry } from './searchFilter';

export interface DayGroup {
  /** 日期标签:今天 / 昨天 / 12月7日 */
  day: string;
  items: VisibleEntry[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_DAY = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });
const YEAR_MONTH_DAY = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });

/** 时间戳所在日历日(本地时区)折算成 UTC 零点,相减即相差天数,不受夏令时的 23/25 小时日影响 */
function calendarDay(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dayLabel(timestamp: number, now: number): string {
  // 脏数据里的无效时间:归到一组,不让整页渲染抛错
  if (!Number.isFinite(timestamp)) return '未知日期';
  const diffDays = Math.round((calendarDay(now) - calendarDay(timestamp)) / DAY_MS);
  if (diffDays === 0) return '今天';
  if (diffDays === 1) return '昨天';
  const sameYear = new Date(timestamp).getFullYear() === new Date(now).getFullYear();
  return (sameYear ? MONTH_DAY : YEAR_MONTH_DAY).format(timestamp);
}

/** 条目须已按新在前排序:相邻且同一天的归为一组 */
export function groupEntriesByDay(items: VisibleEntry[], now: number = Date.now()): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const item of items) {
    const day = dayLabel(item.entry.createdAt, now);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}
