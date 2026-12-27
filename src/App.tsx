import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileDown,
  Home,
  Moon,
  MoreHorizontal,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AppPage,
  LocalWorkspaceConfig,
  ManagedUser,
  Meeting,
  Person,
  ScheduleData,
  Slot,
  TaskReview,
  UserInfo,
  WorkspaceSettings,
} from './types';
import { ApiClient, SessionExpiredException } from './api';
import { LocalWorkspaceStore } from './localStore';
import { applySchedulerTheme, PaletteId, SCHEDULER_PALETTE_OPTIONS, ThemeMode } from './theme';
import {
  accountCanOpenPage,
  buildTaskReviewNote,
  currentMonthKey,
  deptLabel,
  formatLocalDate,
  monthKeyFromDate,
  navigationDestinations,
  navigationSelected,
  personEligible,
  roleLabel,
  shiftMonth,
  uiPageTitle,
} from './utils';
import { Avatar, BrandMark, ModalDialog, Snackbar } from './components/Ui';
import { LoadingSplashScreen, LoginScreen, WorkspaceModeScreen } from './components/AuthScreens';
import { HomeScreen } from './components/HomeScreen';
import { ScheduleCalendarScreen } from './components/ScheduleCalendarScreen';
import { AssignmentPickerModal, BatchAssignmentUpdate, ManageScheduleScreen } from './components/ManageScheduleScreen';
import { PeopleScreen } from './components/PeopleScreen';
import { ReviewHubTab, TaskReviewScreen } from './components/TaskReviewScreen';
import { ExportScreen } from './components/ExportScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ProfileDialog } from './components/ProfileDialog';

const PREFS_KEY = 'jw-task-scheduler.prefs.v1';

interface Preferences {
  mode: 'local' | 'shared' | null;
  localDisplayName: string;
  themeMode: ThemeMode;
  colorPalette: PaletteId;
  fontScale: number;
  lastSyncedAt: string | null;
}

function readPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        mode: null,
        localDisplayName: 'Administrator',
        themeMode: 'light',
        colorPalette: 'forest',
        fontScale: 1,
        lastSyncedAt: null,
      };
    }
    const p = JSON.parse(raw) as Partial<Preferences>;
    return {
      mode: p.mode === 'local' || p.mode === 'shared' ? p.mode : null,
      localDisplayName: p.localDisplayName || 'Administrator',
      themeMode: p.themeMode === 'dark' || p.themeMode === 'system' ? p.themeMode : 'light',
      colorPalette: SCHEDULER_PALETTE_OPTIONS.some((o) => o.id === p.colorPalette)
        ? (p.colorPalette as PaletteId)
        : 'forest',
      fontScale: typeof p.fontScale === 'number' ? Math.max(0.85, Math.min(1.3, p.fontScale)) : 1,
      lastSyncedAt: p.lastSyncedAt ?? null,
    };
  } catch {
    return {
      mode: null,
      localDisplayName: 'Administrator',
      themeMode: 'light',
      colorPalette: 'forest',
      fontScale: 1,
      lastSyncedAt: null,
    };
  }
}

