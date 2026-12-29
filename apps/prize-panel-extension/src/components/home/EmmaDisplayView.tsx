import { useEffect, useRef, useState, type CSSProperties } from 'react';
import clsx from 'clsx';
import type { RoomSuggestion } from '@housekeeping/shared';
import { BT_ICON, btBaseCss, chipHtml, codeButtonHtml, escapeHtml } from '@/lib/bt-emma-ui';
import {
  DEFAULT_EMMA_DISPLAY,
  EMMA_SIZE,
  isDefaultEmmaDisplay,
  loadEmmaDisplay,
  saveEmmaDisplay,
  watchEmmaDisplay,
  type EmmaDisplay,
  type EmmaPlace,
  type EmmaPlaceDisplay,
} from '@/lib/emma-display';
import { FC_CSS, FC_KINDS, folioButtonHtml } from '@/lib/fc-emma-ui';
import { HRS_ICON, hrsAddressCss, hrsNameHtml } from '@/lib/hrs-emma-ui';
import { RA_ATTR, RA_HOST_ID, roomCardHtml, roomChipHtml, roomSuggestCss } from '@/lib/ra-emma-ui';
import { printBaseCss, printButtonHtml } from '@/lib/print-emma-ui';
import { usePermission } from '@/lib/auth-context';
import { interpolate, useI18n, type ExtensionMessages } from '@/i18n';
import { AreaHeader, Icon, SectionLabel, Switch, btnOutlineSmall, usePanelNav } from '@/components/ui/panel-ui';

const SAMPLE_CODE = 'K7M4QX';
const SAMPLE_SUGGESTION: RoomSuggestion = {
  reservationId: '',
  roomNumber: '612',
  floor: 6,
  category: 'standard',
  bookedCategory: 'standard',
  readyNow: true,
  roomStatus: 'INSPECTED',
  reasons: [],
};
const SAMPLE_ADDRESS = ['Muster AG', 'Musterweg 1', '3011 Bern'];
/** Preview strip: the card of an open reservation needs more room than a chip. */
const PREVIEW_PX = { chip: 68, cardSpace: 24, card: 120 };

/** The same CSS as in EMMA, so the preview cannot drift away from the real thing. */
const PREVIEW_CSS =
  btBaseCss('.emma-preview') + roomSuggestCss() + printBaseCss('.emma-preview-print') + FC_CSS + hrsAddressCss('.emma-preview');

function previewHtml(place: EmmaPlace, m: ExtensionMessages): string {
  switch (place) {
    case 'btReservation':
      return (
        `<span class="pb-bt-brand">${BT_ICON.ticket}</span>` + codeButtonHtml(SAMPLE_CODE, 'open', m)
      );
    case 'btList':
    case 'btRooms':
      return chipHtml(SAMPLE_CODE, 'open', '', m);
    case 'printReservation':
      return (
        `<span class="emma-preview-print" style="display:inline-flex">` +
        `${printButtonHtml({ label: m.emmaPrint.card, title: '', tone: 'idle', choose: m.emmaPrint.choose })}</span>`
      );
    case 'roomReservation':
      return (
        `<div id="${RA_HOST_ID}" style="margin:0;width:16rem">` +
        roomCardHtml({ suggestion: SAMPLE_SUGGESTION, busy: false, message: null, changeable: false }, m.emmaRoom) +
        `</div>`
      );
    case 'roomList':
      return (
        `<div ${RA_ATTR}="row">` +
        roomChipHtml({ room: SAMPLE_SUGGESTION.roomNumber, status: 'INSPECTED', state: null }, m.emmaRoom) +
        `</div>`
      );
    case 'folioCharges':
      return `<div class="pb-fc">${FC_KINDS.map((kind) => folioButtonHtml(kind, m)).join('')}</div>`;
    case 'hrsReservation':
      return `<span class="pb-bt-brand">${HRS_ICON}</span>` + hrsNameHtml(SAMPLE_ADDRESS, m);
  }
}

/** Light strip like EMMA's own background. Only a picture: not clickable, hidden from screen readers. */
function Preview({ place, title, display }: { place: EmmaPlace; title: string; display: EmmaPlaceDisplay }) {
  const { m } = useI18n();
  return (
    <div className="mx-2.5 shrink-0 overflow-hidden rounded-[14px] border border-p-line bg-[#F3F5F7]" aria-hidden>
      <style>{PREVIEW_CSS}</style>
      <p className="truncate px-3 pt-2 text-[10.5px] leading-4 text-[#6A7686]">
        {m.emmaDisplay.preview} · {title}
      </p>
      <div
        className="pointer-events-none flex items-center justify-center px-2 pb-2"
        style={{
          height:
            place === 'roomReservation' && display.show
              ? PREVIEW_PX.cardSpace + PREVIEW_PX.card * (display.size / 100)
              : PREVIEW_PX.chip,
        }}
      >
        {display.show ? (
          <div
            key={place}
            className="emma-preview flex items-center gap-2"
            style={{ zoom: display.size / 100 }}
            {...({ inert: '' } as object)}
            dangerouslySetInnerHTML={{ __html: previewHtml(place, m) }}
          />
        ) : (
          <span className="text-[12px] text-[#8A94A3]">{m.emmaDisplay.hidden}</span>
        )}
      </div>
    </div>
  );
}

