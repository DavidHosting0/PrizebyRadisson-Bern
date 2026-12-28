/** Where the extension puts its things for the open reservation: EMMA's check-in footer, or a dock at the bottom. */

const DOCK_ID = 'prize-emma-dock';

/** Middle of the footer (its flexible gap), else in front of EMMA's check-in button. */
export function placeInToolbar(toolbar: HTMLElement, host: HTMLElement) {
  const spacer =
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer.sapMTBSpacerFlex') ||
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer');
  if (spacer) {
    spacer.appendChild(host);
    return;
  }
  host.className = 'sapMBarChild';
  const checkIn =
    toolbar.querySelector('.sapMBtnAccept')?.closest('.sapMBtn, button') ||
    [...toolbar.querySelectorAll('button.sapMBtn, .sapMBtn')].find((b) => /check\s*in/i.test(b.textContent || ''));
  if (checkIn && checkIn.parentElement === toolbar) toolbar.insertBefore(host, checkIn);
  else toolbar.appendChild(host);
}

/** Row at the bottom centre of the window. Lets clicks through beside what is in it. */
export function placeInDock(host: HTMLElement) {
  let dock = document.getElementById(DOCK_ID);
  if (!dock) {
    dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.style.cssText =
      'position:fixed;left:.75rem;right:.75rem;bottom:.75rem;z-index:2147483000;' +
      'display:flex;align-items:center;justify-content:center;gap:.5rem;pointer-events:none';
    document.documentElement.appendChild(dock);
  }
  dock.appendChild(host);
}

export function isInDock(host: HTMLElement): boolean {
  return host.parentElement?.id === DOCK_ID;
}

/** EMMA keeps pages it has left in the document, hidden. Only a footer on screen counts. */
function shownCheckinToolbar(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>('[id*="checkinToolbar"], [id*="CheckinToolbar"]')) {
    if (el.getClientRects().length > 0) return el;
  }
  return null;
}

/** Into the check-in footer on screen, else into the dock; `data-dock` tells the style which one. */
export function placeForReservation(host: HTMLElement) {
  const toolbar = shownCheckinToolbar();
  if (toolbar ? toolbar.contains(host) : isInDock(host) && host.isConnected) return;
  host.className = '';
  if (toolbar) placeInToolbar(toolbar, host);
  else placeInDock(host);
  host.toggleAttribute('data-dock', !toolbar);
}
