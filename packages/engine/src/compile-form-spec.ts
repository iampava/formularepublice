// Turns a form spec (plain JSON) into the `Form` the website and the PDF writer use, by working out its expressions.
// This lets forms move to the spec one at a time. Once every form has moved, the website can read the spec directly.
import { formatAmount } from './amounts';
import { convertToText, evaluateExpression, findVariableReads, isTruthy, type ExpressionResult } from './expression';
import type { ConditionalText, Expression, FormSpec, MultiOption, Option, OptionGroup, Field as SpecField } from './form-spec';
import { getAllFields, resolve } from './model';
import { requireValue } from './required';
import type { Data, Field, Form, Option as FormOption, Printed, Step, Value, When } from './types';

/** A field of the spec that asks a question, as opposed to a heading, a note or a button. */
type QuestionSpecField = Extract<SpecField, { type: 'text' | 'date' | 'select' | 'choice' | 'multi' | 'check' }>;

/** An expression of the spec, with where it is, for messages. */
interface PlacedExpression { place: string; expression: Expression }

/** Turns a form spec into a `Form`. Throws, listing every problem, when the spec reads answers that do not exist or has other mistakes. */
export function compileFormSpec(
  /** The form spec, already checked against `formSpecSchema`. */
  formSpec: FormSpec,
): Form {
  const problems = findFormSpecProblems(formSpec);
  if (problems.length > 0) throw new Error(`The form spec has problems:\n- ${problems.join('\n- ')}`);

  const calculationsByKey = new Map(Object.entries(formSpec.calculations));
  const keysBeingRead = new Set<string>();
  // Answers already worked out during the outermost evaluation under way. While one runs the answers cannot change,
  // so a question read by several conditions is worked out once instead of again for each of them.
  let answerCache: { data: Data; answersByKey: Map<string, ExpressionResult> } | null = null;

  /** The value of an answer or a calculation, as it ends up on the paper. */
  const readAnswer = (
    /** The key of the question or the name of the calculation. */
    answerKey: string,
    /** The user's answers. */
    data: Data,
  ): ExpressionResult => {
    const cachedAnswers = answerCache?.data === data ? answerCache.answersByKey : null;
    if (cachedAnswers?.has(answerKey)) return cachedAnswers.get(answerKey) ?? null;
    // Loading the form already refuses loops; this guards against one that slipped through.
    if (keysBeingRead.has(answerKey)) throw new Error(`"${answerKey}" depends on itself`);
    keysBeingRead.add(answerKey);
    try {
      const calculation = calculationsByKey.get(answerKey);
      const answer = calculation === undefined
        ? resolve(form, requireValue(fieldsByKey.get(answerKey), `the question "${answerKey}"`), data)
        : evaluate(calculation, data);
      cachedAnswers?.set(answerKey, answer);
      return answer;
    } finally {
      keysBeingRead.delete(answerKey);
    }
  };
  const evaluate = (expression: Expression, data: Data): ExpressionResult => {
    const isOutermost = answerCache == null;
    if (isOutermost) answerCache = { data, answersByKey: new Map() };
    try {
      return evaluateExpression(expression, { kind: 'answers', readAnswer: (answerKey) => readAnswer(answerKey, data) });
    } finally {
      if (isOutermost) answerCache = null;
    }
  };
  const createWhen = (expression: Expression): When => (data) => isTruthy(evaluate(expression, data));
  /** All the conditions together, or `undefined` when there are none, because the `Form` leaves `show` out then. */
  const createOptionalWhen = (expressions: (Expression | undefined)[]): When | undefined => {
    const conditions = expressions.filter((expression) => expression !== undefined);
    return conditions.length === 0 ? undefined : (data) => conditions.every((condition) => isTruthy(evaluate(condition, data)));
  };
  /**
   * Answers worked out for other questions, by their key, as a quick button or a suggestion fills them in.
   * An answer worked out as `null` is cleared by a quick button (`clear`), and left as it is by a suggestion (`skip`).
   */
  const createAnswerFiller = (expressionsByKey: Record<string, Expression>, nullAnswer: 'clear' | 'skip') => {
    const expressionEntries = Object.entries(expressionsByKey);
    return (data: Data) => Object.fromEntries(expressionEntries.flatMap(([answerKey, expression]) => {
      const filledAnswer = evaluate(expression, data);
      return filledAnswer == null && nullAnswer === 'skip' ? [] : [[answerKey, convertToText(filledAnswer)]];
    }));
  };
  /**
   * The suggestions a question makes for others, worked out from the answers. For a question answered with text, the text just typed
   * is put in its place; ticks and lists are read from the answers, since only they keep their type.
   */
  const compileFills = (
    /** The question that makes the suggestions. */
    questionField: QuestionSpecField,
  ): Field['fills'] => {
    if (questionField.fills == null) return undefined;
    const fillAnswers = createAnswerFiller(questionField.fills, 'skip');
    const isAnsweredWithText = questionField.type !== 'check' && questionField.type !== 'multi';
    return (typedAnswer, data) => fillAnswers(isAnsweredWithText ? { ...data, [questionField.key]: typedAnswer } : data);
  };
  const compileOption = (option: Option | MultiOption): FormOption => ({
    value: option.value, label: option.label, hint: option.hint, pdf: option.tick, show: option.show === undefined ? undefined : createWhen(option.show),
    exclusive: 'exclusive' in option ? option.exclusive : undefined,
  });

  /** A question, with the conditions of the step and section it is in. */
  const compileQuestion = (questionField: QuestionSpecField, show: When | undefined): Field => {
    const { required, calculate } = questionField;
    const questionBase = {
      key: questionField.key, label: questionField.label, hint: questionField.hint, w: questionField.width, show,
      req: required === undefined || typeof required === 'boolean' ? required : createWhen(required),
      derive: calculate && { when: createWhen(calculate.when), get: (data: Data) => convertToValue(evaluate(calculate.value, data)) },
      fills: compileFills(questionField),
    };
    switch (questionField.type) {
      case 'text': return {
        ...questionBase, type: 'text', pdf: questionField.pdf, check: questionField.validate, suggest: questionField.suggestions, auto: questionField.autocomplete,
        numeric: questionField.inputMode === 'numeric' || undefined, tel: questionField.inputMode === 'tel' || undefined,
      };
      case 'date': return {
        ...questionBase, type: 'date', pdf: questionField.pdf, long: questionField.format === 'line' || undefined, notBefore: questionField.notBefore,
      };
      case 'select': {
        const { options } = questionField;
        return isOptionGroupList(options)
          ? { ...questionBase, type: 'select', pdf: questionField.pdf, groups: options.map((group): [string, FormOption[]] => [group.label, group.options.map(compileOption)]) }
          : { ...questionBase, type: 'select', pdf: questionField.pdf, options: options.map(compileOption) };
      }
      case 'choice': return { ...questionBase, type: 'choice', pdf: questionField.pdf, options: questionField.options.map(compileOption) };
      case 'multi': return { ...questionBase, type: 'multi', options: questionField.options.map(compileOption) };
      case 'check': return { ...questionBase, type: 'check' };
      default: {
        const unhandledField = questionField satisfies never;
        throw new Error(`Unhandled question: ${JSON.stringify(unhandledField)}`);
      }
    }
  };

  /** Any field, with the conditions of the step and section it is in. */
  const compileField = (specField: SpecField, inheritedShows: Expression[]): Field => {
    const show = createOptionalWhen([...inheritedShows, specField.show]);
    switch (specField.type) {
      case 'heading': return { key: specField.key, type: 'heading', label: specField.label, show };
      case 'note': {
        const { text } = specField;
        return { key: specField.key, type: 'note', label: '', show, text: (data) => convertToText(evaluate(text, data)) };
      }
      case 'quick': return { key: specField.key, type: 'quick', label: specField.label, show, set: createAnswerFiller(specField.set, 'clear') };
      case 'text':
      case 'date':
      case 'select':
      case 'choice':
      case 'multi':
      case 'check': return compileQuestion(specField, show);
      default: {
        const unhandledField = specField satisfies never;
        throw new Error(`Unhandled field: ${JSON.stringify(unhandledField)}`);
      }
    }
  };

  const steps = formSpec.steps.map((step): Step => ({
    group: step.group, title: step.title, intro: step.intro, final: step.final,
    show: step.show === undefined ? undefined : createWhen(step.show),
    sections: step.sections.map((section) => ({
      title: section.title,
      fields: section.fields.map((specField) => compileField(specField, [step.show, section.show].filter((show) => show !== undefined))),
    })),
  }));
  const keptPages = formSpec.pages;
  const checkTicks = listSpecFields(formSpec).flatMap((specField): Printed[] => {
    if (specField.type !== 'check' || specField.tick === undefined) return [];
    const { key } = specField;
    return [{ tick: specField.tick, when: (data) => readAnswer(key, data) === true }];
  });
  const form: Form = {
    prepare: formSpec.prepare,
    fileName: (data) => convertToText(evaluate(formSpec.fileName, data)),
    defaults: () => Object.fromEntries(Object.entries(formSpec.defaults).map(([answerKey, prefilledAnswer]) => [
      answerKey,
      // Nothing is answered yet, and loading the form refuses defaults that read answers.
      Array.isArray(prefilledAnswer) ? prefilledAnswer.map((expression) => convertToText(evaluate(expression, {}))) : convertToValue(evaluate(prefilledAnswer, {})),
    ])),
    steps,
    pages: keptPages && ((data) => keptPages.filter((keptPage) => keptPage.when === undefined || isTruthy(evaluate(keptPage.when, data))).map((keptPage) => keptPage.page)),
    attachments: (data) => selectTexts(formSpec.attachments, (expression) => evaluate(expression, data)),
    after: (data) => selectTexts(formSpec.after, (expression) => evaluate(expression, data)),
    printed: [
      ...formSpec.printed.map((printedValue): Printed => ('tick' in printedValue
        ? { tick: printedValue.tick, when: createWhen(printedValue.when) }
        : { pdf: printedValue.pdf, get: (data) => convertToValue(evaluate(printedValue.value, data)), writtenAs: printedValue.writtenAs })),
      ...checkTicks,
    ],
    unused: formSpec.unused,
  };
  const fieldsByKey = new Map(getAllFields(form).map((field) => [field.key, field]));
  return form;
}

