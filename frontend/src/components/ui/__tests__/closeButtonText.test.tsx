// 弹窗与侧滑面板的关闭按钮只有图标,读屏靠 sr-only 文案——界面只留中文(用户要求),两种容器都覆盖。
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Dialog, DialogContent, DialogTitle } from '../dialog';
import { Sheet, SheetContent, SheetTitle } from '../sheet';

afterEach(cleanup);

describe('关闭按钮的无障碍文案', () => {
  it('弹窗用中文', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>新建建设主题</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: '关闭' })).toBeInTheDocument();
  });

  it('侧滑面板用中文', () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>AI 使用指南</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole('button', { name: '关闭' })).toBeInTheDocument();
  });
});
