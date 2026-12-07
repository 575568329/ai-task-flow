// frontend/src/test/stubPopover.tsx
// 气泡卡片(@/components/ui/popover)的轻量替身,供视图测试使用:
// radix 的 Portal / 定位 / 焦点管理在 jsdom 里跑不起来,视图测试只关心「点触发器开合、内容里改条件」的接线。
// 用法:vi.mock('@/components/ui/popover', async () => (await import('@/test/stubPopover')).stubPopover)
import { createContext, useContext, useState, type ReactNode } from 'react';

interface PopoverContextValue {
  open: boolean;
  set: (open: boolean) => void;
}

const PopoverContext = createContext<PopoverContextValue | null>(null);

interface PopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

function Popover({ open, onOpenChange, children }: PopoverProps) {
  const [inner, setInner] = useState(false);
  const isOpen = open ?? inner;
  const set = (next: boolean) => {
    setInner(next);
    onOpenChange?.(next);
  };
  return <PopoverContext.Provider value={{ open: isOpen, set }}>{children}</PopoverContext.Provider>;
}

function PopoverTrigger({ children }: { children?: ReactNode }) {
  const context = useContext(PopoverContext);
  // 真实实现用 asChild 把触发器并到按钮上;替身包一层,点击冒泡上来即切换
  return <span onClick={() => context?.set(!context.open)}>{children}</span>;
}

function PopoverContent({ children }: { children?: ReactNode }) {
  const context = useContext(PopoverContext);
  return context?.open ? <div role="dialog">{children}</div> : null;
}

function PopoverAnchor(_: { children?: ReactNode }) {
  return null;
}

export const stubPopover = { Popover, PopoverTrigger, PopoverContent, PopoverAnchor };
