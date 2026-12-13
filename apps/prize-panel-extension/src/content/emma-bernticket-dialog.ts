/**
 * "Create BernTicket" dialog shown over EMMA.
 *
 * It opens at once (loading state) and is filled when the guest data arrives.
 * Each field says where its value came from, so staff know what to check.
 * Lives in a shadow root: SAP's global CSS and ours never touch each other.
 */
import {
  BERN_TICKET_2FA_REQUIRED,
  BtApiError,
  btComplete2fa,
  btCreateTicket,
  getActivationCode,
  toDateInputValue,
  type BtTicket,
} from '../lib/bernticket-api';
import type { ExtensionMessages } from '../i18n';
import { interpolate } from '../i18n/types';

export const DIALOG_ID = 'prize-bt-create-dialog';

/** emma = EMMA's reservation record, page = read from the screen, guess = default. */
export type FieldSource = 'emma' | 'page' | 'guess';

export type CreateDefaults = {
  guestName: string;
  bookingNumber: string;
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  ticketsAmount: number;
  sources: { guestName: FieldSource | null; dates: FieldSource; pax: FieldSource };
  /** EMMA only has a placeholder such as "WEB GUEST" for this booking. */
  guestPlaceholder: boolean;
};

export type CreateDialog = {
  setDefaults(defaults: CreateDefaults): void;
  close(): void;
};

type Phase = 'loading' | 'form' | 'saving' | 'twofa' | 'done';

export function closeCreateDialog() {
  document.getElementById(DIALOG_ID)?.remove();
}

/** Booking the open dialog belongs to, or null when none is open. */
export function openDialogBooking(): string | null {
  return document.getElementById(DIALOG_ID)?.dataset.booking ?? null;
}

const ICON = {
  ticket:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path d="M14 5v2M14 11v2M14 17v2"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  alert:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
};

