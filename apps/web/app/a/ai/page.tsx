'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AI_MODELS,
  AI_MODEL_TIERS,
  AI_MODULES,
  type AiConfigMeta,
  type AiKeyTestResult,
  type AiModelTier,
  type AiModuleMeta,
  type AiTranslateTestResult,
  type SupportedLocale,
  type UpdateAiConfigInput,
  SUPPORTED_LOCALES,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

const QUERY_KEY = ['settings', 'ai-config'] as const;
const CONSOLE_KEYS_URL = 'https://platform.claude.com/settings/keys';

const TIER_HINT: Record<AiModelTier, string> = {
  fast: 'schnell und sehr günstig',
  balanced: 'für Texte an Gäste und genaue Auswertung',
  best: 'nur wenn Sonnet nicht reicht',
};

/** Language names for the translation test, in German like the rest of this page. */
const LANGUAGE_NAME: Record<SupportedLocale, string> = {
  de: 'Deutsch',
  en: 'Englisch',
  pt: 'Portugiesisch',
  es: 'Spanisch',
  tr: 'Türkisch',
  uk: 'Ukrainisch',
  pl: 'Polnisch',
};

/** Same limit as the API (TRANSLATE_TEST_MAX_LENGTH). */
const TRANSLATE_TEST_MAX_LENGTH = 1000;

const whenFormat = new Intl.DateTimeFormat('de-CH', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Zurich',
});

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : whenFormat.format(d);
}

/** Model id → readable name, for the translation test result. */
const AI_MODELS_BY_ID: Record<string, string> = Object.fromEntries(
  AI_MODEL_TIERS.map((tier) => [AI_MODELS[tier].id, AI_MODELS[tier].label]),
);

function price(tier: AiModelTier): string {
  const m = AI_MODELS[tier];
  return `${m.inputUsdPerMTok} $ / ${m.outputUsdPerMTok} $ pro Mio. Tokens`;
}

export default function AdminAiConfigPage() {
  const metaQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api<AiConfigMeta>('/settings/ai-config'),
  });
  const modules = metaQuery.data?.modules ?? [];
  const active = modules.filter((m) => AI_MODULES[m.id].active);
  const planned = modules.filter((m) => !AI_MODULES[m.id].active);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="KI"
        description="Claude (Anthropic) für jede Funktion mit eigenem API-Key und passendem Modell. Nur Admins sehen diese Seite."
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="max-w-3xl space-y-6 p-4 md:p-6">
          <section className={clsx(APP_DARK_CARD, 'p-5')}>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">So funktioniert es</h2>
                <p className="text-sm text-sidebar-muted">Ein Key pro Funktion, damit die Kosten getrennt sichtbar sind.</p>
              </div>
              <a
                href={CONSOLE_KEYS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-btn border border-sidebar-border px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-action hover:text-white"
              >
                Claude Console öffnen ↗
              </a>
            </header>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-300">
              <li>
                In der Claude Console pro Funktion einen API-Key anlegen (Name z. B. «PrizeBern Chat») und hier
                einfügen. Die Console zeigt danach Verbrauch und Kosten pro Key.
              </li>
              <li>
                Ohne Key bleibt die Funktion aus: Der Chat zeigt dann nur das Original, Puzzel-Tickets kommen
                ohne Analyse.
              </li>
              <li>
                Das Modell ist pro Funktion voreingestellt: einfache Aufgaben wie Übersetzen laufen über das
                günstigste Modell, Texte an Gäste über Sonnet. Ändern ist möglich, meist aber nicht nötig.
              </li>
              <li>
                «Prüfen» kostet nichts: Es fragt nur ab, ob der Key gilt und das Modell verfügbar ist.
              </li>
            </ul>
          </section>

          {metaQuery.isLoading ? (
            <p className="text-sm text-sidebar-muted">Lädt…</p>
          ) : metaQuery.isError ? (
            <p className="text-sm text-rose-400">{(metaQuery.error as Error).message}</p>
          ) : (
            <>
              {active.map((m) => (
                <ModuleCard key={m.id} meta={m} />
              ))}
              {planned.length > 0 && (
                <>
                  <h2 className="pt-2 text-xs font-semibold uppercase tracking-wide text-sidebar-muted">In Vorbereitung</h2>
                  {planned.map((m) => (
                    <ModuleCard key={m.id} meta={m} />
                  ))}
                </>
              )}
            </>
          )}

          <p className="rounded-lg border border-sidebar-border/60 bg-[#1A2332] p-3 text-xs text-sidebar-muted">
            Die Keys werden mit AES-256-GCM verschlüsselt gespeichert (Schlüssel <code>FAVUR_ENCRYPTION_KEY</code> auf
            dem Server). Diese Seite zeigt nur die letzten vier Zeichen, nie den ganzen Key. Inhalte gehen nur an
            Claude, wenn die jeweilige Funktion gebraucht wird; gesendet wird nie etwas automatisch an Gäste.
          </p>
        </div>
      </AppPageBody>
    </div>
  );
}

