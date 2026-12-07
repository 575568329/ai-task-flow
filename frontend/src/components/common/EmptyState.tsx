// frontend/src/components/common/EmptyState.tsx
// 通用空态:标题 + 说明 + 可选的分步引导 + 出路(按钮)。纯展示,文案与动作由调用方给。
import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface EmptyStateStep {
  title: string;
  text: string;
}

interface EmptyStateProps {
  /** 同时作为无障碍名称(按 role=region 可查),文案要说清「现在是什么情况」 */
  title: string;
  description?: ReactNode;
  /** 分步引导(如首次使用),按顺序编号 */
  steps?: EmptyStateStep[];
  /** 出错态(如连不上后端):标题用警示色,并声明为 alert 让读屏立即播报 */
  error?: boolean;
  /** 底部的出路,通常是一个或多个按钮 */
  actions?: ReactNode;
}

export function EmptyState({ title, description, steps, error = false, actions }: EmptyStateProps) {
  return (
    <section
      aria-label={title}
      role={error ? 'alert' : undefined}
      className={cn(
        'mx-auto my-16 flex w-full max-w-[560px] flex-col gap-4 rounded-lg border border-dashed p-8 text-center',
        error && 'border-destructive',
      )}
    >
      <h2 className={cn('text-xl leading-snug font-semibold', error && 'text-destructive')}>{title}</h2>
      {description && (
        <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
      )}
      {steps && (
        // 列数随宽度自适应:放得下三列就并排,窄窗口自动折成单列
        <ol className="grid list-none grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-4 text-left">
          {steps.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-1.5 text-sm leading-relaxed">
              <span
                aria-hidden="true"
                className="bg-primary text-primary-foreground inline-flex size-6 items-center justify-center rounded-full font-mono text-xs"
              >
                {index + 1}
              </span>
              <span className="font-semibold">{step.title}</span>
              <span className="text-muted-foreground">{step.text}</span>
            </li>
          ))}
        </ol>
      )}
      {actions && <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  );
}

/** 连不上后端:各视图共用同一份说明与出路(取不到数据时不能显示「还没有…」,会误导为数据为空) */
export function LoadFailedState({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      error
      title="连不上后端服务"
      description={(
        <>
          页面打开了，但数据取不到。通常是后端进程没有启动，或者刚升级完还在重启。
          开发模式下在项目根目录执行 <code className="bg-muted rounded px-1 font-mono text-xs">npm run dev</code>
          ；插件里完全退出 uTools 再打开一次。
        </>
      )}
      actions={<Button onClick={onRetry}><RefreshCw className="size-4" />重试</Button>}
    />
  );
}
