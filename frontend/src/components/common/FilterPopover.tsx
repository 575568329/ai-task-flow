// frontend/src/components/common/FilterPopover.tsx
// 顶栏的「筛选」:项目 / 关联项目 / 阶段收在一个弹层里,顶栏只占一个按钮,省出的宽度留给搜索框。
// 改动即时生效(不用等关闭);按钮上标出生效的筛选数量,一眼知道当前列表被筛过。
// 各页面只传自己有的筛选项(选项为空即不显示该项),工作记录与结论页共用。
import { useState, type ReactNode } from 'react';
import { Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { WorkStageFilterChips } from '@/components/common/WorkStageFilterChips';
import type { StageFilter } from '@/lib/workStage';

export interface FilterValue {
  /** 实际归属项目名(路径归属或显式传入),空 = 不过滤 */
  project?: string;
  /** 关联项目名快照,空 = 不过滤 */
  relatedProject?: string;
  /** 多选阶段,空 = 不过滤 */
  stage: StageFilter;
}

interface Props {
  /** 筛选的对象,如「记录」「结论」;按钮与弹层标题据此命名(「筛选记录」) */
  noun: string;
  value: FilterValue;
  onChange: (next: FilterValue) => void;
  /** 项目字典里的名称;不传或为空时不显示「项目」 */
  projectOptions?: string[];
  /** 出现过的关联项目名;不传或为空时不显示「关联项目」 */
  relatedProjectOptions?: string[];
}

const EMPTY_OPTIONS: string[] = [];
const SELECT_CLASS = 'border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-md border px-2 text-xs outline-none focus-visible:ring-[3px]';

export function FilterPopover({
  noun, value, onChange, projectOptions = EMPTY_OPTIONS, relatedProjectOptions = EMPTY_OPTIONS,
}: Props) {
  const [open, setOpen] = useState(false);
  const activeCount =
    [value.project, value.relatedProject].filter(Boolean).length + (value.stage.length > 0 ? 1 : 0);
  const label = `筛选${noun}`;

  const patch = (changes: Partial<FilterValue>) => onChange({ ...value, ...changes });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 shrink-0 px-3 text-xs"
          aria-label={activeCount > 0 ? `${label}，${activeCount} 个生效的筛选` : label}
        >
          <Filter className="size-3.5" />筛选
          {activeCount > 0 && (
            <span className="bg-muted text-foreground ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-xs leading-[18px]">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <h2 className="text-sm font-semibold">{label}</h2>
        <div className="mt-3 space-y-4">
          {projectOptions.length > 0 && (
            <FilterField label="项目" hint="只看实际改动归属该项目的记录">
              <select
                aria-label="按项目筛选"
                value={value.project ?? ''}
                onChange={(e) => patch({ project: e.target.value })}
                className={SELECT_CLASS}
              >
                <option value="">全部项目</option>
                {projectOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </FilterField>
          )}
          {relatedProjectOptions.length > 0 && (
            <FilterField label="关联项目" hint="只看关联了该项目的记录">
              <select
                aria-label="按关联项目筛选"
                value={value.relatedProject ?? ''}
                onChange={(e) => patch({ relatedProject: e.target.value })}
                className={SELECT_CLASS}
              >
                <option value="">全部关联项目</option>
                {relatedProjectOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </FilterField>
          )}
          <FilterField label="阶段">
            <WorkStageFilterChips value={value.stage} onChange={(stage) => patch({ stage })} />
          </FilterField>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => patch({ project: '', relatedProject: '', stage: [] })}
          >
            清除筛选
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>完成</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        {hint && <span className="text-muted-foreground text-xs">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
