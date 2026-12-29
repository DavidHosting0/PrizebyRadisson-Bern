import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/use-theme';
import { getApiBase, setApiBase } from '@/lib/api';
import { DEFAULT_API_BASE, STORAGE_KEYS, storageGetBoolean, storageSet } from '@/lib/storage';
import { useI18n } from '@/i18n';
import { Avatar } from '@/components/Avatar';
import {
  FieldError,
  Icon,
  Sheet,
  SheetTitle,
  Switch,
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
        'flex w-full items-center gap-2.5 rounded-[10px] px-2 py-[7px] text-left text-[12.5px] font-medium transition hover:bg-p-hover',
        danger ? 'text-p-red' : 'text-p-text',
      )}
    >
      <Icon name={icon} size={19} className={danger ? 'text-p-red' : 'text-[color:var(--p-icon)]'} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {right}
    </button>
  );
}

/** Hell / Dunkel, same words and signs as on the website. */
function ThemeSwitch() {
  const { m } = useI18n();
  const [theme, setTheme] = useTheme();
  return (
    <div className="mx-1.5 mb-2 flex gap-[3px] rounded-[12px] bg-[color:var(--p-seg-bg)] p-[3px]" role="radiogroup" aria-label={m.panel.look}>
      {([['light', 'sun', m.panel.lookLight], ['dark', 'moon', m.panel.lookDark]] as const).map(([id, icon, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          onClick={() => setTheme(id)}
          className={clsx(
            'flex flex-1 items-center justify-center gap-1.5 rounded-[9px] py-1.5 text-[12.5px] transition',
            theme === id ? 'bg-[color:var(--p-seg)] font-semibold text-p-text shadow-[0_1px_3px_rgb(10_16_26/0.14)]' : 'font-medium text-p-muted hover:text-p-text',
          )}
        >
          <Icon name={icon} size={16} />
          {label}
        </button>
      ))}
    </div>
  );
}

/** Avatar menu: who is signed in, chat notifications, display in EMMA, advanced (API URL), sign out. */
export function UserMenu({ onClose, onEmmaDisplay }: { onClose: () => void; onEmmaDisplay: () => void }) {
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
        className="absolute right-2.5 top-[50px] z-50 w-[264px] rounded-[16px] border border-p-line bg-p-surface p-1.5 shadow-lift"
      >
        <div className="flex items-center gap-2.5 px-2.5 pb-2.5 pt-2">
          <Avatar name={user.name} url={user.avatarUrl} size={36} square />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-p-text">{user.name}</p>
            <p className="truncate text-[11px] text-p-muted">{user.email}</p>
          </div>
        </div>
        <ThemeSwitch />
        <div className="mx-2 border-t border-p-line" />
        <div className="py-1">
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={notify ?? true}
            onClick={toggleNotify}
            className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-[7px] text-left text-[12.5px] font-medium text-p-text transition hover:bg-p-hover"
          >
            <Icon name="bell" size={19} className="text-[color:var(--p-icon)]" />
            <span className="min-w-0 flex-1">
              <span className="block leading-tight">{m.settings.chatNotifications}</span>
            </span>
            <Switch on={notify ?? true} />
          </button>
          <MenuRow
            icon="eye"
            label={m.emmaDisplay.title}
            onClick={onEmmaDisplay}
          />
          <MenuRow
            icon="sliders"
            label={m.panel.advanced}
            onClick={() => setAdvancedOpen(true)}
          />
        </div>
        <div className="mx-2 border-t border-p-line" />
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
      <label htmlFor="pb-api-url" className="mb-1 block text-[11px] font-medium text-p-muted">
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
      <p className="mt-1.5 text-[11px] leading-snug text-p-muted">{m.settings.apiUrlHint}</p>
      <FieldError>{error}</FieldError>
      {saved && <p className="mt-1.5 text-[11px] text-p-green">{m.settings.saved}</p>}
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
