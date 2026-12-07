// frontend/src/components/SidebarNav.tsx
// 应用导航栏:四个视图切换 + 主题切换 + 设置入口(storageWarn 红点)。
// 宽度跟随应用根容器(App.tsx 上的 @container/app),不提供手动折叠:
//  - ≥1180:带文字,208px;
//  - <1180:图标栏 72px,悬停或键盘聚焦时显示名称。
// 不用 shadcn sidebar(那是 dashboard 布局,过重);本应用只需纵向导航条。
import {
  BookOpen,
  ClipboardList,
  Lightbulb,
  Network,
  Sun,
  Moon,
  Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/lib/utils';

// worklog 转型 Step6:'worklog'(工作记录)为默认落地视图
export type ViewKey = 'worklog' | 'conclusion' | 'knowledge' | 'mindmap';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'worklog', label: '工作记录', icon: ClipboardList },
  { key: 'conclusion', label: '结论', icon: Lightbulb },
  { key: 'knowledge', label: '知识库', icon: BookOpen },
  { key: 'mindmap', label: '思维导图', icon: Network },
];

/** 导航项与底部入口共用:带文字时靠左,图标栏时居中 */
const NAV_BUTTON_CLASS =
  'group relative h-9 w-full justify-start gap-2.5 px-2.5 font-normal @max-[1179px]/app:justify-center @max-[1179px]/app:px-0';
/** 图标栏下隐藏的可见文字(无障碍名称由 aria-label 保证) */
const NAV_LABEL_CLASS = 'truncate @max-[1179px]/app:hidden';

/** 图标栏下才出现:悬停或键盘聚焦时显示的名称提示 */
function RailTooltip({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="bg-popover text-popover-foreground pointer-events-none absolute top-1/2 left-full z-50 ml-2 -translate-y-1/2 rounded-md border px-2 py-1 text-xs whitespace-nowrap opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 @min-[1180px]/app:hidden"
    >
      {label}
    </span>
  );
}

interface SidebarNavProps {
  activeView: ViewKey;
  onViewChange: (view: ViewKey) => void;
  onOpenSettings: () => void;
}

export function SidebarNav({ activeView, onViewChange, onOpenSettings }: SidebarNavProps) {
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const localAccess = useUIStore((s) => s.localAccess);
  const storageWarn = useUIStore((s) => s.storageWarn);
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const themeLabel = theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';

  return (
    <aside className="bg-sidebar text-sidebar-foreground flex h-full w-[208px] shrink-0 flex-col border-r transition-[width] duration-150 motion-reduce:transition-none @max-[1179px]/app:w-[72px]">
      {/* 品牌 */}
      <div className="flex h-12 shrink-0 items-center gap-2.5 px-4 @max-[1179px]/app:justify-center @max-[1179px]/app:px-0">
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-md"
        >
          <ClipboardList className="size-3.5" />
        </span>
        <span className={cn('text-sm font-semibold', NAV_LABEL_CLASS)}>AI 工作记录</span>
      </div>

      {/* 视图导航 */}
      <nav aria-label="主要视图" className="flex flex-1 flex-col gap-1 p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.key;
          return (
            <Button
              key={item.key}
              variant="ghost"
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={cn(
                NAV_BUTTON_CLASS,
                active &&
                  'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground',
              )}
              onClick={() => onViewChange(item.key)}
            >
              <Icon className="size-4 shrink-0" />
              <span className={NAV_LABEL_CLASS}>{item.label}</span>
              <RailTooltip label={item.label} />
            </Button>
          );
        })}
      </nav>

      {/* 底部:主题 + 设置 */}
      <div className="flex shrink-0 flex-col gap-1 border-t p-3">
        <Button variant="ghost" aria-label={themeLabel} className={NAV_BUTTON_CLASS} onClick={toggleTheme}>
          <ThemeIcon className="size-4 shrink-0" />
          <span className={NAV_LABEL_CLASS}>{themeLabel}</span>
          <RailTooltip label={themeLabel} />
        </Button>
        {localAccess && (
          <Button variant="ghost" aria-label="设置" className={NAV_BUTTON_CLASS} onClick={onOpenSettings}>
            <Settings className="size-4 shrink-0" />
            <span className={NAV_LABEL_CLASS}>设置</span>
            {storageWarn && (
              <span aria-hidden="true" className="bg-destructive absolute top-2 right-2 size-2 rounded-full" />
            )}
            <RailTooltip label="设置" />
          </Button>
        )}
      </div>
    </aside>
  );
}
