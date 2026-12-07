// frontend/src/components/SettingsSheet.tsx
// 设置侧滑面板(按组分栏):模型配置 / Claude 配置 / 存储与备份 / 关于与隐私。
// 侧栏「设置」入口打开。从右侧滑入,不遮挡正在看的页面;各组用按钮 + state 切换(组少,不引 Tabs 依赖)。
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { Database, SlidersHorizontal, Layers, Info } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { isMarketBuild } from '@/lib/appMode';
import { LlmConfigPanel } from './LlmConfigPanel';
import { StoragePanel } from './StoragePanel';
import { ClaudeProfilePanel } from './ClaudeProfilePanel';
import { AboutPanel } from './AboutPanel';

type SettingsTab = 'llm' | 'claude-profile' | 'storage' | 'about';

interface SettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 初始打开的分组(可选)。string 以便 uiStore 传递。 */
  initialTab?: string;
}

interface TabDef {
  key: SettingsTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const TABS: TabDef[] = [
  { key: 'llm', label: '模型配置', icon: SlidersHorizontal },
  { key: 'claude-profile', label: 'Claude 配置', icon: Layers },
  { key: 'storage', label: '存储与备份', icon: Database },
  { key: 'about', label: '关于与隐私', icon: Info },
];

/** 市场版隐藏 Claude 配置切换:它会读写用户 ~/.claude/settings.json,与工作记录无关 */
function visibleTabs(): TabDef[] {
  return isMarketBuild() ? TABS.filter((tab) => tab.key !== 'claude-profile') : TABS;
}

export function SettingsSheet({ open, onOpenChange, initialTab }: SettingsSheetProps) {
  const tabs = visibleTabs();
  const fallbackTab: SettingsTab = tabs[0]?.key ?? 'about';
  const resolveTab = (candidate?: string): SettingsTab => {
    const matched = tabs.find((tab) => tab.key === candidate);
    return matched ? matched.key : fallbackTab;
  };
  const [tab, setTab] = useState<SettingsTab>(resolveTab(initialTab));

  // 每次打开时按 initialTab 重置(支持外部指定跳到某一组;不可见的组回退到第一个)
  useEffect(() => {
    if (open) setTab(resolveTab(initialTab));
  }, [open, initialTab]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-3/4 gap-0 overflow-y-auto p-6 sm:max-w-[520px]">
        <SheetHeader className="pr-10">
          <SheetTitle className="text-xl">设置</SheetTitle>
          <SheetDescription>
            {isMarketBuild()
              ? '配置 LLM 模型、管理本地存储。MCP 工具说明见工作记录页「AI 使用指南」。'
              : '配置 LLM 模型、切换 Claude Code 多套配置、管理本地存储。MCP 工具说明见工作记录页「AI 使用指南」。'}
          </SheetDescription>
        </SheetHeader>

        {/* 分组切换条 */}
        <div className="mt-4 flex gap-1 border-b">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                'flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                tab === key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="py-4">
          {tab === 'llm' ? (
            <LlmConfigPanel />
          ) : tab === 'claude-profile' ? (
            <ClaudeProfilePanel />
          ) : tab === 'storage' ? (
            <StoragePanel />
          ) : (
            <AboutPanel />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
