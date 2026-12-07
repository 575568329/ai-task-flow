// frontend/src/components/worklog/detailSections.ts
// 条目「详细说明」按小节拆分:模板固定为「需求 / 方案 / 实现 / 验证」(Bug 类为「问题 / 原因 / 解决 / 验证」),
// 都用 ### 标题分隔。条目卡折叠时只露前几节,其余等展开。
/** 折叠时露出的小节数 */
export const COLLAPSED_SECTIONS = 2;

const HEADING_LINE = /^#{1,6}\s+\S/;
const FENCE_LINE = /^\s*(```|~~~)/;

/** 返回每一节的原文(含标题行);标题之前的前言单独算一节,没有标题时整篇是一节,空白输入返回空数组 */
export function splitDetailSections(detail: string): string[] {
  const sections: string[] = [];
  let lines: string[] = [];
  // 代码块里的 # 开头行不是小节标题
  let inFence = false;

  const closeSection = () => {
    if (lines.join('').trim()) sections.push(lines.join('\n'));
    lines = [];
  };

  for (const line of detail.split('\n')) {
    if (FENCE_LINE.test(line)) inFence = !inFence;
    if (!inFence && HEADING_LINE.test(line)) closeSection();
    lines.push(line);
  }
  closeSection();
  return sections;
}