/**
 * Lists the mistakes in a form spec that its schema cannot see: keys used twice, reads of answers that do not exist,
 * answers that end up depending on themselves, answers filled in for questions that do not exist, a number of last steps other than one, and steps other than the last without sections.
 * Empty when there are none.
 */
export function findFormSpecProblems(
  /** The form spec, already checked against `formSpecSchema`. */
  formSpec: FormSpec,
): string[] {
  const problems: string[] = [];
  const specFields = listSpecFields(formSpec);
  const seenKeys = new Set<string>();
  const duplicateKeys = new Set<string>();
  for (const specField of specFields) (seenKeys.has(specField.key) ? duplicateKeys : seenKeys).add(specField.key);
  for (const duplicateKey of duplicateKeys) problems.push(`The key "${duplicateKey}" is used by more than one field`);
  const calculationNames = Object.keys(formSpec.calculations);
  for (const calculationName of calculationNames) {
    if (seenKeys.has(calculationName)) problems.push(`The calculation "${calculationName}" has the key of a field`);
  }
  const finalStepCount = formSpec.steps.filter((step) => step.final === true).length;
  if (finalStepCount !== 1) problems.push(`The form has ${finalStepCount} last steps (final: true) instead of one`);
  for (const step of formSpec.steps) {
    if (step.sections.length === 0 && step.final !== true) problems.push(`The step "${step.title}" has no sections, which only the last step can do`);
  }

  // Headings, notes and buttons have keys but no answer, so there is nothing for `var` to read.
  const readableKeys = new Set([...specFields.filter(isQuestionField).map((questionField) => questionField.key), ...calculationNames]);
  for (const { place, expression } of listExpressions(formSpec)) {
    const variableReads = findVariableReads(expression);
    for (const problem of variableReads.problems) problems.push(`${place}: ${problem}`);
    for (const answerKey of variableReads.answerKeys) {
      if (!readableKeys.has(answerKey)) problems.push(`${place} reads "${answerKey}", which is neither a question nor a calculation`);
    }
  }
  for (const [answerKey, prefilledAnswer] of Object.entries(formSpec.defaults)) {
    if (!seenKeys.has(answerKey)) problems.push(`defaults names "${answerKey}", which is not a field`);
    const readKeys = (Array.isArray(prefilledAnswer) ? prefilledAnswer : [prefilledAnswer]).flatMap((expression) => findVariableReads(expression).answerKeys);
    if (readKeys.length > 0) problems.push(`defaults.${answerKey} reads ${readKeys.map((readKey) => `"${readKey}"`).join(', ')}, but defaults are filled in before anything is answered`);
  }
  for (const specField of specFields) {
    for (const answerKey of listFilledKeys(specField)) {
      if (!seenKeys.has(answerKey)) problems.push(`${specField.key} fills in "${answerKey}", which is not a field`);
    }
  }
  problems.push(...findDependencyLoops(formSpec));
  return problems;
}

