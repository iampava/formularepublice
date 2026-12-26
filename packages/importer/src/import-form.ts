// pnpm import-form <file.pdf> [--id <id>] [--source <text or url>] [--analyze-only]
// Measures the PDF, then lets Claude Code write the form (skill: .claude/skills/add-form).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parseArgs } from 'node:util';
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

const { values, positionals } = readArgs();
if (positionals.length !== 1) fail(USAGE);
const pdfPath = resolveUserPath(positionals[0]);
if (!existsSync(pdfPath)) fail(`No such file: ${pdfPath}`);
const { id, source } = values;
if (id && !isId(id)) fail(`--id must be lowercase English words joined by "-", like "child-raising-allowance", not "${id}".`);
if (id && existsSync(getFormDir(id))) fail(`The form "${id}" already exists. Choose another --id, or edit packages/forms/forms/${id}/.`);

const fileSlug = basename(pdfPath).replace(/\.pdf$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const workDir = getWorkDir(id ?? (fileSlug || 'form'));
const templatePath = join(workDir, 'template.pdf');
mkdirSync(workDir, { recursive: true });
if (pdfPath !== templatePath) copyFileSync(pdfPath, templatePath);

const workDirFromRoot = relative(ROOT, workDir);
console.log(`Measuring ${basename(pdfPath)}...`);
try {
  const { items, pages, warnings } = await writeAnalysis(templatePath, workDir);
  const countPlaces = (kind: string) => items.filter((item) => item.kind === kind).length;
  console.log(`${pages} pages: ${countPlaces('boxes')} rows of letter boxes, ${countPlaces('tick')} tick boxes, ${countPlaces('line')} lines.`);
  for (const warning of warnings) console.log(`Note: ${warning}`);
  console.log(`Written to ${workDirFromRoot}/: layout.json, inventory.md and page-<n>.png (every place numbered).`);
} catch (error) {
  if (error instanceof UnusablePdf) fail(error.message);
  throw error;
}

const prompt = [
  `Use the add-form skill (.claude/skills/add-form/SKILL.md) to turn the PDF measured in ${workDirFromRoot}/ into a working form.`,
  id ? `The form id is "${id}".` : 'Choose the form id.',
  source ? `Where the PDF comes from, according to the user: ${source}` : 'The user did not say where the PDF comes from.',
].join(' ');
const nextStep = `Next: open Claude Code in ${ROOT} and paste:\n\n  ${prompt}\n`;

if (values['analyze-only']) {
  console.log(`\n${nextStep}`);
} else {
  console.log('\nClaude Code is now writing the form. This takes a while and prints only at the end.\n');
  const claudeRun = spawnSync('claude', ['-p', prompt, '--permission-mode', 'dontAsk', '--allowedTools', ...ALLOWED_TOOLS], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });
  if (claudeRun.error && 'code' in claudeRun.error && claudeRun.error.code === 'ENOENT') console.log(`Claude Code is not installed (https://claude.com/claude-code), so only the measuring is done.\n${nextStep}`);
  else if (claudeRun.error) throw claudeRun.error;
  else if (claudeRun.status !== 0) fail(`Claude Code stopped with an error. The measurements are still in ${workDirFromRoot}/.\n${nextStep}`);
}

/**
 * Reads the command line; on a mistake, says how to use the command and stops.
 */
function readArgs() {
  try {
    return parseArgs({ allowPositionals: true, options: { id: { type: 'string' }, source: { type: 'string' }, 'analyze-only': { type: 'boolean' } } });
  } catch (error) {
    return fail(`${(error as Error).message}\n${USAGE}`);
  }
}