const STYLE = `
:host{all:initial}
*{box-sizing:border-box}
[hidden]{display:none !important}
.wrap{
  position:fixed;inset:0;z-index:2147483646;
  display:flex;align-items:center;justify-content:center;padding:1rem;
  font-family:Inter,"72","Segoe UI",system-ui,-apple-system,sans-serif;
  font-size:14px;line-height:1.45;color:#1E293B;
  -webkit-font-smoothing:antialiased;
}
.backdrop{position:absolute;inset:0;background:rgba(15,23,42,.5);backdrop-filter:blur(2px);animation:fade .16s ease-out}
.card{
  position:relative;width:min(440px,100%);max-height:calc(100vh - 2rem);overflow:auto;
  background:#FAFAF9;border-radius:18px;
  box-shadow:0 24px 64px rgba(15,23,42,.35),0 2px 8px rgba(15,23,42,.12);
  animation:pop .18s cubic-bezier(.2,.8,.3,1);outline:none;
}
@keyframes fade{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:translateY(8px) scale(.98)}}
@media (prefers-reduced-motion:reduce){.backdrop,.card{animation:none}}
svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}

.head{display:flex;align-items:center;gap:12px;padding:16px 16px 16px 18px;background:#1A2332;color:#fff;border-radius:18px 18px 0 0}
.logo{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:rgba(255,255,255,.08);color:#fff}
.logo svg{width:20px;height:20px}
.titles{min-width:0;flex:1}
.titles h2{margin:0;font-size:15px;font-weight:650;letter-spacing:-.01em}
.sub{margin:1px 0 0;font-size:12px;color:#94A3B8;font-variant-numeric:tabular-nums}
.x{appearance:none;border:0;background:transparent;color:#94A3B8;width:32px;height:32px;border-radius:9px;display:grid;place-items:center;cursor:pointer}
.x:hover{background:rgba(255,255,255,.08);color:#fff}

.body{padding:20px 18px 6px;display:flex;flex-direction:column;gap:20px}
.fields{display:flex;flex-direction:column;gap:20px}
.sec{display:flex;flex-direction:column;gap:6px}
.sec-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:20px}
.sec-label{font-size:11px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#64748B}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;white-space:nowrap}
.badge:empty{display:none}
.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.badge[data-source="emma"]{background:#E8F5EE;color:#2F7A53}
.badge[data-source="page"]{background:#EDF3F8;color:#3B6FA0}
.badge[data-source="guess"]{background:#FDF6E8;color:#9A6A22}

.input{
  width:100%;height:42px;padding:0 12px;border-radius:11px;border:1px solid #E2E8F0;background:#fff;
  font:inherit;font-size:15px;color:#1E293B;outline:none;transition:border-color .15s,box-shadow .15s;
}
.input:focus{border-color:#3B6FA0;box-shadow:0 0 0 3px rgba(59,111,160,.18)}
.input.attention{border-color:#C98A32;background:#FFFCF5}
.input.invalid{border-color:#C45C5C;box-shadow:0 0 0 3px rgba(196,92,92,.12)}
.input:disabled{opacity:.6}
.hint{margin:0;font-size:12px;color:#9A6A22}
.hint.error{color:#B04848}
.hint:empty{display:none}

.dates{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:8px}
.date{display:flex;flex-direction:column;gap:4px;min-width:0}
.date span{font-size:12px;color:#64748B}
.date .input{font-variant-numeric:tabular-nums;padding:0 10px}
.date-arrow{height:42px;display:grid;place-items:center;color:#94A3B8}
.nights{margin:0;font-size:12px;color:#64748B}
.nights:empty{display:none}

.stepper{display:inline-flex;align-items:center;gap:6px}
.step{appearance:none;width:42px;height:42px;border-radius:11px;border:1px solid #E2E8F0;background:#fff;color:#1E293B;display:grid;place-items:center;cursor:pointer}
.step:hover:not(:disabled){background:#F4F4F2}
.step:disabled{opacity:.4;cursor:not-allowed}
.stepper .input{width:64px;text-align:center;font-weight:650;font-variant-numeric:tabular-nums;-moz-appearance:textfield}
.stepper .input::-webkit-inner-spin-button,.stepper .input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}

.loading{display:flex;flex-direction:column;gap:12px;padding:4px 0 10px}
.sk{height:42px;border-radius:11px;background:linear-gradient(90deg,#EEF0F2 0%,#F7F8F9 50%,#EEF0F2 100%);background-size:200% 100%;animation:sh 1.1s linear infinite}
.sk.short{width:55%}
.loading p{margin:0;font-size:12px;color:#64748B}
@keyframes sh{to{background-position:-200% 0}}

.center{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:6px 4px 10px}
.center h3{margin:6px 0 0;font-size:16px;font-weight:650}
.center p{margin:0;font-size:13px;color:#64748B;max-width:320px}
.medal{width:52px;height:52px;border-radius:50%;display:grid;place-items:center}
.medal svg{width:26px;height:26px}
.medal.ok{background:#E8F5EE;color:#3D9A6A}
.medal.lock{background:#EDF3F8;color:#3B6FA0}
.twofa .input{margin-top:8px;max-width:220px;text-align:center;font-size:20px;letter-spacing:.3em;font-variant-numeric:tabular-nums}
.code-label{margin-top:10px;font-size:11px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#64748B}
.code-btn{
  appearance:none;cursor:pointer;display:inline-flex;align-items:center;gap:10px;
  font-family:ui-monospace,"Cascadia Mono","SF Mono",Consolas,Menlo,monospace;font-size:24px;font-weight:600;letter-spacing:.12em;
  color:#9E2F2F;background:#FBEEEE;border:1px solid #F0D3D3;border-radius:12px;padding:10px 18px;
}
.code-btn svg{width:18px;height:18px;opacity:.6}
.code-btn:hover{background:#F8E4E4}
.code-btn.copied{color:#2F7A53;background:#EAF5EE;border-color:#CBE6D5;font-family:inherit;letter-spacing:0;font-size:18px}

.alert{display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border-radius:11px;background:#FCEEED;color:#9E3F3F;font-size:13px}
.alert svg{margin-top:1px}

.foot{display:flex;justify-content:flex-end;gap:8px;padding:14px 18px 18px}
.btn{
  appearance:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;
  height:42px;padding:0 16px;border-radius:11px;font:inherit;font-size:14px;font-weight:600;
  transition:background-color .15s,opacity .15s;
}
.btn.ghost{border:1px solid #E2E8F0;background:#fff;color:#1E293B}
.btn.ghost:hover{background:#F4F4F2}
.btn.primary{border:1px solid #3B6FA0;background:#3B6FA0;color:#fff;min-width:150px}
.btn.primary:hover:not(:disabled){background:#335F8A}
.btn.primary.ok{border-color:#3D9A6A;background:#3D9A6A}
.btn:disabled{opacity:.55;cursor:not-allowed}
.btn:focus-visible,.step:focus-visible,.x:focus-visible,.code-btn:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px}
.spin{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;animation:rot .7s linear infinite}
@keyframes rot{to{transform:rotate(360deg)}}

.card[data-phase="loading"] .fields,
.card[data-phase="loading"] .twofa,
.card[data-phase="loading"] .done,
.card[data-phase="form"] .loading,.card[data-phase="form"] .twofa,.card[data-phase="form"] .done,
.card[data-phase="saving"] .loading,.card[data-phase="saving"] .twofa,.card[data-phase="saving"] .done,
.card[data-phase="twofa"] .loading,.card[data-phase="twofa"] .fields,.card[data-phase="twofa"] .done,
.card[data-phase="done"] .loading,.card[data-phase="done"] .fields,.card[data-phase="done"] .twofa{display:none}
.card[data-phase="done"] .ghost{display:none}
`;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function nightsBetween(from: string, to: string): number | null {
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to)) return null;
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

