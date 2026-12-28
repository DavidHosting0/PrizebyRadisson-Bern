'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { RoleBadge } from '@/components/admin/RoleBadge';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/toast/ToastProvider';
import {
  USER_TITLE_PREFIX_OPTIONS,
  accountTypeForTitlePrefix,
  userTitlePrefixLabel,
} from '@/lib/userTitlePrefix';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { useAccountTypeLabel } from '@/lib/account-type-label';
import { useLocale } from '@/lib/locale-context';
import { permissionTitle } from '@/lib/permission-texts';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

type CustomRole = { id: string; name: string; color: string; position: number };

type UserRow = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  titlePrefix: string;
  chatTitlePrefix?: string | null;
  isActive: boolean;
  /** Supervisors only: gets as many rooms as a cleaner. */
  plannedAsCleaner?: boolean;
  createdAt: string;
  permissionGrants?: { permission: string }[];
  roles?: CustomRole[];
};

type PermissionCatalog = {
  codes: string[];
  labels: Record<string, string>;
  descriptions?: Record<string, string>;
  groups?: { id: string; label: string; codes: string[] }[];
};

function parseApiError(raw: string): string {
  try {
    const j = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(j.message)) return j.message.join(', ');
    if (typeof j.message === 'string') return j.message;
  } catch {
    /* plain text */
  }
  return raw;
}

