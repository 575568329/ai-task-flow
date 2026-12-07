// 阶段多选筛选的一排切换按钮:8 个阶段 + 「未标注」;空选 = 全部。
// 给顶栏的「筛选」弹层用(FilterPopover)——空间有限,再套一层下拉会被弹层边缘裁掉;
// 表单里的单选用 WorkStageSelect。
import { STAGE_FILTER_OPTIONS, stageFilterLabel, type StageFilterItem } from '@/lib/workStage';
import { cn } from '@/lib/utils';

interface Props {
  value: StageFilterItem[];
  onChange: (value: StageFilterItem[]) => void;
  ariaLabel?: string;
}

export function WorkStageFilterChips({ value, onChange, ariaLabel = '按阶段筛选' }: Props) {
  const toggle = (option: StageFilterItem) => {
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  };

  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {STAGE_FILTER_OPTIONS.map((option) => {
        const pressed = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={pressed}
            onClick={() => toggle(option)}
            className={cn(
              'h-7 rounded-full border px-2.5 text-xs transition-colors',
              pressed
                ? 'bg-primary text-primary-foreground border-primary'
                : 'hover:bg-accent hover:text-accent-foreground',
            )}
          >
            {stageFilterLabel(option)}
          </button>
        );
      })}
    </div>
  );
}