export function openCreateDialog(opts: {
  bookingNumber: string;
  msgs: ExtensionMessages;
  /** Called once the ticket exists on Puma (its code may still be missing). */
  onCreated: (ticket: BtTicket | null) => void;
  /** Focus goes back here when the dialog closes. */
  returnFocus?: HTMLElement | null;
}): CreateDialog {
  closeCreateDialog();
  const { bookingNumber, msgs, onCreated } = opts;
  const t = msgs.emmaBt;
  const b = msgs.bernticket;

  const host = document.createElement('div');
  host.id = DIALOG_ID;
  host.dataset.booking = bookingNumber;
  host.setAttribute('data-prize-bernticket', '1');
  const root = host.attachShadow({ mode: 'open' });

  root.innerHTML = `
<style>${STYLE}</style>
<div class="wrap">
  <div class="backdrop" data-close></div>
  <form class="card" role="dialog" aria-modal="true" aria-labelledby="pb-title" data-phase="loading" tabindex="-1" novalidate>
    <header class="head">
      <div class="logo">${ICON.ticket}</div>
      <div class="titles">
        <h2 id="pb-title">${esc(t.createDialogTitle)}</h2>
        <p class="sub">${esc(interpolate(t.booking, { number: bookingNumber }))}</p>
      </div>
      <button type="button" class="x" data-close aria-label="${esc(t.cancel)}">${ICON.close}</button>
    </header>
    <div class="body">
      <div class="loading" role="status">
        <div class="sk"></div><div class="sk short"></div><div class="sk short"></div>
        <p>${esc(t.loadingGuest)}</p>
      </div>

      <div class="fields">
        <section class="sec">
          <div class="sec-head">
            <label class="sec-label" for="pb-name">${esc(b.guestName)}</label>
            <span class="badge" data-badge="name"></span>
          </div>
          <input id="pb-name" class="input" autocomplete="off" spellcheck="false" />
          <p class="hint" data-hint="name"></p>
        </section>

        <section class="sec">
          <div class="sec-head">
            <span class="sec-label">${esc(t.validity)}</span>
            <span class="badge" data-badge="dates"></span>
          </div>
          <div class="dates">
            <label class="date"><span>${esc(t.arrival)}</span><input id="pb-from" class="input" type="date" /></label>
            <span class="date-arrow">${ICON.arrow}</span>
            <label class="date"><span>${esc(t.departure)}</span><input id="pb-to" class="input" type="date" /></label>
          </div>
          <p class="nights" data-nights></p>
          <p class="hint error" data-hint="dates"></p>
        </section>

        <section class="sec">
          <div class="sec-head">
            <label class="sec-label" for="pb-pax">${esc(t.persons)}</label>
            <span class="badge" data-badge="pax"></span>
          </div>
          <div class="stepper">
            <button type="button" class="step" data-step="-1" aria-label="${esc(t.fewer)}">${ICON.minus}</button>
            <input id="pb-pax" class="input" type="number" min="1" step="1" inputmode="numeric" />
            <button type="button" class="step" data-step="1" aria-label="${esc(t.more)}">${ICON.plus}</button>
          </div>
        </section>
      </div>

      <div class="twofa center">
        <div class="medal lock">${ICON.lock}</div>
        <h3>${esc(b.twoFaTitle)}</h3>
        <p>${esc(b.twoFaDescription)}</p>
        <input id="pb-code" class="input" autocomplete="one-time-code" inputmode="numeric" placeholder="${esc(b.twoFaCodePlaceholder)}" />
      </div>

      <div class="done center">
        <div class="medal ok">${ICON.check}</div>
        <h3>${esc(t.createdTitle)}</h3>
        <p data-done-sub></p>
        <span class="code-label">${esc(t.activationCode)}</span>
        <button type="button" class="code-btn" data-code title="${esc(b.copyCode)}"></button>
      </div>

      <div class="alert" role="alert" hidden>${ICON.alert}<span data-alert></span></div>
    </div>
    <footer class="foot">
      <button type="button" class="btn ghost" data-close>${esc(t.cancel)}</button>
      <button type="submit" class="btn primary" data-primary disabled></button>
    </footer>
  </form>
</div>`;

  document.documentElement.appendChild(host);

  const $ = <T extends Element>(sel: string) => root.querySelector(sel) as T;
  const card = $<HTMLFormElement>('.card');
  const nameEl = $<HTMLInputElement>('#pb-name');
  const fromEl = $<HTMLInputElement>('#pb-from');
  const toEl = $<HTMLInputElement>('#pb-to');
  const paxEl = $<HTMLInputElement>('#pb-pax');
  const codeEl = $<HTMLInputElement>('#pb-code');
  const primary = $<HTMLButtonElement>('[data-primary]');
  const alertBox = $<HTMLElement>('.alert');
  const alertText = $<HTMLElement>('[data-alert]');
  const nameHint = $<HTMLElement>('[data-hint="name"]');
  const datesHint = $<HTMLElement>('[data-hint="dates"]');
  const nightsEl = $<HTMLElement>('[data-nights]');
  const minusBtn = $<HTMLButtonElement>('[data-step="-1"]');
  const codeBtn = $<HTMLButtonElement>('[data-code]');

  let phase: Phase = 'loading';
  let defaults: CreateDefaults | null = null;
  let createdCode: string | null = null;
  let closed = false;

  const badge = (key: 'name' | 'dates' | 'pax', source: FieldSource | null) => {
    const el = $<HTMLElement>(`[data-badge="${key}"]`);
    el.dataset.source = source ?? '';
    el.textContent =
      source === 'emma' ? t.sourceEmma : source === 'page' ? t.sourcePage : source === 'guess' ? t.sourceCheck : '';
  };

  const showAlert = (message: string | null) => {
    alertBox.hidden = !message;
    alertText.textContent = message ?? '';
  };

  const paintPrimary = () => {
    primary.classList.toggle('ok', phase === 'done');
    primary.disabled = phase === 'loading' || phase === 'saving';
    if (phase === 'saving') {
      primary.innerHTML = `<span class="spin" aria-hidden="true"></span><span>${esc(t.creating)}</span>`;
    } else if (phase === 'twofa') {
      primary.innerHTML = `<span>${esc(b.twoFaConfirm)}</span>`;
    } else if (phase === 'done') {
      primary.innerHTML = `${ICON.check}<span>${esc(t.done)}</span>`;
    } else {
      primary.innerHTML = `${ICON.ticket}<span>${esc(t.openCreate)}</span>`;
    }
  };

  const setPhase = (next: Phase) => {
    phase = next;
    card.dataset.phase = next;
    for (const el of [nameEl, fromEl, toEl, paxEl]) el.disabled = next === 'saving';
    paintPrimary();
  };

  const paintNameHint = () => {
    const empty = !nameEl.value.trim();
    nameEl.classList.toggle('attention', empty && !nameEl.classList.contains('invalid'));
    if (!empty) {
      nameEl.classList.remove('invalid');
      nameHint.textContent = '';
      nameHint.classList.remove('error');
    } else if (!nameHint.classList.contains('error')) {
      nameHint.textContent = defaults?.guestPlaceholder ? t.guestPlaceholderHint : t.guestMissingHint;
    }
  };

  const paintDates = () => {
    const nights = nightsBetween(fromEl.value, toEl.value);
    const bad = nights != null && nights < 0;
    toEl.classList.toggle('invalid', bad);
    datesHint.textContent = bad ? t.rangeInvalid : '';
    nightsEl.textContent =
      nights == null || bad
        ? ''
        : nights === 0
          ? t.sameDay
          : nights === 1
            ? t.nightsOne
            : interpolate(t.nightsMany, { count: nights });
  };

  const paxValue = () => {
    const n = parseInt(paxEl.value, 10);
    return Number.isFinite(n) ? n : 0;
  };
  const paintPax = () => {
    minusBtn.disabled = paxValue() <= 1;
  };

  const focusables = () =>
    [...card.querySelectorAll<HTMLElement>('button, input')].filter(
      (el) => !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
    );

  const close = () => {
    if (closed) return;
    closed = true;
    host.remove();
    opts.returnFocus?.focus?.();
  };

  /** Validates the form; marks the first problem and returns false when there is one. */
  const validate = (): boolean => {
    let firstBad: HTMLElement | null = null;
    if (!nameEl.value.trim()) {
      nameEl.classList.add('invalid');
      nameEl.classList.remove('attention');
      nameHint.textContent = t.guestNameMissing;
      nameHint.classList.add('error');
      firstBad = nameEl;
    }
    const nights = nightsBetween(fromEl.value, toEl.value);
    if (nights == null || nights < 0) {
      toEl.classList.add('invalid');
      datesHint.textContent = nights == null ? t.error : t.rangeInvalid;
      firstBad ??= nights == null && !ISO_DAY.test(fromEl.value) ? fromEl : toEl;
    }
    if (paxValue() < 1) {
      paxEl.classList.add('invalid');
      firstBad ??= paxEl;
    }
    firstBad?.focus();
    return !firstBad;
  };

  const create = async () => {
    setPhase('saving');
    showAlert(null);
    const body = {
      guestName: nameEl.value.replace(/\s+/g, ' ').trim(),
      bookingNumber,
      validFrom: toDateInputValue(fromEl.value),
      validTo: toDateInputValue(toEl.value),
      ticketsAmount: Math.max(1, paxValue()),
    };
    try {
      const ticket = await btCreateTicket(body);
      createdCode = getActivationCode(ticket);
      onCreated(ticket);
      if (closed) return;
      if (!createdCode) {
        close();
        return;
      }
      $<HTMLElement>('[data-done-sub]').textContent = body.guestName;
      codeBtn.innerHTML = `<span>${esc(createdCode)}</span>${ICON.copy}`;
      setPhase('done');
      primary.focus();
    } catch (e) {
      if (closed) return;
      if (e instanceof BtApiError && e.code === BERN_TICKET_2FA_REQUIRED) {
        setPhase('twofa');
        codeEl.value = '';
        codeEl.focus();
        return;
      }
      setPhase('form');
      showAlert(e instanceof Error && e.message ? e.message : b.createError);
    }
  };

  const confirm2fa = async () => {
    const code = codeEl.value.trim();
    if (!code) {
      codeEl.classList.add('invalid');
      codeEl.focus();
      return;
    }
    setPhase('saving');
    showAlert(null);
    try {
      await btComplete2fa(code);
    } catch (e) {
      if (closed) return;
      setPhase('twofa');
      showAlert(e instanceof Error && e.message ? e.message : b.twoFaError);
      codeEl.select();
      return;
    }
    if (!closed) await create();
  };

  card.addEventListener('submit', (e) => {
    e.preventDefault();
    if (phase === 'form') {
      if (validate()) void create();
    } else if (phase === 'twofa') {
      void confirm2fa();
    } else if (phase === 'done') {
      close();
    }
  });

  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));

  nameEl.addEventListener('input', () => {
    badge('name', null);
    paintNameHint();
  });
  for (const el of [fromEl, toEl]) {
    el.addEventListener('input', () => {
      badge('dates', null);
      fromEl.classList.remove('invalid');
      paintDates();
    });
  }
  paxEl.addEventListener('input', () => {
    badge('pax', null);
    paxEl.classList.remove('invalid');
    paintPax();
  });
  root.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      paxEl.value = String(Math.max(1, paxValue() + Number(btn.dataset.step)));
      badge('pax', null);
      paxEl.classList.remove('invalid');
      paintPax();
    }),
  );
  codeEl.addEventListener('input', () => codeEl.classList.remove('invalid'));

  codeBtn.addEventListener('click', () => {
    if (!createdCode) return;
    const shown = codeBtn.innerHTML;
    void navigator.clipboard
      .writeText(createdCode)
      .catch(() => undefined)
      .then(() => {
        if (closed) return;
        codeBtn.classList.add('copied');
        codeBtn.innerHTML = `<span>${esc(b.copied)}</span>${ICON.check}`;
        window.setTimeout(() => {
          if (closed) return;
          codeBtn.classList.remove('copied');
          codeBtn.innerHTML = shown;
        }, 1200);
      });
  });

  // Keyboard stays inside the dialog: Escape closes, Tab cycles.
  card.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = root.activeElement;
    if (e.shiftKey && (active === first || active === card)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  });
  // SAP listens for keys on the document; do not let typing in the dialog reach it.
  card.addEventListener('keyup', (e) => e.stopPropagation());
  card.addEventListener('keypress', (e) => e.stopPropagation());

  setPhase('loading');
  card.focus();

  return {
    setDefaults(d: CreateDefaults) {
      if (closed) return;
      defaults = d;
      nameEl.value = d.guestName;
      fromEl.value = d.from;
      toEl.value = d.to;
      paxEl.value = String(Math.max(1, d.ticketsAmount));
      badge('name', d.guestName ? d.sources.guestName : null);
      badge('dates', d.sources.dates);
      badge('pax', d.sources.pax);
      setPhase('form');
      paintNameHint();
      paintDates();
      paintPax();
      // Start where a person has to look: an empty or unverified name, else the button.
      if (!d.guestName || d.sources.guestName !== 'emma') {
        nameEl.focus();
        nameEl.select();
      } else {
        primary.focus();
      }
    },
    close,
  };
}