/** Every field of a form spec, in order. */
function listSpecFields(
  /** The form spec. */
  formSpec: FormSpec,
): SpecField[] {
  return formSpec.steps.flatMap((step) => step.sections.flatMap((section) => section.fields));
}

/** Whether a field asks a question, rather than being a heading, a note or a button. */
function isQuestionField(
  /** The field. */
  specField: SpecField,
): specField is QuestionSpecField {
  switch (specField.type) {
    case 'text':
    case 'date':
    case 'select':
    case 'choice':
    case 'multi':
    case 'check': return true;
    case 'heading':
    case 'note':
    case 'quick': return false;
    default: {
      const unhandledField = specField satisfies never;
      throw new Error(`Unhandled field: ${JSON.stringify(unhandledField)}`);
    }
  }
}

/** The options of a question, with those of a dropdown's groups in one list. Empty for questions without options. */
function listSpecOptions(
  /** The question. */
  questionField: QuestionSpecField,
): (Option | MultiOption)[] {
  switch (questionField.type) {
    case 'select': return isOptionGroupList(questionField.options) ? questionField.options.flatMap((group) => group.options) : questionField.options;
    case 'choice':
    case 'multi': return questionField.options;
    case 'text':
    case 'date':
    case 'check': return [];
    default: {
      const unhandledField = questionField satisfies never;
      throw new Error(`Unhandled question: ${JSON.stringify(unhandledField)}`);
    }
  }
}

