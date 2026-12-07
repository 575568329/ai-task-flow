// frontend/src/components/ui/toaster.tsx
// 轻量自建 Toast(基于 zustand)。导出 toast 对象 + <Toaster /> 组件。
// 业务层契约:api/http.ts、stores/llmConfigStore.ts 直接 import { toast } 并调
// toast.success/error/info —— 此 API 务必保持稳定,不可改名。
// 第二个参数可选:带操作(如「撤销」)的提示条停留更久,悬停 / 聚焦期间暂停计时。
import { create } from 'zustand';
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

/** 提示条上的操作(如撤销删除) */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
}

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastAction;
}

interface ToastState {
  toasts: ToastItem[];
  push: (type: ToastType, message: string, options?: ToastOptions) => void;
  dismiss: (id: number) => void;
  /** 悬停 / 聚焦时暂停自动消失(指针正要去点「撤销」,提示条不能在这时候消失) */
  pause: (id: number) => void;
  resume: (id: number) => void;
}

/** 纯消息提示的停留时间 */
const TOAST_DURATION_MS = 4000;
/** 带操作的提示条要留出看清文字并点下去的时间 */
const TOAST_ACTION_DURATION_MS = 8000;

interface ToastTimer {
  /** 本段计时的时长;暂停那一刻改记为剩余时间,恢复时从它继续 */
  remainingMs: number;
  /** 本段计时的起点 */
  armedAt: number;
  /** 暂停期间没有句柄 */
  handle?: ReturnType<typeof setTimeout>;
}

const timers = new Map<number, ToastTimer>();

function clearTimer(id: number): void {
  const timer = timers.get(id);
  if (timer?.handle) clearTimeout(timer.handle);
  timers.delete(id);
}

function armTimer(id: number, remainingMs: number): void {
  clearTimer(id);
  const dismiss = () => useToastStore.getState().dismiss(id);
  timers.set(id, { remainingMs, armedAt: Date.now(), handle: setTimeout(dismiss, remainingMs) });
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (type, message, options) => {
    // 运行时(浏览器)用 Date.now 生成 id,避免使用 index 作 key
    const id = Date.now() + Math.random();
    set((state) => ({ toasts: [...state.toasts, { id, type, message, action: options?.action }] }));
    armTimer(id, options?.action ? TOAST_ACTION_DURATION_MS : TOAST_DURATION_MS);
  },
  dismiss: (id) => {
    clearTimer(id);
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
  pause: (id) => {
    const timer = timers.get(id);
    if (!timer?.handle) return;
    clearTimeout(timer.handle);
    timer.handle = undefined;
    timer.remainingMs = Math.max(0, timer.remainingMs - (Date.now() - timer.armedAt));
  },
  resume: (id) => {
    const timer = timers.get(id);
    if (!timer || timer.handle) return;
    armTimer(id, timer.remainingMs);
  },
}));

const show = (type: ToastType, message: string, options?: ToastOptions) =>
  useToastStore.getState().push(type, message, options);

// 业务层使用的命令式 API
export const toast = {
  success: (message: string, options?: ToastOptions) => show('success', message, options),
  error: (message: string, options?: ToastOptions) => show('error', message, options),
  info: (message: string, options?: ToastOptions) => show('info', message, options),
  warning: (message: string, options?: ToastOptions) => show('warning', message, options),
};

const ICON_MAP: Record<ToastType, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
};

const ICON_CLASS: Record<ToastType, string> = {
  success: 'text-emerald-500',
  error: 'text-destructive',
  info: 'text-primary',
  warning: 'text-amber-500',
};

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  const pause = useToastStore((s) => s.pause);
  const resume = useToastStore((s) => s.resume);

  return (
    // 贴内容区底部居中(App.tsx 把 <Toaster /> 放在 main 里):不挡顶栏的标题与操作
    <div className="pointer-events-none absolute bottom-6 left-1/2 z-[100] flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col items-center gap-2">
      {/* AnimatePresence 捕获 exit:toast 从 store 移除时滑出再卸载;layout 让其余 toast 平滑补位 */}
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICON_MAP[t.type];
          const action = t.action;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onPointerEnter={() => pause(t.id)}
              onPointerLeave={() => resume(t.id)}
              onFocusCapture={() => pause(t.id)}
              onBlurCapture={() => resume(t.id)}
              className="pointer-events-auto flex max-w-full items-center gap-2 rounded-md border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg"
            >
              <Icon className={`size-4 shrink-0 ${ICON_CLASS[t.type]}`} />
              <span className="min-w-0 truncate">{t.message}</span>
              {action && (
                <button
                  type="button"
                  onClick={() => {
                    dismiss(t.id);
                    action.onClick();
                  }}
                  className="text-primary ml-2 shrink-0 font-medium underline-offset-4 hover:underline"
                >
                  {action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="ml-2 text-muted-foreground transition-colors hover:text-foreground"
                aria-label="关闭"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
