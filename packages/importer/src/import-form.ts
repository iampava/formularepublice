// pnpm import-form <file.pdf> [--id <id>] [--source <text or url>] [--analyze-only]
// Measures the PDF, then lets Claude Code write the form (skill: .claude/skills/add-form).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { convertToSlug } from '@formulare/engine/text';
import { UnusablePdf, writeAnalysis } from './analyze.ts';
import { ROOT, fail, getFormDir, resolveUserPath, isId, getWorkDir } from './paths.ts';

const USAGE = 'Usage: pnpm import-form <file.pdf> [--id <english-id>] [--source <text or url>] [--analyze-only]';

// Everything else is denied: nobody is there to answer a permission question.
const ALLOWED_TOOLS = [
  'Skill(add-form)', 'Read', 'Glob', 'Grep',
  `Edit(/${ROOT}/packages/forms/forms/**)`, `Edit(/${ROOT}/.import/**)`, // "//" = absolute path
  'Bash(mkdir -p packages/forms/forms/*)', 'Bash(cp .import/*)',
  'Bash(pnpm preview-form *)', 'Bash(pnpm render-pdf *)',
  'Bash(pnpm test)', 'Bash(pnpm --filter @formulare/forms test)', 'Bash(pnpm typecheck)', 'Bash(pnpm build)',
];

function readArgs() {
  try {
    return parseArgs({ allowPositionals: true, options: { id: { type: 'string' }, source: { type: 'string' }, 'analyze-only': { type: 'boolean' } } });
  } catch (e) {
    return fail(`${e instanceof Error ? e.message : String(e)}\n${USAGE}`);
  }
}
const { values, positionals } = readArgs();
const [pdfArgument] = positionals;
if (positionals.length !== 1 || pdfArgument == null) fail(USAGE);
const pdf = resolveUserPath(pdfArgument);
if (!existsSync(pdf)) fail(`No such file: ${pdf}`);
const { id, source } = values;
if (id && !isId(id)) fail(`--id must be lowercase English words joined by "-", like "child-raising-allowance", not "${id}".`);
if (id && existsSync(getFormDir(id))) fail(`The form "${id}" already exists. Choose another --id, or edit packages/forms/forms/${id}/.`);

const slug = convertToSlug(basename(pdf).replace(/\.pdf$/i, ''));
const dir = getWorkDir(id ?? (slug || 'form'));
const template = join(dir, 'template.pdf');
mkdirSync(dir, { recursive: true });
if (pdf !== template) copyFileSync(pdf, template);

const work = relative(ROOT, dir);
console.log(`Measuring ${basename(pdf)}...`);
try {
  const { items, pages, warnings } = await writeAnalysis(template, dir);
  const countPlaces = (kind: string) => items.filter((p) => p.kind === kind).length;
  console.log(`${pages} pages: ${countPlaces('boxes')} rows of letter boxes, ${countPlaces('tick')} tick boxes, ${countPlaces('line')} lines.`);
  for (const w of warnings) console.log(`Note: ${w}`);
  console.log(`Written to ${work}/: layout.json, inventory.md and page-<n>.png (every place numbered).`);
} catch (e) {
  if (e instanceof UnusablePdf) fail(e.message);
  throw e;
}

const prompt = [
  `Use the add-form skill (.claude/skills/add-form/SKILL.md) to turn the PDF measured in ${work}/ into a working form.`,
  id ? `The form id is "${id}".` : 'Choose the form id.',
  source ? `Where the PDF comes from, according to the user: ${source}` : 'The user did not say where the PDF comes from.',
].join(' ');
const nextStep = `Next: open Claude Code in ${ROOT} and paste:\n\n  ${prompt}\n`;

if (values['analyze-only']) {
  console.log(`\n${nextStep}`);
} else {
  console.log('\nClaude Code is now writing the form. This takes a while and prints only at the end.\n');
  const run = spawnSync('claude', ['-p', prompt, '--permission-mode', 'dontAsk', '--allowedTools', ...ALLOWED_TOOLS], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });
  if (run.error && 'code' in run.error && run.error.code === 'ENOENT') console.log(`Claude Code is not installed (https://claude.com/claude-code), so only the measuring is done.\n${nextStep}`);
  else if (run.error) throw run.error;
  else if (run.status !== 0) fail(`Claude Code stopped with an error. The measurements are still in ${work}/.\n${nextStep}`);
}
