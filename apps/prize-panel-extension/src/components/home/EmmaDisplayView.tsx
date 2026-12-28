import { useEffect, useRef, useState, type CSSProperties } from 'react';
import clsx from 'clsx';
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
import { RA_ATTR, RA_HOST_ID, RA_ICON_CHECK, roomSuggestCss } from '@/lib/ra-emma-ui';
import { printBaseCss, printButtonHtml } from '@/lib/print-emma-ui';
import { usePermission } from '@/lib/auth-context';
import { interpolate, useI18n, type ExtensionMessages } from '@/i18n';
import { AreaHeader, Icon, SectionLabel, Switch, btnOutlineSmall, usePanelNav } from '@/components/ui/panel-ui';

const SAMPLE_CODE = 'K7M4QX';
const SAMPLE_ROOM = '0412';

/** The same CSS as in EMMA, so the preview cannot drift away from the real thing. */
const PREVIEW_CSS = btBaseCss('.emma-preview') + roomSuggestCss() + printBaseCss('.emma-preview-print') + FC_CSS;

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
        `<div id="${RA_HOST_ID}" style="width:auto;min-height:0;margin:0"><div class="pb-ra-main"><div class="pb-ra-info">` +
        `<span class="pb-ra-label">${escapeHtml(m.emmaRoom.labelDefault)}</span><div class="pb-ra-room">${SAMPLE_ROOM}</div></div>` +
        `<div class="pb-ra-actions"><button type="button" class="pb-ra-btn pb-ra-accept">${RA_ICON_CHECK}</button></div></div></div>`
      );
    case 'roomList':
      return (
        `<div ${RA_ATTR}="row"><span class="pb-ra-row-code">${SAMPLE_ROOM}</span>` +
        `<button type="button" class="pb-ra-row-accept">${RA_ICON_CHECK}</button></div>`
      );
    case 'folioCharges':
      return `<div class="pb-fc">${FC_KINDS.map((kind) => folioButtonHtml(kind, m)).join('')}</div>`;
  }
}

/** Light strip like EMMA's own background. Only a picture: not clickable, hidden from screen readers. */
function Preview({ place, title, display }: { place: EmmaPlace; title: string; display: EmmaPlaceDisplay }) {
  const { m } = useI18n();
  return (
    <div className="mx-3 mt-3 shrink-0 overflow-hidden rounded-[12px] bg-[#F3F5F7]" aria-hidden>
      <style>{PREVIEW_CSS}</style>
      <p className="truncate px-3 pt-2 text-[10.5px] leading-4 text-[#6A7686]">
        {m.emmaDisplay.preview} · {title}
      </p>
      <div className="pointer-events-none flex h-[68px] items-center justify-center px-2 pb-2">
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
      className={clsx('rounded-[10px] px-2 py-1 transition-colors duration-tap', active && 'bg-white/[0.04]')}
    >
      <button
        type="button"
        role="switch"
        aria-checked={show}
        onClick={() => onChange({ ...display, show: !show })}
        className="flex w-full items-center gap-2.5 rounded-[8px] py-1.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={clsx('block text-[12.5px] leading-4', show ? 'text-[#E8EDF4]' : 'text-sidebar-muted')}>{title}</span>
          {hint && <span className="block text-[11px] leading-[15px] text-sidebar-muted">{hint}</span>}
        </span>
        <Switch on={show} />
      </button>
      {show && (
        <div className="flex items-center gap-2 pb-1.5 text-sidebar-muted">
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
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <AreaHeader title={t.title} sub={t.hint} onBack={nav.back} />
      {display && (
        <>
          <Preview place={active} title={activeTitle} display={display[active]} />
          <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3">
            {groups.map((group) => (
              <section key={group.title}>
                <SectionLabel>{group.title}</SectionLabel>
                <ul className="flex flex-col gap-0.5 px-1">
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
                <Icon name="undo" size={13} />
                {t.reset}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
