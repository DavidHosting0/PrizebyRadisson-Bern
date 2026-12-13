import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useAuth } from '@/lib/auth-context';
import { getApiBase, setApiBase } from '@/lib/api';
import { DEFAULT_API_BASE, STORAGE_KEYS, storageGetBoolean, storageSet } from '@/lib/storage';
import { useI18n } from '@/i18n';
import { Avatar } from '@/components/Avatar';
import {
  FieldError,
  Icon,
  Sheet,
  SheetTitle,
  btnPrimary,
  btnSecondary,
  fieldInput,
  type IconName,
} from '@/components/ui/panel-ui';

function MenuRow({
  icon,
  label,
  onClick,
  danger,
  right,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  danger?: boolean;
  right?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={clsx(
        'flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] transition hover:bg-white/[0.06]',
        danger ? 'text-[#F0A3A3]' : 'text-[#E8EDF4]',
      )}
    >
      <Icon name={icon} size={15} className={danger ? 'text-[#E08A8A]' : 'text-sidebar-muted'} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {right}
    </button>
  );
}

function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors duration-tap',
        on ? 'bg-action' : 'bg-[#3A4A62]',
      )}
    >
      <span
        className={clsx(
          'absolute h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-tap',
          on ? 'translate-x-[16px]' : 'translate-x-[2px]',
        )}
      />
    </span>
  );
}

/** Avatar menu: who is signed in, chat notifications, advanced (API URL), sign out. */
export function UserMenu({ onClose }: { onClose: () => void }) {
  const { user, logout } = useAuth();
  const { m } = useI18n();
  const [notify, setNotify] = useState<boolean | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    void storageGetBoolean(STORAGE_KEYS.chatNotificationsEnabled, true).then(setNotify);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !advancedOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advancedOpen, onClose]);

  if (!user) return null;

  const toggleNotify = () => {
    const next = !(notify ?? true);
    setNotify(next);
    void storageSet({ [STORAGE_KEYS.chatNotificationsEnabled]: next });
  };

  if (advancedOpen) {
    return <AdvancedSheet onClose={onClose} />;
  }

  return (
    <>
      <button type="button" tabIndex={-1} aria-hidden className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div
        role="menu"
        className="absolute right-2 top-[48px] z-50 w-[256px] rounded-xl border border-sidebar-border bg-[#202A39] p-1 shadow-lift"
      >
        <div className="flex items-center gap-2.5 px-2.5 pb-2.5 pt-2">
          <Avatar name={user.name} url={user.avatarUrl} size={32} className="!ring-0" />
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-white">{user.name}</p>
            <p className="truncate text-[10.5px] text-sidebar-muted">{user.email}</p>
          </div>
        </div>
        <div className="mx-1 border-t border-[#2D3A4F]" />
        <div className="py-1">
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={notify ?? true}
            onClick={toggleNotify}
            className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[12.5px] text-[#E8EDF4] transition hover:bg-white/[0.06]"
          >
            <Icon name="bell" size={15} className="text-sidebar-muted" />
            <span className="min-w-0 flex-1">
              <span className="block leading-tight">{m.settings.chatNotifications}</span>
            </span>
            <Switch on={notify ?? true} />
          </button>
          <MenuRow
            icon="sliders"
            label={m.panel.advanced}
            onClick={() => setAdvancedOpen(true)}
            right={<Icon name="chevronRight" size={13} className="text-sidebar-muted" />}
          />
        </div>
        <div className="mx-1 border-t border-[#2D3A4F]" />
        <div className="pt-1">
          <MenuRow
            icon="logout"
            label={m.nav.logout}
            danger
            onClick={() => {
              onClose();
              void logout();
            }}
          />
        </div>
      </div>
    </>
  );
}

/** API URL, only for testing against another server. */
function AdvancedSheet({ onClose }: { onClose: () => void }) {
  const { m } = useI18n();
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_BASE);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getApiBase().then(setApiUrl);
  }, []);

  async function onSave() {
    try {
      setError(null);
      await setApiBase(apiUrl.trim());
      setSaved(true);
      window.setTimeout(onClose, 600);
    } catch (e) {
      setSaved(false);
      setError(e instanceof Error ? e.message : m.settings.saveFailed);
    }
  }

  return (
    <Sheet onClose={onClose} label={m.panel.advanced}>
      <SheetTitle title={m.panel.advanced} sub={m.panel.advancedHint} onClose={onClose} closeLabel={m.panel.close} />
      <label htmlFor="pb-api-url" className="mb-1 block text-[11px] font-medium text-sidebar-muted">
        {m.settings.apiUrl}
      </label>
      <input
        id="pb-api-url"
        className={fieldInput}
        value={apiUrl}
        spellCheck={false}
        onChange={(e) => {
          setApiUrl(e.target.value);
          setError(null);
          setSaved(false);
        }}
        placeholder={DEFAULT_API_BASE}
      />
      <p className="mt-1.5 text-[11px] leading-snug text-sidebar-muted">{m.settings.apiUrlHint}</p>
      <FieldError>{error}</FieldError>
      {saved && <p className="mt-1.5 text-[11px] text-emerald-300">{m.settings.saved}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className={btnSecondary} onClick={onClose}>
          {m.settings.cancel}
        </button>
        <button type="button" className={btnPrimary} onClick={() => void onSave()}>
          {m.settings.save}
        </button>
      </div>
    </Sheet>
  );
}
