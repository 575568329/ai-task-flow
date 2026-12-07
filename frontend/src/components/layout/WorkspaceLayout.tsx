// frontend/src/components/layout/WorkspaceLayout.tsx
// 工作区布局母版:上下文栏(树 / 分组列表)+ 内容区(顶栏固定,内容滚动)。
// 断点按应用根容器的宽度判定(App.tsx 上的 @container/app):
//  - ≥980:上下文栏常驻;
//  - <980:上下文栏变成抽屉,由顶栏最左的按钮打开,选中一项后自动收起
//    (选中值变化,或在抽屉里点到带 aria-current 的当前项,都会收起)。
// 开合状态在 JS 里始终存在,是否生效由断点决定,所以这里不需要知道当前宽度。
// 只收敛容器与开合,栏内内容与业务操作仍由各视图渲染。
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import { PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface WorkspaceCtxValue {
  /** 上下文栏的名称(如「建设主题」),拼进按钮的无障碍标签 */
  label: string;
  panelId: string;
  open: boolean;
  openRail: () => void;
  closeRail: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
}

/** 顶栏通过它拿到抽屉的开合;在没有上下文栏的视图里为 null */
const WorkspaceCtxContext = createContext<WorkspaceCtxValue | null>(null);

/** 上下文栏常驻时的宽度;变成抽屉后的尺寸与开合动效见 index.css 的 .workspace-rail */
const RAIL_CLASS = 'workspace-rail bg-sidebar flex w-[264px] shrink-0 flex-col border-r outline-none';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 当前项里可能嵌着的小控件;点它们不算「点了这一项」 */
const EMBEDDED_CONTROL_SELECTOR =
  'button, [role="button"], a[href], input, select, textarea, [role="menuitem"], [role="checkbox"], [role="switch"]';

/** 抽屉带着遮罩,是模态的:打开期间让 Tab 在栏内循环,焦点不落到被遮住的内容里 */
function keepFocusInsideRail(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;
  const active = document.activeElement;
  const leavingForwards = !event.shiftKey && active === last;
  const leavingBackwards = event.shiftKey && (active === first || active === event.currentTarget);
  if (leavingForwards || leavingBackwards) {
    event.preventDefault();
    (leavingForwards ? first : last).focus();
  }
}

/** 视图在顶栏里操作上下文栏的最小接口 */
export interface WorkspaceRail {
  /**
   * 打开上下文栏。focusPanel:false 表示打开后不把焦点移进去:
   * 窄屏下在顶栏搜索时结果在抽屉里,焦点必须留在搜索框,否则打一个字就断
   */
  openRail: (options?: { focusPanel?: boolean }) => void;
  closeRail: () => void;
}

interface WorkspaceLayoutProps {
  /** 上下文栏内容(通常是 WorkspaceSidebar);不传则内容占满整行 */
  sidebar?: ReactNode;
  /** 上下文栏的名称,用于栏本身与抽屉按钮的无障碍标签(如「建设主题」) */
  sidebarLabel?: string;
  /** 上下文栏里当前选中项的标识;变化时收起抽屉(选完即走,不挡内容) */
  selectionKey?: string;
  /** 顶栏(通常是 WorkspaceToolbar),不传则内容占满;视图要在顶栏里打开抽屉时用函数形式 */
  toolbar?: ReactNode | ((rail: WorkspaceRail) => ReactNode);
  children: ReactNode;
}

export function WorkspaceLayout({
  sidebar,
  sidebarLabel = '',
  selectionKey,
  toolbar,
  children,
}: WorkspaceLayoutProps) {
  const [railOpen, setRailOpen] = useState(false);
  const panelId = useId();
  const railRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const skipFocusOnOpen = useRef(false);
  const hasRail = sidebar != null;

  // 挂载时与选中项变化时都走到这里:挂载时本来就是关着的,等于不动
  useEffect(() => {
    setRailOpen(false);
  }, [selectionKey]);

  // 打开后把焦点移进抽屉,键盘用户不必穿过被遮住的内容
  useEffect(() => {
    if (!railOpen) return;
    if (skipFocusOnOpen.current) {
      skipFocusOnOpen.current = false;
      return;
    }
    railRef.current?.focus();
  }, [railOpen]);

  const openRail = (options?: { focusPanel?: boolean }) => {
    // 已经开着时不会有重新打开的那一拍,不能留下标记去影响下一次真正的打开
    if (!railOpen) skipFocusOnOpen.current = options?.focusPanel === false;
    setRailOpen(true);
  };

  /** 关上并把焦点还给顶栏的开关按钮 */
  const closeRail = () => {
    setRailOpen(false);
    toggleRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && railOpen) {
      event.stopPropagation();
      closeRail();
    }
  };

  /**
   * 抽屉里点到当前所在的项:选中值不变,selectionKey 那条路走不到,这里直接收起。
   * 约定:当前项把 aria-current 标在「选择它的那个按钮」上,嵌在里面的收藏星、复制按钮不算点这一项。
   */
  const handleRailClickCapture = (event: MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!railOpen || !(target instanceof Element)) return;
    const currentItem = target.closest('[aria-current="true"]');
    if (!currentItem) return;
    const control = target.closest(EMBEDDED_CONTROL_SELECTOR);
    if (control && control !== currentItem) return;
    setRailOpen(false);
  };

  const rail: WorkspaceRail = { openRail, closeRail };
  const ctx: WorkspaceCtxValue = {
    label: sidebarLabel,
    panelId,
    open: railOpen,
    openRail: () => openRail(),
    closeRail,
    toggleRef,
  };

  return (
    // 没有上下文栏就不向顶栏提供上下文:顶栏据此不渲染抽屉开关
    <WorkspaceCtxContext.Provider value={hasRail ? ctx : null}>
      <div className="relative flex h-full" onKeyDown={hasRail ? handleKeyDown : undefined}>
        {hasRail && (
          <>
            <aside
              id={panelId}
              ref={railRef}
              tabIndex={-1}
              aria-label={sidebarLabel}
              data-open={railOpen}
              onKeyDown={railOpen ? keepFocusInsideRail : undefined}
              onClickCapture={handleRailClickCapture}
              className={RAIL_CLASS}
            >
              {sidebar}
            </aside>
            {/* 遮罩只在抽屉打开时渲染;上下文栏常驻时由断点隐藏 */}
            {railOpen && (
              <div
                data-testid="ctx-scrim"
                aria-hidden="true"
                onClick={closeRail}
                className="bg-foreground/40 absolute inset-0 z-10 @min-[980px]/app:hidden"
              />
            )}
          </>
        )}
        <section className="flex min-w-0 flex-1 flex-col">
          {typeof toolbar === 'function' ? toolbar(rail) : toolbar}
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </section>
      </div>
    </WorkspaceCtxContext.Provider>
  );
}

