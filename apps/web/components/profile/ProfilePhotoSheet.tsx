'use client';

import Link from 'next/link';
import { FormEvent, useId, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import imageCompression from 'browser-image-compression';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { extensionDownloadUrl } from '@/lib/extension-download';
import { CaretRight, DuoCamera, DuoGuides, DuoPlug, DuoSignOut, IconX } from '@/components/nav/duotone-icons';
import { UserPhoto } from '@/components/nav/UserPhoto';
import { Button } from '@/components/ui/Button';
import { resolveChatTitlePrefix, userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import '@/components/forms/form-dialog.css';
import './profile-sheet.css';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Missing where the sidebar has its own button for it. */
  onSignOut?: () => void;
};

/**
 * Window with the own profile: photo, name, role, extension download and sign-out. A sheet from
 * below on the phone, a card in the middle on larger screens.
 * Targets /users/me/* endpoints — works for every role.
 */
export function ProfilePhotoSheet({ open, onClose, onSignOut }: Props) {
  const t = useTranslations('profile');
  const tCommon = useTranslations('common');
  const titleId = useId();
  const { user, refreshMe } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: async () => {
      setError(null);
      if (!file) throw new Error(t('pickPhotoFirst'));
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.4,
        maxWidthOrHeight: 720,
      });
      const mime = compressed.type?.trim() ? compressed.type : 'image/jpeg';
      const presign = await api<{ uploadUrl: string; key: string }>('/users/me/avatar/presign', {
        method: 'POST',
        body: JSON.stringify({ contentType: mime }),
      });
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        body: compressed,
        headers: { 'Content-Type': mime },
      });
      if (!putRes.ok) throw new Error(t('uploadFailed'));
      await api('/users/me/avatar', {
        method: 'PATCH',
        body: JSON.stringify({ key: presign.key }),
      });
    },
    onSuccess: async () => {
      setFile(null);
      setPreviewUrl(null);
      await refreshMe();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : t('updateFailed'));
    },
  });

  const clear = useMutation({
    mutationFn: async () => {
      await api('/users/me/avatar', { method: 'DELETE' });
    },
    onSuccess: async () => {
      setFile(null);
      setPreviewUrl(null);
      await refreshMe();
    },
  });

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    // The same photo can be chosen again after cancelling.
    e.target.value = '';
    setFile(f);
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    upload.mutate();
  }

  function close() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setError(null);
    onClose();
  }

  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: open && !!user, onClose: close, containerRef: panelRef });

  if (!open || !user) return null;
  const role = userTitlePrefixLabel(resolveChatTitlePrefix(user));
  const pickPhoto = () => fileRef.current?.click();

  return (
    <div className="fd" role="presentation" onClick={(e) => e.target === e.currentTarget && close()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="fd-card pf-card">
        <div className="fd-head">
          <h2 id={titleId} tabIndex={-1} data-autofocus>
            {t('yourProfile')}
          </h2>
          <button type="button" className="fd-x" onClick={close} title={t('close')} aria-label={t('close')}>
            <IconX />
          </button>
        </div>

        <form onSubmit={onSubmit} className="fd-form">
          <div className="pf-body">
            <div className="pf-me">
              <button type="button" className="pf-photo" onClick={pickPhoto} title={t('changePhoto')} aria-label={t('changePhoto')}>
                <span>
                  <UserPhoto user={user} url={previewUrl ?? user.avatarUrl} />
                </span>
              </button>
              <div>
                <p className="pf-name">{user.name}</p>
                {role && <p className="pf-line">{role}</p>}
                <p className="pf-line">{user.email}</p>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} onChange={onPick} />

            {file && <p className="pf-note">{t('newPhotoSelected')}</p>}
            {error && (
              <p className="pf-note is-error" role="alert">
                {error}
              </p>
            )}

            {!file && (
              <>
                <ul className="pf-list">
                  <li>
                    <button type="button" onClick={pickPhoto}>
                      <span className="fo-tile">
                        <DuoCamera />
                      </span>
                      {t('changePhoto')}
                      <CaretRight className="fo-caret" />
                    </button>
                  </li>
                  {user.avatarUrl && (
                    <li>
                      <button type="button" disabled={clear.isPending} onClick={() => clear.mutate()}>
                        <span className="fo-tile">
                          <IconX />
                        </span>
                        {clear.isPending ? t('removing') : t('removePhoto')}
                      </button>
                    </li>
                  )}
                  <li className="pf-on-pc">
                    <a href={extensionDownloadUrl()} download="prize-panel-extension.zip">
                      <span className="fo-tile">
                        <DuoPlug />
                      </span>
                      {t('downloadExtension')}
                      <CaretRight className="fo-caret" />
                    </a>
                  </li>
                  <li className="pf-on-pc">
                    <Link href="/extension-install">
                      <span className="fo-tile">
                        <DuoGuides />
                      </span>
                      {t('installInstructions')}
                      <CaretRight className="fo-caret" />
                    </Link>
                  </li>
                </ul>
                {onSignOut && (
                  <button type="button" className="pf-out" onClick={onSignOut}>
                    <DuoSignOut />
                    {tCommon('signOut')}
                  </button>
                )}
              </>
            )}
          </div>

          {file && (
            <div className="fd-foot">
              <button
                type="button"
                className="fd-cancel"
                onClick={() => {
                  setFile(null);
                  setError(null);
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
              >
                {t('cancel')}
              </button>
              <Button type="submit" variant="action" disabled={upload.isPending}>
                {upload.isPending ? t('saving') : t('savePhoto')}
              </Button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
