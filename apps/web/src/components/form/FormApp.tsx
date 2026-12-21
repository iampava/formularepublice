import { useEffect, useState } from 'react';
import { type Entry, loadForm } from '@formulare/forms';
import { loadProgress } from '@/lib/storage';
import { Wizard } from './Wizard';

type Loaded = Awaited<ReturnType<typeof loadForm>>;

export default function FormApp({ entry }: { entry: Entry }) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    loadForm(entry.id).then(setLoaded, () => setFailed(true));
  }, [entry.id]);

  if (failed) return <p className="py-16 text-center">Formularul nu s-a putut încărca. Reîncărcați pagina.</p>;
  if (!loaded) return <p className="py-16 text-center text-muted-foreground">Se încarcă…</p>;

  const saved = loadProgress(entry.id);
  const valid = saved && (saved.step === -1 || loaded.form.steps[saved.step]);
  return (
    <Wizard
      key={round}
      entry={entry}
      {...loaded}
      initial={valid ? saved : { data: loaded.form.defaults(), step: -1, visited: [] }}
      onReset={() => {
        sessionStorage.removeItem(`form:${entry.id}`);
        setRound(round + 1);
      }}
    />
  );
}