interface WorkspaceSidebarProps {
  title: string;
  /** 标题右侧的操作按钮(刷新、指南等) */
  actions?: ReactNode;
  /** 标题与列表之间的固定区(如筛选、统计) */
  header?: ReactNode;
  /** 底部固定区(说明文字、次要入口) */
  footer?: ReactNode;
  children: ReactNode;
}

export function WorkspaceSidebar({ title, actions, header, footer, children }: WorkspaceSidebarProps) {
  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b px-4 py-2.5">
        <span className="flex-1 truncate text-sm font-semibold">{title}</span>
        {actions}
      </div>
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">{children}</div>
      {footer ? <div className="shrink-0 border-t p-3">{footer}</div> : null}
    </>
  );
}

interface WorkspaceToolbarProps {
  /** 搜索框,占标题与操作区之间的剩余宽度 */
  search?: ReactNode;
  /** 标题(视图名或当前范围) */
  title: ReactNode;
  /** 右侧操作区(筛选、新建) */
  actions?: ReactNode;
}

export function WorkspaceToolbar({ search, title, actions }: WorkspaceToolbarProps) {
  const ctx = useContext(WorkspaceCtxContext);
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2 @min-[1180px]/app:px-6">
      {/* 上下文栏变成抽屉后才显示的开关,固定在顶栏最左 */}
      {ctx && (
        <Button
          ref={ctx.toggleRef}
          variant="ghost"
          size="icon"
          aria-label={`${ctx.open ? '收起' : '打开'}${ctx.label}`}
          aria-expanded={ctx.open}
          aria-controls={ctx.panelId}
          onClick={() => (ctx.open ? ctx.closeRail() : ctx.openRail())}
          className="text-muted-foreground size-8 shrink-0 @min-[980px]/app:hidden"
        >
          <PanelLeft className="size-4" />
        </Button>
      )}
      <div className={cn('min-w-0 truncate text-base font-semibold', !search && 'flex-1')}>{title}</div>
      {search && <div className="min-w-[10rem] flex-1 @min-[1180px]/app:max-w-[480px]">{search}</div>}
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
