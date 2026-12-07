// 提示条:纯消息的调用契约不变;带操作(如撤销)的提示条停留更久,悬停 / 聚焦期间暂停计时。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { toast, Toaster, useToastStore } from '../toaster';

// 进出场动画不在本测试范围:退场要等动画结束才卸载,去掉后 store 一清 DOM 就跟着变。
// 事件处理函数要原样透传,悬停 / 聚焦的计时暂停靠它们
const ANIMATION_PROPS = ['initial', 'animate', 'exit', 'transition', 'layout'];
vi.mock('motion/react', () => ({
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  motion: {
    div: (props: Record<string, unknown>) => (
      <div {...Object.fromEntries(Object.entries(props).filter(([key]) => !ANIMATION_PROPS.includes(key)))} />
    ),
  },
}));

const PLAIN_DURATION_MS = 4000;
const ACTION_DURATION_MS = 8000;

const advance = (ms: number) => {
  act(() => vi.advanceTimersByTime(ms));
};

const toastCount = () => useToastStore.getState().toasts.length;

beforeEach(() => {
  vi.useFakeTimers();
  useToastStore.setState({ toasts: [] });
});

afterEach(() => {
  // 清掉还在计时的提示条,免得定时器漏到后面的用例
  for (const item of [...useToastStore.getState().toasts]) useToastStore.getState().dismiss(item.id);
  cleanup();
  vi.useRealTimers();
});

describe('Toaster', () => {
  it('dismisses a plain toast after the default duration', () => {
    render(<Toaster />);
    act(() => toast.success('已导出'));
    expect(screen.getByText('已导出')).toBeTruthy();

    advance(PLAIN_DURATION_MS - 1);
    expect(toastCount()).toBe(1);
    advance(1);
    expect(toastCount()).toBe(0);
  });

  it('keeps a toast with an action on screen longer than a plain one', () => {
    render(<Toaster />);
    act(() => toast.success('已删除「发布计划」', { action: { label: '撤销', onClick: () => {} } }));

    advance(PLAIN_DURATION_MS);
    expect(toastCount()).toBe(1);
    advance(ACTION_DURATION_MS - PLAIN_DURATION_MS);
    expect(toastCount()).toBe(0);
  });

  it('runs the action and dismisses when the action button is clicked', () => {
    const onClick = vi.fn();
    render(<Toaster />);
    act(() => toast.success('已删除「发布计划」', { action: { label: '撤销', onClick } }));

    fireEvent.click(screen.getByRole('button', { name: '撤销' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(toastCount()).toBe(0);
  });

  it('pauses the countdown while the pointer is over the toast and resumes after it leaves', () => {
    render(<Toaster />);
    act(() => toast.success('已删除「发布计划」', { action: { label: '撤销', onClick: () => {} } }));
    const card = screen.getByText('已删除「发布计划」').parentElement!;

    advance(ACTION_DURATION_MS / 2);
    fireEvent.pointerOver(card, { relatedTarget: document.body });
    advance(ACTION_DURATION_MS * 10);
    expect(toastCount()).toBe(1);

    fireEvent.pointerOut(card, { relatedTarget: document.body });
    advance(ACTION_DURATION_MS / 2 - 1);
    expect(toastCount()).toBe(1);
    advance(1);
    expect(toastCount()).toBe(0);
  });

  it('pauses the countdown while focus is inside the toast', () => {
    render(<Toaster />);
    act(() => toast.success('已删除「发布计划」', { action: { label: '撤销', onClick: () => {} } }));
    const undo = screen.getByRole('button', { name: '撤销' });

    fireEvent.focusIn(undo);
    advance(ACTION_DURATION_MS * 10);
    expect(toastCount()).toBe(1);

    fireEvent.focusOut(undo);
    advance(ACTION_DURATION_MS);
    expect(toastCount()).toBe(0);
  });
});
