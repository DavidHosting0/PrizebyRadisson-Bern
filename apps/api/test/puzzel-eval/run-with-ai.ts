import { createInterface } from 'node:readline';
import { Logger, type LoggerService } from '@nestjs/common';
import { AI_MODELS, AI_MODEL_TIERS, type AiModelTier } from '@housekeeping/shared';
import { ClaudeService } from '../../src/ai/claude.service';
import type { SettingsService } from '../../src/settings/settings.service';
import { PuzzelAiService } from '../../src/puzzle/puzzel-ai.service';
import { aiSummary, evaluateWithAi } from './evaluate';
import { liveSource } from './emma';
import { TEST_MAILS } from './mails';

/**
 * The made-up test mails through the REAL analysis and then the search, to
 * compare a prompt before and after a change. Costs one AI call per mail
 * (about 50), with --replies a second one that writes the reply; run it only
 * when the owner of the key agreed. Reads no database, no Puzzel, no EMMA, and
 * sends no guest data: all mails are made up.
 *
 * From apps/api:
 *   node --require ts-node/register/transpile-only test/puzzel-eval/run-with-ai.ts [--replies] [mail ids]
 *
 * It says how many calls it will make and asks for the key of the module
 * "Puzzel-Ticket-Analyse" (not shown while typing, stored nowhere). Do not run
 * it in a cloud session: no key belongs there. Without a terminal, the key
 * comes from PUZZEL_EVAL_API_KEY.
 * --replies also writes and prints the replies. Only some mails: add their ids.
 * PUZZEL_EVAL_TIER=fast|balanced|best picks the model class (default balanced).
 */

/** Ask in the terminal; hidden: what is typed or pasted does not show. Ctrl+C or Ctrl+D ends the run. */
function ask(question: string, hidden = false): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true, historySize: 0 });
  return new Promise((resolve, reject) => {
    rl.on('close', () => reject(new Error('Abgebrochen.')));
    rl.question(question, (answer) => {
      resolve(answer.trim());
      rl.close();
      if (hidden) process.stdout.write('\n');
    });
    // The question is already written; from here on readline would echo the key.
    if (hidden) (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = () => undefined;
  });
}

/** Adds up the tokens ClaudeService logs per call; warnings still show. */
class TokenCounter implements LoggerService {
  calls = 0;
  input = 0;
  output = 0;
  cached = 0;
  debug(message: unknown) {
    const m = /: (\d+) in, (\d+) out(?:, (\d+) aus dem Cache)?/.exec(String(message));
    if (!m) return;
    this.calls++;
    this.input += Number(m[1]);
    this.output += Number(m[2]);
    this.cached += Number(m[3] ?? 0);
  }
  log() {
    // not of interest here
  }
  warn(message: unknown) {
    process.stderr.write(`${String(message)}\n`);
  }
  error(message: unknown) {
    process.stderr.write(`${String(message)}\n`);
  }
}

async function main() {
  const tier = (process.env.PUZZEL_EVAL_TIER?.trim() || 'balanced') as AiModelTier;
  if (!AI_MODEL_TIERS.includes(tier)) throw new Error(`PUZZEL_EVAL_TIER: ${AI_MODEL_TIERS.join(', ')}`);
  const args = process.argv.slice(2);
  const withReplies = args.includes('--replies');
  const only = args.filter((a) => a !== '--replies');
  const unknown = only.filter((id) => !TEST_MAILS.some((m) => m.id === id));
  if (unknown.length) throw new Error(`Unbekannte Test-Mail: ${unknown.join(', ')}`);
  const mails = only.length ? TEST_MAILS.filter((m) => only.includes(m.id)) : TEST_MAILS;

  const calls = mails.length * (withReplies ? 2 : 1);
  process.stdout.write(`${mails.length} erfundene Test-Mails, höchstens ${calls} Aufrufe an ${AI_MODELS[tier].label}. Das kostet Guthaben.\n`);
  let apiKey = process.env.PUZZEL_EVAL_API_KEY?.trim() ?? '';
  if (!apiKey) {
    if (!process.stdin.isTTY) throw new Error('PUZZEL_EVAL_API_KEY fehlt (Key der Puzzel-Ticket-Analyse).');
    apiKey = await ask('Key der Puzzel-Ticket-Analyse (bleibt unsichtbar, Enter ohne Eingabe bricht ab): ', true);
    if (!apiKey) throw new Error('Abgebrochen, nichts gesendet.');
  }

  const tokens = new TokenCounter();
  Logger.overrideLogger(tokens);
  const settings = { getAiModuleAccess: async () => ({ apiKey, tier }) } as unknown as SettingsService;
  const ai = new PuzzelAiService(new ClaudeService(settings));
  const started = Date.now();
  let model = '';
  let done = 0;
  // One after the other: the first call fills the prompt cache for the others.
  const reports = await evaluateWithAi(
    mails,
    async (input, m) => {
      process.stderr.write(`${++done}/${mails.length} ${m.id}\n`);
      const result = await ai.analyze(input);
      model = result.model;
      return result;
    },
    withReplies ? (input, details) => ai.writeReply(input, details) : undefined,
    // The made-up EMMA, as in the app: with the stored reservations alone some replies could only ask.
    () => liveSource(),
  );
  console.log(`${model || 'keine Antwort'} · ${Math.round((Date.now() - started) / 1000)} s\n${aiSummary(reports)}`);
  console.log(`\n${tokens.calls} Aufrufe: ${tokens.input} Tokens gelesen, ${tokens.cached} aus dem Cache, ${tokens.output} geschrieben. Kosten: siehe Anthropic Console.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
