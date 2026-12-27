import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Camera, Trash2 } from 'lucide-react';
import { UserInfo } from '../types';
import { roleLabel } from '../utils';
import { Avatar, ModalDialog, ProgressIndicator } from './Ui';
import { encodeAvatarDataUrl } from '../posterRenderer';

export const ProfileDialog: React.FC<{
  open: boolean;
  user: UserInfo;
  photo: string | null;
  onClose: () => void;
  onSaveName: (name: string) => Promise<void>;
  onSavePhoto: (dataUrl: string) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
  onSignOut: () => void;
}> = ({ open, user, photo, onClose, onSaveName, onSavePhoto, onRemovePhoto, onSignOut }) => {
  const [name, setName] = useState(user.displayName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(user.displayName);
      setError(null);
    }
  }, [open, user.displayName]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaving(true);
    setError(null);
    try {
      const dataUrl = await encodeAvatarDataUrl(file);
      await onSavePhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveName(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save display name.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={() => !saving && onClose()} maxWidth={420}>
      <div className="p-6 flex flex-col gap-4">
        <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">Profile</h2>

        <div className="flex items-center gap-4">
          <Avatar name={user.displayName} size={64} photo={photo} />
          <div className="flex-1 min-w-0">
            <div className="text-base font-semibold text-[var(--md-on-surface)] truncate">{user.displayName}</div>
            <div className="text-xs text-[var(--md-on-surface-variant)]">
              @{user.username} · {roleLabel(user.role)}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--md-primary)] hover:underline disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                {photo ? 'Change photo' : 'Add photo'}
              </button>
              {photo && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onRemovePhoto();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--md-error)] hover:underline disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </div>

        <div>
          <label htmlFor="profile-display-name" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1">
            Display name
          </label>
          <input
            id="profile-display-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
          />
        </div>

        {error && <p className="text-xs text-[var(--md-error)]">{error}</p>}

        <hr className="border-[var(--md-outline-variant)]" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-full text-sm font-medium text-[var(--md-error)] hover:bg-[var(--md-error-container)]/40 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !name.trim()}
              onClick={handleSave}
              className="px-5 py-2 rounded-full text-sm font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-95 transition-all disabled:opacity-45 inline-flex items-center gap-2"
            >
              {saving && <ProgressIndicator size={16} />}
              Save
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
