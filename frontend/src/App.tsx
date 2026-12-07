// frontend/src/App.tsx
// 应用骨架:启动副作用(健康检查 / 存储红点)+ 视图切换(keep-alive)+ 主题。
// worklog 转型 Step6:工作记录页为默认落地视图。
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { motion, useAnimationControls } from 'motion/react';
import { SidebarNav, type ViewKey } from '@/components/SidebarNav';
import { WorklogView } from '@/components/views/WorklogView';
import { ConclusionView } from '@/components/views/ConclusionView';
import { KnowledgeView } from '@/components/views/KnowledgeView';
import { MindmapView } from '@/components/views/MindmapView';
import { SettingsSheet } from '@/components/SettingsSheet';
import { Toaster } from '@/components/ui/toaster';
import { ImagePreviewOverlay } from '@/components/ui/image-preview';
import { useUIStore } from '@/stores/uiStore';
import { fetchHealth, systemApi } from '@/api/system';

const VIEWS: Record<ViewKey, ComponentType> = {
  worklog: WorklogView,
  conclusion: ConclusionView,
  knowledge: KnowledgeView,
  mindmap: MindmapView,
};

function App() {
  const [activeView, setActiveView] = useState<ViewKey>('worklog');
  const settingsOpen = useUIStore((s) => s.settingsOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const settingsTab = useUIStore((s) => s.settingsTab);
  // 视图切换淡入:keep-alive 架构下视图不卸载(保留分栏等状态),
  // 故只对主内容区整体做 opacity 淡入,而非逐视图进退场(那会丢失各视图状态)。
  const viewControls = useAnimationControls();

  // 启动副作用:健康检查定 localAccess、存储占用定侧边栏红点。
  useEffect(() => {
    const { setLocalAccess, setStorageWarn } = useUIStore.getState();
    void fetchHealth().then((h) => setLocalAccess(h.localAccess));
    // 启动拉一次占用,定侧边栏红点(silent:后端未就绪不弹错)
    void systemApi.getStorage().then((s) => setStorageWarn(s.warning));
  }, []);

  // activeView 变化 → 主内容区快速淡入(不卸载视图,状态得以保留);
  // 同时打点 viewEnterTick,让 keep-alive 的目标视图感知"用户切回来了"(worklog 据此静默重拉)
  useEffect(() => {
    void viewControls.start({ opacity: [0, 1], transition: { duration: 0.15, ease: 'easeOut' } });
    useUIStore.getState().bumpViewEnter(activeView);
  }, [activeView, viewControls]);

  return (
    // @container/app:导航栏与各视图的上下文栏按"应用根容器"的宽度切换形态。
    // 浏览器窗口、uTools 主窗(802)、独立窗口拖窄都以它为准,视口断点在嵌入场景下会误判
    <div className="@container/app bg-background text-foreground flex h-screen overflow-hidden">
      <SidebarNav
        activeView={activeView}
        onViewChange={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {/* @container:内部视图按"实际内容宽"做紧凑/宽敞降级(容器查询),
          独立窗口拖窄、uTools 主窗 802 都按 main 实宽触发,视口断点会误判。
          relative:提示条相对内容区定位 */}
      <main className="@container relative flex-1 overflow-hidden">
        <motion.div animate={viewControls} className="h-full">
          {/* keep-alive:全部挂载,用 hidden 切换,保留各视图内部状态 */}
          {(Object.keys(VIEWS) as ViewKey[]).map((key) => {
            const View = VIEWS[key];
            return (
              <div key={key} className="h-full" hidden={key !== activeView}>
                <View />
              </div>
            );
          })}
        </motion.div>
        {/* 提示条贴内容区底部居中:放在视图容器外,不跟着视图切换一起淡入淡出 */}
        <Toaster />
      </main>
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} initialTab={settingsTab ?? undefined} />
      <ImagePreviewOverlay />
    </div>
  );
}

export default App;
