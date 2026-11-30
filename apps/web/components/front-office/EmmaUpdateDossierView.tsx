'use client';

import type { ReactNode } from 'react';
import type { EmmaUpdateDossier, EmmaUpdateGuest } from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-[12rem] flex-1">
      <p className="text-[11px] font-medium uppercase tracking-wide text-sidebar-muted">{label}</p>
      <p className="mt-1 text-sm text-white">{value?.trim() || '—'}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${APP_DARK_CARD} space-y-4 px-4 py-4`}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-white">{title}</h2>
      {children}
    </section>
  );
}

function address(guest: EmmaUpdateGuest): string | null {
  const street = [guest.street, guest.houseNumber].filter(Boolean).join(' ').trim();
  const city = [guest.postalCode, guest.city].filter(Boolean).join(' ').trim();
  const line = [street, city, guest.country].filter(Boolean).join(', ');
  return line || null;
}

function documentLine(guest: EmmaUpdateGuest): string | null {
  const parts = [guest.docType, guest.docNumber, guest.docExpiry].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function EmmaUpdateDossierView({ dossier }: { dossier: EmmaUpdateDossier }) {
  const t = useTranslations('frontOfficeBackup.emmaUpdate');
  const f = useTranslations('frontOfficeBackup.emmaUpdate.fields');

  return (
    <div className="space-y-4">
      {dossier.warning ? (
        <p className="rounded-card border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {t(`warning.${dossier.warning}`)}
        </p>
      ) : null}

      <Section title={t('sections.stay')}>
        <div className="flex flex-wrap gap-4">
          <Field label={f('room')} value={dossier.roomNumber} />
          <Field label={f('arrival')} value={dossier.arrivalDate} />
          <Field label={f('departure')} value={dossier.departureDate} />
          <Field label={f('nights')} value={dossier.nights != null ? String(dossier.nights) : null} />
          <Field label={f('roomType')} value={dossier.roomType} />
          <Field label={f('mealPlan')} value={dossier.mealPlan} />
          <Field label={f('adults')} value={dossier.adults != null ? String(dossier.adults) : null} />
          <Field label={f('company')} value={dossier.company} />
          <Field label={f('travelAgent')} value={dossier.travelAgent} />
        </div>
      </Section>

      <Section title={t('sections.rate')}>
        <div className="flex flex-wrap gap-4">
          <Field label={f('rateCode')} value={dossier.rateCode} />
          <Field label={f('rateDescription')} value={dossier.rateDescription} />
          <Field label={f('currency')} value={dossier.currency} />
        </div>
      </Section>

      <Section title={t('sections.guests')}>
        {dossier.guests.length === 0 ? (
          <p className="text-sm text-sidebar-muted">{f('noGuests')}</p>
        ) : (
          dossier.guests.map((guest, index) => {
            const name = [guest.title, guest.firstName, guest.surname].filter(Boolean).join(' ') || guest.name;
            return (
              <div key={`${guest.mail ?? guest.name ?? index}`} className="space-y-3 border-t border-sidebar-border/40 pt-3 first:border-t-0 first:pt-0">
                <p className="text-sm font-semibold text-white">
                  {guest.main ? f('mainGuest') : f('guest')}
                  {name ? ` · ${name}` : ''}
                </p>
                <div className="flex flex-wrap gap-4">
                  <Field label={f('mail')} value={guest.mail} />
                  <Field label={f('phone')} value={guest.telephone} />
                  <Field label={f('mobile')} value={guest.mobile} />
                  <Field label={f('address')} value={address(guest)} />
                  <Field label={f('nationality')} value={guest.nationality} />
                  <Field label={f('birthDate')} value={guest.birthDate} />
                  <Field label={f('document')} value={documentLine(guest)} />
                  <Field label={f('vip')} value={guest.vip} />
                </div>
              </div>
            );
          })
        )}
      </Section>

      <Section title={t('sections.cards')}>
        {dossier.cards.length === 0 ? <p className="text-sm text-sidebar-muted">{f('noCards')}</p> : null}
        {dossier.cards.map((card, index) => (
          <div key={`${card.mask ?? card.holder ?? index}`} className="flex flex-wrap gap-4">
            <Field label={f('holder')} value={card.holder} />
            <Field label={f('brand')} value={card.brand} />
            <Field label={f('mask')} value={card.mask} />
            <Field label={f('expiry')} value={card.expiry} />
            <Field label={f('virtual')} value={card.virtual ? f('virtualYes') : null} />
          </div>
        ))}
        {dossier.preAuths.map((pre, index) => (
          <Field
            key={`${pre.amount ?? index}`}
            label={f('preAuth')}
            value={[pre.amount, pre.status, pre.date].filter(Boolean).join(' · ') || null}
          />
        ))}
      </Section>

      <Section title={t('sections.folios')}>
        {dossier.folios.length === 0 ? <p className="text-sm text-sidebar-muted">{f('noCharges')}</p> : null}
        {dossier.folios.map((folio) => (
          <div key={folio.folioId} className="space-y-2">
            <p className="text-sm font-semibold text-white">
              {f('folio')} {folio.folioId}
              {folio.amountDue ? ` · ${folio.amountDue}` : ''}
            </p>
            {folio.charges.length === 0 ? (
              <p className="text-sm text-sidebar-muted">{f('noCharges')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="text-[11px] uppercase tracking-wide text-sidebar-muted">
                      <th className="py-2 pr-3 font-medium">{f('date')}</th>
                      <th className="py-2 pr-3 font-medium">{f('concept')}</th>
                      <th className="py-2 pr-3 font-medium">{f('description')}</th>
                      <th className="py-2 font-medium">{f('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {folio.charges.map((charge, index) => (
                      <tr key={`${charge.date ?? ''}-${charge.concept ?? ''}-${index}`} className="border-t border-sidebar-border/40">
                        <td className="py-2 pr-3 tabular-nums text-sidebar-muted">{charge.date ?? '—'}</td>
                        <td className="py-2 pr-3 text-white">{charge.concept ?? '—'}</td>
                        <td className="py-2 pr-3 text-sidebar-muted">{charge.description ?? '—'}</td>
                        <td className="py-2 tabular-nums text-white">{charge.amount ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </Section>

      <Section title={t('sections.balance')}>
        <p className="text-2xl font-semibold tabular-nums text-white">{dossier.openBalance ?? '—'}</p>
      </Section>
    </div>
  );
}
