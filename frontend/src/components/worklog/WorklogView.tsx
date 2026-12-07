// frontend/src/components/worklog/WorklogView.tsx
// 工作记录页(应用默认落地视图):左栏「最近 + 建设主题 → 版本」树 + 右栏条目流。
// 未选版本 = 「最近」:跨版本取最新几条、按天分组;选了版本看该版本的全部记录。
// 数据局部 state(单一树,能局部不全局);每次操作后重拉全树(读不缓存,与后端锁协议一致)。
// 项目已降为字典(路径归属/筛选),路径绑定与三态展示移到「项目字典」弹窗。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw, BookOpenText, FolderGit2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toaster';
import { useUIStore } from '@/stores/uiStore';
import { worklogApi } from '@/api/worklog';
import type {
  WorklogData,
  WorklogRecordRequest,
  WorkStage,
} from '@ai-task-flow/shared';
import { VersionRequirementTree, type VersionSelection } from './VersionRequirementTree';
import { ProgramDialog } from './ProgramDialog';
import { DeleteProgramDialog } from './DeleteProgramDialog';
import { VersionDialog } from './VersionDialog';
import { DeleteVersionDialog } from './DeleteVersionDialog';
import { ProjectDictionaryDialog } from './ProjectDictionaryDialog';
import { EntryItem } from './EntryItem';
import { NewEntryForm } from './NewEntryForm';
import { AiGuideView } from './AiGuideView';
import { SearchInput } from '@/components/common/SearchInput';
import { WorkspaceLayout, WorkspaceSidebar, WorkspaceToolbar } from '@/components/layout/WorkspaceLayout';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { StageFilter } from '@/lib/workStage';
import { filterEntries, type VisibleEntry } from './searchFilter';
import { groupEntriesByDay } from './recentDays';
import { FilterPopover } from '@/components/common/FilterPopover';
import { WorklogEmptyState, resolveWorklogEmptyKind } from './WorklogEmptyState';

const errMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function WorklogView() {
  const [data, setData] = useState<WorklogData>({ projects: [], programs: [], versions: [] });
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selection, setSelection] = useState<VersionSelection>({});
  /** AI 使用指南:侧滑面板,从右侧滑入,不顶替当前页面 */
  const [guideOpen, setGuideOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [keyword, setKeyword] = useState(''); // 全局模糊搜索(标题/详情/文件路径)
  const [stageFilter, setStageFilter] = useState<StageFilter>([]);
  const [relatedFilter, setRelatedFilter] = useState(''); // 关联项目筛选(项目名快照,空=不过滤)
  const [projectFilter, setProjectFilter] = useState(''); // 实际归属项目筛选(项目名,空=不过滤)
  const [expandAll, setExpandAll] = useState<boolean | null>(null);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  /** 新建主题弹窗 */
  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  /** 弹窗目标:新建版本(从主题行右键进入时预选主题) / 删除版本 / 删除主题 */
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  const [versionDialogProgramId, setVersionDialogProgramId] = useState<string | undefined>(undefined);
  const [deleteVersionId, setDeleteVersionId] = useState<string | null>(null);
  const [deleteProgramId, setDeleteProgramId] = useState<string | null>(null);

  /** 竞态守卫:只有最新一次 refresh 的响应可以落盘(慢的旧响应丢弃) */
  const refreshSeq = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++refreshSeq.current;
    try {
      const tree = await worklogApi.getTree();
      if (seq !== refreshSeq.current) return; // 已有更新的请求在途,丢弃本次
      setData(tree);
      setLoadFailed(false);
      // selection 跟随数据:指向的版本不存在(被改名/删除)则回退
      setSelection((prev) => {
        if (!prev.versionId) return prev;
        if (!tree.versions.some((v) => v.id === prev.versionId)) return {};
        return prev;
      });
    } catch {
      if (seq !== refreshSeq.current) return;
      setLoadFailed(true); // 拉取失败保留现有数据,空态文案据此切换(不误导为"没有记录")
      toast.error('工作记录加载失败,请确认后端已启动');
    } finally {
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // keep-alive 视图激活打点:切回本视图时静默重拉(AI 刚经 MCP 记的条目即见,无需手动刷新)
  const worklogEnterTick = useUIStore((s) => s.viewEnterTick?.worklog ?? 0);
  useEffect(() => {
    if (worklogEnterTick > 0) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 打点变化即意图
  }, [worklogEnterTick]);

  // 可见条目:keyword 非空 → 全局搜索(忽略树选择);否则按树选择(版本)过滤,
  // 未选版本 = 「最近」(跨版本、有条数上限)。新在前。
  const { entries: visibleEntries, isSearching, total: matchedTotal } = useMemo(
    () => filterEntries(data, selection, keyword, stageFilter, relatedFilter, projectFilter),
    [data, selection, keyword, stageFilter, relatedFilter, projectFilter],
  );
  // 「最近」的条目来自不同主题/版本,按天归拢才看得出时间线;搜索与具体版本平铺
  const isRecentView = !isSearching && !selection.versionId;
  // 跨版本的列表里每条都带「主题 / 版本」,才知道它属于哪件事
  const showBreadcrumb = isSearching || !selection.versionId;
  const dayGroups = useMemo(
    () => (isRecentView ? groupEntriesByDay(visibleEntries) : []),
    [isRecentView, visibleEntries],
  );
  const filtersActive = stageFilter.length > 0 || !!projectFilter || !!relatedFilter;

  // 「关联项目」下拉选项:全树条目 relatedProjects 去重(名称快照,与筛选口径一致)
  const relatedProjectOptions = useMemo(() => {
    const names = new Set<string>();
    for (const version of data.versions) {
      for (const entry of version.entries) {
        for (const name of entry.relatedProjects ?? []) {
          if (name) names.add(name);
        }
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [data]);

  // 数据刷新后所选关联项目不存在(如关联被清理)则回退为不过滤
  useEffect(() => {
    if (relatedFilter && !relatedProjectOptions.includes(relatedFilter)) setRelatedFilter('');
  }, [relatedFilter, relatedProjectOptions]);

  // 「实际归属项目」下拉选项:项目字典名称,按名称排序
  const projectOptions = useMemo(
    () => data.projects.map((p) => p.name).sort((a, b) => a.localeCompare(b)),
    [data.projects],
  );

  // 项目被删除/改名后,残留的筛选值回退为不过滤
  useEffect(() => {
    if (projectFilter && !projectOptions.includes(projectFilter)) setProjectFilter('');
  }, [projectFilter, projectOptions]);

  // 新建条目的版本下拉数据
  const versionOptions = useMemo(
    () => data.versions.map((v) => ({ id: v.id, name: v.name })),
    [data],
  );

  const selectedVersion = useMemo(
    () => data.versions.find((v) => v.id === selection.versionId),
    [data, selection.versionId],
  );
  const selectedProgram = useMemo(
    () => data.programs.find((p) => p.id === selectedVersion?.programId),
    [data.programs, selectedVersion],
  );

  /** 点击条目上的关联项目徽标:按该项目名筛选(清空关键词,保留当前树选择) */
  const handleRelatedBadgeClick = (projectName: string) => {
    setKeyword('');
    setRelatedFilter(projectName);
  };

  /** 树操作统一包装:失败提示,成功重拉 */
  const runTreeAction = async (fn: () => Promise<unknown>, successTitle: string) => {
    try {
      await fn();
      await refresh();
      toast.success(successTitle);
    } catch (err) {
      toast.error(`操作失败:${errMessage(err)}`);
    }
  };

  /** 打开新建版本弹窗;从主题行右键进入时预选该主题 */
  const openVersionDialog = (programId?: string) => {
    setVersionDialogProgramId(programId);
    setVersionDialogOpen(true);
  };

  /** 版本创建成功:刷新并把选择落在新版本上(树对新版本天然展开所属主题) */
  const handleVersionCreated = async ({ id }: { id: string; name: string }) => {
    setSelection({ versionId: id });
    await refresh();
  };

  /** 主题创建成功:刷新(弹窗保持打开以展示可复制的 g_xxx) */
  const handleProgramCreated = async () => {
    await refresh();
  };

  /** 强确认弹窗的删除动作:级联删除该主题下版本与条目,失败向上抛由弹窗提示 */
  const confirmDeleteProgram = async (programId: string) => {
    const versionIds = new Set(
      data.versions.filter((v) => v.programId === programId).map((v) => v.id),
    );
    await worklogApi.deleteProgram(programId);
    if (selection.versionId && versionIds.has(selection.versionId)) setSelection({});
    await refresh();
    toast.success('主题已删除');
  };

  /** 强确认弹窗的删除动作:失败向上抛,由弹窗提示并保持打开 */
  const confirmDeleteVersion = async (versionId: string) => {
    await worklogApi.deleteVersion(versionId);
    if (selection.versionId === versionId) setSelection({});
    await refresh();
    toast.success('版本已删除');
  };

  const handleCreate = async (input: {
    versionId: string;
    title: string;
    detail: string;
    tags?: string[];
    stage?: WorkStage;
  }) => {
    try {
      // 后端把空/缺失 stage 视为「未标注」;shared 的 stage 已可选,直接用请求类型,无需窄化断言
      const payload: WorklogRecordRequest = {
        versionId: input.versionId,
        title: input.title,
        detail: input.detail,
        ...(input.tags ? { tags: input.tags } : {}),
        ...(input.stage ? { stage: input.stage } : {}),
      };
      const result = await worklogApi.record(payload);
      setCreating(false);
      setSelection({ versionId: input.versionId });
      await refresh();
      toast.success('已记录');
      // 未知关联项目 / 路径未归属等非阻塞提示(后端 warnings)
      if (result.warnings?.length) toast.info(result.warnings.join('；'));
    } catch (err) {
      toast.error(`记录失败:${errMessage(err)}`);
    }
  };

  const handleSave = async (
    id: string,
    patch: { title?: string; detail?: string; tags?: string[]; stage?: WorkStage },
  ) => {
    try {
      const result = await worklogApi.update(id, patch);
      await refresh();
      toast.success('已更新');
      if (result.warnings?.length) toast.info(result.warnings.join('；'));
    } catch (err) {
      toast.error(`更新失败:${errMessage(err)}`);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await worklogApi.deleteEntry(id);
      await refresh();
      toast.success('已删除(删除前已自动快照备份)');
    } catch (err) {
      toast.error(`删除失败:${errMessage(err)}`);
    }
  };

  const handleSelect = (sel: VersionSelection) => {
    setSelection(sel);
  };

  const clearFilters = () => {
    setStageFilter([]);
    setProjectFilter('');
    setRelatedFilter('');
  };

  /** 条目卡:跨版本的列表带上「主题 / 版本」面包屑 */
  const renderEntry = ({ entry, version, program }: VisibleEntry) => (
    <EntryItem
      key={entry.id}
      entry={entry}
      contextLabel={showBreadcrumb ? [program, version].filter(Boolean).join(' / ') : undefined}
      expandAll={expandAll}
      onSave={handleSave}
      onDelete={handleDeleteEntry}
      onRelatedClick={handleRelatedBadgeClick}
    />
  );

  if (loading) {
    return <div className="text-muted-foreground flex h-full items-center justify-center text-sm">加载工作记录…</div>;
  }

  const emptyKind = resolveWorklogEmptyKind({
    creating,
    visibleCount: visibleEntries.length,
    loadFailed,
    hasScope: data.programs.length > 0 || data.versions.length > 0,
    isSearching,
    hasFilters: filtersActive,
    versionSelected: !!selection.versionId,
  });

  const titleText = isSearching
    ? `搜索「${keyword.trim()}」`
    : selection.versionId
      ? `${selectedProgram?.name ?? '主题'} / ${selectedVersion?.name ?? '版本'}`
      : '最近记录';

  // 弹窗目标从最新树数据反查;目标被外部删除时弹窗自动卸载
  const deleteTargetVersion = deleteVersionId
    ? data.versions.find((v) => v.id === deleteVersionId)
    : undefined;
  const deleteTargetProgram = deleteProgramId
    ? data.programs.find((p) => p.id === deleteProgramId)
    : undefined;

  return (
    <WorkspaceLayout
      sidebarLabel="建设主题"
      selectionKey={selection.versionId ?? ''}
      sidebar={(
        <WorkspaceSidebar
          title="工作记录"
          actions={(
            <>
              <Button
                variant="ghost" size="sm" className="size-7 p-0"
                title="新建版本"
                onClick={() => openVersionDialog()}
              >
                <Plus className="size-3.5" />
              </Button>
              <Button variant="ghost" size="sm" className="size-7 p-0" title="刷新(AI 刚记的条目点这里可见;切换视图也会自动刷新)" onClick={() => void refresh()}>
                <RefreshCw className="size-3.5" />
              </Button>
              <Button
                variant="ghost" size="sm" className="size-7 p-0"
                title="项目字典与路径绑定"
                onClick={() => setProjectDialogOpen(true)}
              >
                <FolderGit2 className="size-3.5" />
              </Button>
              <Button
                variant="ghost" size="sm" className="size-7 p-0"
                title="AI 使用指南(什么时候让 AI 调用什么工具)"
                onClick={() => setGuideOpen(true)}
              >
                <BookOpenText className="size-3.5" />
              </Button>
            </>
          )}
        >
          <VersionRequirementTree
            data={data}
            selection={selection}
            loadFailed={loadFailed}
            onSelect={handleSelect}
            onCreateProgramClick={() => setProgramDialogOpen(true)}
            onCreateVersionClick={openVersionDialog}
            onDeleteVersionClick={(versionId) => setDeleteVersionId(versionId)}
            onDeleteProgramClick={(programId) => setDeleteProgramId(programId)}
            onRenameProgram={(programId, newName) => runTreeAction(
              () => worklogApi.renameProgram(programId, newName), '主题已重命名',
            )}
            onRenameVersion={(versionId, newName) => runTreeAction(
              () => worklogApi.renameVersion(versionId, newName), '版本已重命名',
            )}
          />
        </WorkspaceSidebar>
      )}
      toolbar={(
        <WorkspaceToolbar
          search={(
            <SearchInput
              value={keyword}
              onChange={setKeyword}
              placeholder="搜索记录：标题、内容、文件路径"
              ariaLabel="搜索工作记录"
            />
          )}
          title={(
            <>
              {titleText}
              {relatedFilter && (
                <span className="text-muted-foreground ml-2 text-xs font-normal">· 筛选关联「{relatedFilter}」</span>
              )}
              {projectFilter && (
                <span className="text-muted-foreground ml-2 text-xs font-normal">· 筛选项目「{projectFilter}」</span>
              )}
              {visibleEntries.length > 0 && (
                <span className="text-muted-foreground ml-2 text-xs font-normal">{visibleEntries.length} 条</span>
              )}
            </>
          )}
          actions={(
            <>
              <FilterPopover
                noun="记录"
                value={{ project: projectFilter, relatedProject: relatedFilter, stage: stageFilter }}
                onChange={(next) => {
                  setProjectFilter(next.project ?? '');
                  setRelatedFilter(next.relatedProject ?? '');
                  setStageFilter(next.stage);
                }}
                projectOptions={projectOptions}
                relatedProjectOptions={relatedProjectOptions}
              />
              {visibleEntries.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 px-3 text-xs"
                  onClick={() => setExpandAll((value) => !(value ?? false))}
                >
                  {expandAll ? '全部收起' : '全部展开'}
                </Button>
              )}
              <Button
                size="sm"
                className="h-8 shrink-0 px-3 text-xs"
                onClick={() => setCreating(true)}
              >
                <Plus className="size-3.5" />记一条
              </Button>
            </>
          )}
        />
      )}
    >
      {/* 条目展开后是「正文 + 文件/改动」两栏,内容列放宽才放得下;窄窗口自动堆叠 */}
      <div className="mx-auto max-w-5xl space-y-4 p-4 @xl:p-6">
        {creating && (
          <NewEntryForm
            versions={versionOptions}
            defaultVersionId={selection.versionId ?? ''}
            onCreate={handleCreate}
            onCancel={() => setCreating(false)}
          />
        )}

        {emptyKind ? (
          <WorklogEmptyState
            kind={emptyKind}
            versionName={selectedVersion?.name}
            hasKeyword={isSearching}
            hasFilters={filtersActive}
            actions={{
              openGuide: () => setGuideOpen(true),
              createProgram: () => setProgramDialogOpen(true),
              createEntry: () => setCreating(true),
              clearSearch: () => setKeyword(''),
              clearFilters,
              retry: () => void refresh(),
            }}
          />
        ) : (
          <>
            {dayGroups.length > 0 ? (
              // 「最近」按天分组;同一天的条目新在前
              dayGroups.map((group, index) => (
                <section key={`${group.day}-${index}`} aria-label={`${group.day}的记录`} className="space-y-3">
                  <h2 className="text-muted-foreground text-xs font-medium">{group.day}</h2>
                  {group.items.map(renderEntry)}
                </section>
              ))
            ) : (
              <div className="space-y-3">{visibleEntries.map(renderEntry)}</div>
            )}
            {matchedTotal > visibleEntries.length && (
              <p className="text-muted-foreground py-2 text-center text-xs">
                共 {matchedTotal} 条，只显示最近 {visibleEntries.length} 条。要看某个版本的全部记录，在左侧选择版本。
              </p>
            )}
          </>
        )}
      </div>

      <ProgramDialog
        open={programDialogOpen}
        onClose={() => setProgramDialogOpen(false)}
        onCreated={handleProgramCreated}
      />

      <VersionDialog
        open={versionDialogOpen}
        programs={data.programs}
        defaultProgramId={versionDialogProgramId}
        onClose={() => {
          setVersionDialogOpen(false);
          setVersionDialogProgramId(undefined);
        }}
        onCreated={handleVersionCreated}
      />

      {deleteTargetProgram && (
        <DeleteProgramDialog
          open
          programName={deleteTargetProgram.name}
          onClose={() => setDeleteProgramId(null)}
          onConfirm={() => confirmDeleteProgram(deleteTargetProgram.id)}
        />
      )}

      {deleteTargetVersion && (
        <DeleteVersionDialog
          open
          versionName={deleteTargetVersion.name}
          onClose={() => setDeleteVersionId(null)}
          onConfirm={() => confirmDeleteVersion(deleteTargetVersion.id)}
        />
      )}

      <ProjectDictionaryDialog
        projects={data.projects}
        open={projectDialogOpen}
        onOpenChange={setProjectDialogOpen}
        onChanged={() => refresh()}
      />

      {/* AI 使用指南:侧滑面板,不打断当前页面 */}
      <Sheet open={guideOpen} onOpenChange={setGuideOpen}>
        <SheetContent className="w-3/4 gap-0 overflow-y-auto p-6 sm:max-w-[520px]">
          <SheetHeader className="pr-10">
            <SheetTitle className="text-xl">AI 使用指南</SheetTitle>
            <SheetDescription>
              在终端(Claude Code/ZCode)对 AI 说下面这些话,它就会调用对应的工作记录工具。
              干完活先记录、再汇报——成果不留在对话里。
            </SheetDescription>
          </SheetHeader>
          <AiGuideView />
        </SheetContent>
      </Sheet>
    </WorkspaceLayout>
  );
}
