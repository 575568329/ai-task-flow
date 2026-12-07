// 设置以侧滑面板呈现:按组分栏、切换显示对应面板,市场版不出现 Claude 配置。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { isMarketBuild } from '@/lib/appMode';
import { SettingsSheet } from '../SettingsSheet';

vi.mock('@/lib/appMode', () => ({ isMarketBuild: vi.fn(() => false) }));

vi.mock('../LlmConfigPanel', () => ({ LlmConfigPanel: () => <div data-testid="panel-llm" /> }));
vi.mock('../ClaudeProfilePanel', () => ({ ClaudeProfilePanel: () => <div data-testid="panel-claude" /> }));
vi.mock('../StoragePanel', () => ({ StoragePanel: () => <div data-testid="panel-storage" /> }));
vi.mock('../AboutPanel', () => ({ AboutPanel: () => <div data-testid="panel-about" /> }));

vi.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children }: { open: boolean; children?: ReactNode }) => (open ? <>{children}</> : null),
  SheetContent: ({ children }: { children?: ReactNode }) => <div role="dialog">{children}</div>,
  SheetHeader: ({ children }: { children?: ReactNode }) => <header>{children}</header>,
  SheetTitle: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
}));

const GROUPS = ['模型配置', 'Claude 配置', '存储与备份', '关于与隐私'];

beforeEach(() => {
  vi.mocked(isMarketBuild).mockReturnValue(false);
});

afterEach(cleanup);

describe('SettingsSheet', () => {
  it('shows the four groups in a side panel with the first one selected', () => {
    render(<SettingsSheet open onOpenChange={() => {}} />);

    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: '设置' })).toBeTruthy();
    for (const group of GROUPS) {
      expect(within(panel).getByRole('button', { name: group })).toBeTruthy();
    }
    expect(screen.getByTestId('panel-llm')).toBeTruthy();
  });

  it('switches to the panel of the clicked group', () => {
    render(<SettingsSheet open onOpenChange={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: '存储与备份' }));

    expect(screen.getByTestId('panel-storage')).toBeTruthy();
    expect(screen.queryByTestId('panel-llm')).toBeNull();
  });

  it('hides the Claude group in the market build', () => {
    vi.mocked(isMarketBuild).mockReturnValue(true);
    render(<SettingsSheet open onOpenChange={() => {}} />);

    expect(screen.queryByRole('button', { name: 'Claude 配置' })).toBeNull();
    expect(screen.getByRole('button', { name: '模型配置' })).toBeTruthy();
  });
});
