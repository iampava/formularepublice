import { getStepErrors } from '@formulare/engine/model';
import type { Data } from '@formulare/engine/types';
import type { PathScreen } from '@/lib/steps';
import { cn } from '@/lib/utils';

interface Props {
  /** The screens that apply to the user, in order. */
  pathScreens: PathScreen[];
  currentStepIndex: number;
  /** The group of the screen on show. */
  activeGroup: string;
  visited: Set<number>;
  data: Data;
  onSelect: (step: number) => void;
}

/** One bar per group of screens, filling up as its screens are done. Each bar jumps back to its group. */
export function Steps({ pathScreens, currentStepIndex, activeGroup, visited, data, onSelect }: Props) {
  const groups = [...new Set(pathScreens.map(({ step }) => step.group))];
  const activeStepIndexes = pathScreens.filter(({ step }) => step.group === activeGroup).map(({ stepIndex }) => stepIndex);
  return (
    <nav aria-label="Etapele cererii" className="page-container pt-5">
      <ol className="flex gap-1.5 sm:gap-2.5">
        {groups.map((group) => {
          const groupScreens = pathScreens.filter(({ step }) => step.group === group);
          const groupStepIndexes = groupScreens.map(({ stepIndex }) => stepIndex);
          const [firstStepIndex] = groupStepIndexes;
          const isActive = group === activeGroup;
          const missing = !isActive && groupScreens.some(({ stepIndex, step }) => visited.has(stepIndex) && getStepErrors(step, data).length > 0);
          const done = isActive ? groupStepIndexes.indexOf(currentStepIndex) + 1 : groupStepIndexes.filter((i) => visited.has(i)).length;
          return (
            <li key={group} className="min-w-0 flex-1">
              <button type="button" aria-current={isActive ? 'step' : undefined} onClick={() => { if (firstStepIndex != null) onSelect(firstStepIndex); }} className="group w-full cursor-pointer rounded-md py-1.5 text-left outline-offset-4">
                <span className="block h-1.5 overflow-hidden rounded-full bg-secondary transition group-hover:bg-border">
                  <span className={cn('block h-full rounded-full bg-primary transition-[width] duration-500', missing && 'bg-orange')} style={{ width: `${(100 * done) / groupStepIndexes.length}%` }} />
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
        <span className="font-semibold text-foreground">{activeGroup}</span>{activeStepIndexes.length > 1 && ` · ${activeStepIndexes.indexOf(currentStepIndex) + 1} din ${activeStepIndexes.length}`}
      </p>
    </nav>
  );
}
