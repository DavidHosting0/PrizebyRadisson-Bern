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
      'position:fixed;left:50%;bottom:.75rem;transform:translateX(-50%);z-index:2147483000;' +
      'display:flex;align-items:center;gap:.5rem;pointer-events:none';
    document.documentElement.appendChild(dock);
  }
  dock.appendChild(host);
}

export function isInDock(host: HTMLElement): boolean {
  return host.parentElement?.id === DOCK_ID;
}
