import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Lock, X } from 'lucide-react';
import { Meeting, ScheduleData } from '../types';
import {
  daysInMonth,
  formatLocalDate,
  fullDateLabel,
  meetingTitle,
  monthKeyFromDate,
  monthLabel,
  parseMonthKey,
  prettyTime,
  shiftMonth,
  slotIsAssigned,
  todayIso,
} from '../utils';
import { ModalDialog, PeriodHeader, ProgressIndicator } from './Ui';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ScheduleCalendarScreen: React.FC<{
  month: string;
  data: ScheduleData | null;
  dataMonth: string | null;
  loading: boolean;
  error: string | null;
  requestedDate: string | null;
  shouldOpenDate: boolean;
  onConsumeRequestedDate: () => void;
  onMonthSelected: (nextMonth: string) => void;
  onRetry: () => void;
}> = ({
  month,
  data,
  dataMonth,
  loading,
  error,
  requestedDate,
  shouldOpenDate,
  onConsumeRequestedDate,
  onMonthSelected,
  onRetry,
}) => {
  const today = todayIso();
  const schedule = dataMonth === month ? data : null;

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (requestedDate && requestedDate.startsWith(month)) return requestedDate;
    if (today.startsWith(month)) return today;
    return `${month}-01`;
  });
  const [openedMeeting, setOpenedMeeting] = useState<Meeting | null>(null);

  useEffect(() => {
    if (requestedDate && requestedDate.startsWith(month)) {
      setSelectedDate(requestedDate);
    } else if (!selectedDate.startsWith(month)) {
      setSelectedDate(today.startsWith(month) ? today : `${month}-01`);
    }
    setOpenedMeeting(null);
  }, [month]);

  const meetingsByDate = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of schedule?.meetings ?? []) {
      if (!m.date.startsWith(month)) continue;
      const existing = map.get(m.date) ?? [];
      existing.push(m);
      map.set(m.date, existing);
    }
    return map;
  }, [schedule, month]);

  useEffect(() => {
    if (!requestedDate || !requestedDate.startsWith(month)) return;
    setSelectedDate(requestedDate);
    if (shouldOpenDate && !schedule && !error) return;
    if (shouldOpenDate) {
      const list = meetingsByDate.get(requestedDate) ?? [];
      if (list.length === 1) setOpenedMeeting(list[0]);
    }
    onConsumeRequestedDate();
  }, [requestedDate, month, schedule, error, shouldOpenDate, meetingsByDate, onConsumeRequestedDate]);

  const cells = useMemo(() => {
    const { year, monthIndex } = parseMonthKey(month);
    const firstWeekday = new Date(year, monthIndex, 1).getDay(); // 0=Sun
    const total = daysInMonth(month);
    const list: Array<string | null> = [];
    for (let i = 0; i < firstWeekday; i++) list.push(null);
    for (let d = 1; d <= total; d++) {
      list.push(formatLocalDate(new Date(year, monthIndex, d)));
    }
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [month]);

  const agenda = meetingsByDate.get(selectedDate) ?? [];

  return (
    <div className="p-4 pb-8 flex flex-col gap-4 animate-page-enter">
      <PeriodHeader
        title={<span className="text-base font-semibold text-[var(--md-on-surface)]">{monthLabel(month)}</span>}
        prevLabel="Previous month"
        nextLabel="Next month"
        onPrev={() => onMonthSelected(shiftMonth(month, -1))}
        onNext={() => onMonthSelected(shiftMonth(month, 1))}
        resetAction={
          <button
            type="button"
            onClick={() => {
              setOpenedMeeting(null);
              const todayMonth = monthKeyFromDate(new Date());
              if (todayMonth === month) setSelectedDate(today);
              else onMonthSelected(todayMonth);
            }}
            className="px-3 py-1.5 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 transition-colors"
          >
            Today
          </button>
        }
      />

      <div className="rounded-[20px] bg-[var(--md-surface-container-low)] py-3 px-1">
        <div className="grid grid-cols-7 mb-2">
          {WEEKDAYS.map((day) => (
            <div key={day} className="text-center text-xs font-medium text-[var(--md-on-surface-variant)]">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((dateIso, idx) => {
            if (!dateIso) return <div key={`empty-${idx}`} className="h-12" />;
            const isSelected = selectedDate === dateIso;
            const isToday = today === dateIso;
            const count = (meetingsByDate.get(dateIso) ?? []).length;
            const dayNum = Number(dateIso.slice(8));
            return (
              <button
                key={dateIso}
                type="button"
                onClick={() => {
                  setSelectedDate(dateIso);
                  setOpenedMeeting(null);
                }}
                aria-label={`${isToday ? 'Today, ' : ''}${fullDateLabel(dateIso)}`}
                className="h-12 flex flex-col items-center justify-center rounded-xl hover:bg-[var(--md-surface-container)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
              >
                <span
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-sm tabular-nums ${
                    isSelected
                      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] font-semibold'
                      : isToday
                        ? 'border border-[var(--md-primary)] text-[var(--md-on-surface)] font-medium'
                        : 'text-[var(--md-on-surface)]'
                  }`}
                >
                  {dayNum}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                    count > 0 ? 'bg-[var(--md-primary)]' : 'bg-transparent'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold text-[var(--md-on-surface)]">{fullDateLabel(selectedDate)}</h2>

        {!schedule && (loading || !error) ? (
          <div className="py-6 flex justify-center">
            <ProgressIndicator size={36} label="Loading schedule" />
          </div>
        ) : !schedule ? (
          <div className="flex items-center justify-between gap-3 py-3">
            <span className="text-sm text-[var(--md-on-surface-variant)]">Schedule unavailable</span>
            <button
              type="button"
              onClick={onRetry}
              className="text-sm font-semibold text-[var(--md-primary)] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : agenda.length === 0 ? (
          <p className="text-sm text-[var(--md-on-surface-variant)]">No meetings scheduled</p>
        ) : (
          agenda.map((meeting) => {
            const filled = meeting.slots.filter(slotIsAssigned).length;
            return (
              <button
                key={`${meeting.date}|${meeting.type}`}
                type="button"
                onClick={() => setOpenedMeeting(meeting)}
                className="w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 rounded-[20px] bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 transition-all"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{meetingTitle(meeting)}</div>
                  <div className="text-xs opacity-85 mt-0.5 tabular-nums">
                    {prettyTime(meeting.time)} · {filled} of {meeting.slots.length} filled
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 shrink-0" />
              </button>
            );
          })
        )}
      </div>

      <ModalDialog open={Boolean(openedMeeting)} onClose={() => setOpenedMeeting(null)} maxWidth={480}>
        {openedMeeting && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-[var(--md-outline-variant)]">
              <div>
                <h3 className="text-xl font-semibold text-[var(--md-on-surface)]">
                  {meetingTitle(openedMeeting)}
                </h3>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 tabular-nums">
                  {fullDateLabel(openedMeeting.date)} · {prettyTime(openedMeeting.time)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenedMeeting(null)}
                aria-label="Close"
                className="p-1.5 rounded-full hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[var(--md-outline-variant)]/70">
              {openedMeeting.slots.length === 0 ? (
                <p className="px-6 py-5 text-sm text-[var(--md-on-surface-variant)]">No assignments</p>
              ) : (
                openedMeeting.slots.map((slot) => (
                  <div key={`${slot.department}|${slot.key}`} className="flex items-center justify-between gap-3 px-6 py-3.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--md-on-surface)]">{slot.label}</div>
                      <div className="text-xs text-[var(--md-on-surface-variant)]">
                        {slot.name || (slotIsAssigned(slot) ? 'Assigned member' : 'Unassigned')}
                      </div>
                    </div>
                    {slot.locked && <Lock className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
