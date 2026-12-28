import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { loadProgress } from '@/lib/storage';

/** The link to the page that fills the form in. It says "Continuă" when this tab already has answers saved for the form. */
export function StartFormButton({ formId, fillPath }: {
  /** The form's folder name in packages/forms. */
  formId: string;
  /** Where the form is filled in. */
  fillPath: string;
}) {
  const [hasProgress, setHasProgress] = useState(false);

  // Checked again when the browser brings the page back from its cache, after the visitor went back from filling in.
  useEffect(() => {
    const checkProgress = () => setHasProgress(loadProgress(formId) != null);
    checkProgress();
    window.addEventListener('pageshow', checkProgress);
    return () => window.removeEventListener('pageshow', checkProgress);
  }, [formId]);

  return (
    <Button asChild className="mt-10 h-16 rounded-full text-xl font-semibold has-[>svg]:px-10">
      <a href={fillPath}>{hasProgress ? 'Continuă' : 'Începe'}<ArrowRight className="size-6" /></a>
    </Button>
  );
}
