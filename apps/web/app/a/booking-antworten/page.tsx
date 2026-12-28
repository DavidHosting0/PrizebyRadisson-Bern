'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AI_MODELS, type AiConfigMeta } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { apiErrorText, formatDateTimeShort } from '@/lib/puzzel';

const LOC = 'de-CH';
const BTN = 'rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50';
const PRIMARY_BTN = 'rounded-btn bg-action px-3 py-1.5 text-sm text-white hover:bg-action/90 disabled:opacity-50';

type Texts = { style: string; facts: string };

type ReplySettings = Texts & {
  styleIsDefault: boolean;
  factsIsDefault: boolean;
  defaults: Texts;
  updatedAt: string | null;
  updatedByName: string | null;
  aiConfigured: boolean;
};


type ReplyDraft = { language: string; reply: string; replyEnglish: string; model: string };

const QUERY_KEY = ['review-reply', 'settings'];

export default function AdminBookingRepliesPage() {
  const settingsQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api<ReplySettings>('/review-reply/settings'),
  });
  const aiQuery = useQuery({
    queryKey: ['settings', 'ai-config'],
    queryFn: () => api<AiConfigMeta>('/settings/ai-config'),
  });
  const aiTier = aiQuery.data?.modules.find((m) => m.id === 'reviewReply')?.tier;
  const settings = settingsQuery.data;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Booking-Antworten"
        description="Antwortvorschläge für Booking-Bewertungen in der PrizeBern-Extension: wer sie nutzen darf, welcher Stil gilt und welche Hotel-Fakten die KI kennt."
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-5xl px-4 pb-10 md:px-6">
          {settingsQuery.isError && (
            <p className="mt-6 text-sm text-[#E08A8A]">{apiErrorText(settingsQuery.error, 'Laden fehlgeschlagen.')}</p>
          )}
          {!settings ? (
            !settingsQuery.isError && <p className="mt-6 text-sm text-sidebar-muted">Lädt …</p>
          ) : (
            <>
              <HowItWorksSection aiConfigured={settings.aiConfigured} model={aiTier ? AI_MODELS[aiTier].label : null} />
              <TextsSection settings={settings} />
              <TrySection aiConfigured={settings.aiConfigured} />
            </>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}

function SettingsRow({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-sidebar-border py-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm font-medium text-white">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-sidebar-muted">{hint}</p>
      </div>
      <div className="min-w-0 text-sm">{children}</div>
    </section>
  );
}

function Dot({ color }: { color: string }) {
  return <span className={clsx('mr-1.5 inline-block h-2 w-2 rounded-full align-[1px]', color)} />;
}

function HowItWorksSection({ aiConfigured, model }: { aiConfigured: boolean; model: string | null }) {
  return (
    <SettingsRow
      title="So funktioniert es"
      hint="Die KI schreibt nur einen Vorschlag ins Antwortfeld. Gesendet wird nie automatisch."
    >
      <ol className="max-w-prose list-decimal space-y-1 pl-5 text-slate-300">
        <li>Auf admin.booking.com bei einer Bewertung auf «Antworten» klicken.</li>
        <li>
          Unter dem Antwortfeld erscheint der Knopf <span className="text-slate-100">Antwort vorschlagen</span> (PrizeBern-Extension,
          angemeldet).
        </li>
        <li>Ein Klick schickt die Bewertung an die KI. Die Antwort kommt in der Sprache des Gastes ins Feld, die englische Übersetzung darunter.</li>
        <li>Text prüfen, anpassen und selbst bei Booking senden.</li>
      </ol>

      <h3 className="mb-1 mt-5 text-xs text-sidebar-muted">Wer es nutzen darf</h3>
      <p className="max-w-prose leading-relaxed text-slate-300">
        Admins immer. Alle anderen brauchen das Recht <span className="text-slate-100">Booking-Antworten vorschlagen</span> – unter{' '}
        <Link href="/a/roles" className="text-[#85B7EB] hover:underline">
          Rollen
        </Link>{' '}
        in der Gruppe „Antworten auf Booking-Bewertungen“ oder einzeln beim Benutzer. Ohne das Recht zeigt die Extension den Knopf nicht.
      </p>

      <h3 className="mb-1 mt-5 text-xs text-sidebar-muted">KI</h3>
      <p className="text-slate-300">
        {aiConfigured ? (
          <>
            <Dot color="bg-success" />
            Claude-Key hinterlegt{model ? `, Modell ${model}` : ''}.
          </>
        ) : (
          <>
            <Dot color="bg-danger" />
            Kein Claude-Key für «Booking-Antworten» hinterlegt. Ohne Key gibt es keine Vorschläge:{' '}
            <Link href="/a/ai" className="text-[#85B7EB] hover:underline">
              unter KI eintragen
            </Link>
            .
          </>
        )}
      </p>
    </SettingsRow>
  );
}

function TextsSection({ settings }: { settings: ReplySettings }) {
  const queryClient = useQueryClient();
  const [style, setStyle] = useState(settings.style);
  const [facts, setFacts] = useState(settings.facts);

  const dirty = style.trim() !== settings.style || facts.trim() !== settings.facts;

  const saveMut = useMutation({
    mutationFn: (body: Partial<Texts>) =>
      api<ReplySettings>('/review-reply/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => {
      queryClient.setQueryData(QUERY_KEY, next);
      setStyle(next.style);
      setFacts(next.facts);
    },
  });

  const save = () => {
    const body: Partial<Texts> = {};
    if (style.trim() !== settings.style) body.style = style;
    if (facts.trim() !== settings.facts) body.facts = facts;
    if (Object.keys(body).length) saveMut.mutate(body);
  };

  return (
    <>
      <SettingsRow
        title="Stil und Regeln"
        hint="Wie die Antworten klingen sollen: Ton, Länge, was die KI tun und lassen soll. Die Sprache der Antwort und das Format legt PrizeBern selbst fest."
      >
        <TextEditor
          value={style}
          onChange={setStyle}
          defaultValue={settings.defaults.style}
          rows={18}
          label="Stil und Regeln"
        />
      </SettingsRow>

      <SettingsRow
        title="Hotel-Fakten"
        hint="Zeiten, Preise und Ausstattung. Die KI nennt sie nur, wenn der Gast danach fragt oder etwas Falsches schreibt – dann genau so, wie es hier steht. Bei Änderungen im Hotel bitte hier nachführen."
      >
        <TextEditor
          value={facts}
          onChange={setFacts}
          defaultValue={settings.defaults.facts}
          rows={24}
          label="Hotel-Fakten"
        />
      </SettingsRow>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-sidebar-border bg-sidebar/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <button type="button" className={PRIMARY_BTN} disabled={!dirty || saveMut.isPending} onClick={save}>
          {saveMut.isPending ? 'Speichert …' : 'Speichern'}
        </button>
        {dirty && (
          <button
            type="button"
            className={BTN}
            disabled={saveMut.isPending}
            onClick={() => {
              setStyle(settings.style);
              setFacts(settings.facts);
              saveMut.reset();
            }}
          >
            Änderungen verwerfen
          </button>
        )}
        <span className="text-xs text-sidebar-muted">
          {saveMut.isError
            ? null
            : dirty
              ? 'Nicht gespeicherte Änderungen.'
              : settings.updatedAt
                ? `Zuletzt geändert am ${formatDateTimeShort(settings.updatedAt, LOC)}${settings.updatedByName ? ` von ${settings.updatedByName}` : ''}.`
                : 'Es gelten die Standardtexte.'}
        </span>
        {saveMut.isError && <span className="text-xs text-[#E08A8A]">{apiErrorText(saveMut.error, 'Speichern fehlgeschlagen.')}</span>}
      </div>
    </>
  );
}

function TextEditor({
  value,
  onChange,
  defaultValue,
  rows,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  defaultValue: string;
  rows: number;
  label: string;
}) {
  const isDefault = value.trim() === defaultValue;
  return (
    <div>
      <textarea
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        spellCheck={false}
        className={APP_DARK_INPUT + ' block w-full resize-y py-2 leading-relaxed'}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-sidebar-muted">
        <span>
          <Dot color={isDefault ? 'bg-sidebar-muted' : 'bg-action'} />
          {isDefault ? 'Standardtext' : 'Angepasst'}
        </span>
        <span>{value.trim().length.toLocaleString(LOC)} Zeichen</span>
        {!isDefault && (
          <button
            type="button"
            className="text-[#85B7EB] hover:underline"
            onClick={() => {
              if (window.confirm(`${label}: den Standardtext wiederherstellen? Deine Änderungen werden erst beim Speichern überschrieben.`)) {
                onChange(defaultValue);
              }
            }}
          >
            Standard wiederherstellen
          </button>
        )}
      </div>
    </div>
  );
}

const SAMPLE_REVIEW =
  'Great location, close to the old town and the bus stop is right outside. Staff were friendly.\nThe room was quite small and breakfast was expensive for what you get.';

function TrySection({ aiConfigured }: { aiConfigured: boolean }) {
  const [review, setReview] = useState(SAMPLE_REVIEW);
  const draftMut = useMutation({
    mutationFn: (text: string) =>
      api<ReplyDraft>('/review-reply/draft', { method: 'POST', body: JSON.stringify({ review: text }) }),
  });
  const draft = draftMut.data;

  return (
    <SettingsRow
      title="Ausprobieren"
      hint="Eine Bewertung einfügen und sehen, was die KI daraus macht. Es gelten die gespeicherten Texte. Jeder Versuch ist ein normaler, kostenpflichtiger KI-Aufruf (Bruchteile eines Rappens)."
    >
      <textarea
        aria-label="Beispiel-Bewertung"
        value={review}
        onChange={(e) => setReview(e.target.value)}
        rows={5}
        maxLength={8000}
        className={APP_DARK_INPUT + ' block w-full resize-y py-2 leading-relaxed'}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={BTN}
          disabled={!aiConfigured || !review.trim() || draftMut.isPending}
          onClick={() => draftMut.mutate(review)}
        >
          {draftMut.isPending ? 'Wird geschrieben …' : draft ? 'Neuer Vorschlag' : 'Vorschlag erzeugen'}
        </button>
        {!aiConfigured && <span className="text-xs text-sidebar-muted">Erst einen Claude-Key unter KI eintragen.</span>}
        {draftMut.isError && <span className="text-xs text-[#E08A8A]">{apiErrorText(draftMut.error, 'Kein Vorschlag erhalten.')}</span>}
      </div>

      {draft && !draftMut.isPending && (
        <div className="mt-4 space-y-4">
          <div>
            <h3 className="mb-1 text-xs text-sidebar-muted">
              Antwort{draft.language ? ` (${draft.language})` : ''}
            </h3>
            <p className="whitespace-pre-wrap rounded-btn border border-sidebar-border bg-white/5 p-3 leading-relaxed text-slate-100">
              {draft.reply}
            </p>
          </div>
          {draft.replyEnglish && (
            <div>
              <h3 className="mb-1 text-xs text-sidebar-muted">Englische Übersetzung (nur zur Info)</h3>
              <p className="whitespace-pre-wrap rounded-btn border border-sidebar-border/60 p-3 leading-relaxed text-slate-300">
                {draft.replyEnglish}
              </p>
            </div>
          )}
          <p className="text-xs text-sidebar-muted">Modell: {draft.model}</p>
        </div>
      )}
    </SettingsRow>
  );
}
