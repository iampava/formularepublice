import { Check } from 'lucide-react';
import { stepErrors } from '@formulare/engine/model';
import type { Data, Step } from '@formulare/engine/types';
import { Progress } from '@/components/ui/progress';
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

export function StepList({ steps, path, current, visited, data, onSelect }: Props) {
  const position = path.indexOf(current);
  const active = steps[current].group;
  const inGroup = path.filter((i) => steps[i].group === active);
  const groups = [...new Set(path.map((i) => steps[i].group))];
  return (
    <nav aria-label="Etapele cererii" className="md:sticky md:top-8 md:self-start">
      <div className="md:hidden">
        <Progress value={(100 * position) / (path.length - 1)} aria-label="Progres" />
        <p className="mt-2 text-sm text-muted-foreground">{active}{inGroup.length > 1 && ` · ${inGroup.indexOf(current) + 1} din ${inGroup.length}`}</p>
      </div>
      <ol className="hidden gap-1 md:grid">
        {groups.map((group, n) => {
          const mine = path.filter((i) => steps[i].group === group);
          const isActive = group === active;
          const missing = !isActive && mine.some((i) => visited.has(i) && stepErrors(steps[i], data).length > 0);
          const done = !isActive && !missing && mine.every((i) => visited.has(i) && !steps[i].final);
          return (
            <li key={group}>
              <button
                type="button"
                aria-current={isActive ? 'step' : undefined}
                onClick={() => onSelect(mine[0])}
                className={cn('flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-secondary', isActive && 'font-semibold')}
              >
                <span
                  aria-hidden
                  className={cn('grid size-7 shrink-0 place-items-center rounded-full border border-input bg-card text-sm', {
                    'border-primary bg-primary text-primary-foreground': isActive,
                    'border-success bg-success text-white': done,
                    'border-orange text-orange': missing,
                  })}
                >
                  {done ? <Check className="size-4" /> : n + 1}
                </span>
                <span>{group}{missing && <span className="block text-sm font-normal text-orange">de completat</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