function PlaceRow({
  title,
  hint,
  display,
  active,
  onActivate,
  onChange,
}: {
  title: string;
  hint?: string;
  display: EmmaPlaceDisplay;
  active: boolean;
  onActivate: () => void;
  onChange: (next: EmmaPlaceDisplay) => void;
}) {
  const { m } = useI18n();
  const { show, size } = display;
  const fill = ((size - EMMA_SIZE.min) / (EMMA_SIZE.max - EMMA_SIZE.min)) * 100;
  return (
    <li
      onPointerDown={onActivate}
      onFocus={onActivate}
      className={clsx('rounded-[10px] px-2 py-1 transition-colors duration-tap', active && 'bg-p-hover')}
    >
      <button
        type="button"
        role="switch"
        aria-checked={show}
        onClick={() => onChange({ ...display, show: !show })}
        className="flex w-full items-center gap-2.5 rounded-[8px] py-1.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={clsx('block text-[12.5px] font-medium leading-4', show ? 'text-p-text' : 'text-p-muted')}>{title}</span>
          {hint && <span className="block text-[11px] leading-[15px] text-p-muted">{hint}</span>}
        </span>
        <Switch on={show} />
      </button>
      {show && (
        <div className="flex items-center gap-2 pb-1.5 text-p-muted">
          <span className="text-[10px] font-medium leading-none" aria-hidden>
            A
          </span>
          <input
            type="range"
            min={EMMA_SIZE.min}
            max={EMMA_SIZE.max}
            step={EMMA_SIZE.step}
            value={size}
            aria-label={`${title}: ${m.emmaDisplay.size}`}
            aria-valuetext={`${size} %`}
            onChange={(e) => onChange({ ...display, size: Number(e.target.value) })}
            className="pb-range min-w-0 flex-1"
            style={{ '--pb-range-fill': `${fill}%` } as CSSProperties}
          />
          <span className="text-[15px] font-medium leading-none" aria-hidden>
            A
          </span>
          <span className="w-[38px] shrink-0 text-right text-[11px] tabular-nums">{size} %</span>
        </div>
      )}
    </li>
  );
}

/** Avatar menu → what the extension shows inside EMMA, and how big. Applies at once, no save button. */
export function EmmaDisplayView() {
  const { m } = useI18n();
  const nav = usePanelNav();
  const mayPrint = usePermission('PRINT_DOCUMENTS');
  const [display, setDisplay] = useState<EmmaDisplay | null>(null);
  const [active, setActive] = useState<EmmaPlace>('btReservation');
  const saving = useRef(0);

  useEffect(() => {
    let live = true;
    void loadEmmaDisplay().then((d) => {
      if (live) setDisplay(d);
    });
    // Another tab's panel may change it too. Echoes of our own writes are skipped,
    // otherwise an older one would pull the slider back while it is being dragged.
    const stop = watchEmmaDisplay((d) => {
      if (saving.current === 0) setDisplay(d);
    });
    return () => {
      live = false;
      stop();
    };
  }, []);

  const t = m.emmaDisplay;
  const groups: Array<{ title: string; places: Array<{ place: EmmaPlace; title: string; hint?: string }> }> = [
    {
      title: t.groupBernTicket,
      places: [
        { place: 'btReservation', title: t.placeReservation },
        { place: 'btList', title: t.placeList },
        { place: 'btRooms', title: t.placeRooms },
      ],
    },
    // Reception only; for everybody else EMMA has no such button.
    ...(mayPrint ? [{ title: t.groupPrint, places: [{ place: 'printReservation' as const, title: t.placeReservation }] }] : []),
    {
      title: t.groupRooms,
      places: [
        { place: 'roomReservation', title: t.placeReservation },
        { place: 'roomList', title: t.placeList, hint: interpolate(t.withAssignAll, { button: m.emmaRoom.assignAll }) },
      ],
    },
    {
      title: t.groupCharges,
      places: [{ place: 'folioCharges', title: t.placeFolio }],
    },
    {
      title: t.groupHrs,
      places: [{ place: 'hrsReservation', title: t.placeReservation }],
    },
  ];
  const activeTitle = groups.flatMap((g) => g.places).find((p) => p.place === active)?.title ?? '';

  const save = (next: EmmaDisplay) => {
    setDisplay(next);
    saving.current += 1;
    void saveEmmaDisplay(next).finally(() => {
      saving.current -= 1;
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-p-canvas">
      <AreaHeader title={t.title} sub={t.hint} onBack={nav.back} />
      {display && (
        <>
          <Preview place={active} title={activeTitle} display={display[active]} />
          <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3">
            {groups.map((group) => (
              <section key={group.title}>
                <SectionLabel>{group.title}</SectionLabel>
                <ul className="mx-1.5 flex flex-col gap-0.5 rounded-[14px] border border-p-line bg-p-surface p-1 shadow-soft">
                  {group.places.map(({ place, title, hint }) => (
                    <PlaceRow
                      key={place}
                      title={title}
                      hint={hint}
                      display={display[place]}
                      active={active === place}
                      onActivate={() => setActive(place)}
                      onChange={(next) => {
                        setActive(place);
                        save({ ...display, [place]: next });
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
            <div className="px-3 pt-3">
              <button
                type="button"
                className={btnOutlineSmall}
                disabled={isDefaultEmmaDisplay(display)}
                onClick={() => save(DEFAULT_EMMA_DISPLAY)}
              >
                <Icon name="undo" size={15} />
                {t.reset}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
