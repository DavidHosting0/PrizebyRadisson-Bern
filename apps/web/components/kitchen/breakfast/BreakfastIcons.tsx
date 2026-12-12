import type { ReactNode } from 'react';

type IconProps = { className?: string; strokeWidth?: number };

/** Outline icon on a 24px grid (Lucide-like stroke style). Size it with className (e.g. h-5 w-5). */
function Outline({
  className,
  strokeWidth = 2,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function IconUsers(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </Outline>
  );
}

export function IconDoorOpen(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M11 20H2" />
      <path d="M11 4.56v16.16a1 1 0 0 0 1.24.97L19 20V5.56a2 2 0 0 0-1.52-1.94l-4-1A2 2 0 0 0 11 4.56z" />
      <path d="M11 4H8a2 2 0 0 0-2 2v14" />
      <path d="M14 12h.01" />
      <path d="M22 20h-3" />
    </Outline>
  );
}

export function IconAlertTriangle(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </Outline>
  );
}

export function IconCalendarDays(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M8 2v4M16 2v4" />
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </Outline>
  );
}

export function IconClock(p: IconProps) {
  return (
    <Outline {...p}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </Outline>
  );
}

export function IconSun(p: IconProps) {
  return (
    <Outline {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </Outline>
  );
}

export function IconTextSize(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M21 14h-5" />
      <path d="M16 16v-3.5a2.5 2.5 0 0 1 5 0V16" />
      <path d="M4.5 13h6" />
      <path d="M3 16l4.5-9 4.5 9" />
    </Outline>
  );
}

export function IconKeypad(p: IconProps) {
  return (
    <Outline {...p}>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M9 7h.01M12 7h.01M15 7h.01M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01M12 18.5h.01" />
    </Outline>
  );
}

export function IconInfoCircle(p: IconProps) {
  return (
    <Outline {...p}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4M12 16h.01" />
    </Outline>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M20 6L9 17l-5-5" />
    </Outline>
  );
}

export function IconMinus(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M5 12h14" />
    </Outline>
  );
}

export function IconPlus(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M5 12h14M12 5v14" />
    </Outline>
  );
}

export function IconX(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M18 6L6 18M6 6l12 12" />
    </Outline>
  );
}

export function IconUndo(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Outline>
  );
}

export function IconBackspace(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M10 5a2 2 0 0 0-1.34.52l-6.33 5.74a1 1 0 0 0 0 1.48l6.33 5.74A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z" />
      <path d="M12 9l6 6M18 9l-6 6" />
    </Outline>
  );
}

export function IconDatabase(p: IconProps) {
  return (
    <Outline {...p}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5" />
      <path d="M3 12a9 3 0 0 0 18 0" />
    </Outline>
  );
}

export function IconPencil(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" />
    </Outline>
  );
}

/** Wheat ear, struck through: gluten-free. */
export function IconWheatOff(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M12 21V7" />
      <path d="M12 11c-2 0-3.5-1.5-3.5-3.5 2 0 3.5 1.5 3.5 3.5zM12 11c2 0 3.5-1.5 3.5-3.5-2 0-3.5 1.5-3.5 3.5zM12 16c-2 0-3.5-1.5-3.5-3.5 2 0 3.5 1.5 3.5 3.5zM12 16c2 0 3.5-1.5 3.5-3.5-2 0-3.5 1.5-3.5 3.5z" />
      <path d="M4 4l16 16" />
    </Outline>
  );
}

/** Milk carton, struck through: lactose-free. */
export function IconMilkOff(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M9 2h6" />
      <path d="M10 2v3L8 9v11a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-2-4V2" />
      <path d="M8 13h8" />
      <path d="M4 4l16 16" />
    </Outline>
  );
}

/** Leaf: vegan. */
export function IconLeaf(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </Outline>
  );
}

/** Carrot: vegetarian. */
export function IconCarrot(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M2.27 21.7s9.87-3.5 12.73-6.36a4.5 4.5 0 0 0-6.36-6.37C5.77 11.84 2.27 21.7 2.27 21.7z" />
      <path d="M22 9s-1.33-2-3.5-2C16.86 7 15 9 15 9s1.33 2 3.5 2S22 9 22 9z" />
      <path d="M15 2s-2 1.33-2 3.5S15 9 15 9s2-1.84 2-3.5C17 3.33 15 2 15 2z" />
    </Outline>
  );
}

/** Circle with a slash: "without …" (e.g. no pork). */
export function IconBan(p: IconProps) {
  return (
    <Outline {...p}>
      <circle cx="12" cy="12" r="10" />
      <path d="M4.93 4.93l14.14 14.14" />
    </Outline>
  );
}

/** Note: other / free-text wishes. */
export function IconNote(p: IconProps) {
  return (
    <Outline {...p}>
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z" />
      <path d="M15 3v4a2 2 0 0 0 2 2h4" />
      <path d="M7 13h6M7 17h9" />
    </Outline>
  );
}

/** Filled green circle with a check: everyone in the room has arrived. */
export function IconCheckCircleSolid({ className }: { className?: string }) {
  return (
    <svg className={className} width="24" height="24" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#10B981" />
      <path
        d="M7.5 12.5l3 3 6-6.5"
        fill="none"
        stroke="#06281D"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