/** The keys of other questions a field fills in or compares with: suggestions, quick buttons and `notBefore`. */
function listFilledKeys(
  /** The field. */
  specField: SpecField,
): string[] {
  switch (specField.type) {
    case 'quick': return Object.keys(specField.set);
    case 'date': return [...Object.keys(specField.fills ?? {}), ...(specField.notBefore == null ? [] : [specField.notBefore])];
    case 'text':
    case 'select':
    case 'choice':
    case 'multi':
    case 'check': return Object.keys(specField.fills ?? {});
    case 'heading':
    case 'note': return [];
    default: {
      const unhandledField = specField satisfies never;
      throw new Error(`Unhandled field: ${JSON.stringify(unhandledField)}`);
    }
  }
}

/**
 * Finds answers that end up depending on themselves, like a calculation that reads itself, or a question shown only
 * when it is answered. Only what decides an answer counts: conditions, calculations and the conditions of its options.
 */
function findDependencyLoops(
  /** The form spec. */
  formSpec: FormSpec,
): string[] {
  const readKeysByKey = new Map<string, string[]>();
  const listReads = (expressions: (Expression | undefined)[]) =>
    expressions.flatMap((expression) => (expression === undefined ? [] : findVariableReads(expression).answerKeys));
  for (const [calculationName, expression] of Object.entries(formSpec.calculations)) readKeysByKey.set(calculationName, listReads([expression]));
  for (const step of formSpec.steps) {
    for (const section of step.sections) {
      for (const questionField of section.fields.filter(isQuestionField)) {
        readKeysByKey.set(questionField.key, listReads([
          step.show, section.show, questionField.show, questionField.calculate?.when, questionField.calculate?.value,
          ...listSpecOptions(questionField).map((option) => option.show),
        ]));
      }
    }
  }
  const loops: string[] = [];
  const finishedKeys = new Set<string>();
  const visitKey = (answerKey: string, path: string[]) => {
    const loopStart = path.indexOf(answerKey);
    if (loopStart !== -1) {
      loops.push(`${[...path.slice(loopStart), answerKey].map((loopKey) => `"${loopKey}"`).join(' → ')} depends on itself`);
      return;
    }
    if (finishedKeys.has(answerKey)) return;
    for (const readKey of readKeysByKey.get(answerKey) ?? []) visitKey(readKey, [...path, answerKey]);
    finishedKeys.add(answerKey);
  };
  for (const answerKey of readKeysByKey.keys()) visitKey(answerKey, []);
  return loops;
}

