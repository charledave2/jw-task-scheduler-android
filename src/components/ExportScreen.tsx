import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Download, Share2, ZoomIn, ZoomOut } from 'lucide-react';
import { LocalWorkspaceConfig, ScheduleData } from '../types';
import {
  exportWeeks,
  formatDateRangeShort,
  formatLocalDate,
  monthLabel,
  monthShortName,
  pad2,
  parseMonthKey,
  todayIso,
} from '../utils';
import { renderSchedulePosterDataUrl } from '../posterRenderer';
import { ModalDialog, ProgressIndicator, StatePanel } from './Ui';

export const ExportScreen: React.FC<{
  initialMonth: string;
  workspaceConfig: LocalWorkspaceConfig | null;
  currentData: ScheduleData | null;
  currentMonth: string | null;
  loadMonthForExport: (month: string) => Promise<ScheduleData>;
}> = ({ initialMonth, workspaceConfig, currentData, currentMonth, loadMonthForExport }) => {
  const [month, setMonth] = useState(initialMonth);
  const weeks = useMemo(() => exportWeeks(month), [month]);
  const [selectedWeekIso, setSelectedWeekIso] = useState<string>(() => {
    const today = todayIso();
    const match = exportWeeks(initialMonth).find(
      ([start, end]) => today >= formatLocalDate(start) && today <= formatLocalDate(end)
    );
    return formatLocalDate(match ? match[0] : exportWeeks(initialMonth)[0][0]);
  });

  const [exportData, setExportData] = useState<ScheduleData | null>(currentMonth === month ? currentData : null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => parseMonthKey(initialMonth).year);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const nextWeeks = exportWeeks(month);
    const today = todayIso();
    const match = nextWeeks.find(
      ([start, end]) => today >= formatLocalDate(start) && today <= formatLocalDate(end)
    );
    setSelectedWeekIso(formatLocalDate(match ? match[0] : nextWeeks[0][0]));
  }, [month]);

  useEffect(() => {
    let active = true;
    setLoadError(null);
    if (currentMonth === month && currentData) {
      setExportData(currentData);
      return;
    }
    loadMonthForExport(month)
      .then((res) => {
        if (active) setExportData(res);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Could not load this month.');
      });
    return () => {
      active = false;
    };
  }, [month, currentMonth, currentData, loadMonthForExport]);

  const chosenWeekIndex = Math.max(
    0,
    weeks.findIndex(([start]) => formatLocalDate(start) === selectedWeekIso)
  );
  const chosenWeek = weeks[chosenWeekIndex] ?? weeks[0];
  const weekStartIso = formatLocalDate(chosenWeek[0]);
  const weekEndIso = formatLocalDate(chosenWeek[1]);

  const selectedMeetings = useMemo(
    () =>
      (exportData?.meetings ?? [])
        .filter((m) => m.date.startsWith(month) && m.date >= weekStartIso && m.date <= weekEndIso)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [exportData, month, weekStartIso, weekEndIso]
  );

  const period = formatDateRangeShort(chosenWeek[0], chosenWeek[1], true);
  const posterDepartments = useMemo<Array<[string, string]>>(() => {
    if (!workspaceConfig) return [];
    return workspaceConfig.departments
      .filter(
        (d) =>
          d.active ||
          selectedMeetings.some((m) => m.slots.some((s) => s.department === d.id))
      )
      .map((d) => [d.id, d.label]);
  }, [workspaceConfig, selectedMeetings]);

  const congregation = exportData?.settings.name || 'Congregation';

  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  useEffect(() => {
    setZoom(1);
    if (!exportData) {
      setPosterUrl(null);
      return;
    }
    try {
      const url = renderSchedulePosterDataUrl(congregation, selectedMeetings, period, posterDepartments);
      setPosterUrl(url);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not render schedule image.');
      setPosterUrl(null);
    }
  }, [exportData, congregation, selectedMeetings, period, posterDepartments]);

  const handleDownload = () => {
    if (!posterUrl) return;
    const link = document.createElement('a');
    link.href = posterUrl;
    link.download = `Congregation-Schedule-${weekStartIso}.png`;
    link.click();
  };

  const handleShare = async () => {
    if (!posterUrl) return;
    if (navigator.share) {
      try {
        const res = await fetch(posterUrl);
        const blob = await res.blob();
        const file = new File([blob], `Congregation-Schedule-${weekStartIso}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: `${congregation} Schedule`, files: [file] });
          return;
        }
      } catch {
        // Fall through to download
      }
    }
    handleDownload();
  };

  return (
    <div className="flex flex-col flex-1 px-4 py-3 pb-6 gap-3 animate-page-enter">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setPickerYear(parseMonthKey(month).year);
            setMonthPickerOpen(true);
          }}
          className="text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[16px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container)] transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">Month</div>
            <div className="text-xs font-semibold text-[var(--md-on-surface)] truncate">
              {monthLabel(month, true)}
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setWeekPickerOpen(true)}
          className="text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[16px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container)] transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
              Week {chosenWeekIndex + 1}
            </div>
            <div className="text-xs font-semibold text-[var(--md-on-surface)] truncate tabular-nums">
              {formatDateRangeShort(chosenWeek[0], chosenWeek[1], false)}
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
        </button>
      </div>

      {loadError ? (
        <StatePanel icon="error" title="Schedule preview unavailable" description={loadError} isError />
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-[var(--md-on-surface)]">Preview</div>
              <div className="text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                Zoom {Math.round(zoom * 100)}%
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.25) * 100) / 100))}
                className="p-2 rounded-full hover:bg-[var(--md-surface-container)] disabled:opacity-35"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= 2.5}
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                className="p-2 rounded-full hover:bg-[var(--md-surface-container)] disabled:opacity-35"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={zoom <= 1}
                onClick={() => setZoom(1)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--md-primary)] disabled:opacity-35 hover:bg-[var(--md-secondary-container)]/50"
              >
                Fit
              </button>
            </div>
          </div>

          <div className="w-full h-[52vh] min-h-[260px] max-h-[540px] rounded-xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/50 overflow-auto flex items-start justify-center p-2">
            {!posterUrl ? (
              <div className="h-full flex items-center justify-center">
                <ProgressIndicator size={40} label="Preparing schedule preview" />
              </div>
            ) : (
              <img
                src={posterUrl}
                alt="Schedule poster preview"
                className="rounded shadow-sm transition-transform origin-top"
                style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? '100%' : 'none', height: 'auto' }}
              />
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={handleShare}
          disabled={!posterUrl || selectedMeetings.length === 0 || Boolean(loadError)}
          className="flex-1 min-w-[160px] h-13 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-40 hover:brightness-95 transition-all"
        >
          <Share2 className="w-4 h-4" />
          Share schedule
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={!posterUrl || selectedMeetings.length === 0 || Boolean(loadError)}
          className="h-13 px-6 rounded-full border border-[var(--md-outline)] text-[var(--md-on-surface)] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-40 hover:bg-[var(--md-surface-container)] transition-colors"
        >
          <Download className="w-4 h-4" />
          Download PNG
        </button>
      </div>

      <ModalDialog open={monthPickerOpen} onClose={() => setMonthPickerOpen(false)} maxWidth={380}>
        <div className="p-5 flex flex-col gap-3">
          <h3 className="text-xl font-bold text-[var(--md-on-surface)]">Choose month</h3>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPickerYear((y) => y - 1)}
              aria-label="Previous year"
              className="w-11 h-11 rounded-full inline-flex items-center justify-center hover:bg-[var(--md-surface-container)] text-[var(--md-primary)]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-base font-semibold tabular-nums">{pickerYear}</span>
            <button
              type="button"
              onClick={() => setPickerYear((y) => y + 1)}
              aria-label="Next year"
              className="w-11 h-11 rounded-full inline-flex items-center justify-center hover:bg-[var(--md-surface-container)] text-[var(--md-primary)]"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }, (_, idx) => {
              const key = `${pickerYear}-${pad2(idx + 1)}`;
              const active = key === month;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMonth(key);
                    setMonthPickerOpen(false);
                  }}
                  className={`h-11 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] border-[var(--md-primary)]'
                      : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)] hover:brightness-95'
                  }`}
                >
                  {monthShortName(pickerYear, idx)}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setMonthPickerOpen(false)}
              className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
            >
              Cancel
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog open={weekPickerOpen} onClose={() => setWeekPickerOpen(false)} maxWidth={400}>
        <div className="p-5 flex flex-col gap-2">
          <h3 className="text-xl font-bold text-[var(--md-on-surface)]">Choose a week</h3>
          <p className="text-xs text-[var(--md-on-surface-variant)] mb-1">{monthLabel(month)}</p>
          <div className="flex flex-col gap-1.5 max-h-[55vh] overflow-y-auto">
            {weeks.map(([start, end], index) => {
              const iso = formatLocalDate(start);
              const active = iso === selectedWeekIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setSelectedWeekIso(iso);
                    setWeekPickerOpen(false);
                  }}
                  className={`w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[var(--md-secondary-container)] border-[var(--md-primary)]/40 text-[var(--md-on-secondary-container)]'
                      : 'bg-[var(--md-surface-container)] border-[var(--md-outline-variant)] text-[var(--md-on-surface)]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">Week {index + 1}</div>
                    <div className="text-xs opacity-80 tabular-nums">
                      {formatDateRangeShort(start, end, true)}
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 text-[var(--md-primary)] shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setWeekPickerOpen(false)}
              className="px-4 py-2 rounded-full text-sm font-medium text-[var(--md-primary)]"
            >
              Cancel
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