function ModuleCard({ meta }: { meta: AiModuleMeta }) {
  const info = AI_MODULES[meta.id];
  const queryClient = useQueryClient();
  const [key, setKey] = useState('');

  const saveMut = useMutation({
    mutationFn: (body: UpdateAiConfigInput) =>
      api<AiConfigMeta>('/settings/ai-config', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => {
      queryClient.setQueryData(QUERY_KEY, next);
      setKey('');
    },
  });

  const testMut = useMutation({
    mutationFn: () =>
      api<{ result: AiKeyTestResult; meta: AiConfigMeta }>('/settings/ai-config/test', {
        method: 'POST',
        body: JSON.stringify({ module: meta.id }),
      }),
    onSuccess: ({ meta: next }) => queryClient.setQueryData(QUERY_KEY, next),
  });

  const busy = saveMut.isPending || testMut.isPending;
  const inputId = `ai-key-${meta.id}`;
  const selectId = `ai-tier-${meta.id}`;

  return (
    <section className={clsx(APP_DARK_CARD, 'p-5', !info.active && 'opacity-80')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">{info.label}</h2>
          <p className="text-sm text-sidebar-muted">{info.description}</p>
        </div>
        <span
          className={clsx(
            'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
            meta.isSet ? 'bg-emerald-400/10 text-emerald-300' : 'bg-white/5 text-sidebar-muted',
          )}
        >
          {meta.isSet ? `Key gespeichert${meta.hint ? ` ••••${meta.hint}` : ''}` : 'Kein Key'}
        </span>
      </header>

      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim()) saveMut.mutate({ keys: { [meta.id]: key.trim() } });
        }}
      >
        <div>
          <label htmlFor={inputId} className="text-sm font-medium text-white">
            API-Key
          </label>
          {meta.isSet && meta.updatedAt && (
            <span className="ml-2 text-xs text-sidebar-muted">gespeichert {formatWhen(meta.updatedAt)}</span>
          )}
          <div className="mt-1.5 flex gap-2">
            <input
              id={inputId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={meta.isSet ? 'Neuen Key einfügen, um ihn zu ersetzen' : 'sk-ant-…'}
              className={clsx(APP_DARK_INPUT, 'min-w-0 flex-1 py-2 font-mono')}
            />
            <button
              type="submit"
              disabled={!key.trim() || busy}
              className="shrink-0 rounded-btn bg-action px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-action/90 disabled:opacity-40"
            >
              {saveMut.isPending && saveMut.variables?.keys ? 'Speichert…' : 'Speichern'}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor={selectId} className="text-sm font-medium text-white">
            Modell
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <select
              id={selectId}
              value={meta.tier}
              disabled={busy}
              onChange={(e) => {
                const tier = e.target.value as AiModelTier;
                saveMut.mutate({ tiers: { [meta.id]: tier === info.defaultTier ? null : tier } });
              }}
              className={clsx(APP_DARK_INPUT, 'max-w-full py-2')}
            >
              {AI_MODEL_TIERS.map((tier) => (
                <option key={tier} value={tier}>
                  {AI_MODELS[tier].label}
                  {tier === info.defaultTier ? ' (empfohlen)' : ''} – {TIER_HINT[tier]}
                </option>
              ))}
            </select>
            <span className="text-xs text-sidebar-muted">{price(meta.tier)}</span>
          </div>
          {meta.tierChosen && (
            <p className="mt-1 text-xs text-amber-200">
              Abweichend von der Empfehlung ({AI_MODELS[info.defaultTier].label}).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-sidebar-border/50 pt-4">
          <button
            type="button"
            disabled={!meta.isSet || busy}
            onClick={() => testMut.mutate()}
            className="rounded-btn border border-sidebar-border px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-action hover:text-white disabled:opacity-40"
          >
            {testMut.isPending ? 'Prüft…' : 'Prüfen'}
          </button>
          {meta.isSet && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Key für «${info.label}» wirklich entfernen? Die Funktion ist danach aus.`)) {
                  saveMut.mutate({ clear: [meta.id] });
                }
              }}
              className="rounded-btn px-3 py-2 text-xs font-medium text-sidebar-muted transition-colors hover:bg-white/5 hover:text-rose-300 disabled:opacity-40"
            >
              Key entfernen
            </button>
          )}
          {saveMut.isSuccess && !saveMut.isPending && <span className="text-sm text-emerald-400">Gespeichert.</span>}
          {saveMut.isError && <span className="text-sm text-rose-400">{(saveMut.error as Error).message}</span>}
          {testMut.isError && <span className="text-sm text-rose-400">{(testMut.error as Error).message}</span>}
        </div>

        {meta.lastTest && (
          <p className={clsx('flex items-start gap-2 text-sm', meta.lastTest.ok ? 'text-emerald-300' : 'text-rose-300')}>
            <span aria-hidden>{meta.lastTest.ok ? '✓' : '✕'}</span>
            <span>
              {meta.lastTest.message}
              <span className="ml-2 text-xs text-sidebar-muted">geprüft {formatWhen(meta.lastTest.at)}</span>
            </span>
          </p>
        )}
      </form>

      {meta.id === 'chatTranslation' && meta.isSet && <TranslateTest />}
    </section>
  );
}

/** Try the chat translation without writing in the chat: nothing is stored or sent. */
function TranslateTest() {
  const [text, setText] = useState('');
  const [target, setTarget] = useState<SupportedLocale>('de');

  const testMut = useMutation({
    mutationFn: (body: { text: string; target: SupportedLocale }) =>
      api<AiTranslateTestResult>('/settings/ai-config/translate-test', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  });
  const result = testMut.data;
  const textId = 'ai-translate-test-text';
  const targetId = 'ai-translate-test-target';

  return (
    <form
      className="mt-4 space-y-3 border-t border-sidebar-border/50 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) testMut.mutate({ text: text.trim(), target });
      }}
    >
      <div>
        <h3 className="text-sm font-medium text-white">Übersetzung testen</h3>
        <p className="text-xs text-sidebar-muted">
          Wie eine neue Chat-Nachricht übersetzt wird. Nichts wird gespeichert oder in den Chat geschickt.
        </p>
      </div>
      <label htmlFor={textId} className="sr-only">
        Text
      </label>
      <textarea
        id={textId}
        rows={3}
        maxLength={TRANSLATE_TEST_MAX_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="z. B. Hi team, room 214 needs extra towels, thanks!"
        className={clsx(APP_DARK_INPUT, 'w-full resize-y py-2')}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={targetId} className="text-sm text-slate-300">
          nach
        </label>
        <select
          id={targetId}
          value={target}
          onChange={(e) => setTarget(e.target.value as SupportedLocale)}
          className={clsx(APP_DARK_INPUT, 'max-w-full py-2')}
        >
          {SUPPORTED_LOCALES.map((locale) => (
            <option key={locale} value={locale}>
              {LANGUAGE_NAME[locale]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!text.trim() || testMut.isPending}
          className="rounded-btn border border-sidebar-border px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-action hover:text-white disabled:opacity-40"
        >
          {testMut.isPending ? 'Übersetzt…' : 'Übersetzen'}
        </button>
      </div>

      {testMut.isError && <p className="text-sm text-rose-400">{(testMut.error as Error).message}</p>}
      {result && !testMut.isPending && (
        <div className="rounded-lg border border-sidebar-border/60 bg-[#1A2332] p-3">
          <p className="whitespace-pre-wrap text-sm text-white">{result.text}</p>
          <p className="mt-2 text-xs text-sidebar-muted">
            {result.translated
              ? `Erkannt: ${result.sourceLocale ? LANGUAGE_NAME[result.sourceLocale] : 'unsicher'} · übersetzt mit ${
                  AI_MODELS_BY_ID[result.model ?? ''] ?? result.model
                }`
              : `Der Text ist schon auf ${LANGUAGE_NAME[target]}: Der Chat zeigt ihn unverändert, ohne Anfrage an Claude.`}
          </p>
        </div>
      )}
    </form>
  );
}
