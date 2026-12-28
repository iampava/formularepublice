// Questions that anyone who lives in Romania answers without thinking, and that a bot filling in forms at random does not.
// The site is open source, so this keeps out spam bots, not someone who reads the code.
import { removeDiacritics } from './text.ts';

export const humanCheckQuestionIds = ['capital', 'flag-middle', 'delta-river', 'currency', 'national-day'] as const;

export type HumanCheckQuestionId = (typeof humanCheckQuestionIds)[number];

/** The question a page shows before it has picked one at random. */
export const firstHumanCheckQuestionId: HumanCheckQuestionId = 'capital';

/** A question shown under the suggestion form, with every answer we accept. */
interface HumanCheckQuestion {
  questionText: string;
  /** Written the way `normalizeHumanCheckAnswer` leaves them: lower case, no diacritics. */
  acceptedAnswers: readonly string[];
}

const humanCheckQuestionsById: Record<HumanCheckQuestionId, HumanCheckQuestion> = {
  capital: { questionText: 'Care este capitala României?', acceptedAnswers: ['bucuresti'] },
  'flag-middle': { questionText: 'Ce culoare are banda din mijloc a steagului României?', acceptedAnswers: ['galben', 'galbena'] },
  'delta-river': { questionText: 'Ce fluviu se varsă în Marea Neagră prin Deltă?', acceptedAnswers: ['dunarea', 'dunare'] },
  currency: { questionText: 'Cum se numește moneda României?', acceptedAnswers: ['leu', 'lei', 'leul', 'ron'] },
  'national-day': { questionText: 'În ce lună este Ziua Națională a României?', acceptedAnswers: ['decembrie', '12'] },
};

/** Picks a question at random, so a bot cannot learn one fixed answer from the page. */
export function pickHumanCheckQuestionId(
  /** Returns a number in [0, 1); `Math.random` unless a test needs a fixed pick. */
  getRandomNumber: () => number = Math.random,
): HumanCheckQuestionId {
  const pickedQuestionId = humanCheckQuestionIds.at(Math.floor(getRandomNumber() * humanCheckQuestionIds.length));
  if (pickedQuestionId == null) throw new Error('The random number was outside [0, 1)');
  return pickedQuestionId;
}

/** The question to show, in Romanian. */
export function getHumanCheckQuestionText(
  /** Which question. */
  questionId: HumanCheckQuestionId,
): string {
  return humanCheckQuestionsById[questionId].questionText;
}

/** Tells whether the answer is right, ignoring case, diacritics, spaces and punctuation around it. */
export function isHumanCheckAnswerCorrect(
  /** The question that was shown. */
  questionId: HumanCheckQuestionId,
  /** What the person typed. */
  typedAnswer: string,
): boolean {
  return humanCheckQuestionsById[questionId].acceptedAnswers.includes(normalizeHumanCheckAnswer(typedAnswer));
}

/** Lower case, no diacritics, no punctuation, and single spaces, so "  București! " reads as "bucuresti". */
function normalizeHumanCheckAnswer(
  /** What the person typed. */
  typedAnswer: string,
): string {
  return removeDiacritics(typedAnswer)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