function savePrefs(prefs: Preferences) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function App() {
  const localStoreRef = useRef<LocalWorkspaceStore | null>(null);
  const apiRef = useRef<ApiClient | null>(null);
  if (!localStoreRef.current) localStoreRef.current = new LocalWorkspaceStore();
  if (!apiRef.current) apiRef.current = new ApiClient();

  const [prefs, setPrefs] = useState<Preferences>(() => readPrefs());
  const updatePrefs = useCallback((patch: Partial<Preferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  const [systemDark, setSystemDark] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark = prefs.themeMode === 'dark' || (prefs.themeMode === 'system' && systemDark);
  useEffect(() => {
    applySchedulerTheme(isDark, prefs.colorPalette, prefs.fontScale);
  }, [isDark, prefs.colorPalette, prefs.fontScale]);

  const [online, setOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const [showSplash, setShowSplash] = useState(true);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [page, setPage] = useState<AppPage>('Home');
  const [reviewHubTab, setReviewHubTab] = useState<ReviewHubTab>('review');
  const [month, setMonth] = useState<string>(() => currentMonthKey());
  const [data, setData] = useState<ScheduleData | null>(null);
  const [dataMonth, setDataMonth] = useState<string | null>(null);
  const [taskReviews, setTaskReviews] = useState<TaskReview[]>([]);
  const [allTaskReviews, setAllTaskReviews] = useState<TaskReview[] | null>(null);
  const [workspaceConfig, setWorkspaceConfig] = useState<LocalWorkspaceConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workspaceSyncFailed, setWorkspaceSyncFailed] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [personPhotos, setPersonPhotos] = useState<Record<string, string>>({});
  const [accountPhotos] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);

  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [assignmentTarget, setAssignmentTarget] = useState<[Meeting, Slot, ScheduleData] | null>(null);
  const [calendarRequestedDate, setCalendarRequestedDate] = useState<string | null>(null);
  const [calendarShouldOpenDate, setCalendarShouldOpenDate] = useState(false);
  const [manageDepartmentFilter, setManageDepartmentFilter] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; actionLabel?: string; onAction?: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    setToast({ message, actionLabel, onAction });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), actionLabel ? 6000 : 3500);
  }, []);

  const localMode = prefs.mode === 'local';

  const canOpenPage = useCallback(
    (target: string): boolean => localMode || accountCanOpenPage(user, target),
    [localMode, user]
  );

  const canOpenReviewTab = Boolean(user && (user.role === 'admin' || user.role === 'assistant') && canOpenPage('Task Review'));
  const canOpenCoverageTab = canOpenPage('Reports');
  const canOpenPerformersTab = Boolean(user && (user.role === 'admin' || user.role === 'assistant'));
  const canOpenReviewHub = canOpenReviewTab || canOpenCoverageTab || canOpenPerformersTab;

  const refreshLocalPhotos = useCallback((people: Person[]) => {
    const store = localStoreRef.current!;
    const next: Record<string, string> = {};
    for (const p of people) {
      const photo = store.getPhoto(`person:${p.id}`);
      if (photo) next[p.id] = photo;
    }
    setPersonPhotos(next);
    setAvatar(store.getPhoto('local-admin'));
  }, []);

  const loadSchedule = useCallback(
    async (targetMonth = month, modeOverride = prefs.mode) => {
      if (!modeOverride) return;
      setLoading(true);
      setError(null);
      try {
        if (modeOverride === 'local') {
          const store = localStoreRef.current!;
          const cfg = store.getConfig();
          const loaded = store.getSchedule(targetMonth);
          const revs = store.getReviews(targetMonth);
          setWorkspaceConfig(cfg);
          setData(loaded);
          setDataMonth(targetMonth);
          setTaskReviews(revs);
          setWorkspaceSyncFailed(false);
          refreshLocalPhotos(loaded.people);
        } else {
          const api = apiRef.current!;
          const cfg = await api.loadWorkspaceConfig();
          const loaded = await api.loadSchedule(targetMonth, cfg);
          const revs = await api.loadTaskReviews(targetMonth).catch(() => []);
          setWorkspaceConfig(cfg);
          setData(loaded);
          setDataMonth(targetMonth);
          setTaskReviews(revs);
          setWorkspaceSyncFailed(false);
          updatePrefs({ lastSyncedAt: new Date().toISOString() });
        }
      } catch (err) {
        if (modeOverride === 'shared') setWorkspaceSyncFailed(true);
        const msg = err instanceof Error ? err.message : 'Could not load the schedule.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [month, prefs.mode, refreshLocalPhotos, updatePrefs]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        if (prefs.mode === 'local') {
          const u: UserInfo = {
            id: 'local-admin',
            username: 'local',
            displayName: prefs.localDisplayName,
            role: 'admin',
            permissions: 'local',
          };
          if (!active) return;
          setUser(u);
          await loadSchedule(currentMonthKey(), 'local');
          const notice = localStoreRef.current!.consumeRecoveryNotice();
          if (notice) showToast(notice);
        } else if (apiRef.current!.hasSession()) {
          const cached = apiRef.current!.cachedUser();
          if (cached && active) setUser(cached);
          try {
            const fresh = await apiRef.current!.getMe();
            if (!active) return;
            setUser(fresh);
            updatePrefs({ mode: 'shared' });
            await loadSchedule(currentMonthKey(), 'shared');
          } catch (err) {
            if (err instanceof SessionExpiredException && active) {
              setUser(null);
            } else if (active) {
              setError(err instanceof Error ? err.message : 'Could not reconnect.');
            }
          }
        }
      } finally {
        if (active) setShowSplash(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleCreateLocal = async (name: string) => {
    const store = localStoreRef.current!;
    store.saveSettings({
      name: name.trim() || 'My Congregation',
      thursday: '18:00',
      saturday: '15:30',
      sunday: '07:45',
    });
    updatePrefs({ mode: 'local', localDisplayName: 'Administrator' });
    setUser({
      id: 'local-admin',
      username: 'local',
      displayName: 'Administrator',
      role: 'admin',
      permissions: 'local',
    });
    setPage('Home');
    await loadSchedule(month, 'local');
  };

  const handleLogin = async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const u = await apiRef.current!.login(username, password);
      updatePrefs({ mode: 'shared' });
      setUser(u);
      setPage('Home');
      await loadSchedule(month, 'shared');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    setProfileOpen(false);
    if (!localMode) apiRef.current!.logout();
    setUser(null);
    setData(null);
    setDataMonth(null);
    setTaskReviews([]);
    setAllTaskReviews(null);
    setWorkspaceConfig(null);
    setUsers([]);
    setAvatar(null);
    setPersonPhotos({});
    setPage('Home');
    updatePrefs({ mode: null });
  };

  const loadMonthForExport = useCallback(
    async (targetMonth: string): Promise<ScheduleData> => {
      if (localMode) return localStoreRef.current!.getSchedule(targetMonth);
      const cfg = workspaceConfig ?? (await apiRef.current!.loadWorkspaceConfig());
      return apiRef.current!.loadSchedule(targetMonth, cfg);
    },
    [localMode, workspaceConfig]
  );

  const loadReviewRange = useCallback(
    async (start: Date, end: Date): Promise<[Meeting[], TaskReview[]]> => {
      const startIso = formatLocalDate(start);
      const endIso = formatLocalDate(end);
      const months: string[] = [];
      let cursor = monthKeyFromDate(start);
      const endMonth = monthKeyFromDate(end);
      while (cursor <= endMonth) {
        months.push(cursor);
        cursor = shiftMonth(cursor, 1);
      }

      const scheds = await Promise.all(months.map((m) => loadMonthForExport(m)));
      const revs = await Promise.all(
        months.map((m) =>
          localMode ? Promise.resolve(localStoreRef.current!.getReviews(m)) : apiRef.current!.loadTaskReviews(m)
        )
      );

      const meetings = scheds
        .flatMap((s) => s.meetings)
        .filter((m) => m.date >= startIso && m.date <= endIso);
      const reviews = revs.flat().filter((r) => r.date >= startIso && r.date <= endIso);
      return [meetings, reviews];
    },
    [localMode, loadMonthForExport]
  );

  const loadAllTaskReviews = useCallback(
    async (force = false): Promise<TaskReview[]> => {
      if (!force && allTaskReviews) return allTaskReviews;
      const loaded = localMode
        ? localStoreRef.current!.getAllReviews()
        : await apiRef.current!.loadTaskReviews(month, true);
      setAllTaskReviews(loaded);
      return loaded;
    },
    [localMode, month, allTaskReviews]
  );

  const handleAssign = async (meeting: Meeting, slot: Slot, person: Person | null) => {
    const prevSchedule = data;
    const previousPerson = prevSchedule?.people.find((p) => p.id === slot.personId) ?? null;
    const canUndo = (slot.personId ?? null) !== (person?.id ?? null) && (!slot.personId || Boolean(previousPerson));

    if (localMode) {
      localStoreRef.current!.saveAssignment(meeting, slot, person);
    } else {
      await apiRef.current!.assign(meeting, slot, person);
    }
    const targetMonth = meeting.date.slice(0, 7);
    setMonth(targetMonth);
    await loadSchedule(targetMonth);

    if (canUndo) {
      showToast('Assignment saved.', 'Undo', async () => {
        if (localMode) localStoreRef.current!.saveAssignment(meeting, slot, previousPerson);
        else await apiRef.current!.assign(meeting, slot, previousPerson);
        await loadSchedule(targetMonth);
        showToast('Assignment restored.');
      });
    } else {
      showToast('Assignment saved.');
    }
  };

  const handleBatchAssign = async (updates: BatchAssignmentUpdate[], successLabel: string) => {
    if (updates.length === 0) return;
    if (localMode) {
      for (const u of updates) {
        localStoreRef.current!.saveAssignment(u.meeting, u.slot, u.person);
      }
    } else {
      for (const u of updates) {
        await apiRef.current!.assign(u.meeting, u.slot, u.person);
      }
    }
    await loadSchedule(month);

    showToast(successLabel, 'Undo', async () => {
      if (localMode) {
        for (const u of updates) {
          localStoreRef.current!.saveAssignment(u.meeting, u.slot, u.previousPerson);
        }
      } else {
        for (const u of updates) {
          await apiRef.current!.assign(u.meeting, u.slot, u.previousPerson);
        }
      }
      await loadSchedule(month);
      showToast(`Reverted ${updates.length} assignment${updates.length === 1 ? '' : 's'}.`);
    });
  };

  const handleReview = async (
    meeting: Meeting,
    slot: Slot,
    status: string,
    substitute: Person | null,
    originalStatus: string | null
  ) => {
    const reason = status === 'cancelled' ? 'cancelled' : status;
    const savedStatus = status === 'cancelled' ? 'excused' : status;
    const historyStatus =
      originalStatus ?? (['excused', 'cancelled', 'not_completed'].includes(status) ? status : null);

    if (localMode) {
      const review: TaskReview = {
        date: meeting.date,
        type: meeting.type,
        department: slot.department,
        slotKey: slot.key.replace(/^dept:/, ''),
        personId: slot.personId ?? '',
        personName: slot.name ?? '',
        status: savedStatus,
        note: buildTaskReviewNote(substitute, reason, historyStatus),
      };
      localStoreRef.current!.saveReview(review);
    } else {
      await apiRef.current!.saveTaskReview(meeting, slot, status, substitute, reason, historyStatus);
    }
    setAllTaskReviews(null);
    const revMonth = meeting.date.slice(0, 7);
    if (dataMonth === revMonth) {
      const refreshed = localMode
        ? localStoreRef.current!.getReviews(revMonth)
        : await apiRef.current!.loadTaskReviews(revMonth);
      setTaskReviews(refreshed);
    }
    showToast('Task review saved.');
  };

  const handleOpenCalendar = useCallback(
    (requestedDate: string | null) => {
      if (!canOpenPage('Schedule Calendar')) {
        showToast('This page is not available for your account.');
        return;
      }
      const dateIso = requestedDate ?? formatLocalDate(new Date());
      setCalendarRequestedDate(dateIso);
      setCalendarShouldOpenDate(false);
      setPage('Schedule Calendar');
      const m = dateIso.slice(0, 7);
      setMonth(m);
      if (dataMonth !== m) loadSchedule(m);
    },
    [canOpenPage, dataMonth, loadSchedule, showToast]
  );

  const openPage = useCallback(
    (target: AppPage) => {
      if (target === 'Reports') {
        if (!canOpenCoverageTab) {
          showToast('This page is not available for your account.');
          return;
        }
        setMoreOpen(false);
        setReviewHubTab('coverage');
        setPage('Task Review');
        return;
      }
      if (target === 'Top Performers') {
        if (!canOpenPerformersTab) {
          showToast('This page is not available for your account.');
          return;
        }
        setMoreOpen(false);
        setReviewHubTab('performers');
        setPage('Task Review');
        return;
      }
      if (target === 'Task Review') {
        if (!canOpenReviewHub) {
          showToast('This page is not available for your account.');
          return;
        }
        setMoreOpen(false);
        setReviewHubTab(canOpenReviewTab ? 'review' : canOpenCoverageTab ? 'coverage' : 'performers');
        setPage('Task Review');
        return;
      }
      if (!canOpenPage(target)) {
        showToast('This page is not available for your account.');
        return;
      }
      setMoreOpen(false);
      if (target === 'Schedule Calendar') {
        handleOpenCalendar(null);
        return;
      }
      setPage(target);
      if (target === 'Settings & Accounts' && user?.role === 'admin' && !localMode) {
        setAccountsLoading(true);
        apiRef.current!
          .loadUsers()
          .then(setUsers)
          .catch(() => {})
          .finally(() => setAccountsLoading(false));
      }
    },
    [
      canOpenCoverageTab,
      canOpenPage,
      canOpenPerformersTab,
      canOpenReviewHub,
      canOpenReviewTab,
      handleOpenCalendar,
      localMode,
      showToast,
      user?.role,
    ]
  );

  const handleBackup = () => {
    const json = localStoreRef.current!.exportBackup();
    const blob = new Blob([json], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jw-task-scheduler-backup.bcdv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup saved.');
  };

  const handleRestore = async (text: string) => {
    localStoreRef.current!.importBackup(text);
    setAllTaskReviews(null);
    await loadSchedule(month, 'local');
  };

  const navItems = useMemo(() => navigationDestinations(canOpenPage), [canOpenPage]);

  const assignmentCandidates = useMemo(() => {
    if (!assignmentTarget) return [];
    const [meeting, slot, schedule] = assignmentTarget;
    const occupied = new Set<string>();
    for (const m of schedule.meetings) {
      if (m.date !== meeting.date) continue;
      for (const s of m.slots) {
        if (m.type === meeting.type && s.key === slot.key && s.department === slot.department) continue;
        if (s.personId) occupied.add(s.personId);
      }
    }
    return schedule.people.filter((p) => personEligible(p, meeting, slot) && !occupied.has(p.id));
  }, [assignmentTarget]);

  const navIcon = (name: 'home' | 'calendar' | 'manage' | 'export' | 'more') => {
    if (name === 'home') return <Home className="w-5 h-5" strokeWidth={1.75} />;
    if (name === 'calendar') return <CalendarDays className="w-5 h-5" strokeWidth={1.75} />;
    if (name === 'manage') return <CalendarCheck className="w-5 h-5" strokeWidth={1.75} />;
    if (name === 'export') return <FileDown className="w-5 h-5" strokeWidth={1.75} />;
    return <MoreHorizontal className="w-5 h-5" strokeWidth={1.75} />;
  };

  if (showSplash) return <LoadingSplashScreen />;

  if (!user && !prefs.mode) {
    return (
      <WorkspaceModeScreen
        onLocal={handleCreateLocal}
        onShared={() => {
          setError(null);
          updatePrefs({ mode: 'shared' });
        }}
      />
    );
  }

  if (!user) {
    return (
      <LoginScreen
        loading={loading}
        error={error}
        onLogin={handleLogin}
        onBackToSetup={() => {
          setError(null);
          updatePrefs({ mode: null });
        }}
      />
    );
  }

  const headerTitle = page === 'Home' ? data?.settings.name || 'JW Task Scheduler' : uiPageTitle(page);

  // Streamlined 7-item desktop sidebar (merged Reports & Top Performers into Task Review)
  const sidebarPrimary: Array<{ page: AppPage; label: string; icon: React.ReactNode }> = [];
  if (canOpenPage('Home')) {
    sidebarPrimary.push({ page: 'Home', label: 'Home', icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }
  if (canOpenPage('Schedule Calendar')) {
    sidebarPrimary.push({ page: 'Schedule Calendar', label: 'Calendar', icon: <CalendarDays className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }
  if (canOpenPage('Manage Schedule')) {
    sidebarPrimary.push({ page: 'Manage Schedule', label: 'Manage', icon: <CalendarCheck className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }
  if (canOpenPage('People Directory')) {
    sidebarPrimary.push({ page: 'People Directory', label: 'People', icon: <Users className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }

  const sidebarSecondary: Array<{ page: AppPage; label: string; icon: React.ReactNode }> = [];
  if (canOpenReviewHub) {
    sidebarSecondary.push({ page: 'Task Review', label: 'Task Review', icon: <ClipboardCheck className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }
  if (canOpenPage('Export Studio')) {
    sidebarSecondary.push({ page: 'Export Studio', label: 'Export Studio', icon: <FileDown className="w-[18px] h-[18px]" strokeWidth={1.75} /> });
  }

  const rawMoreTools: Array<{ page: AppPage; icon: React.ReactNode }> = [
    { page: 'People Directory', icon: <Users className="w-5 h-5" strokeWidth={1.75} /> },
  ];
  if (canOpenReviewHub) {
    rawMoreTools.push({ page: 'Task Review', icon: <ClipboardCheck className="w-5 h-5" strokeWidth={1.75} /> });
  }
  rawMoreTools.push({ page: 'Settings & Accounts', icon: <Settings className="w-5 h-5" strokeWidth={1.75} /> });
  const moreTools = rawMoreTools.filter((item) => item.page === 'Task Review' || canOpenPage(item.page));

  return (
    <div className="min-h-screen flex bg-[var(--md-background)] text-[var(--md-on-background)]">
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className="hidden lg:flex lg:flex-col lg:w-[248px] shrink-0 sticky top-0 h-screen bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border-r border-[var(--md-outline-variant)]/55"
      >
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[var(--md-outline-variant)]/45">
          <BrandMark size={30} />
          <span className="text-[15px] font-semibold text-[var(--md-on-surface)] truncate">
            {data?.settings.name || 'JW Task Scheduler'}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5">
          <div className="flex flex-col gap-0.5">
            {sidebarPrimary.map((item) => {
              const active = page === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => openPage(item.page)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
                    active
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold'
                      : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] font-medium'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {sidebarSecondary.length > 0 && (
            <div className="flex flex-col gap-0.5 pt-3 border-t border-[var(--md-outline-variant)]/45">
              {sidebarSecondary.map((item) => {
                const active = page === item.page;
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => openPage(item.page)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
                      active
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold'
                        : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] font-medium'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {canOpenPage('Settings & Accounts') && (
            <div className="flex flex-col gap-0.5 pt-3 border-t border-[var(--md-outline-variant)]/45">
              <button
                type="button"
                onClick={() => openPage('Settings & Accounts')}
                aria-current={page === 'Settings & Accounts' ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
                  page === 'Settings & Accounts'
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] font-medium'
                }`}
              >
                <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                <span className="truncate">Settings</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-[var(--md-outline-variant)]/45 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => updatePrefs({ themeMode: isDark ? 'light' : 'dark' })}
            className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-xs font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] transition-colors"
          >
            {isDark ? (
              <Sun className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <Moon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            )}
            <span>{isDark ? 'Light theme' : 'Dark theme'}</span>
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] transition-colors"
          >
            <Avatar name={user.displayName} size={34} photo={avatar} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate">{user.displayName}</div>
              <div className="text-xs text-[var(--md-on-surface-variant)] truncate">
                {roleLabel(user.role)} · {localMode ? 'Local' : 'Shared'}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top App Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-[var(--md-background)]/95 backdrop-blur-sm border-b border-[var(--md-outline-variant)]/40">
          <div className="px-4 h-14 flex items-center gap-3">
            <BrandMark size={28} />
            <h1 className="text-base font-semibold text-[var(--md-on-surface)] truncate flex-1">{headerTitle}</h1>
            <button
              type="button"
              onClick={() => updatePrefs({ themeMode: isDark ? 'light' : 'dark' })}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
            >
              {isDark ? (
                <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
            </button>
          </div>
          {loading && (
            <div className="w-full h-0.5 bg-[var(--md-surface-container-highest)] overflow-hidden">
              <div className="h-full w-1/3 bg-[var(--md-primary)] animate-progress-slide" />
            </div>
          )}
        </header>

        {/* Desktop Subtle Loading Line */}
        {loading && (
          <div className="hidden lg:block sticky top-0 z-30 w-full h-0.5 bg-[var(--md-surface-container-highest)] overflow-hidden">
            <div className="h-full w-1/3 bg-[var(--md-primary)] animate-progress-slide" />
          </div>
        )}

        {/* Offline Banner (shared mode only) */}
        {!localMode && !online && (
          <div className="max-w-[1180px] w-full mx-auto px-4 lg:px-8 pt-3">
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] text-xs">
              <WifiOff className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>
                {data && dataMonth === month
                  ? 'Offline · Showing cached schedule'
                  : 'Offline · Connect to refresh your schedule'}
              </span>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 max-w-[1180px] w-full mx-auto flex flex-col px-4 lg:px-8 py-4 lg:py-7 pb-24 lg:pb-10">
          {page === 'Home' && (
            <HomeScreen
              data={data}
              dataMatchesMonth={dataMonth === month}
              month={month}
              user={user}
              workspaceConfig={workspaceConfig}
              taskReviews={taskReviews}
              loading={loading}
              error={error}
              localMode={localMode}
              online={online}
              workspaceSyncFailed={workspaceSyncFailed}
              canOpen={canOpenPage}
              onRetry={() => loadSchedule(month)}
              onGo={openPage}
              onOpenCalendar={handleOpenCalendar}
            />
          )}

          {page === 'Schedule Calendar' && (
            <ScheduleCalendarScreen
              month={month}
              data={data}
              dataMonth={dataMonth}
              loading={loading}
              error={error}
              requestedDate={calendarRequestedDate}
              shouldOpenDate={calendarShouldOpenDate}
              onConsumeRequestedDate={() => {
                setCalendarRequestedDate(null);
                setCalendarShouldOpenDate(false);
              }}
              onMonthSelected={(next) => {
                setMonth(next);
                loadSchedule(next);
              }}
              onRetry={() => loadSchedule(month)}
            />
          )}

          {page === 'Manage Schedule' && (
            <ManageScheduleScreen
              initialMonth={month}
              initialDepartment={manageDepartmentFilter}
              onConsumeInitialDepartment={() => setManageDepartmentFilter(null)}
              user={user}
              workspaceConfig={workspaceConfig}
              currentData={data}
              currentMonth={dataMonth}
              loadMonthForExport={loadMonthForExport}
              onAssign={(meeting, slot, sched) => setAssignmentTarget([meeting, slot, sched])}
              onBatchAssign={handleBatchAssign}
              onShowToast={(msg) => showToast(msg)}
            />
          )}

          {page === 'People Directory' && (
            <PeopleScreen
              user={user}
              data={data}
              dataMatchesMonth={dataMonth === month}
              workspaceConfig={workspaceConfig}
              loading={loading}
              error={error}
              personPhotos={personPhotos}
              historyReviews={allTaskReviews ?? taskReviews}
              onLoadAllReviews={async () => {
                await loadAllTaskReviews(false);
              }}
              onRetry={() => loadSchedule(month)}
              onSavePerson={async (person) => {
                if (localMode) localStoreRef.current!.savePerson(person);
                else if (!person.id) await apiRef.current!.createPerson(person);
                else await apiRef.current!.updatePerson(person);
                await loadSchedule(month);
              }}
              onDeletePerson={async (id) => {
                const deleted = data?.people.find((p) => p.id === id) ?? null;
                const deletedPhoto = localMode ? localStoreRef.current!.getPhoto(`person:${id}`) : null;
                if (localMode) localStoreRef.current!.deletePerson(id);
                else await apiRef.current!.deletePerson(id);
                await loadSchedule(month);

                if (deleted) {
                  showToast(`Deleted ${deleted.name}.`, 'Undo', async () => {
                    if (localMode) {
                      localStoreRef.current!.savePerson(deleted);
                      if (deletedPhoto) localStoreRef.current!.savePhoto(`person:${deleted.id}`, deletedPhoto);
                    } else {
                      await apiRef.current!.createPerson({ ...deleted, id: '' });
                    }
                    await loadSchedule(month);
                    showToast(`Restored ${deleted.name}.`);
                  });
                } else {
                  showToast('Person deleted.');
                }
              }}
              onSavePersonPhoto={async (id, dataUrl) => {
                if (localMode) {
                  localStoreRef.current!.savePhoto(`person:${id}`, dataUrl);
                  const existing = data?.people.find((p) => p.id === id);
                  if (existing) {
                    localStoreRef.current!.savePerson({ ...existing, avatarUpdatedAt: String(Date.now()) });
                  }
                  setPersonPhotos((prev) => ({ ...prev, [id]: dataUrl }));
                }
              }}
              onRemovePersonPhoto={async (id) => {
                if (localMode) {
                  localStoreRef.current!.removePhoto(`person:${id}`);
                  setPersonPhotos((prev) => {
                    const next = { ...prev };
                    delete next[id];
                    return next;
                  });
                }
              }}
            />
          )}

          {page === 'Task Review' && (
            <TaskReviewScreen
              user={user}
              data={data}
              month={month}
              workspaceConfig={workspaceConfig}
              personPhotos={personPhotos}
              historyReviews={allTaskReviews ?? []}
              initialTab={reviewHubTab}
              canOpenReview={canOpenReviewTab}
              canOpenCoverage={canOpenCoverageTab}
              canOpenPerformers={canOpenPerformersTab}
              canManage={user.role !== 'viewer' && canOpenPage('Manage Schedule')}
              loadReviewRange={loadReviewRange}
              loadAllReviews={loadAllTaskReviews}
              onMonthSelected={(next) => {
                setMonth(next);
                loadSchedule(next);
              }}
              onReview={handleReview}
              onGoManage={(deptId) => {
                setManageDepartmentFilter(deptId ?? null);
                openPage('Manage Schedule');
              }}
              onGoSettings={() => openPage('Settings & Accounts')}
            />
          )}

          {page === 'Export Studio' && (
            <ExportScreen
              initialMonth={month}
              workspaceConfig={workspaceConfig}
              currentData={data}
              currentMonth={dataMonth}
              loadMonthForExport={loadMonthForExport}
            />
          )}

          {page === 'Settings & Accounts' && (
            <SettingsScreen
              user={user}
              data={data}
              localMode={localMode}
              online={online}
              lastSyncedAt={prefs.lastSyncedAt}
              workspaceConfig={workspaceConfig}
              themeMode={prefs.themeMode}
              colorPalette={prefs.colorPalette}
              fontScale={prefs.fontScale}
              users={users}
              accountsLoading={accountsLoading}
              accountPhotos={accountPhotos}
              onThemeMode={(mode) => updatePrefs({ themeMode: mode })}
              onColorPalette={(palette) => updatePrefs({ colorPalette: palette })}
              onFontScale={(scale) => updatePrefs({ fontScale: scale })}
              onSaveWorkspaceSettings={async (settings: WorkspaceSettings) => {
                if (localMode) localStoreRef.current!.saveSettings(settings);
                else await apiRef.current!.saveWorkspace(settings);
                await loadSchedule(month);
              }}
              onSaveWorkspaceConfig={async (cfg) => {
                if (localMode) localStoreRef.current!.saveConfig(cfg);
                else await apiRef.current!.saveWorkspaceConfig(cfg);
                setWorkspaceConfig(cfg);
                await loadSchedule(month);
              }}
              onBackup={handleBackup}
              onRestore={handleRestore}
              onLoadUsers={async () => {
                if (localMode) return;
                setAccountsLoading(true);
                try {
                  setUsers(await apiRef.current!.loadUsers());
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not load accounts.');
                } finally {
                  setAccountsLoading(false);
                }
              }}
              onSetUserRole={async (account, role) => {
                await apiRef.current!.setUserRole(account, role);
                setUsers(await apiRef.current!.loadUsers());
              }}
              onSetUserActive={async (account, active) => {
                await apiRef.current!.setUserActive(account, active);
                setUsers(await apiRef.current!.loadUsers());
              }}
              onSavePageAccess={async (account, pages) => {
                await apiRef.current!.savePageAccess(account, pages);
                setUsers(await apiRef.current!.loadUsers());
              }}
              onDeleteUser={async (account) => {
                await apiRef.current!.deleteUser(account);
                setUsers(await apiRef.current!.loadUsers());
              }}
              onShowToast={(msg) => showToast(msg)}
            />
          )}
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-3 pb-2 pt-1 pointer-events-none flex justify-center"
      >
        <div className="pointer-events-auto w-full max-w-[540px] rounded-2xl bg-[var(--md-surface-container-lowest)]/95 dark:bg-[var(--md-surface-container-high)]/95 backdrop-blur-md px-1.5 py-1 flex items-center shadow-md border border-[var(--md-outline-variant)]/55">
          {navItems.map((item) => {
            const selected = navigationSelected(item.page, page, moreOpen);
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => {
                  if (item.page === 'More') {
                    setMoreOpen(true);
                  } else if (canOpenPage(item.page)) {
                    openPage(item.page as AppPage);
                  }
                }}
                aria-current={selected ? 'page' : undefined}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[50px] px-1 py-1 rounded-xl transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
              >
                <span
                  className={`w-12 max-w-full h-7 rounded-lg inline-flex items-center justify-center transition-colors ${
                    selected
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {navIcon(item.icon)}
                </span>
                <span
                  className={`text-[11px] leading-none truncate max-w-full ${
                    selected ? 'font-semibold text-[var(--md-primary)]' : 'font-normal text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile More Modal Sheet */}
      <ModalDialog open={moreOpen} onClose={() => setMoreOpen(false)} maxWidth={420}>
        <div className="p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">More</h2>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Close"
              className="p-1.5 rounded-lg hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
          <div className="flex flex-col gap-0.5">
            {moreTools.map((tool) => (
              <button
                key={tool.page}
                type="button"
                onClick={() => openPage(tool.page)}
                className="w-full text-left flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] transition-colors"
              >
                <span className="text-[var(--md-primary)]">{tool.icon}</span>
                <span className="flex-1">{tool.page}</span>
                <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />
              </button>
            ))}
          </div>
          <hr className="border-[var(--md-outline-variant)]/55 my-1" />
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setProfileOpen(true);
            }}
            className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--md-surface-container)] transition-colors"
          >
            <Avatar name={user.displayName} size={38} photo={avatar} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-[var(--md-on-surface)]">Profile</div>
              <div className="text-xs text-[var(--md-on-surface-variant)] truncate">{user.displayName}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)]" strokeWidth={1.75} />
          </button>
        </div>
      </ModalDialog>

      <ProfileDialog
        open={profileOpen}
        user={user}
        photo={avatar}
        onClose={() => setProfileOpen(false)}
        onSaveName={async (nextName) => {
          if (localMode) {
            updatePrefs({ localDisplayName: nextName });
            setUser((u) => (u ? { ...u, displayName: nextName } : u));
          } else {
            const updated = await apiRef.current!.saveProfile(nextName);
            setUser((u) => (u ? { ...u, displayName: updated.displayName } : u));
          }
        }}
        onSavePhoto={async (dataUrl) => {
          if (localMode) {
            localStoreRef.current!.savePhoto('local-admin', dataUrl);
            setAvatar(dataUrl);
          }
        }}
        onRemovePhoto={async () => {
          if (localMode) {
            localStoreRef.current!.removePhoto('local-admin');
            setAvatar(null);
          }
        }}
        onSignOut={handleSignOut}
      />

      {assignmentTarget && (
        <AssignmentPickerModal
          open={Boolean(assignmentTarget)}
          meeting={assignmentTarget[0]}
          slot={assignmentTarget[1]}
          candidates={assignmentCandidates}
          department={
            workspaceConfig?.departments.find((d) => d.id === assignmentTarget[1].department)?.label ??
            deptLabel(assignmentTarget[1].department)
          }
          personPhotos={personPhotos}
          onClose={() => setAssignmentTarget(null)}
          onSelect={(person) => handleAssign(assignmentTarget[0], assignmentTarget[1], person)}
        />
      )}

      <Snackbar
        message={toast?.message ?? null}
        actionLabel={toast?.actionLabel}
        onAction={() => {
          const action = toast?.onAction;
          setToast(null);
          action?.();
        }}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
export default App;
