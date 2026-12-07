// frontend/src/components/worklog/searchFilter.ts
// 工作记录条目过滤纯函数:树选择(版本)+ 关键字模糊匹配(与后端 query_work 语义一致——
// title/detail/files.path 不区分大小写;keyword 非空时忽略树选择做全局搜索)。
import type { WorklogData, WorklogEntry } from '@ai-task-flow/shared';
import { matchStageFilter, type StageFilter } from '@/lib/workStage';
import type { VersionSelection } from './VersionRequirementTree';

/** 「最近」最多列出的条数:它是跨版本的浏览视图,要看某个版本的全部记录就去选那个版本 */
export const RECENT_LIMIT = 12;

export interface VisibleEntry {
  entry: WorklogEntry;
  /** 所属版本名(展示上下文) */
  version: string;
  /** 所属建设主题名;版本的主题已不存在(未归属)时为空 */
  program?: string;
}

export interface VisibleEntries {
  entries: VisibleEntry[];
  isSearching: boolean;
  /** 满足条件的条目总数(截断前);大于 entries.length 说明「最近」只列出了一部分 */
  total: number;
}

/** keyword 命中:title/detail/files.path 任一含关键字(不区分大小写) */
export function matchesKeyword(entry: WorklogEntry, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  const inTitle = entry.title.toLowerCase().includes(kw);
  const inDetail = entry.detail.toLowerCase().includes(kw);
  const inFiles = entry.files?.some((f) => f.path.toLowerCase().includes(kw)) ?? false;
  return inTitle || inDetail || inFiles;
}

/**
 * 计算右栏可见条目(新在前)。
 * - keyword 非空:全局搜索(忽略 selection),命中即显示——方便"想看的功能点是怎么做的"直接定位;
 * - 否则按树选择(版本 id)过滤;未选版本 = 「最近」,跨版本取最新的 RECENT_LIMIT 条。
 * - relatedProject 非空:只保留关联了该项目的条目;
 * - project 非空:按条目实际归属项目叠加过滤(与 selection 可共存)。
 * 筛选都先于「最近」的条数上限:留下的是满足条件的最新几条。
 */
export function filterEntries(
  data: WorklogData,
  selection: VersionSelection,
  keyword: string,
  stage: StageFilter = [],
  relatedProject?: string,
  project?: string,
): VisibleEntries {
  const isSearching = keyword.trim().length > 0;
  const related = relatedProject?.trim() || undefined;
  const projectName = project?.trim() || undefined;
  const scopedVersionId = isSearching ? undefined : selection.versionId;
  const programNames = new Map(data.programs.map((p) => [p.id, p.name]));
  const result: VisibleEntry[] = [];

  for (const version of data.versions) {
    if (scopedVersionId && version.id !== scopedVersionId) continue;
    for (const entry of version.entries) {
      if (!matchStageFilter(entry.stage, stage)) continue;
      // 条目实际归属项目(记录时路径归属或显式传入)
      if (projectName && entry.project !== projectName) continue;
      // 关联项目按名称快照匹配(与后端 query_work 的 relatedProject 口径一致)
      if (related && !entry.relatedProjects?.includes(related)) continue;
      if (isSearching && !matchesKeyword(entry, keyword)) continue;
      result.push({ entry, version: version.name, program: programNames.get(version.programId) });
    }
  }

  entriesSortNewestFirst(result);
  // 全局搜索与选了具体版本都看全部,只有「最近」按上限截断
  if (isSearching || scopedVersionId || result.length <= RECENT_LIMIT) {
    return { entries: result, isSearching, total: result.length };
  }
  return { entries: result.slice(0, RECENT_LIMIT), isSearching, total: result.length };
}

function entriesSortNewestFirst(entries: VisibleEntry[]): void {
  entries.sort((a, b) => b.entry.createdAt - a.entry.createdAt);
}
