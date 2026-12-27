import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Settings2 } from 'lucide-react';
import { AppPage, LocalWorkspaceConfig, ScheduleData, TaskReview, UserInfo } from '../types';
import {
  friendlyDate,
  meetingTitle,
  monthLabel,
  prettyTime,
  slotIsAssigned,
  timeGreeting,
  todayIso,
} from '../utils';
import { Button, EmptyCard, LoadingStatePanel, MetricCard, RowCard, SectionTitle, StatePanel } from './Ui';

export const HomeScreen: React.FC<{
  data: ScheduleData | null;
  dataMatchesMonth: boolean;
  month: string;
  user: UserInfo;
  workspaceConfig: LocalWorkspaceConfig | null;
  taskReviews: TaskReview[];
  loading: boolean;
  error: string | null;
  localMode: boolean;
  online: boolean;
  workspaceSyncFailed: boolean;
  canOpen: (page: string) => boolean;
  onRetry: () => void;
  onGo: (page: AppPage) => void;
  onOpenCalendar: (dateIso: string | null) => void;
}> = ({
  data,
  dataMatchesMonth,
  month,
  user,
  workspaceConfig,
  taskReviews,
  loading,
  error,
  localMode,
  online,
  workspaceSyncFailed,
  canOpen,
  onRetry,
  onGo,
  onOpenCalendar,
}) => {
  const [greeting, setGreeting] = useState(() => timeGreeting());
  useEffect(() => {
    const id = window.setInterval(() => setGreeting(timeGreeting()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const currentData = dataMatchesMonth ? data : null;
  const today = todayIso();

  const nextMeeting = useMemo(
    () => currentData?.meetings.find((m) => m.date >= today) ?? null,
    [currentData, today]
  );

  const reviewable = useMemo(() => {
    if (!currentData) return 0;
    const recorded = new Set(
      taskReviews.map((r) => `${r.date}|${r.type}|${r.department}|${r.slotKey}`)
    );
    let count = 0;
    for (const meeting of currentData.meetings) {
      if (meeting.date >= today) continue;
      for (const slot of meeting.slots) {
        if (!slot.personId) continue;
        const key = `${meeting.date}|${meeting.type}|${slot.department}|${slot.key.replace(/^dept:/, '')}`;
        if (!recorded.has(key)) count++;
      }
    }
    return count;
  }, [currentData, taskReviews, today]);

  if (!currentData) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        {loading ? (
          <LoadingStatePanel
            title="Loading your workspace"
            description="Getting the latest schedule and congregation data."
          />
        ) : (
          <StatePanel
            icon="cloud-off"
            title="Your schedule isn’t available"
            description={error || 'Check your connection and try loading the workspace again.'}
            isError={Boolean(error)}
            actionLabel="Try again"
            onAction={onRetry}
          />
        )}
      </div>
    );
  }

  const firstName = user.displayName.trim().split(/\s+/)[0] || '';
  const todayDisplay = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const reviewed = taskReviews.filter((r) => r.status !== 'excused');
  const completedCount = reviewed.filter((r) => r.status === 'completed').length;
  const reviewProgress = reviewed.length === 0 ? 0 : Math.round((completedCount / reviewed.length) * 100);
  const upcoming = currentData.meetings.filter((m) => m.date >= today).slice(0, 4);

  const allSlots = currentData.meetings.flatMap((m) => m.slots);
  const filledSlots = allSlots.filter(slotIsAssigned).length;
  const openSlots = Math.max(0, allSlots.length - filledSlots);
  const activePeople = currentData.people.filter((p) => p.status === 'active').length;

  const showReviewCard = canOpen('Reports') || user.role === 'admin' || user.role === 'assistant';
  const isReviewer = user.role === 'admin' || user.role === 'assistant';

  const needsSetup =
    localMode &&
    user.role === 'admin' &&
    (!workspaceConfig ||
      workspaceConfig.groupCount === 0 ||
      workspaceConfig.departments.filter((d) => d.active).length === 0 ||
      workspaceConfig.meetings.filter((m) => m.active).length === 0);

  return (
    <div className="flex flex-col gap-5 animate-page-enter">
      <div>
        <div className="text-xs font-medium text-[var(--md-on-surface-variant)]">{todayDisplay}</div>
        <h1 className="mt-1 text-2xl lg:text-[28px] font-semibold text-[var(--md-on-surface)] tracking-tight">
          {firstName ? `${greeting}, ${firstName}` : greeting}
        </h1>
      </div>

      {!localMode && online && workspaceSyncFailed && !loading && (
        <div className="px-4 py-3 rounded-xl bg-[var(--md-error-container)] text-[var(--md-on-error-container)] flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Couldn’t sync latest updates</span>
          <button type="button" onClick={onRetry} className="text-sm font-semibold underline whitespace-nowrap">
            Try again
          </button>
        </div>
      )}

      {needsSetup && (
        <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/65 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
              <Settings2 className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">Finish setting up your workspace</h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 leading-relaxed">
                Add groups, departments, and weekly meetings in Settings to start generating and assigning schedules.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => onGo('Settings & Accounts')}>
            Open Settings
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>
        </div>
      )}

      {/* Monthly Overview Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard value={String(currentData.meetings.length)} label="Meetings" hint={monthLabel(month)} />
        <MetricCard
          value={String(filledSlots)}
          label="Filled slots"
          hint={allSlots.length > 0 ? `${Math.round((filledSlots / allSlots.length) * 100)}% covered` : 'No slots yet'}
        />
        <MetricCard
          value={String(openSlots)}
          label="Open slots"
          hint={openSlots === 0 && allSlots.length > 0 ? 'All covered' : 'Needs assignment'}
        />
        <MetricCard
          value={String(activePeople)}
          label="Active people"
          hint={`${currentData.people.length} total in directory`}
        />
      </div>

      {/* Main Content Grid */}
      <div className={`grid grid-cols-1 gap-5 items-start ${showReviewCard ? 'lg:grid-cols-12' : ''}`}>
        <div className={`flex flex-col gap-5 ${showReviewCard ? 'lg:col-span-7' : ''}`}>
          {canOpen('Schedule Calendar') && (
            nextMeeting ? (
              <button
                type="button"
                onClick={() => onOpenCalendar(nextMeeting.date)}
                className="w-full text-left rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] p-6 hover:brightness-95 transition-all focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
              >
                <div className="text-xs font-semibold opacity-85">Next meeting</div>
                <div className="mt-1.5 text-2xl lg:text-[26px] font-semibold leading-tight tracking-tight">
                  {meetingTitle(nextMeeting)} Meeting
                </div>
                <div className="mt-1.5 text-sm tabular-nums opacity-90">
                  {friendlyDate(nextMeeting.date)} · {prettyTime(nextMeeting.time)} ·{' '}
                  {nextMeeting.slots.filter(slotIsAssigned).length} of {nextMeeting.slots.length} filled
                </div>
                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold">
                  <span>View calendar</span>
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </div>
              </button>
            ) : (
              <EmptyCard
                text="No upcoming meetings found for this month."
                actionLabel="Open calendar"
                onAction={() => onOpenCalendar(null)}
              />
            )
          )}

          {canOpen('Schedule Calendar') && (
            <div>
              <SectionTitle title="Upcoming meetings" action="Calendar" onAction={() => onOpenCalendar(null)} />
              <div className="flex flex-col gap-2">
                {upcoming.length === 0 ? (
                  <EmptyCard text="No upcoming meetings scheduled." />
                ) : (
                  upcoming.map((m) => {
                    const filled = m.slots.filter(slotIsAssigned).length;
                    return (
                      <RowCard
                        key={`${m.date}|${m.type}`}
                        title={`${meetingTitle(m)} · ${friendlyDate(m.date)}`}
                        subtitle={prettyTime(m.time)}
                        trailing={`${filled}/${m.slots.length} filled`}
                        onClick={() => onOpenCalendar(m.date)}
                      />
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {showReviewCard && (
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--md-on-surface)]">Task Review</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onGo(isReviewer && canOpen('Task Review') ? 'Task Review' : 'Reports')}
                >
                  {isReviewer && canOpen('Task Review') ? 'Open hub' : 'View coverage'}
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Button>
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                  {isReviewer
                    ? reviewable === 0
                      ? 'All past assignments reviewed'
                      : `${reviewable} past assignment${reviewable === 1 ? '' : 's'} need review`
                    : 'Verified service this month'}
                </div>
                <div className="mt-1 text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                  {completedCount} completed · {reviewed.length} reviewed · {monthLabel(month)}
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                  style={{ width: `${reviewProgress}%` }}
                />
              </div>
              <div className="pt-1 flex items-center justify-between gap-3 border-t border-[var(--md-outline-variant)]/40 text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                <span>Monthly completion</span>
                <span className="font-semibold text-[var(--md-on-surface)]">{reviewProgress}%</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
