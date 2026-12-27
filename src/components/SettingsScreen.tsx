import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Database,
  ExternalLink,
  Info,
  Palette,
  Users,
  UserPlus,
} from 'lucide-react';
import {
  ACCOUNT_PAGES,
  APP_VERSION,
  LocalWorkspaceConfig,
  ManagedUser,
  REPOSITORY_URL,
  ScheduleData,
  UserInfo,
  WorkspaceSettings,
} from '../types';
import { PaletteId, SCHEDULER_PALETTE_OPTIONS, ThemeMode } from '../theme';
import { accountVisiblePages, roleLabel, syncTimeLabel, uiPageTitle } from '../utils';
import { Avatar, FilterButton, ModalDialog, ProgressIndicator } from './Ui';
import { WorkspaceConfigDialog } from './WorkspaceConfigDialog';

const SettingSection: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, open, onToggle, children }) => (
  <div className="rounded-[20px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/70 overflow-hidden mb-3">
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left flex items-center gap-3 px-4 py-3.5 hover:bg-[var(--md-surface-container)]/60 transition-colors"
    >
      <div className="w-10 h-10 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-[var(--md-on-surface)]">{title}</div>
        <div className="text-xs text-[var(--md-on-surface-variant)] truncate">{subtitle}</div>
      </div>
      {open ? <ChevronUp className="w-5 h-5 shrink-0" /> : <ChevronDown className="w-5 h-5 shrink-0" />}
    </button>
    {open && <div className="px-4 pb-4 pt-1 border-t border-[var(--md-outline-variant)]/60">{children}</div>}
  </div>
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
  const [expanded, setExpanded] = useState<string | null>(null);
  const [name, setName] = useState(data?.settings.name ?? '');
  const [configOpen, setConfigOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [changelogText, setChangelogText] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<ManagedUser | null>(null);
  const [pageAccessAccount, setPageAccessAccount] = useState<ManagedUser | null>(null);
  const [accessPages, setAccessPages] = useState<Set<string>>(new Set());
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(data?.settings.name ?? '');
  }, [data?.settings.name]);

  useEffect(() => {
    if (changelogOpen && !changelogText) {
      fetch('/CHANGELOG.md')
        .then((r) => r.text())
        .then(setChangelogText)
        .catch(() => setChangelogText('Could not load changelog.'));
    }
  }, [changelogOpen, changelogText]);

  const workspaceName = data?.settings.name || 'Congregation';
  const workspaceMode = localMode ? 'Local' : online ? 'Shared' : 'Shared · Offline';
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
    <div className="p-4 pb-8 animate-page-enter">
      {(canManageWorkspace || !localMode) && (
        <SettingSection
          title="Workspace"
          subtitle={`${workspaceName} · ${workspaceMode}`}
          icon={<Building2 className="w-5 h-5" />}
          open={expanded === 'workspace'}
          onToggle={() => setExpanded((e) => (e === 'workspace' ? null : 'workspace'))}
        >
          {canManageWorkspace && (
            <div className="flex flex-col gap-2 pt-2">
              <label htmlFor="cong-name" className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Congregation name
              </label>
              <input
                id="cong-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)]"
              />
              <button
                type="button"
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
                className="self-end px-4 py-2 rounded-full text-sm font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)] disabled:opacity-40"
              >
                Save name
              </button>
              {admin && (
                <>
                  <hr className="border-[var(--md-outline-variant)] my-1" />
                  <button
                    type="button"
                    onClick={() => setConfigOpen(true)}
                    className="w-full text-left flex items-center justify-between py-2 text-sm font-medium text-[var(--md-on-surface)] hover:text-[var(--md-primary)]"
                  >
                    <span>Groups, departments & meetings</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          )}
          {!localMode && (
            <p className="mt-2 text-xs text-[var(--md-on-surface-variant)]">
              {lastSync ? `Last synced ${lastSync}` : 'No successful sync yet'}
            </p>
          )}
        </SettingSection>
      )}

      <SettingSection
        title="Appearance"
        subtitle="Theme, palette and text size"
        icon={<Palette className="w-5 h-5" />}
        open={expanded === 'appearance'}
        onToggle={() => setExpanded((e) => (e === 'appearance' ? null : 'appearance'))}
      >
        <div className="pt-2 flex flex-col gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--md-on-surface)] mb-2">Theme</div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['system', 'Follow system'],
                  ['light', 'Light'],
                  ['dark', 'Dark'],
                ] as const
              ).map(([mode, label]) => (
                <FilterButton key={mode} selected={themeMode === mode} onClick={() => onThemeMode(mode)}>
                  {label}
                </FilterButton>
              ))}
            </div>
          </div>

          <hr className="border-[var(--md-outline-variant)]/60" />

          <div>
            <div className="text-xs font-semibold text-[var(--md-on-surface)] mb-2">Color palette</div>
            <div className="flex flex-wrap gap-2">
              {SCHEDULER_PALETTE_OPTIONS.map((option) => (
                <FilterButton
                  key={option.id}
                  selected={colorPalette === option.id}
                  onClick={() => onColorPalette(option.id)}
                >
                  <span
                    className="w-3 h-3 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: option.swatch }}
                    aria-hidden="true"
                  />
                  {option.label}
                </FilterButton>
              ))}
            </div>
          </div>

          <hr className="border-[var(--md-outline-variant)]/60" />

          <div>
            <div className="text-xs font-semibold text-[var(--md-on-surface)] mb-1 tabular-nums">
              App text size · {Math.round(fontScale * 100)}%
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={fontScale <= 0.85}
                onClick={() => onFontScale(Math.max(0.85, Math.round((fontScale - 0.05) * 100) / 100))}
                className="px-2.5 py-1.5 rounded-lg text-sm font-semibold text-[var(--md-primary)] disabled:opacity-40"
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
                className="flex-1 accent-[var(--md-primary)]"
              />
              <button
                type="button"
                disabled={fontScale >= 1.3}
                onClick={() => onFontScale(Math.min(1.3, Math.round((fontScale + 0.05) * 100) / 100))}
                className="px-2.5 py-1.5 rounded-lg text-sm font-semibold text-[var(--md-primary)] disabled:opacity-40"
              >
                A+
              </button>
            </div>
          </div>
        </div>
      </SettingSection>

      {localMode && canManageWorkspace && (
        <SettingSection
          title="Backup"
          subtitle="Back up or restore this device"
          icon={<Database className="w-5 h-5" />}
          open={expanded === 'data'}
          onToggle={() => setExpanded((e) => (e === 'data' ? null : 'data'))}
        >
          <div className="pt-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onBackup}
              className="px-4 py-2.5 rounded-full border border-[var(--md-outline)] text-sm font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] transition-colors"
            >
              Back up (.bcdv)
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="px-4 py-2.5 rounded-full border border-[var(--md-outline)] text-sm font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] transition-colors"
            >
              Restore
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".bcdv,.json,application/json,application/octet-stream"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </div>
          <p className="mt-2.5 text-xs text-[var(--md-on-surface-variant)]">
            Your local workspace is stored in this browser. Export a .bcdv backup regularly to keep a portable copy.
          </p>
        </SettingSection>
      )}

      {admin && !localMode && (
        <SettingSection
          title="Accounts & Access"
          subtitle="Manage roles and permissions"
          icon={<Users className="w-5 h-5" />}
          open={expanded === 'accounts'}
          onToggle={() => {
            const next = expanded === 'accounts' ? null : 'accounts';
            setExpanded(next);
            if (next === 'accounts') onLoadUsers().catch(() => {});
          }}
        >
          <div className="pt-2 flex flex-col gap-2">
            {accountsLoading && users.length === 0 ? (
              <div className="py-4 flex justify-center">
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
                  className="w-full text-left flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-[var(--md-surface-container)] transition-colors"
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
                  <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
                </button>
              ))
            )}
          </div>
        </SettingSection>
      )}

      <SettingSection
        title="About"
        subtitle={`Version ${APP_VERSION}`}
        icon={<Info className="w-5 h-5" />}
        open={expanded === 'about'}
        onToggle={() => setExpanded((e) => (e === 'about' ? null : 'about'))}
      >
        <div className="divide-y divide-[var(--md-outline-variant)]/70">
          <div className="py-3">
            <div className="text-sm font-medium text-[var(--md-on-surface)]">Developer</div>
            <div className="text-xs text-[var(--md-on-surface-variant)]">Charle Dave</div>
          </div>
          <button
            type="button"
            onClick={() => setChangelogOpen(true)}
            className="w-full text-left py-3 flex items-center justify-between text-sm font-medium text-[var(--md-on-surface)] hover:text-[var(--md-primary)]"
          >
            <span>Changelog</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <a
            href={REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 flex items-center justify-between text-sm font-medium text-[var(--md-on-surface)] hover:text-[var(--md-primary)]"
          >
            <span>GitHub repository</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </SettingSection>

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

      <ModalDialog open={changelogOpen} onClose={() => setChangelogOpen(false)} maxWidth={520}>
        <div className="flex flex-col max-h-[82vh]">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex items-center justify-between">
            <h3 className="text-lg font-semibold">Changelog</h3>
            <button
              type="button"
              onClick={() => setChangelogOpen(false)}
              className="text-sm font-medium text-[var(--md-primary)]"
            >
              Close
            </button>
          </div>
          <pre className="p-5 overflow-y-auto text-xs whitespace-pre-wrap font-sans text-[var(--md-on-surface-variant)] leading-relaxed">
            {changelogText || 'Loading…'}
          </pre>
        </div>
      </ModalDialog>

      <ModalDialog open={Boolean(selectedAccount)} onClose={() => setSelectedAccount(null)} maxWidth={420}>
        {selectedAccount && (
          <div className="p-6 flex flex-col gap-3">
            <div className="flex items-center gap-3.5">
              <Avatar name={selectedAccount.displayName} size={56} photo={accountPhotos[selectedAccount.id]} />
              <div className="min-w-0">
                <div className="text-lg font-bold truncate">{selectedAccount.displayName}</div>
                <div className="text-xs text-[var(--md-on-surface-variant)]">
                  @{selectedAccount.username} · {roleLabel(selectedAccount.role)}
                </div>
              </div>
            </div>
            {selectedAccount.role !== 'admin' && (
              <>
                <hr className="border-[var(--md-outline-variant)]" />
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
                <button
                  type="button"
                  onClick={() => {
                    setAccessPages(accountVisiblePages(selectedAccount.permissions));
                    setPageAccessAccount(selectedAccount);
                    setSelectedAccount(null);
                  }}
                  className="w-full py-2.5 rounded-full border border-[var(--md-outline)] text-sm font-medium"
                >
                  Page access
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSetUserActive(selectedAccount, !selectedAccount.active);
                    setSelectedAccount(null);
                    onShowToast(selectedAccount.active ? 'Account disabled.' : 'Account enabled.');
                  }}
                  className="w-full py-2.5 rounded-full border border-[var(--md-outline)] text-sm font-medium"
                >
                  {selectedAccount.active ? 'Disable account' : 'Enable account'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const target = selectedAccount;
                    setSelectedAccount(null);
                    await onDeleteUser(target);
                  }}
                  className="self-start text-sm font-semibold text-[var(--md-error)] hover:underline mt-1"
                >
                  Delete account
                </button>
              </>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
              >
                Close
              </button>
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
              <button
                type="button"
                onClick={() => setPageAccessAccount(null)}
                className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onSavePageAccess(pageAccessAccount, Array.from(accessPages));
                  setPageAccessAccount(null);
                  onShowToast('Page access saved.');
                }}
                className="px-5 py-2 rounded-full text-sm font-semibold bg-[var(--md-primary)] text-[var(--md-on-primary)]"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
