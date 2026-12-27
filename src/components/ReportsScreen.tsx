import React, { useMemo } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { LocalWorkspaceConfig, ScheduleData, Slot } from '../types';
import { currentMonthKey, deptLabel, monthLabel, shiftMonth, slotIsAssigned } from '../utils';
import { Button, MetricCard, PeriodHeader, StatePanel } from './Ui';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const ReportsScreen: React.FC<{
  data: ScheduleData | null;
  month: string;
  workspaceConfig: LocalWorkspaceConfig | null;
  canManage: boolean;
  onMonthSelected: (nextMonth: string) => void;
  onGoManage: (departmentId?: string | null) => void;
  onGoSettings: () => void;
}> = ({ data, month, workspaceConfig, canManage, onMonthSelected, onGoManage, onGoSettings }) => {
  const meetings = data?.meetings ?? [];
  const slots = useMemo(() => meetings.flatMap((m) => m.slots), [meetings]);
  const filled = useMemo(() => slots.filter(slotIsAssigned).length, [slots]);
  const vacant = Math.max(0, slots.length - filled);
  const coverage = slots.length === 0 ? 0 : Math.floor((filled * 100) / slots.length);
  const thisMonth = currentMonthKey();

  const byDept = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots) {
      const list = map.get(s.department) ?? [];
      list.push(s);
      map.set(s.department, list);
    }
    return map;
  }, [slots]);

  const departmentList = useMemo(() => {
    if (workspaceConfig) {
      return workspaceConfig.departments.filter((d) => d.active).map((d) => [d.id, d.label] as [string, string]);
    }
    return Array.from(byDept.keys()).map((id) => [id, deptLabel(id)] as [string, string]);
  }, [workspaceConfig, byDept]);

  const handleExportCsv = () => {
    const headers = ['Month', 'Department', 'Total Slots', 'Filled', 'Vacant', 'Coverage %'];
    const rows: Array<Array<string | number>> = departmentList.map(([id, label]) => {
      const list = byDept.get(id) ?? [];
      const f = list.filter(slotIsAssigned).length;
      const v = Math.max(0, list.length - f);
      const pct = list.length === 0 ? 0 : Math.round((f / list.length) * 100);
      return [monthLabel(month), label, list.length, f, v, `${pct}%`];
    });
    rows.push([monthLabel(month), 'TOTAL', slots.length, filled, vacant, `${coverage}%`]);

    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `coverage-report-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4 animate-page-enter">
      {/* Month switcher + CSV export */}
      <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 px-3 py-2.5">
        <PeriodHeader
          title={<span className="text-sm font-semibold text-[var(--md-on-surface)]">{monthLabel(month)}</span>}
          prevLabel="Previous month"
          nextLabel="Next month"
          onPrev={() => onMonthSelected(shiftMonth(month, -1))}
          onNext={() => onMonthSelected(shiftMonth(month, 1))}
          resetAction={
            <div className="flex items-center gap-1.5">
              {slots.length > 0 && (
                <Button variant="outlined" size="sm" onClick={handleExportCsv}>
                  <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span className="hidden sm:inline">Export CSV</span>
                </Button>
              )}
              <Button
                variant="tonal"
                size="sm"
                disabled={month === thisMonth}
                onClick={() => onMonthSelected(thisMonth)}
              >
                This month
              </Button>
            </div>
          }
        />
      </div>

      {meetings.length === 0 && slots.length === 0 ? (
        <StatePanel
          icon="calendar"
          title="No schedule data for this month"
          description="Set up groups, departments, and meetings in Settings to track assignment coverage."
          actionLabel={canManage ? 'Open Settings' : null}
          onAction={onGoSettings}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="text-xs font-semibold opacity-85">Schedule coverage · {monthLabel(month)}</div>
                <div className="mt-2 text-4xl lg:text-5xl font-semibold tabular-nums tracking-tight">
                  {slots.length === 0 ? '—' : `${coverage}%`}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="w-full h-2 rounded-full bg-[var(--md-on-primary-container)]/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--md-on-primary-container)] transition-all duration-300"
                    style={{ width: `${coverage}%` }}
                  />
                </div>
                <div className="text-xs opacity-85 tabular-nums">
                  {filled} of {slots.length} positions assigned
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-3 gap-3 items-stretch">
              <MetricCard value={String(meetings.length)} label="Meetings" hint="Scheduled" />
              <MetricCard value={String(filled)} label="Filled" hint="Assigned slots" />
              <MetricCard value={String(vacant)} label="Vacant" hint={vacant === 0 ? 'Fully covered' : 'Open slots'} />
            </div>
          </div>

          {departmentList.length > 0 && (
            <div className="rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <h2 className="text-base font-semibold text-[var(--md-on-surface)]">Department coverage</h2>
                {canManage && (
                  <Button variant="ghost" size="sm" onClick={() => onGoManage(null)}>
                    Manage schedule
                  </Button>
                )}
              </div>
              <div className="flex flex-col divide-y divide-[var(--md-outline-variant)]/45">
                {departmentList.map(([id, label]) => {
                  const list = byDept.get(id) ?? [];
                  const f = list.filter(slotIsAssigned).length;
                  const v = Math.max(0, list.length - f);
                  const pct = list.length === 0 ? 0 : Math.round((f / list.length) * 100);
                  const content = (
                    <div className="flex items-center gap-3 w-full">
                      <div className="flex-1 min-w-0 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-[var(--md-on-surface)] truncate">{label}</span>
                          <span className="text-xs text-[var(--md-on-surface-variant)] tabular-nums whitespace-nowrap shrink-0">
                            {f} / {list.length} filled · {v} vacant · {pct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      {canManage && (
                        <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />
                      )}
                    </div>
                  );

                  if (!canManage) {
                    return (
                      <div key={id} className="py-3.5 first:pt-2 last:pb-1">
                        {content}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onGoManage(id)}
                      className="w-full text-left py-3.5 px-2 -mx-2 rounded-lg hover:bg-[var(--md-surface-container)]/75 dark:hover:bg-[var(--md-surface-container-high)]/60 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
                    >
                      {content}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
