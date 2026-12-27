import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  Database,
  Info,
  Monitor,
  Moon,
  Palette,
  Sun,
  Users,
} from 'lucide-react';
import {
  ACCOUNT_PAGES,
  APP_VERSION,
  LocalWorkspaceConfig,
  ManagedUser,
  ScheduleData,
  UserInfo,
  WorkspaceSettings,
} from '../types';
import { PaletteId, SCHEDULER_PALETTE_OPTIONS, ThemeMode } from '../theme';
import { accountVisiblePages, roleLabel, syncTimeLabel, uiPageTitle } from '../utils';
import { Avatar, Button, FilterButton, ModalDialog, PageIntro, ProgressIndicator } from './Ui';
import { WorkspaceConfigDialog } from './WorkspaceConfigDialog';

const SettingsCard: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, children }) => (
  <section className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-5 flex flex-col gap-4">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-[var(--md-on-surface)]">{title}</h2>
        <p className="text-xs text-[var(--md-on-surface-variant)] truncate">{subtitle}</p>
      </div>
    </div>
    <div>{children}</div>
  </section>
);

export const SettingsScreen: React.FC<{
  user: UserInfo;
  data: ScheduleData | null;
  localMode: boolean;
  online: boolean;
  lastSyncedAt: string | null;
  workspaceConfig: LocalWorkspaceConfig | null;
  themeMode: ThemeMode;
  colorPalette: PaletteId;
  fontScale: number;
  users: ManagedUser[];
  accountsLoading: boolean;
  accountPhotos: Record<string, string>;
  onThemeMode: (mode: ThemeMode) => void;
  onColorPalette: (palette: PaletteId) => void;
  onFontScale: (scale: number) => void;
  onSaveWorkspaceSettings: (settings: WorkspaceSettings) => Promise<void>;
  onSaveWorkspaceConfig: (config: LocalWorkspaceConfig) => Promise<void>;
  onBackup: () => void;
  onRestore: (jsonText: string) => Promise<void>;
  onLoadUsers: () => Promise<void>;
  onSetUserRole: (account: ManagedUser, role: string) => Promise<void>;
  onSetUserActive: (account: ManagedUser, active: boolean) => Promise<void>;
  onSavePageAccess: (account: ManagedUser, pages: string[]) => Promise<void>;
  onDeleteUser: (account: ManagedUser) => Promise<void>;
  onShowToast: (msg: string) => void;
}> = ({
  user,
  data,
  localMode,
  online,
  lastSyncedAt,
  workspaceConfig,
  themeMode,
  colorPalette,
  fontScale,
  users,
  accountsLoading,
  accountPhotos,
  onThemeMode,
  onColorPalette,
  onFontScale,
  onSaveWorkspaceSettings,
  onSaveWorkspaceConfig,
  onBackup,
  onRestore,
  onLoadUsers,
  onSetUserRole,
  onSetUserActive,
  onSavePageAccess,
  onDeleteUser,
  onShowToast,
}) => {
  const admin = user.role === 'admin';
  const canManageWorkspace = user.role !== 'viewer';
  const [name, setName] = useState(data?.settings.name ?? '');
  const [configOpen, setConfigOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<ManagedUser | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState<ManagedUser | null>(null);
  const [pageAccessAccount, setPageAccessAccount] = useState<ManagedUser | null>(null);
  const [accessPages, setAccessPages] = useState<Set<string>>(new Set());
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(data?.settings.name ?? '');
  }, [data?.settings.name]);

  useEffect(() => {
    if (admin && !localMode && users.length === 0) {
      onLoadUsers().catch(() => {});
    }
  }, [admin, localMode]);

  const workspaceName = data?.settings.name || 'Congregation';
  const workspaceMode = localMode ? 'Local storage' : online ? 'Shared workspace' : 'Shared · Offline';
  const lastSync = syncTimeLabel(lastSyncedAt);

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await onRestore(text);
      onShowToast('Backup restored.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not restore backup.');
    }
  };

  return (
    <div className="flex flex-col gap-5 animate-page-enter">
      <div className="hidden lg:block">
        <PageIntro
          title="Settings & Accounts"
          description="Customize appearance, configure groups and meetings, and manage workspace data."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Left Column */}
        <div className="flex flex-col gap-5">
          {(canManageWorkspace || !localMode) && (
            <SettingsCard
              title="Workspace"
              subtitle={`${workspaceName} · ${workspaceMode}`}
              icon={<Building2 className="w-5 h-5" strokeWidth={1.75} />}
            >
              {canManageWorkspace && (
                <div className="flex flex-col gap-3">
                  <div>
                    <label htmlFor="cong-name" className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5">
                      Congregation name
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="cong-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-transparent border border-[var(--md-outline-variant)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
                      />
                      <Button
                        disabled={!name.trim() || name.trim() === data?.settings.name}
                        onClick={async () => {
                          try {
                            await onSaveWorkspaceSettings({
                              name: name.trim(),
                              thursday: data?.settings.thursday ?? '18:00',
                              saturday: data?.settings.saturday ?? '15:30',
                              sunday: data?.settings.sunday ?? '07:45',
                            });
                            onShowToast('Congregation name saved.');
                          } catch (err) {
                            onShowToast(err instanceof Error ? err.message : 'Could not save the congregation name.');
                          }
                        }}
                      >
                        Save name
                      </Button>
                    </div>
                  </div>
                  {admin && (
                    <button
                      type="button"
                      onClick={() => setConfigOpen(true)}
                      className="w-full text-left flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[var(--md-surface-container)] hover:brightness-95 transition-all text-sm font-medium text-[var(--md-on-surface)]"
                    >
                      <span>Groups, departments & meetings</span>
                      <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              )}
              {!localMode && (
                <p className="mt-3 text-xs text-[var(--md-on-surface-variant)]">
                  {lastSync ? `Last synced ${lastSync}` : 'No successful sync yet'}
                </p>
              )}
            </SettingsCard>
          )}

          {localMode && canManageWorkspace && (
            <SettingsCard
              title="Backup & Restore"
              subtitle="Export or restore your browser workspace"
              icon={<Database className="w-5 h-5" strokeWidth={1.75} />}
            >
              <div className="grid grid-cols-2 gap-2.5">
                <Button variant="tonal" onClick={onBackup}>
                  Back up (.bcdv)
                </Button>
                <Button variant="outlined" onClick={() => restoreInputRef.current?.click()}>
                  Restore
                </Button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".bcdv,.json,application/json,application/octet-stream"
                  onChange={handleRestoreFile}
                  className="hidden"
                />
              </div>
              <p className="mt-3 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Local data is stored in this browser. Export a .bcdv backup regularly to keep a safe copy.
              </p>
            </SettingsCard>
          )}

          {admin && !localMode && (
            <SettingsCard
              title="Accounts & Access"
              subtitle="Manage member roles and page permissions"
              icon={<Users className="w-5 h-5" strokeWidth={1.75} />}
            >
              <div className="flex flex-col divide-y divide-[var(--md-outline-variant)]/45">
                {accountsLoading && users.length === 0 ? (
                  <div className="py-5 flex justify-center">
                    <ProgressIndicator size={28} />
                  </div>
                ) : users.length === 0 ? (
                  <p className="text-xs text-[var(--md-on-surface-variant)] py-2">No accounts found.</p>
                ) : (
                  users.map((account) => (
                    <button
                      key={account.id}
                      type="button"
                      onClick={() => setSelectedAccount(account)}
                      className="w-full text-left flex items-center gap-3 py-3 px-2 -mx-2 rounded-xl hover:bg-[var(--md-surface-container)] transition-colors"
                    >
                      <Avatar name={account.displayName} size={38} photo={accountPhotos[account.id]} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                          {account.displayName}
                        </div>
                        <div className="text-xs text-[var(--md-on-surface-variant)]">
                          @{account.username} · {roleLabel(account.role)}
                          {account.active ? '' : ' · Disabled'}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />
                    </button>
                  ))
                )}
              </div>
            </SettingsCard>
          )}
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-5">
          <SettingsCard
            title="Appearance"
            subtitle="Theme mode, color palette, and text size"
            icon={<Palette className="w-5 h-5" strokeWidth={1.75} />}
          >
            <div className="flex flex-col gap-5">
              <div>
                <div className="text-xs font-semibold text-[var(--md-on-surface)] mb-2">Theme mode</div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45">
                  {(
                    [
                      ['system', 'System', Monitor],
                      ['light', 'Light', Sun],
                      ['dark', 'Dark', Moon],
                    ] as const
                  ).map(([mode, label, Icon]) => {
                    const active = themeMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onThemeMode(mode)}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                          active
                            ? 'bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] shadow-xs'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[var(--md-on-surface)] mb-2">Color palette</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SCHEDULER_PALETTE_OPTIONS.map((option) => {
                    const active = colorPalette === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => onColorPalette(option.id)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                          active
                            ? 'bg-[var(--md-secondary-container)] border-[var(--md-primary)]/50 text-[var(--md-on-secondary-container)] font-semibold'
                            : 'bg-transparent border-[var(--md-outline-variant)]/60 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 shadow-xs"
                          style={{ backgroundColor: option.swatch }}
                          aria-hidden="true"
                        >
                          {active && <Check className="w-3 h-3 text-white" strokeWidth={2.5} />}
                        </span>
                        <span className="text-xs truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[var(--md-on-surface)]">Text size</span>
                  <span className="text-xs font-medium text-[var(--md-on-surface-variant)] tabular-nums">
                    {Math.round(fontScale * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={fontScale <= 0.85}
                    onClick={() => onFontScale(Math.max(0.85, Math.round((fontScale - 0.05) * 100) / 100))}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 disabled:opacity-40"
                  >
                    A−
                  </button>
                  <input
                    type="range"
                    min={0.85}
                    max={1.3}
                    step={0.05}
                    value={fontScale}
                    onChange={(e) => onFontScale(Number(e.target.value))}
                    aria-label="App text size"
                    className="flex-1 accent-[var(--md-primary)]"
                  />
                  <button
                    type="button"
                    disabled={fontScale >= 1.3}
                    onClick={() => onFontScale(Math.min(1.3, Math.round((fontScale + 0.05) * 100) / 100))}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 disabled:opacity-40"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>
          </SettingsCard>

          <SettingsCard
            title="About"
            subtitle="Application details"
            icon={<Info className="w-5 h-5" strokeWidth={1.75} />}
          >
            <div className="divide-y divide-[var(--md-outline-variant)]/45">
              <div className="pb-3 flex items-center justify-between gap-2">
                <span className="text-sm text-[var(--md-on-surface)]">Version</span>
                <span className="text-xs font-semibold text-[var(--md-on-surface-variant)] tabular-nums">
                  {APP_VERSION}
                </span>
              </div>
              <div className="pt-3 flex items-center justify-between gap-2">
                <span className="text-sm text-[var(--md-on-surface)]">Developer</span>
                <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">Charle Dave</span>
              </div>
            </div>
          </SettingsCard>
        </div>
      </div>

      {configOpen && admin && (
        <WorkspaceConfigDialog
          open={configOpen}
          initial={workspaceConfig ?? { groupCount: 0, departments: [], meetings: [] }}
          maxGroups={localMode ? 30 : 9}
          onClose={() => setConfigOpen(false)}
          onSave={async (cfg) => {
            await onSaveWorkspaceConfig(cfg);
            onShowToast('Workspace setup saved.');
          }}
        />
      )}

      <ModalDialog open={Boolean(selectedAccount)} onClose={() => setSelectedAccount(null)} maxWidth={420}>
        {selectedAccount && (
          <div className="p-6 flex flex-col gap-3">
            <div className="flex items-center gap-3.5">
              <Avatar name={selectedAccount.displayName} size={56} photo={accountPhotos[selectedAccount.id]} />
              <div className="min-w-0">
                <div className="text-lg font-semibold truncate">{selectedAccount.displayName}</div>
                <div className="text-xs text-[var(--md-on-surface-variant)]">
                  @{selectedAccount.username} · {roleLabel(selectedAccount.role)}
                </div>
              </div>
            </div>
            {selectedAccount.role !== 'admin' && (
              <>
                <hr className="border-[var(--md-outline-variant)]/55" />
                <div>
                  <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1.5">
                    Change role
                  </div>
                  <div className="flex gap-2">
                    {[
                      ['assistant', 'Editor'],
                      ['viewer', 'Viewer'],
                    ].map(([r, label]) => (
                      <FilterButton
                        key={r}
                        selected={selectedAccount.role === r}
                        onClick={async () => {
                          if (selectedAccount.role === r) return;
                          await onSetUserRole(selectedAccount, r);
                          setSelectedAccount(null);
                          onShowToast(`Role changed to ${label}.`);
                        }}
                      >
                        {label}
                      </FilterButton>
                    ))}
                  </div>
                </div>
                <Button
                  variant="outlined"
                  className="w-full"
                  onClick={() => {
                    setAccessPages(accountVisiblePages(selectedAccount.permissions));
                    setPageAccessAccount(selectedAccount);
                    setSelectedAccount(null);
                  }}
                >
                  Page access
                </Button>
                <Button
                  variant="outlined"
                  className="w-full"
                  onClick={async () => {
                    await onSetUserActive(selectedAccount, !selectedAccount.active);
                    setSelectedAccount(null);
                    onShowToast(selectedAccount.active ? 'Account disabled.' : 'Account enabled.');
                  }}
                >
                  {selectedAccount.active ? 'Disable account' : 'Enable account'}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteAccount(selectedAccount);
                    setSelectedAccount(null);
                  }}
                  className="self-start text-sm font-semibold text-[var(--md-error)] hover:underline mt-1"
                >
                  Delete account
                </button>
              </>
            )}
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setSelectedAccount(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(confirmDeleteAccount)} onClose={() => setConfirmDeleteAccount(null)} maxWidth={380}>
        {confirmDeleteAccount && (
          <div className="p-6 flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">
              Delete {confirmDeleteAccount.displayName}?
            </h3>
            <p className="text-sm text-[var(--md-on-surface-variant)]">
              This permanently removes @{confirmDeleteAccount.username} from the shared workspace.
            </p>
            <div className="flex justify-end gap-2 mt-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteAccount(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  const target = confirmDeleteAccount;
                  setConfirmDeleteAccount(null);
                  await onDeleteUser(target);
                  onShowToast('Account deleted.');
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(pageAccessAccount)} onClose={() => setPageAccessAccount(null)} maxWidth={420}>
        {pageAccessAccount && (
          <div className="p-6 flex flex-col gap-3">
            <h3 className="text-lg font-semibold">Page access</h3>
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Home is always available. Role permissions still apply.
            </p>
            <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto">
              {ACCOUNT_PAGES.filter(
                (p) => p !== 'Home' && (p !== 'Task Review' || pageAccessAccount.role === 'assistant')
              ).map((p) => (
                <label key={p} className="flex items-center justify-between py-1.5 cursor-pointer">
                  <span className="text-sm">{uiPageTitle(p)}</span>
                  <input
                    type="checkbox"
                    checked={accessPages.has(p)}
                    onChange={(e) => {
                      const next = new Set(accessPages);
                      if (e.target.checked) next.add(p);
                      else next.delete(p);
                      setAccessPages(next);
                    }}
                    className="w-4 h-4 accent-[var(--md-primary)]"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setPageAccessAccount(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  await onSavePageAccess(pageAccessAccount, Array.from(accessPages));
                  setPageAccessAccount(null);
                  onShowToast('Page access saved.');
                }}
              >
                Save
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