/** Whether the options of a dropdown are in groups under headings, rather than in one list. */
function isOptionGroupList(
  /** The options of a dropdown. */
  options: Option[] | OptionGroup[],
): options is OptionGroup[] {
  const firstOption = options.at(0);
  return firstOption != null && 'options' in firstOption;
}

/** A result as an answer: numbers become text written as amounts are on Romanian papers, lists become lists of text. */
function convertToValue(
  /** What an expression gave. */
  result: ExpressionResult,
): Value {
  if (result == null || typeof result === 'boolean' || typeof result === 'string') return result;
  if (typeof result === 'number') return formatAmount(result);
  return result.map(convertToText);
}

/** The texts whose condition holds, worked out, leaving out the empty ones. */
function selectTexts(
  /** The texts, each with an optional condition. */
  conditionalTexts: ConditionalText[],
  /** Works out an expression against the answers. */
  evaluate: (expression: Expression) => ExpressionResult,
): string[] {
  return conditionalTexts
    .filter((conditionalText) => conditionalText.when === undefined || isTruthy(evaluate(conditionalText.when)))
    .map((conditionalText) => convertToText(evaluate(conditionalText.text)))
    .filter((text) => text !== '');
}

/** Every expression in a form spec that is worked out against the answers, with where it is. Defaults are left out: they are worked out before anything is answered. */
function listExpressions(
  /** The form spec. */
  formSpec: FormSpec,
): PlacedExpression[] {
  const placedExpressions: PlacedExpression[] = [{ place: 'fileName', expression: formSpec.fileName }];
  const addExpression = (place: string, expression: Expression | undefined) => {
    if (expression !== undefined) placedExpressions.push({ place, expression });
  };
  for (const [calculationName, expression] of Object.entries(formSpec.calculations)) addExpression(`calculations.${calculationName}`, expression);
  for (const step of formSpec.steps) {
    addExpression(`step "${step.title}".show`, step.show);
    for (const section of step.sections) {
      addExpression(`a section of "${step.title}".show`, section.show);
      for (const specField of section.fields) {
        const fieldPlace = specField.key;
        addExpression(`${fieldPlace}.show`, specField.show);
        if (specField.type === 'note') addExpression(`${fieldPlace}.text`, specField.text);
        if (specField.type === 'quick') for (const [answerKey, expression] of Object.entries(specField.set)) addExpression(`${fieldPlace}.set.${answerKey}`, expression);
        if (!isQuestionField(specField)) continue;
        addExpression(`${fieldPlace}.required`, specField.required);
        addExpression(`${fieldPlace}.calculate.when`, specField.calculate?.when);
        addExpression(`${fieldPlace}.calculate.value`, specField.calculate?.value);
        for (const [answerKey, expression] of Object.entries(specField.fills ?? {})) addExpression(`${fieldPlace}.fills.${answerKey}`, expression);
        for (const option of listSpecOptions(specField)) addExpression(`${fieldPlace}.options.${option.value}.show`, option.show);
      }
    }
  }
  for (const printedValue of formSpec.printed) {
    if ('tick' in printedValue) addExpression(`printed.${printedValue.tick}.when`, printedValue.when);
    else addExpression(`printed.${printedValue.pdf}.value`, printedValue.value);
  }
  for (const keptPage of formSpec.pages ?? []) addExpression(`pages.${keptPage.page}.when`, keptPage.when);
  for (const [listName, conditionalTexts] of [['attachments', formSpec.attachments], ['after', formSpec.after]] as const) {
    for (const [index, conditionalText] of conditionalTexts.entries()) {
      addExpression(`${listName}.${index}.text`, conditionalText.text);
      addExpression(`${listName}.${index}.when`, conditionalText.when);
    }
  }
  return placedExpressions;
}
