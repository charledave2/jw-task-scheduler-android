import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AppPage, ScheduleData, TaskReview, UserInfo } from '../types';
import {
  friendlyDate,
  meetingTitle,
  monthLabel,
  prettyTime,
  timeGreeting,
  todayIso,
} from '../utils';
import { EmptyCard, LoadingStatePanel, RowCard, SectionTitle, StatePanel } from './Ui';

export const HomeScreen: React.FC<{
  data: ScheduleData | null;
  dataMatchesMonth: boolean;
  month: string;
  user: UserInfo;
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
  const upcoming = currentData.meetings.filter((m) => m.date >= today).slice(0, 3);

  return (
    <div className="px-4 py-3 pb-8 animate-page-enter">
      <div className="text-xs font-medium text-[var(--md-on-surface-variant)] tracking-wider">
        {todayDisplay}
      </div>
      <h1 className="mt-1 text-3xl font-semibold text-[var(--md-on-surface)] tracking-tight">
        {firstName ? `${greeting}, ${firstName}` : greeting}
      </h1>

      {!localMode && online && workspaceSyncFailed && !loading && (
        <div className="mt-3 px-4 py-3 rounded-[20px] bg-[var(--md-error-container)] text-[var(--md-on-error-container)] flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Couldn’t sync</span>
          <button type="button" onClick={onRetry} className="text-sm font-semibold underline whitespace-nowrap">
            Try again
          </button>
        </div>
      )}

      {canOpen('Schedule Calendar') && (
        <div className="mt-4">
          {nextMeeting ? (
            <button
              type="button"
              onClick={() => onOpenCalendar(null)}
              className="w-full text-left rounded-[20px] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] p-5 hover:brightness-95 transition-all focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
            >
              <div className="text-xs font-semibold opacity-90">Next meeting</div>
              <div className="mt-1 text-2xl font-semibold">{meetingTitle(nextMeeting)} Meeting</div>
              <div className="mt-1 text-sm tabular-nums">
                {friendlyDate(nextMeeting.date)} · {prettyTime(nextMeeting.time)}
              </div>
              <div className="mt-3 flex items-center justify-between text-sm font-semibold">
                <span>View calendar</span>
                <ChevronRight className="w-5 h-5" />
              </div>
            </button>
          ) : (
            <EmptyCard text="No upcoming meetings found." />
          )}
        </div>
      )}

      {(canOpen('Reports') || user.role === 'admin') && (
        <>
          <SectionTitle
            title="Task reviews"
            action={user.role === 'admin' ? 'Review' : `${completedCount} completed`}
            onAction={() => onGo(user.role === 'admin' ? 'Task Review' : 'Reports')}
          />
          <div className="rounded-[20px] bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] p-4">
            <div className="text-sm font-bold">
              {user.role === 'admin'
                ? `${reviewable} past assignments need review`
                : 'Verified service this month'}
            </div>
            <div className="mt-1 text-xs opacity-80 tabular-nums">
              {completedCount} completed · {monthLabel(month)}
            </div>
            <div className="mt-3 w-full h-1.5 rounded-full bg-[var(--md-surface-container-high)]/70 overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                style={{ width: `${reviewProgress}%` }}
              />
            </div>
          </div>
        </>
      )}

      {canOpen('Schedule Calendar') && (
        <>
          <SectionTitle title="This Week" action="Calendar" onAction={() => onOpenCalendar(null)} />
          <div className="flex flex-col gap-2">
            {upcoming.length === 0 ? (
              <EmptyCard text="No upcoming meetings this week." />
            ) : (
              upcoming.map((m) => (
                <RowCard
                  key={`${m.date}|${m.type}`}
                  title={`${meetingTitle(m)} · ${friendlyDate(m.date)}`}
                  subtitle={prettyTime(m.time)}
                  onClick={() => onOpenCalendar(m.date)}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
