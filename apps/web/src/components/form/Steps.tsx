import { getStepErrors } from '@formulare/engine/model';
import type { Data, Step } from '@formulare/engine/types';
import { getStepAt } from '@/lib/steps';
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
  const active = getStepAt(steps, current).group;
  const groups = [...new Set(path.map((i) => getStepAt(steps, i).group))];
  const activeScreens = path.filter((i) => getStepAt(steps, i).group === active);
  return (
    <nav aria-label="Etapele cererii" className="mx-auto max-w-5xl px-5 pt-5">
      <ol className="flex gap-1.5 sm:gap-2.5">
        {groups.map((group) => {
          const mine = path.filter((i) => getStepAt(steps, i).group === group);
          const [firstScreen] = mine;
          const isActive = group === active;
          const missing = !isActive && mine.some((i) => visited.has(i) && getStepErrors(getStepAt(steps, i), data).length > 0);
          const done = isActive ? mine.indexOf(current) + 1 : mine.filter((i) => visited.has(i)).length;
          return (
            <li key={group} className="min-w-0 flex-1">
              <button type="button" aria-current={isActive ? 'step' : undefined} onClick={() => { if (firstScreen != null) onSelect(firstScreen); }} className="group w-full rounded-md py-1.5 text-left outline-offset-4">
                <span className="block h-1.5 overflow-hidden rounded-full bg-secondary transition group-hover:bg-border">
                  <span className={cn('block h-full rounded-full bg-primary transition-[width] duration-500', missing && 'bg-orange')} style={{ width: `${(100 * done) / mine.length}%` }} />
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
        <span className="font-semibold text-foreground">{active}</span>{activeScreens.length > 1 && ` · ${activeScreens.indexOf(current) + 1} din ${activeScreens.length}`}
      </p>
    </nav>
  );
}
