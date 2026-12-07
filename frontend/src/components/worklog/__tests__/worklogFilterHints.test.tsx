// frontend/src/components/worklog/__tests__/worklogFilterHints.test.tsx
// 筛选弹层与提示:项目 / 关联项目 / 阶段收在顶栏的「筛选」弹层里,生效数量显示在按钮上;
// 筛选无结果时给「没有匹配的记录」而不是「还没有记录」;record/update 的 warnings 走 info toast。
// 重依赖子组件打桩,只验证 WorklogView 的接线与渲染。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { WorklogView } from '../WorklogView';
import { worklogApi } from '@/api/worklog';
import { toast } from '@/components/ui/toaster';
import { stageFilterLabel } from '@/lib/workStage';
import type { WorklogData, WorklogEntry } from '@ai-task-flow/shared';

vi.mock('@/api/worklog', () => ({
  worklogApi: {
    getTree: vi.fn(),
    record: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/components/ui/popover', async () => (await import('@/test/stubPopover')).stubPopover);

vi.mock('../VersionRequirementTree', () => ({
  VersionRequirementTree: (props: {
    onSelect: (sel: { versionId?: string }) => void;
  }) => (
    <div data-testid="tree">
      <button type="button" onClick={() => props.onSelect({ versionId: 'v_1' })}>
        stub-select-version
      </button>
    </div>
  ),
}));

vi.mock('../ProgramDialog', () => ({ ProgramDialog: () => null }));
vi.mock('../DeleteProgramDialog', () => ({ DeleteProgramDialog: () => null }));
vi.mock('../VersionDialog', () => ({ VersionDialog: () => null }));
vi.mock('../DeleteVersionDialog', () => ({ DeleteVersionDialog: () => null }));
vi.mock('../ProjectDictionaryDialog', () => ({ ProjectDictionaryDialog: () => null }));
vi.mock('../AiGuideView', () => ({ AiGuideView: () => null }));

vi.mock('../EntryItem', () => ({
  EntryItem: ({ entry, onSave }: {
    entry: WorklogEntry;
    onSave: (id: string, patch: { title?: string }) => Promise<void>;
  }) => (
    <div data-testid="entry-item">
      {entry.title}
      <button type="button" onClick={() => void onSave(entry.id, { title: `${entry.title}-改` })}>
        stub-save-{entry.id}
      </button>
    </div>
  ),
}));

vi.mock('../NewEntryForm', () => ({
  NewEntryForm: ({ onCreate }: {
    onCreate: (input: {
      versionId: string; title: string; detail: string;
    }) => Promise<void>;
  }) => (
    <button
      type="button"
      onClick={() => void onCreate({
        versionId: 'v_1', title: '新条目', detail: '详情',
      })}
    >
      stub-create-entry
    </button>
  ),
}));

function entry(over: Partial<WorklogEntry> & Pick<WorklogEntry, 'id' | 'title'>): WorklogEntry {
  return { detail: 'd', date: '2026-11-23', createdAt: 1, updatedAt: 1, ...over };
}

const tree: WorklogData = {
  projects: [
    { id: 'p_1', name: '项目A', createdAt: 1 },
    { id: 'p_2', name: '项目B', createdAt: 2 },
    { id: 'p_3', name: '项目C', createdAt: 3 },
  ],
  programs: [{ id: 'g_1', name: '建设主题', createdAt: 1 }],
  versions: [{
    id: 'v_1', name: 'V1', programId: 'g_1', createdAt: 1,
    entries: [
      entry({ id: 'e_1', title: '条目A', project: '项目A', stage: 'dev', createdAt: 2 }),
      entry({ id: 'e_2', title: '条目B', project: '项目B', stage: 'review', createdAt: 1 }),
    ],
  }],
};

const mockedGetTree = vi.mocked(worklogApi.getTree);
const mockedRecord = vi.mocked(worklogApi.record);
const mockedUpdate = vi.mocked(worklogApi.update);

// 有生效的筛选时,按钮的无障碍名称会带上数量(「筛选记录，2 个生效的筛选」)
const FILTER_BUTTON = /^筛选记录/;

/** 打开筛选弹层并进入某个版本 */
async function openFiltersOnVersion() {
  render(<WorklogView />);
  await screen.findByTestId('tree');
  fireEvent.click(screen.getByText('stub-select-version'));
  await waitFor(() => expect(screen.getAllByTestId('entry-item')).toHaveLength(2));
  fireEvent.click(screen.getByRole('button', { name: FILTER_BUTTON }));
  return screen.getByRole('dialog');
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetTree.mockResolvedValue(tree);
});

afterEach(() => {
  cleanup();
});

describe('WorklogView 筛选与提示', () => {
  it('stacks the project filter with the selected version', async () => {
    const filters = await openFiltersOnVersion();

    fireEvent.change(within(filters).getByLabelText('按项目筛选'), { target: { value: '项目B' } });

    // 改完立刻生效,不用等关闭弹层
    const items = screen.getAllByTestId('entry-item');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('条目B');
  });

  it('shows how many filters are active and clears them in one go', async () => {
    const filters = await openFiltersOnVersion();
    expect(screen.getByRole('button', { name: FILTER_BUTTON })).not.toHaveTextContent(/\d/);

    fireEvent.change(within(filters).getByLabelText('按项目筛选'), { target: { value: '项目A' } });
    const stageGroup = within(filters).getByRole('group', { name: '按阶段筛选' });
    fireEvent.click(within(stageGroup).getByRole('button', { name: stageFilterLabel('dev') }));

    // 项目 + 阶段 = 2 个生效的筛选;条目A 是开发阶段且属于项目A
    expect(screen.getByRole('button', { name: FILTER_BUTTON })).toHaveTextContent('2');
    expect(screen.getAllByTestId('entry-item')).toHaveLength(1);

    fireEvent.click(within(filters).getByRole('button', { name: '清除筛选' }));

    expect(screen.getByRole('button', { name: FILTER_BUTTON })).not.toHaveTextContent(/\d/);
    expect(screen.getAllByTestId('entry-item')).toHaveLength(2);
  });

  it('keeps the filters after the popover is closed', async () => {
    const filters = await openFiltersOnVersion();

    fireEvent.change(within(filters).getByLabelText('按项目筛选'), { target: { value: '项目A' } });
    fireEvent.click(within(filters).getByRole('button', { name: '完成' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByTestId('entry-item')).toHaveLength(1);
  });

  it('shows the no-match state when filters yield nothing and restores records on clear', async () => {
    const filters = await openFiltersOnVersion();

    fireEvent.change(within(filters).getByLabelText('按项目筛选'), { target: { value: '项目C' } });

    const state = await screen.findByRole('region', { name: '没有匹配的记录' });
    expect(within(state).queryByText(/还没有记录/)).toBeNull();

    fireEvent.click(within(state).getByRole('button', { name: '清除筛选' }));

    await waitFor(() => expect(screen.getAllByTestId('entry-item')).toHaveLength(2));
  });

  it('surfaces record warnings via info toast', async () => {
    mockedRecord.mockResolvedValue({
      entryId: 'e_new', path: 'V1/需求A/e_new', createdProject: false, createdVersion: false,
      warnings: ['以下关联项目不存在，已忽略：拼错的'],
    });
    render(<WorklogView />);
    await screen.findByTestId('tree');

    fireEvent.click(screen.getByText('记一条'));
    fireEvent.click(screen.getByText('stub-create-entry'));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('以下关联项目不存在，已忽略：拼错的'));
    expect(toast.success).toHaveBeenCalledWith('已记录');
  });

  it('surfaces update warnings via info toast', async () => {
    mockedUpdate.mockResolvedValue({
      id: 'e_1', path: 'V1/需求A/e_1',
      warnings: ['当前路径未归属任何项目，可在页面绑定路径'],
    });
    render(<WorklogView />);
    await screen.findByTestId('tree');
    fireEvent.click(screen.getByText('stub-select-version'));

    fireEvent.click(await screen.findByText('stub-save-e_1'));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('当前路径未归属任何项目，可在页面绑定路径'));
    expect(toast.success).toHaveBeenCalledWith('已更新');
  });
});
