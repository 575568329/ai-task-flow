// frontend/src/components/layout/__tests__/workspaceLayout.test.tsx
// 工作区布局母版:上下文栏作为抽屉的开合、选中后收起、Esc 关闭并归还焦点。
// 断点生效与否取决于容器宽度,jsdom 不做布局,这里只验证开合逻辑。
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { WorkspaceLayout, WorkspaceSidebar, WorkspaceToolbar } from '../WorkspaceLayout';

function Harness({ selectionKey = '' }: { selectionKey?: string }) {
  return (
    <WorkspaceLayout
      sidebarLabel="建设主题"
      selectionKey={selectionKey}
      sidebar={(
        <WorkspaceSidebar title="工作记录">
          <button type="button">版本 A</button>
        </WorkspaceSidebar>
      )}
      toolbar={(
        <WorkspaceToolbar
          title="最近记录"
          search={<input aria-label="搜索工作记录" />}
          actions={<button type="button">记一条</button>}
        />
      )}
    >
      <p>条目内容</p>
    </WorkspaceLayout>
  );
}

const toggleOfRail = () => screen.getByRole('button', { name: /^(打开|收起)建设主题$/ });

describe('WorkspaceLayout', () => {
  afterEach(cleanup);

  it('names the context rail after what it lists', () => {
    render(<Harness />);
    expect(screen.getByRole('complementary', { name: '建设主题' })).toBeTruthy();
  });

  it('keeps the drawer closed until the toolbar toggle is used', () => {
    render(<Harness />);
    expect(toggleOfRail().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('ctx-scrim')).toBeNull();
  });

  it('opens the drawer from the toolbar toggle and closes it from the scrim', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开建设主题' }));
    expect(screen.getByRole('button', { name: '收起建设主题' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('ctx-scrim')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ctx-scrim'));
    expect(screen.getByRole('button', { name: '打开建设主题' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('ctx-scrim')).toBeNull();
  });

  it('closes the drawer on Escape and returns focus to the toggle', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开建设主题' }));
    fireEvent.keyDown(screen.getByRole('complementary', { name: '建设主题' }), { key: 'Escape' });
    expect(screen.getByRole('button', { name: '打开建设主题' }).getAttribute('aria-expanded')).toBe('false');
    expect(toggleOfRail()).toHaveFocus();
  });

  it('closes the drawer once something in the rail is selected', () => {
    const { rerender } = render(<Harness selectionKey="" />);
    fireEvent.click(screen.getByRole('button', { name: '打开建设主题' }));
    rerender(<Harness selectionKey="v_1" />);
    expect(screen.getByRole('button', { name: '打开建设主题' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the drawer when the current item is tapped again', () => {
    // 重复点当前所在的项:选中值不变,selectionKey 那条路走不到;当前项带 aria-current,据此收起
    render(
      <WorkspaceLayout
        sidebarLabel="建设主题"
        selectionKey="v_1"
        sidebar={(
          <WorkspaceSidebar title="工作记录">
            <button type="button" aria-current="true">版本 A</button>
          </WorkspaceSidebar>
        )}
        toolbar={<WorkspaceToolbar title="版本 A" />}
      >
        <p>条目内容</p>
      </WorkspaceLayout>,
    );
    fireEvent.click(screen.getByRole('button', { name: '打开建设主题' }));
    expect(toggleOfRail().getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '版本 A' }));

    expect(toggleOfRail().getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the drawer open when a control inside the current item is used', () => {
    // 当前项里嵌着的小控件(如收藏星)有自己的动作,不算「点了这一项」
    render(
      <WorkspaceLayout
        sidebarLabel="目录"
        selectionKey="a.md"
        sidebar={(
          <WorkspaceSidebar title="知识库">
            <button type="button" aria-current="true">
              文档 A
              <span role="button" aria-label="收藏">星</span>
            </button>
          </WorkspaceSidebar>
        )}
        toolbar={<WorkspaceToolbar title="文档 A" />}
      >
        <p>文档内容</p>
      </WorkspaceLayout>,
    );
    fireEvent.click(screen.getByRole('button', { name: '打开目录' }));

    fireEvent.click(screen.getByRole('button', { name: '收藏' }));

    expect(screen.getByRole('button', { name: '收起目录' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps Tab focus inside the open drawer', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开建设主题' }));
    const rail = screen.getByRole('complementary', { name: '建设主题' });
    const railButton = within(rail).getByRole('button', { name: '版本 A' });
    railButton.focus();
    // 栏里只有这一个可聚焦元素:Tab 应留在它身上,而不是跑到被遮住的内容里
    expect(fireEvent.keyDown(railButton, { key: 'Tab' })).toBe(false);
    expect(railButton).toHaveFocus();
  });

  it('leaves Tab alone when the drawer is closed', () => {
    render(<Harness />);
    expect(fireEvent.keyDown(screen.getByRole('button', { name: '版本 A' }), { key: 'Tab' })).toBe(true);
  });

  it('opens the rail on request without pulling focus out of the search box', () => {
    // 窄屏下在顶栏搜索时结果在抽屉里:抽屉要打开,但焦点必须留在搜索框,否则打一个字就断
    render(
      <WorkspaceLayout
        sidebarLabel="目录"
        sidebar={<WorkspaceSidebar title="目录"><button type="button">文档 A</button></WorkspaceSidebar>}
        toolbar={(rail) => (
          <WorkspaceToolbar
            title="知识库"
            search={<input aria-label="搜索文档" onChange={() => rail.openRail({ focusPanel: false })} />}
          />
        )}
      >
        <p>文档内容</p>
      </WorkspaceLayout>,
    );
    const search = screen.getByRole('textbox', { name: '搜索文档' });
    search.focus();
    fireEvent.change(search, { target: { value: '锁' } });
    expect(screen.getByRole('button', { name: '收起目录' }).getAttribute('aria-expanded')).toBe('true');
    expect(search).toHaveFocus();
  });

  it('renders neither rail nor toggle when the view has no context rail', () => {
    render(
      <WorkspaceLayout toolbar={<WorkspaceToolbar title="思维导图" />}>
        <p>导图列表</p>
      </WorkspaceLayout>,
    );
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByRole('button', { expanded: false })).toBeNull();
  });
});
