import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { LocalWorkspaceConfig, Person, ScheduleData, TaskReview, UserInfo } from '../types';
import {
  addDays,
  deptLabel,
  formatLocalDate,
  friendlyDate,
  meetingLabel,
  monthLabel,
  performancePersonId,
  taskSlotLabel,
} from '../utils';
import { Avatar, FilterButton, LoadingStatePanel, StatePanel } from './Ui';

type TimeRange = 'month' | '3m' | 'all';

interface PerformanceRow {
  person: Person;
  completed: TaskReview[];
  missed: TaskReview[];
  percent: number;
}

export const TopPerformersScreen: React.FC<{
  user: UserInfo;
  data: ScheduleData | null;
  month: string;
  workspaceConfig: LocalWorkspaceConfig | null;
  historyReviews: TaskReview[];
  personPhotos: Record<string, string>;
  loadAllReviews: (force?: boolean) => Promise<TaskReview[]>;
  onGoTaskReview: () => void;
}> = ({ user, data, month, workspaceConfig, historyReviews, personPhotos, loadAllReviews, onGoTaskReview }) => {
  const [reviews, setReviews] = useState<TaskReview[]>(historyReviews);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [range, setRange] = useState<TimeRange>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string | null>(null);
  const [expandedPeople, setExpandedPeople] = useState<Set<string>>(new Set());

  const allowedDepartments = useMemo(() => {
    if (user.role !== 'assistant') return null;
    try {
      const parsed = JSON.parse(user.permissions || '{}');
      if (!Array.isArray(parsed.departments)) return null;
      return new Set<string>(parsed.departments);
    } catch {
      return new Set<string>();
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadAllReviews(refresh > 0)
      .then((res) => {
        if (active) setReviews(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load performance history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAllReviews, refresh]);

  const departmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const dept of workspaceConfig?.departments ?? []) {
      if (dept.active && (!allowedDepartments || allowedDepartments.has(dept.id))) {
        map.set(dept.id, dept.label);
      }
    }
    for (const r of reviews) {
      if (allowedDepartments && !allowedDepartments.has(r.department)) continue;
      if (!map.has(r.department)) map.set(r.department, deptLabel(r.department));
    }
    return Array.from(map.entries());
  }, [workspaceConfig, reviews, allowedDepartments]);

  const activeDept =
    departmentFilter && departmentOptions.some(([id]) => id === departmentFilter) ? departmentFilter : null;

  const threeMonthsStart = useMemo(() => formatLocalDate(addDays(new Date(), -90)), []);

  const rankings = useMemo<PerformanceRow[]>(() => {
    const people = data?.people ?? [];
    const byPerson = new Map<string, TaskReview[]>();
    for (const r of reviews) {
      if (r.status === 'excused') continue;
      if (allowedDepartments && !allowedDepartments.has(r.department)) continue;
      if (activeDept && r.department !== activeDept) continue;
      if (range === 'month' && !r.date.startsWith(month)) continue;
      if (range === '3m' && r.date < threeMonthsStart) continue;
      const pid = performancePersonId(r);
      const list = byPerson.get(pid) ?? [];
      list.push(r);
      byPerson.set(pid, list);
    }
    return people
      .map((person) => {
        const rows = byPerson.get(person.id) ?? [];
        if (rows.length === 0) return null;
        const completed = rows.filter((r) => r.status === 'completed');
        const missed = rows.filter((r) => r.status === 'not_completed');
        return {
          person,
          completed,
          missed,
          percent: Math.floor((completed.length * 100) / rows.length),
        };
      })
      .filter((r): r is PerformanceRow => r !== null)
      .sort(
        (a, b) =>
          b.completed.length - a.completed.length ||
          a.person.name.toLowerCase().localeCompare(b.person.name.toLowerCase())
      );
  }, [reviews, data, allowedDepartments, activeDept, range, month, threeMonthsStart]);

  const rangeLabel =
    range === 'month' ? monthLabel(month) : range === '3m' ? 'Last 3 months' : 'All reviewed tasks';

  return (
    <div className="flex flex-col gap-3 animate-page-enter">
      {/* Timeframe & department filters */}
      <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-3.5 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <FilterButton selected={range === 'month'} onClick={() => setRange('month')}>
              This month
            </FilterButton>
            <FilterButton selected={range === '3m'} onClick={() => setRange('3m')}>
              Last 3 months
            </FilterButton>
            <FilterButton selected={range === 'all'} onClick={() => setRange('all')}>
              All time
            </FilterButton>
          </div>
          {departmentOptions.length > 0 && (
            <select
              value={activeDept ?? 'all'}
              onChange={(e) => setDepartmentFilter(e.target.value === 'all' ? null : e.target.value)}
              aria-label="Filter by department"
              className="px-3 h-9 rounded-lg border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container-high)] text-xs font-medium text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
            >
              <option value="all">All departments</option>
              {departmentOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="text-xs text-[var(--md-on-surface-variant)]">
          Ranked by completed assignments ({rangeLabel}). Excused tasks are excluded.
        </p>
      </div>

      {loading && rankings.length === 0 ? (
        <LoadingStatePanel title="Loading performance" description="Calculating completed assignments." />
      ) : error ? (
        <StatePanel
          icon="cloud-off"
          title="Performance isn’t available"
          description={error}
          isError
          actionLabel="Try again"
          onAction={() => setRefresh((r) => r + 1)}
        />
      ) : rankings.length === 0 ? (
        <StatePanel
          icon="trophy"
          title="No reviewed tasks match these filters"
          description={
            range !== 'all' || activeDept
              ? 'Try changing the timeframe or department filter.'
              : 'Performance rankings will appear after tasks have been reviewed.'
          }
          actionLabel={range !== 'all' || activeDept ? 'Reset filters' : user.role === 'admin' ? 'Go to Review' : null}
          onAction={() => {
            if (range !== 'all' || activeDept) {
              setRange('all');
              setDepartmentFilter(null);
            } else {
              onGoTaskReview();
            }
          }}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {rankings.map((row, idx) => {
            const rank = idx + 1;
            const rankLabel =
              rank === 1 ? '1st place' : rank === 2 ? '2nd place' : rank === 3 ? '3rd place' : `Rank ${rank}`;
            const needsSupport = rank > 3 && row.missed.length > row.completed.length;
            const expanded = expandedPeople.has(row.person.id);
            const detailRows = [...row.completed, ...row.missed].sort((a, b) => b.date.localeCompare(a.date));

            return (
              <div
                key={row.person.id}
                className="rounded-2xl border border-[var(--md-outline-variant)]/55 overflow-hidden bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPeople((prev) => {
                      const next = new Set(prev);
                      if (next.has(row.person.id)) next.delete(row.person.id);
                      else next.add(row.person.id);
                      return next;
                    });
                  }}
                  className="w-full text-left flex items-center gap-3.5 px-4 py-3.5 hover:bg-[var(--md-surface-container)]/70 dark:hover:bg-[var(--md-surface-container-high)]/60 transition-colors"
                >
                  <Avatar name={row.person.name} size={40} photo={personPhotos[row.person.id]} />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--md-on-surface-variant)]">
                      <span className="font-semibold text-[var(--md-primary)]">{rankLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Group {row.person.group}</span>
                      {needsSupport && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--md-error)] font-medium">Needs support</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate mt-0.5">
                      {row.person.name}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="flex-1 max-w-[260px] h-1.5 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                      <span className="text-xs text-[var(--md-on-surface-variant)] tabular-nums whitespace-nowrap">
                        {row.completed.length} completed · {row.percent}%
                      </span>
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />
                  )}
                </button>

                {expanded && (
                  <div className="border-t border-[var(--md-outline-variant)]/45 px-4 py-3 flex flex-col gap-2">
                    <div className="text-xs font-semibold text-[var(--md-on-surface)]">
                      Tasks ({rangeLabel})
                    </div>
                    <div className="divide-y divide-[var(--md-outline-variant)]/45">
                      {detailRows.slice(0, 12).map((t, i) => (
                        <div
                          key={`${t.date}|${t.slotKey}|${i}`}
                          className="py-2 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm text-[var(--md-on-surface)] truncate">
                              {taskSlotLabel(t.slotKey)}
                            </div>
                            <div className="text-xs text-[var(--md-on-surface-variant)]">
                              {deptLabel(t.department)} · {meetingLabel(t.type)}, {friendlyDate(t.date)}
                            </div>
                          </div>
                          <span className="text-xs font-medium text-[var(--md-on-surface-variant)] shrink-0 whitespace-nowrap">
                            {t.status === 'completed' ? 'Completed' : 'Not completed'}
                          </span>
                        </div>
                      ))}
                      {detailRows.length > 12 && (
                        <div className="pt-2 text-xs text-[var(--md-on-surface-variant)]">
                          +{detailRows.length - 12} more tasks in this range
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