export default function AdminUserManagementPage() {
  const { user: me, refreshMe } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const t = useTranslations('admin.members');
  const tCommon = useTranslations('common');
  const tToast = useTranslations('toast');
  const accountTypeLabel = useAccountTypeLabel();

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users'],
    enabled: me?.role === 'ADMIN',
    queryFn: () => api<UserRow[]>('/users'),
  });

  const { data: permCatalog } = useQuery({
    queryKey: ['permission-catalog'],
    enabled: me?.role === 'ADMIN' && (!!createOpen || !!editUser),
    queryFn: () => api<PermissionCatalog>('/permissions'),
  });

  const { data: rolesCatalog = [] } = useQuery({
    queryKey: ['roles'],
    enabled: me?.role === 'ADMIN',
    queryFn: () => api<CustomRole[]>('/roles'),
  });

  const createMut = useMutation({
    mutationFn: (body: {
      email: string;
      password: string;
      name: string;
      phone?: string;
      role: string;
      titlePrefix: string;
      chatTitlePrefix?: string | null;
      permissionGrants?: string[];
      roleIds?: string[];
    }) => api<UserRow>('/users', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['roles'] });
      setCreateOpen(false);
      toast.push(t('created'), 'success');
    },
    onError: (e: Error) => toast.push(parseApiError(e.message) || tToast('error'), 'warning'),
  });

  const updateMut = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: {
        name?: string;
        phone?: string | null;
        role?: string;
        titlePrefix?: string;
        chatTitlePrefix?: string | null;
        isActive?: boolean;
        plannedAsCleaner?: boolean;
        password?: string;
        permissionGrants?: string[];
        roleIds?: string[];
      };
    }) => api<UserRow>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['roles'] });
      setEditUser(null);
      toast.push(t('updated'), 'success');
      if (vars.id === me?.id) void refreshMe();
    },
    onError: (e: Error) => toast.push(parseApiError(e.message) || tToast('error'), 'warning'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api<void>(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      setDeleteTarget(null);
      toast.push(t('deleted'), 'success');
    },
    onError: (e: Error) => toast.push(parseApiError(e.message) || tToast('error'), 'warning'),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('title')}
        description={t('subtitle')}
        actions={
          <>
            <AppChromeTools />
            <Button type="button" variant="action" className="min-h-[40px]" onClick={() => setCreateOpen(true)}>
              {t('add')}
            </Button>
          </>
        }
      />
      <AppPageBody>
        <div className="space-y-6 p-4 md:p-6">
      {isLoading && <p className="text-sm text-sidebar-muted">{t('loading')}</p>}

      <ul className="space-y-3">
        {users.map((u) => (
          <li key={u.id}>
            <div className={APP_DARK_CARD + ' flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between'}>
              <div className="flex min-w-0 flex-1 gap-3">
                <Avatar name={u.name} size={44} className="hidden shrink-0 sm:flex" />
                <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">{u.name}</p>
                <p className="text-sm text-sidebar-muted">{u.email}</p>
                {u.phone && <p className="text-sm text-sidebar-muted">{u.phone}</p>}
                <p className="mt-1 text-xs text-sidebar-muted">
                  <span className="font-medium text-white/90">{userTitlePrefixLabel(u.titlePrefix)}</span>
                  {u.chatTitlePrefix ? (
                    <>
                      <span className="mx-1.5 text-sidebar-muted/60">·</span>
                      <span className="text-white/80">
                        {t('chatTitle', { title: userTitlePrefixLabel(u.chatTitlePrefix) })}
                      </span>
                    </>
                  ) : null}
                  <span className="mx-1.5 text-sidebar-muted/60">·</span>
                  {t('account', { type: accountTypeLabel(u.role) })}
                  {!u.isActive && (
                    <span className="ml-2 font-medium text-red-400">· {t('disabled')}</span>
                  )}
                  {u.id === me?.id && (
                    <span className="ml-2 font-medium text-sidebar-muted">· {t('you')}</span>
                  )}
                </p>
                {u.roles && u.roles.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {u.roles.map((r) => (
                      <RoleBadge key={r.id} name={r.name} color={r.color} compact />
                    ))}
                  </div>
                )}
                {(!u.roles || u.roles.length === 0) && u.role !== 'ADMIN' && (
                  <p className="mt-2 text-[11px] font-medium text-red-400">{t('noRoles')}</p>
                )}
                {u.permissionGrants && u.permissionGrants.length > 0 && (
                  <p className="mt-1 text-[11px] text-sidebar-muted">
                    <span className="font-medium text-white/80">+{t('overrides', { count: u.permissionGrants.length })}</span>
                  </p>
                )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-[40px] border border-sidebar-border bg-transparent px-3 text-sm text-white hover:bg-white/10"
                  onClick={() => setEditUser(u)}
                >
                  {tCommon('edit')}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  className="min-h-[40px] px-3 text-sm"
                  disabled={u.id === me?.id}
                  onClick={() => setDeleteTarget(u)}
                >
                  {tCommon('delete')}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
        </div>
      </AppPageBody>

      {createOpen && (
        <UserUpsertModal
          mode="create"
          catalog={permCatalog}
          rolesCatalog={rolesCatalog}
          onClose={() => setCreateOpen(false)}
          onSubmitCreate={(values) => createMut.mutate(values)}
          submitting={createMut.isPending}
          onValidationError={(msg) => toast.push(msg, 'warning')}
        />
      )}

      {editUser && (
        <UserUpsertModal
          mode="edit"
          catalog={permCatalog}
          rolesCatalog={rolesCatalog}
          initial={editUser}
          onClose={() => setEditUser(null)}
          onSubmitEdit={(body) => updateMut.mutate({ id: editUser.id, body })}
          submitting={updateMut.isPending}
          onValidationError={(msg) => toast.push(msg, 'warning')}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          user={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          submitting={deleteMut.isPending}
        />
      )}
    </div>
  );
}

function UserUpsertModal({
  mode,
  catalog,
  rolesCatalog,
  initial,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
  submitting,
  onValidationError,
}: {
  mode: 'create' | 'edit';
  catalog?: PermissionCatalog;
  rolesCatalog?: CustomRole[];
  initial?: UserRow;
  onClose: () => void;
  onSubmitCreate?: (v: {
    email: string;
    password: string;
    name: string;
    phone?: string;
    role: string;
    titlePrefix: string;
    chatTitlePrefix: string | null;
    permissionGrants?: string[];
    roleIds?: string[];
  }) => void;
  onSubmitEdit?: (v: {
    name: string;
    phone: string | null;
    role: string;
    titlePrefix: string;
    chatTitlePrefix: string | null;
    isActive: boolean;
    plannedAsCleaner: boolean;
    password?: string;
    permissionGrants: string[];
    roleIds: string[];
  }) => void;
  submitting: boolean;
  onValidationError?: (msg: string) => void;
}) {
  const t = useTranslations('admin.members');
  const tAdmin = useTranslations('admin');
  const tCommon = useTranslations('common');
  const { locale } = useLocale();
  const [email, setEmail] = useState(initial?.email ?? '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [titlePrefix, setTitlePrefix] = useState<string>(initial?.titlePrefix ?? 'CLEANER');
  const [chatTitlePrefix, setChatTitlePrefix] = useState<string>(initial?.chatTitlePrefix ?? '');
  // Account type (drives which app shell the user opens after login) is
  // derived from the chosen title prefix; admins don't pick it explicitly.
  const role = accountTypeForTitlePrefix(titlePrefix);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [plannedAsCleaner, setPlannedAsCleaner] = useState(initial?.plannedAsCleaner ?? false);
  const [extraGrantCodes, setExtraGrantCodes] = useState<string[]>(() =>
    initial?.permissionGrants?.map((g) => g.permission) ?? [],
  );
  const [roleIds, setRoleIds] = useState<string[]>(() => initial?.roles?.map((r) => r.id) ?? []);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (mode === 'edit' && initial) {
      setExtraGrantCodes(initial.permissionGrants?.map((g) => g.permission) ?? []);
      setRoleIds(initial.roles?.map((r) => r.id) ?? []);
      setChatTitlePrefix(initial.chatTitlePrefix ?? '');
    }
    if (mode === 'create') {
      setExtraGrantCodes([]);
      setRoleIds([]);
      setChatTitlePrefix('');
    }
  }, [mode, initial?.id, initial?.permissionGrants, initial?.roles, initial?.chatTitlePrefix]);


  function toggleGrant(code: string) {
    setExtraGrantCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  function toggleRole(id: string) {
    setRoleIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'create') {
      if (!onSubmitCreate) return;
      if (!email.trim() || !password || !name.trim()) return;
      onSubmitCreate({
        email: email.trim(),
        password,
        name: name.trim(),
        phone: phone.trim() || undefined,
        role,
        titlePrefix,
        chatTitlePrefix: chatTitlePrefix === '' ? null : chatTitlePrefix,
        permissionGrants: extraGrantCodes.length ? extraGrantCodes : undefined,
        roleIds: roleIds.length ? roleIds : undefined,
      });
      return;
    }
    if (!onSubmitEdit || !initial) return;
    const pw = password.trim();
    if (pw && pw.length < 8) {
      onValidationError?.(t('passwordShort'));
      return;
    }
    const body: {
      name: string;
      phone: string | null;
      role: string;
      titlePrefix: string;
      chatTitlePrefix: string | null;
      isActive: boolean;
      plannedAsCleaner: boolean;
      password?: string;
      permissionGrants: string[];
      roleIds: string[];
    } = {
      name: name.trim(),
      phone: phone.trim() ? phone.trim() : null,
      role,
      titlePrefix,
      chatTitlePrefix: chatTitlePrefix === '' ? null : chatTitlePrefix,
      isActive,
      plannedAsCleaner: role === 'SUPERVISOR' && plannedAsCleaner,
      permissionGrants: extraGrantCodes,
      roleIds,
    };
    if (pw.length >= 8) {
      body.password = pw;
    }
    onSubmitEdit(body);
  }

  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: true, onClose, containerRef: panelRef });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-5 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-ink">{mode === 'create' ? t('addTitle') : t('editTitle')}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {mode === 'create' ? t('addHint') : t('editHint')}
        </p>
        <p className="mt-2 rounded-lg bg-surface-muted/60 px-3 py-2 text-xs text-ink-muted">
          {t('access')} <span className="font-medium text-ink">{t('roleCount', { count: roleIds.length })}</span>
          {extraGrantCodes.length > 0 && (
            <> · <span className="font-medium text-ink">{t('overrides', { count: extraGrantCodes.length })}</span></>
          )}
          {role === 'ADMIN' && <> · {t('adminAll')}</>}
        </p>
        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          {mode === 'create' && (
            <label className="block text-sm">
              <span className="font-medium text-ink">{t('email')}</span>
              <input
                className="mt-1 w-full min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
          )}
          {mode === 'edit' && initial && (
            <div className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-sm text-ink-muted">
              <span className="font-medium text-ink">{t('email')}</span>
              <p className="mt-0.5 text-ink">{initial.email}</p>
              <p className="mt-1 text-xs">{t('emailFixed')}</p>
            </div>
          )}
          <label className="block text-sm">
            <span className="font-medium text-ink">{t('fullName')}</span>
            <input
              className="mt-1 w-full min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">{t('phone')}</span>
            <input
              className="mt-1 w-full min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">{t('area')}</span>
            <p className="mt-0.5 text-xs text-ink-muted">
              {t('areaHint')}
            </p>
            <select
              className="mt-1 w-full min-h-[44px] cursor-pointer rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
              value={titlePrefix}
              onChange={(e) => setTitlePrefix(e.target.value)}
            >
              {USER_TITLE_PREFIX_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">{t('chatRole')}</span>
            <p className="mt-0.5 text-xs text-ink-muted">
              {t('chatRoleHint')}
            </p>
            <select
              className="mt-1 w-full min-h-[44px] cursor-pointer rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
              value={chatTitlePrefix}
              onChange={(e) => setChatTitlePrefix(e.target.value)}
            >
              <option value="">
                {t('chatRoleDefault', { title: userTitlePrefixLabel(titlePrefix) || '—' })}
              </option>
              {USER_TITLE_PREFIX_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {mode === 'edit' && role === 'SUPERVISOR' && (
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-border text-action focus:ring-action/30"
                checked={plannedAsCleaner}
                onChange={(e) => setPlannedAsCleaner(e.target.checked)}
              />
              <span>
                <span className="font-medium text-ink">{t('plannedAsCleaner')}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{t('plannedAsCleanerHint')}</span>
              </span>
            </label>
          )}
          {mode === 'edit' && (
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-action focus:ring-action/30"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span className="font-medium text-ink">{t('active')}</span>
            </label>
          )}
          <label className="block text-sm">
            <span className="font-medium text-ink">{mode === 'create' ? t('password') : t('newPassword')}</span>
            <input
              className="mt-1 w-full min-h-[44px] rounded-btn border border-border bg-surface px-3 text-sm text-ink shadow-card focus:border-action/40 focus:outline-none focus:ring-2 focus:ring-action/15"
              type="password"
              autoComplete={mode === 'create' ? 'new-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={mode === 'create'}
              minLength={mode === 'create' ? 8 : undefined}
              placeholder={mode === 'edit' ? t('passwordKeep') : ''}
            />
            {mode === 'create' && <p className="mt-1 text-xs text-ink-muted">{t('passwordMin')}</p>}
            {mode === 'edit' && <p className="mt-1 text-xs text-ink-muted">{t('passwordReset')}</p>}
          </label>
          <div className="rounded-lg border border-border bg-ink/[0.03] px-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">{tAdmin('roles')}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {t('rolesHint')}{' '}
                  <a href="/a/roles" className="font-medium underline">{t('manageRoles')}</a>
                </p>
              </div>
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                {roleIds.length}/{rolesCatalog?.length ?? 0}
              </span>
            </div>
            {!rolesCatalog?.length && (
              <p className="mt-3 text-xs text-ink-muted">{t('noRolesYet')}</p>
            )}
            {!!rolesCatalog?.length && (
              <div className="mt-3 flex flex-wrap gap-2">
                {[...rolesCatalog]
                  .sort((a, b) => b.position - a.position || a.name.localeCompare(b.name))
                  .map((r) => {
                    const active = roleIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleRole(r.id)}
                        className={
                          'transition-opacity ' + (active ? 'opacity-100 ring-2 ring-ink/20 rounded-md' : 'opacity-70 hover:opacity-100')
                        }
                      >
                        <RoleBadge name={r.name} color={r.color} />
                      </button>
                    );
                  })}
              </div>
            )}
            {role !== 'ADMIN' && roleIds.length === 0 && (
              <p className="mt-2 text-xs text-ink-muted">
                {t('rolesDefault')}
              </p>
            )}
          </div>

          <details
            className="rounded-lg border border-border bg-surface-muted/40 px-3 py-3"
            open={showAdvanced}
            onToggle={(e) => setShowAdvanced((e.target as HTMLDetailsElement).open)}
          >
            <summary className="cursor-pointer select-none text-sm font-medium text-ink">
              {t('advanced')}
            </summary>
            <p className="mt-2 text-xs text-ink-muted">
              {t('advancedHint')}
            </p>
            {!catalog?.codes?.length && (
              <p className="mt-2 text-xs text-ink-muted">{t('loadingPermissions')}</p>
            )}
            {!!catalog?.codes?.length && (
              <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto text-sm">
                {catalog.codes.map((code) => (
                  <li key={code} className="flex gap-2">
                    <input
                      type="checkbox"
                      id={`perm-${mode}-${code}`}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-action focus:ring-action/30"
                      checked={extraGrantCodes.includes(code)}
                      onChange={() => toggleGrant(code)}
                    />
                    <label htmlFor={`perm-${mode}-${code}`} className="cursor-pointer text-ink">
                      <span className="font-mono text-xs text-ink-muted">{code}</span>
                      {catalog.labels[code] && (
                        <span className="mt-0.5 block text-sm text-ink">
                          {permissionTitle(code, locale, catalog)}
                        </span>
                      )}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </details>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" className="min-h-[44px]" onClick={onClose} disabled={submitting}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" variant="action" className="min-h-[44px]" disabled={submitting}>
              {mode === 'create' ? t('create') : tCommon('saveChanges')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmDeleteModal({
  user,
  onClose,
  onConfirm,
  submitting,
}: {
  user: UserRow;
  onClose: () => void;
  onConfirm: () => void;
  submitting: boolean;
}) {
  const t = useTranslations('admin.members');
  const tCommon = useTranslations('common');
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: true, onClose, containerRef: panelRef });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-ink">{t('deleteTitle')}</h2>
        <p className="mt-2 text-sm text-ink-muted">
          {t.rich('deleteText', {
            name: user.name,
            email: user.email,
            b: (chunks) => <span className="font-medium text-ink">{chunks}</span>,
          })}
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" className="min-h-[44px]" onClick={onClose} disabled={submitting}>
            {tCommon('cancel')}
          </Button>
          <Button type="button" variant="danger" className="min-h-[44px]" onClick={onConfirm} disabled={submitting}>
            {tCommon('delete')}
          </Button>
        </div>
      </div>
    </div>
  );
}
