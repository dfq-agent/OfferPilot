'use client';

import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';

export interface CalendarAppItem {
  id: string;
  company: string;
  role: string;
  city: string;
  channel: string;
  status: 'planned' | 'applied' | 'read' | 'written_test' | 'interview' | 'offer' | 'rejected';
  appliedAt: string | null;
  updatedAt: string;
  deadline: string;
  noWrittenTest: boolean;
  applyUrl?: string;
}

interface CalendarEvent {
  dateKey: string; // YYYY-MM-DD
  kind: 'deadline' | 'written_test' | 'interview' | 'offer' | 'applied';
  label: string;
  app: CalendarAppItem;
}

const KIND_STYLE: Record<CalendarEvent['kind'], { pill: string; dot: string; name: string }> = {
  deadline: {
    pill: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
    dot: 'bg-rose-500',
    name: '截止投递',
  },
  written_test: {
    pill: 'bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-200',
    dot: 'bg-purple-500',
    name: '待笔试',
  },
  interview: {
    pill: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200',
    dot: 'bg-blue-500',
    name: '已约面',
  },
  offer: {
    pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
    dot: 'bg-emerald-500',
    name: '已拿 Offer',
  },
  applied: {
    pill: 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]',
    dot: 'bg-[#0F3D2E] dark:bg-[#9DE0C3]',
    name: '投递日',
  },
};

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ApplicationCalendar({ apps }: { apps: CalendarAppItem[] }) {
  const today = new Date();
  const todayKey = toDateKey(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    const push = (ev: CalendarEvent) => {
      const list = map.get(ev.dateKey) || [];
      list.push(ev);
      map.set(ev.dateKey, list);
    };

    for (const app of apps) {
      if (app.deadline && /^\d{4}-\d{2}-\d{2}$/.test(app.deadline)) {
        push({
          dateKey: app.deadline,
          kind: 'deadline',
          label: `截止 · ${app.company}`,
          app,
        });
      }
      const actionDate = (app.appliedAt || app.updatedAt || '').slice(0, 10);
      if (actionDate && /^\d{4}-\d{2}-\d{2}$/.test(actionDate)) {
        if (app.status === 'offer') {
          push({ dateKey: actionDate, kind: 'offer', label: `Offer · ${app.company}`, app });
        } else if (app.status === 'interview') {
          push({ dateKey: actionDate, kind: 'interview', label: `面试 · ${app.company}`, app });
        } else if (app.status === 'written_test') {
          push({ dateKey: actionDate, kind: 'written_test', label: `笔试 · ${app.company}`, app });
        } else if (app.appliedAt) {
          push({ dateKey: actionDate, kind: 'applied', label: `已投 · ${app.company}`, app });
        }
      }
    }
    return map;
  }, [apps]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday-first offset: Sun(0) -> 6, Mon(1) -> 0
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateKey: null, dayNum: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedEvents = eventsByDate.get(selectedDateKey) || [];

  const upcomingDeadlines = useMemo(() => {
    return apps
      .filter((a) => a.deadline && a.deadline >= todayKey && a.status !== 'rejected' && a.status !== 'offer')
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 6);
  }, [apps, todayKey]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {/* 左侧 2 列：月历视图 */}
      <div className="minimal-card space-y-4 rounded-2xl p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-[#0F3D2E] dark:text-[#9DE0C3]" />
            <h2 className="text-base font-bold text-[#14261E] dark:text-white">
              {viewYear} 年 {viewMonth + 1} 月 · 投递台历
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              className="minimal-btn-secondary rounded-lg p-1.5"
              title="上个月"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setSelectedDateKey(todayKey);
              }}
              className="minimal-btn-secondary rounded-lg px-3 py-1 text-xs font-semibold"
            >
              回到今天
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              className="minimal-btn-secondary rounded-lg p-1.5"
              title="下个月"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 图例 */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#65786E] dark:text-[#889E94]">
          {(Object.entries(KIND_STYLE) as Array<[CalendarEvent['kind'], typeof KIND_STYLE.deadline]>).map(
            ([k, v]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${v.dot}`} />
                {v.name}
              </span>
            )
          )}
        </div>

        {/* 星期头 */}
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-[#65786E] dark:text-[#889E94]">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              周{w}
            </div>
          ))}
        </div>

        {/* 日期格子 */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateKey) {
              return <div key={`empty-${idx}`} className="min-h-[74px] rounded-xl bg-[#F7F6F1]/50 dark:bg-[#0F1A16]/40" />;
            }
            const dayEvents = eventsByDate.get(cell.dateKey) || [];
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDateKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(cell.dateKey!)}
                className={`flex min-h-[74px] flex-col items-start rounded-xl border p-1.5 text-left transition ${
                  isSelected
                    ? 'border-[#0F3D2E] bg-[#EBF4F0]/80 ring-1 ring-[#0F3D2E]/30 dark:border-[#26916D] dark:bg-[#17362B]'
                    : isToday
                    ? 'border-[#CBE0D5] bg-[#F4F9F6] dark:border-[#1F7A5C]/40 dark:bg-[#13251F]'
                    : 'border-[#E5E3DA] bg-white hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#121E1A]'
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                    isToday
                      ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C]'
                      : 'text-[#14261E] dark:text-[#E9F1ED]'
                  }`}
                >
                  {cell.dayNum}
                </span>
                <div className="mt-1 w-full space-y-0.5 overflow-hidden">
                  {dayEvents.slice(0, 2).map((ev, i) => (
                    <div
                      key={`${ev.app.id}-${ev.kind}-${i}`}
                      className={`truncate rounded px-1 py-0.5 text-[10px] font-semibold leading-tight ${KIND_STYLE[ev.kind].pill}`}
                    >
                      {ev.label}
                    </div>
                  ))}
                  {dayEvents.length > 2 && (
                    <div className="text-[10px] font-semibold text-[#65786E] dark:text-[#889E94]">
                      +{dayEvents.length - 2} 项
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 右侧 1 列：选中日期详情 + 近期截止提醒 */}
      <div className="space-y-4">
        <div className="minimal-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#14261E] dark:text-white">
              {selectedDateKey} 当日日程
            </h3>
            <span className="rounded-full bg-[#F1EFE8] px-2 py-0.5 text-xs font-bold text-[#3D5248] dark:bg-[#182823] dark:text-[#C5D4CD]">
              {selectedEvents.length} 项
            </span>
          </div>

          {selectedEvents.length === 0 ? (
            <p className="rounded-xl bg-[#F7F6F1] p-4 text-xs leading-relaxed text-[#65786E] dark:bg-[#14221D] dark:text-[#889E94]">
              这一天暂时没有安排截止日期、笔试或面试。你可以在「投递看板」里给岗位加上截止日期，台历会自动高亮提醒。
            </p>
          ) : (
            <div className="space-y-2.5">
              {selectedEvents.map((ev, idx) => (
                <div
                  key={`${ev.app.id}-${idx}`}
                  className="rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-3 text-xs dark:border-[#20362F] dark:bg-[#14221D]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${KIND_STYLE[ev.kind].pill}`}>
                      {KIND_STYLE[ev.kind].name}
                    </span>
                    {ev.app.applyUrl && (
                      <a
                        href={ev.app.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                      >
                        直投页 <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-1.5 font-bold text-[#14261E] dark:text-white">
                    {ev.app.company} · {ev.app.role}
                  </div>
                  <div className="mt-0.5 text-[#65786E] dark:text-[#889E94]">
                    {ev.app.channel}
                    {ev.app.city ? ` · ${ev.app.city}` : ''}
                    {ev.app.noWrittenTest ? ' · 免笔试' : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="minimal-card space-y-3 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-[#14261E] dark:text-white">
            ⏰ 即将截止岗位提醒
          </h3>
          {upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-[#65786E] dark:text-[#889E94]">
              暂无设置了未来截止日期的未完成投递。
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingDeadlines.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E3DA] bg-white px-3 py-2 text-xs dark:border-[#20362F] dark:bg-[#121E1A]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#14261E] dark:text-white">
                      {app.company} · {app.role}
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                    截止 {app.deadline.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
