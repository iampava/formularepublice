import { getStepErrors } from '@formulare/engine/model';
import type { Data, Step } from '@formulare/engine/types';
import { cn } from '@/lib/utils';

interface Props {
  steps: Step[];
  /** Indexes of the steps that apply to this user. */
  path: number[];
  current: number;
  visited: Set<number>;
  data: Data;
  onSelect: (step: number) => void;
}

/** One bar per group of screens, filling up as its screens are done. Each bar jumps back to its group. */
export function Steps({ steps, path, current, visited, data, onSelect }: Props) {
  const activeGroup = steps[current].group;
  const groups = [...new Set(path.map((stepIndex) => steps[stepIndex].group))];
  const activeScreens = path.filter((stepIndex) => steps[stepIndex].group === activeGroup);
  return (
    <nav aria-label="Etapele cererii" className="mx-auto max-w-5xl px-5 pt-5">
      <ol className="flex gap-1.5 sm:gap-2.5">
        {groups.map((group) => {
          const groupScreens = path.filter((stepIndex) => steps[stepIndex].group === group);
          const isActive = group === activeGroup;
          const missing = !isActive && groupScreens.some((stepIndex) => visited.has(stepIndex) && getStepErrors(steps[stepIndex], data).length > 0);
          const doneCount = isActive ? groupScreens.indexOf(current) + 1 : groupScreens.filter((stepIndex) => visited.has(stepIndex)).length;
          return (
            <li key={group} className="min-w-0 flex-1">
              <button type="button" aria-current={isActive ? 'step' : undefined} onClick={() => onSelect(groupScreens[0])} className="group w-full rounded-md py-1.5 text-left outline-offset-4">
                <span className="block h-1.5 overflow-hidden rounded-full bg-secondary transition group-hover:bg-border">
                  <span className={cn('block h-full rounded-full bg-primary transition-[width] duration-500', missing && 'bg-orange')} style={{ width: `${(100 * doneCount) / groupScreens.length}%` }} />
                </span>
                <span className={cn('mt-2 block text-sm leading-tight text-muted-foreground max-md:sr-only', isActive && 'font-semibold text-foreground')}>
                  {group}{missing && <span className="block text-xs text-destructive">de completat</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-sm text-muted-foreground md:hidden">
        <span className="font-semibold text-foreground">{activeGroup}</span>{activeScreens.length > 1 && ` · ${activeScreens.indexOf(current) + 1} din ${activeScreens.length}`}
      </p>
    </nav>
  );
}
