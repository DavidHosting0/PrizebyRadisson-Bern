import { AI_MODEL_TIERS, type AiModelTier } from '@housekeeping/shared';
import { ClaudeService } from '../../src/ai/claude.service';
import type { SettingsService } from '../../src/settings/settings.service';
import { PuzzelAiService } from '../../src/puzzle/puzzel-ai.service';
import { aiSummary, evaluateWithAi } from './evaluate';
import { TEST_MAILS } from './mails';

/**
 * The made-up test mails through the REAL analysis and then the search, to
 * compare a prompt before and after a change. Costs one AI call per mail
 * (about 50), with --replies a second one that writes the reply; run it only when the owner of the key agreed. Reads no
 * database, no Puzzel, no EMMA, and sends no guest data: all mails are made up.
 *
 * From apps/api, with the key of the module "Puzzel-Ticket-Analyse":
 *   PUZZEL_EVAL_API_KEY=... node --require ts-node/register/transpile-only test/puzzel-eval/run-with-ai.ts
 * --replies also writes and prints the replies. Only some mails: add their ids. PUZZEL_EVAL_TIER=fast|balanced|best picks the model class (default balanced).
 */
async function main() {
  const apiKey = process.env.PUZZEL_EVAL_API_KEY?.trim();
  if (!apiKey) throw new Error('PUZZEL_EVAL_API_KEY fehlt (Key der Puzzel-Ticket-Analyse).');
  const tier = (process.env.PUZZEL_EVAL_TIER?.trim() || 'balanced') as AiModelTier;
  if (!AI_MODEL_TIERS.includes(tier)) throw new Error(`PUZZEL_EVAL_TIER: ${AI_MODEL_TIERS.join(', ')}`);
  const args = process.argv.slice(2);
  const withReplies = args.includes('--replies');
  const only = args.filter((a) => a !== '--replies');
  const unknown = only.filter((id) => !TEST_MAILS.some((m) => m.id === id));
  if (unknown.length) throw new Error(`Unbekannte Test-Mail: ${unknown.join(', ')}`);
  const mails = only.length ? TEST_MAILS.filter((m) => only.includes(m.id)) : TEST_MAILS;

  const settings = { getAiModuleAccess: async () => ({ apiKey, tier }) } as unknown as SettingsService;
  const ai = new PuzzelAiService(new ClaudeService(settings));
  const started = Date.now();
  let model = '';
  // One after the other: the first call fills the prompt cache for the others.
  const reports = await evaluateWithAi(
    mails,
    async (input, m) => {
      const result = await ai.analyze(input);
      model = result.model;
      process.stderr.write(`${m.id}\n`);
      return result;
    },
    withReplies ? (input, details) => ai.writeReply(input, details) : undefined,
  );
  console.log(`${model || 'keine Antwort'} · ${Math.round((Date.now() - started) / 1000)} s\n${aiSummary(reports)}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
