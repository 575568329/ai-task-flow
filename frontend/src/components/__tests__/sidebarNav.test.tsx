// frontend/src/components/__tests__/sidebarNav.test.tsx
// 导航栏:四个视图的名称与当前项标记、视图切换、主题切换、设置入口。
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { SidebarNav, type ViewKey } from '../SidebarNav';
import { useUIStore } from '@/stores/uiStore';

const VIEW_LABELS = ['工作记录', '结论', '知识库', '思维导图'];

function renderNav(activeView: ViewKey = 'worklog', onOpenSettings = () => {}) {
  const onViewChange = vi.fn();
  render(
    <SidebarNav activeView={activeView} onViewChange={onViewChange} onOpenSettings={onOpenSettings} />,
  );
  return { onViewChange };
}

/** 导航条里每个视图按钮的无障碍名称。收成图标栏后文字不可见,名称必须始终可用 */
const navButtonNames = () => within(screen.getByRole('navigation', { name: '主要视图' }))
  .getAllByRole('button')
  .map((button) => button.getAttribute('aria-label'));

describe('SidebarNav', () => {
  afterEach(() => {
    cleanup();
    useUIStore.setState({ theme: 'light', localAccess: true, storageWarn: false });
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('names every view for assistive tech, whatever the rail width', () => {
    renderNav();
    expect(navButtonNames()).toEqual(VIEW_LABELS);
  });

  it('marks only the active view as the current page', () => {
    renderNav('conclusion');
    const current = screen.getAllByRole('button', { current: 'page' });
    expect(current.map((button) => button.getAttribute('aria-label'))).toEqual(['结论']);
  });

  it('switches the view when a nav item is clicked', () => {
    const { onViewChange } = renderNav();
    fireEvent.click(screen.getByRole('button', { name: '知识库' }));
    expect(onViewChange).toHaveBeenCalledWith('knowledge');
  });

  it('toggles the theme and persists the choice', () => {
    renderNav();
    fireEvent.click(screen.getByRole('button', { name: '切换到深色模式' }));
    expect(useUIStore.getState().theme).toBe('dark');
    expect(localStorage.getItem('ai-task-flow-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    // 切过去之后,按钮说的是"再切回浅色"
    expect(screen.getByRole('button', { name: '切换到浅色模式' })).toBeTruthy();
  });

  it('opens settings from the footer', () => {
    const onOpenSettings = vi.fn();
    renderNav('worklog', onOpenSettings);
    fireEvent.click(screen.getByRole('button', { name: '设置' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('hides the settings entry when reached from another machine', () => {
    useUIStore.setState({ localAccess: false });
    renderNav();
    expect(screen.queryByRole('button', { name: '设置' })).toBeNull();
  });
});
