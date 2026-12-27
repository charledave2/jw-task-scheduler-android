import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, ClipboardCheck, Search, Trophy } from 'lucide-react';
import { LocalWorkspaceConfig, Meeting, Person, ScheduleData, Slot, TaskReview, UserInfo } from '../types';
import {
  addDays,
  formatDateRangeShort,
  formatLocalDate,
  friendlyDate,
  initialPersonStatus,
  meetingTitle,
  prettyTime,
  reviewDisplayStatus,
  startOfWeekMonday,
  substitutePersonId,
  substitutePersonName,
  todayIso,
} from '../utils';
import {
  Avatar,
  Button,
  LoadingStatePanel,
  ModalDialog,
  PageIntro,
  PeriodHeader,
  RadioRow,
  SegmentedTabs,
  StatePanel,
} from './Ui';
import { ReportsScreen } from './ReportsScreen';
import { TopPerformersScreen } from './TopPerformersScreen';

export type ReviewHubTab = 'review' | 'coverage' | 'performers';

const MEETING_ORDER: Record<string, number> = { thursday: 0, saturday: 1, sunday: 2 };

export const TaskReviewScreen: React.FC<{
  user: UserInfo;
  data: ScheduleData | null;
  month: string;
  workspaceConfig: LocalWorkspaceConfig | null;
  personPhotos: Record<string, string>;
  historyReviews: TaskReview[];
  initialTab?: ReviewHubTab;
  canOpenReview: boolean;
  canOpenCoverage: boolean;
  canOpenPerformers: boolean;
  canManage: boolean;
  loadReviewRange: (start: Date, end: Date) => Promise<[Meeting[], TaskReview[]]>;
  loadAllReviews: (force?: boolean) => Promise<TaskReview[]>;
  onMonthSelected: (nextMonth: string) => void;
  onReview: (
    meeting: Meeting,
    slot: Slot,
    status: string,
    substitute: Person | null,
    originalStatus: string | null
  ) => Promise<void>;
  onGoManage: (departmentId?: string | null) => void;
  onGoSettings: () => void;
}> = ({
  user,
  data,
  month,
  workspaceConfig,
  personPhotos,
  historyReviews,
  initialTab = 'review',
  canOpenReview,
  canOpenCoverage,
  canOpenPerformers,
  canManage,
  loadReviewRange,
  loadAllReviews,
  onMonthSelected,
  onReview,
  onGoManage,
  onGoSettings,
}) => {
  const tabs = useMemo(() => {
    const list: Array<{ id: ReviewHubTab; label: string; icon: React.ReactNode }> = [];
    if (canOpenReview) {
      list.push({ id: 'review', label: 'Review', icon: <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} /> });
    }
    if (canOpenCoverage) {
      list.push({ id: 'coverage', label: 'Coverage', icon: <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} /> });
    }
    if (canOpenPerformers) {
      list.push({ id: 'performers', label: 'Performers', icon: <Trophy className="w-3.5 h-3.5" strokeWidth={1.75} /> });
    }
    return list;
  }, [canOpenReview, canOpenCoverage, canOpenPerformers]);

  const fallbackTab = tabs[0]?.id ?? 'coverage';
  const [activeTab, setActiveTab] = useState<ReviewHubTab>(
    tabs.some((t) => t.id === initialTab) ? initialTab : fallbackTab
  );

  useEffect(() => {
    if (tabs.some((t) => t.id === initialTab)) setActiveTab(initialTab);
    else if (!tabs.some((t) => t.id === activeTab)) setActiveTab(fallbackTab);
  }, [initialTab, tabs, fallbackTab]);

  // Review tab state
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [reviews, setReviews] = useState<TaskReview[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [didAutoExpand, setDidAutoExpand] = useState(false);
  const [selected, setSelected] = useState<[Meeting, Slot] | null>(null);
  const [substituteChoice, setSubstituteChoice] = useState<[Meeting, Slot, string] | null>(null);
  const [selectedSubstituteId, setSelectedSubstituteId] = useState<string | null>(null);
  const [substituteQuery, setSubstituteQuery] = useState('');
  const [pendingOriginalStatus, setPendingOriginalStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const weekLabel = formatDateRangeShort(weekStart, weekEnd);
  const today = todayIso();

  useEffect(() => {
    setExpanded(new Set());
    setDidAutoExpand(false);
  }, [weekStart]);

  useEffect(() => {
    if (substituteChoice) setSubstituteQuery('');
  }, [substituteChoice]);

  useEffect(() => {
    if (activeTab !== 'review' || !canOpenReview) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    loadReviewRange(weekStart, weekEnd)
      .then(([loadedMeetings, loadedReviews]) => {
        if (!active) return;
        const filtered = loadedMeetings
          .filter((m) => m.date <= today && m.slots.some((s) => s.personId))
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) ||
              (MEETING_ORDER[a.type] ?? 9) - (MEETING_ORDER[b.type] ?? 9)
          );
        setMeetings(filtered);
        setReviews(loadedReviews);
      })
      .catch(() => {
        if (!active) return;
        setMeetings([]);
        setReviews([]);
        setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, canOpenReview, weekStart, weekEnd, loadReviewRange, today, refresh]);

  const statusBySlot = useMemo(() => {
    const map = new Map<string, TaskReview>();
    for (const r of reviews) {
      map.set(`${r.date}|${r.type}|${r.department}|${r.slotKey}`, r);
    }
    return map;
  }, [reviews]);

  const totalAssigned = useMemo(
    () => meetings.reduce((acc, m) => acc + m.slots.filter((s) => s.personId).length, 0),
    [meetings]
  );
  const totalReviewed = useMemo(
    () =>
      meetings.reduce(
        (acc, m) =>
          acc +
          m.slots.filter(
            (s) =>
              s.personId &&
              statusBySlot.has(`${m.date}|${m.type}|${s.department}|${s.key.replace(/^dept:/, '')}`)
          ).length,
        0
      ),
    [meetings, statusBySlot]
  );

  useEffect(() => {
    if (activeTab === 'review' && !loading && !didAutoExpand && meetings.length > 0) {
      const firstPending =
        meetings.find((m) =>
          m.slots.some(
            (s) =>
              s.personId &&
              !statusBySlot.has(`${m.date}|${m.type}|${s.department}|${s.key.replace(/^dept:/, '')}`)
          )
        ) ?? meetings[0];
      setExpanded(new Set([`${firstPending.date}|${firstPending.type}`]));
      setDidAutoExpand(true);
    }
  }, [activeTab, loading, didAutoExpand, meetings, statusBySlot]);

  const nextWeekAllowed = formatLocalDate(addDays(weekStart, 7)) <= today;
  const allReviewed = totalAssigned > 0 && totalReviewed >= totalAssigned;

  const selectedReview = selected
    ? statusBySlot.get(
        `${selected[0].date}|${selected[0].type}|${selected[1].department}|${selected[1].key.replace(/^dept:/, '')}`
      )
    : undefined;

  const people = data?.people ?? [];
  const filteredSubstitutes = useMemo(() => {
    if (!substituteChoice) return [];
    const q = substituteQuery.trim().toLowerCase();
    return people.filter(
      (p) => p.id !== substituteChoice[1].personId && (!q || p.name.toLowerCase().includes(q))
    );
  }, [people, substituteChoice, substituteQuery]);

  return (
    <div className="flex flex-col gap-5 animate-page-enter">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="hidden lg:block">
          <PageIntro
            title="Task Review"
            description="Review weekly assignments, inspect schedule coverage, and track top performers."
          />
        </div>
        {tabs.length > 1 && (
          <SegmentedTabs items={tabs} value={activeTab} onChange={setActiveTab} fullWidth={false} />
        )}
      </div>

      {activeTab === 'coverage' && (
        <ReportsScreen
          data={data}
          month={month}
          workspaceConfig={workspaceConfig}
          canManage={canManage}
          onMonthSelected={onMonthSelected}
          onGoManage={(deptId) => onGoManage(deptId)}
          onGoSettings={onGoSettings}
        />
      )}

      {activeTab === 'performers' && (
        <TopPerformersScreen
          user={user}
          data={data}
          month={month}
          workspaceConfig={workspaceConfig}
          historyReviews={historyReviews}
          personPhotos={personPhotos}
          loadAllReviews={loadAllReviews}
          onGoTaskReview={() => setActiveTab(canOpenReview ? 'review' : fallbackTab)}
        />
      )}

      {activeTab === 'review' && canOpenReview && (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-4 flex flex-col gap-3">
            <PeriodHeader
              title={<span className="text-sm font-semibold text-[var(--md-on-surface)] tabular-nums">{weekLabel}</span>}
              prevLabel="Previous week"
              nextLabel="Next week"
              nextDisabled={!nextWeekAllowed}
              onPrev={() => setWeekStart((d) => addDays(d, -7))}
              onNext={() => setWeekStart((d) => addDays(d, 7))}
            />
            {totalAssigned > 0 && (
              <div className="flex items-center gap-3 pt-1">
                <div className="flex-1 h-2 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                    style={{ width: `${Math.round((totalReviewed / totalAssigned) * 100)}%` }}
                  />
                </div>
                <div className="text-xs font-semibold text-[var(--md-on-surface)] tabular-nums whitespace-nowrap shrink-0">
                  {totalReviewed} / {totalAssigned} reviewed
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <LoadingStatePanel
              title="Loading weekly review"
              description="Checking assigned tasks and review status."
            />
          ) : loadError ? (
            <StatePanel
              icon="cloud-off"
              title="Couldn’t load this week"
              description="Check your connection, then retry the weekly review."
              isError
              actionLabel="Try again"
              onAction={() => setRefresh((r) => r + 1)}
            />
          ) : meetings.length === 0 ? (
            <StatePanel
              icon="calendar"
              title="No meetings to review yet"
              description="Assigned tasks appear here on or after the meeting day."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {allReviewed && (
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[var(--md-secondary-container)]/70 text-[var(--md-on-secondary-container)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--md-primary)]" strokeWidth={1.75} />
                  <span className="text-xs font-medium">
                    All weekly tasks reviewed. Select any row below if you need to update a status.
                  </span>
                </div>
              )}

              {meetings.map((meeting) => {
                const assigned = meeting.slots.filter((s) => s.personId);
                const reviewedCount = assigned.filter((s) =>
                  statusBySlot.has(`${meeting.date}|${meeting.type}|${s.department}|${s.key.replace(/^dept:/, '')}`)
                ).length;
                const key = `${meeting.date}|${meeting.type}`;
                const isExpanded = expanded.has(key);

                return (
                  <div
                    key={key}
                    className="rounded-2xl border border-[var(--md-outline-variant)]/55 overflow-hidden bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        });
                      }}
                      className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                        isExpanded
                          ? 'bg-[var(--md-secondary-container)]/70 text-[var(--md-on-secondary-container)]'
                          : 'hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)]'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold">
                          {meetingTitle(meeting)}, {friendlyDate(meeting.date)}
                        </div>
                        <div className="text-xs opacity-80 mt-0.5 tabular-nums">
                          {prettyTime(meeting.time)} · {reviewedCount} of {assigned.length} reviewed
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="divide-y divide-[var(--md-outline-variant)]/45">
                        {assigned.map((slot) => {
                          const rev = statusBySlot.get(
                            `${meeting.date}|${meeting.type}|${slot.department}|${slot.key.replace(/^dept:/, '')}`
                          );
                          const subName = rev ? substitutePersonName(rev) : null;
                          return (
                            <button
                              key={`${slot.department}|${slot.key}`}
                              type="button"
                              onClick={() => setSelected([meeting, slot])}
                              className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--md-surface-container)]/70 dark:hover:bg-[var(--md-surface-container-high)]/60 transition-colors"
                            >
                              <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-3 sm:items-center gap-0.5 sm:gap-4">
                                <div className="text-sm font-medium text-[var(--md-on-surface)] truncate">
                                  {slot.label}
                                </div>
                                <div className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] truncate">
                                  {slot.name || 'Assigned personnel'}
                                  {subName ? ` · Sub: ${subName}` : ''}
                                </div>
                                <div
                                  className={`text-xs font-semibold sm:text-right ${
                                    rev ? 'text-[var(--md-on-surface-variant)]' : 'text-[var(--md-primary)]'
                                  }`}
                                >
                                  {rev ? reviewDisplayStatus(rev) : 'Needs review'}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ModalDialog open={Boolean(selected)} onClose={() => setSelected(null)} maxWidth={440}>
        {selected && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="px-6 py-4">
              <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">Review task</h3>
            </div>
            <div className="flex items-center gap-3 px-6 py-3 bg-[var(--md-surface-container)]">
              <Avatar
                name={selected[1].name || '?'}
                size={40}
                photo={selected[1].personId ? personPhotos[selected[1].personId] : null}
              />
              <div className="min-w-0">
                <div className="text-xs text-[var(--md-on-surface-variant)]">{selected[1].label}</div>
                <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                  {selected[1].name || 'Personnel'}
                </div>
                <div className="text-xs text-[var(--md-on-surface-variant)]">
                  {meetingTitle(selected[0])} · {friendlyDate(selected[0].date)} · {prettyTime(selected[0].time)}
                </div>
              </div>
            </div>
            <div className="px-6 pt-4 pb-2 text-xs font-semibold text-[var(--md-on-surface-variant)]">
              Task status
            </div>
            <div className="flex flex-col">
              {(
                [
                  ['completed', 'Completed'],
                  ['not_completed', 'Not completed'],
                  ['excused', 'Excused'],
                  ['cancelled', 'Cancelled'],
                ] as const
              ).map(([status, title]) => (
                <RadioRow
                  key={status}
                  label={title}
                  selected={selectedReview ? reviewDisplayStatus(selectedReview) === title : false}
                  onClick={async () => {
                    const [meeting, slot] = selected;
                    if (status === 'excused' || status === 'cancelled') {
                      setSelectedSubstituteId(selectedReview ? substitutePersonId(selectedReview) : null);
                      setPendingOriginalStatus(selectedReview ? initialPersonStatus(selectedReview) : null);
                      setSubstituteChoice([meeting, slot, status]);
                      setSelected(null);
                    } else {
                      const subId = selectedReview ? substitutePersonId(selectedReview) : null;
                      const substitute = subId ? people.find((p) => p.id === subId) ?? null : null;
                      setSelected(null);
                      await onReview(
                        meeting,
                        slot,
                        status,
                        substitute,
                        selectedReview ? initialPersonStatus(selectedReview) : null
                      );
                      setRefresh((r) => r + 1);
                    }
                  }}
                />
              ))}
            </div>
            <div className="px-4 py-3 flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog open={Boolean(substituteChoice)} onClose={() => setSubstituteChoice(null)} maxWidth={440}>
        {substituteChoice && (
          <div className="flex flex-col max-h-[82vh]">
            <div className="px-5 pt-5 pb-3 border-b border-[var(--md-outline-variant)]/55 flex flex-col gap-2.5">
              <div>
                <h3 className="text-lg font-semibold text-[var(--md-on-surface)]">
                  {substituteChoice[2] === 'cancelled' ? 'Who substituted?' : 'Who covered this task?'}
                </h3>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  {substituteChoice[1].name || 'Assigned person'} · {substituteChoice[1].label} ·{' '}
                  {friendlyDate(substituteChoice[0].date)}
                </p>
              </div>
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={substituteQuery}
                  onChange={(e) => setSubstituteQuery(e.target.value)}
                  placeholder="Search personnel"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-transparent border border-[var(--md-outline)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto py-1">
              <RadioRow
                label="No substitute"
                selected={selectedSubstituteId === null}
                onClick={() => setSelectedSubstituteId(null)}
              />
              {filteredSubstitutes.length === 0 ? (
                <p className="px-5 py-4 text-sm text-[var(--md-on-surface-variant)]">
                  No people match your search.
                </p>
              ) : (
                filteredSubstitutes.map((candidate) => (
                  <RadioRow
                    key={candidate.id}
                    label={candidate.name}
                    subtitle={`Group ${candidate.group}`}
                    leading={<Avatar name={candidate.name} size={36} photo={personPhotos[candidate.id]} />}
                    selected={selectedSubstituteId === candidate.id}
                    onClick={() => setSelectedSubstituteId(candidate.id)}
                  />
                ))
              )}
            </div>
            <div className="px-4 py-3 border-t border-[var(--md-outline-variant)]/55 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setSubstituteChoice(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  const [meeting, slot, status] = substituteChoice;
                  const substitute = selectedSubstituteId
                    ? people.find((p) => p.id === selectedSubstituteId) ?? null
                    : null;
                  setSubstituteChoice(null);
                  await onReview(meeting, slot, status, substitute, pendingOriginalStatus);
                  setRefresh((r) => r + 1);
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
