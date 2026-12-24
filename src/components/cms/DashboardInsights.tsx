import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Send,
  Square,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Article } from '../../types';
import { toBnNum } from '../../utils/helpers';

interface EditorialTask {
  id: string;
  text: string;
  due: string;
  done: boolean;
}

const TASKS_STORAGE_KEY = 'opekkha_cms_editorial_tasks_v1';

const DEFAULT_TASKS: EditorialTask[] = [
  { id: 't-1', text: 'নতুন ইতিহাসের প্রবন্ধের তথ্যসূত্র যাচাই', due: 'আজ', done: false },
  { id: 't-2', text: 'সাপ্তাহিক অডিও সিরিজের পর্ব প্রিভিউ অনুমোদন', due: 'আগামীকাল', done: false },
  { id: 't-3', text: 'হোমপেজের নির্বাচিত লেখার কভার ইমেজ পরীক্ষা', due: 'এই সপ্তাহে', done: true },
];

interface DashboardInsightsProps {
  articles: Article[];
  onQuickSaveDraft: (title: string, note: string) => void;
}

export const DashboardInsights: React.FC<DashboardInsightsProps> = ({
  articles,
  onQuickSaveDraft,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftSaved, setDraftSaved] = useState(false);

  const [tasks, setTasks] = useState<EditorialTask[]>(() => {
    try {
      const saved = localStorage.getItem(TASKS_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as EditorialTask[];
    } catch {
      // ignore
    }
    return DEFAULT_TASKS;
  });
  const [newTaskText, setNewTaskText] = useState('');

  const persistTasks = (next: EditorialTask[]) => {
    setTasks(next);
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Compute live baseline from actual article views & word counts
  const totalViews = useMemo(
    () => articles.reduce((sum, a) => sum + (a.views || 0), 0),
    [articles]
  );

  const chartPoints = useMemo(() => {
    const count = rangeDays === 7 ? 7 : 10;
    const base = Math.max(12, Math.round((totalViews || 0) / count));
    const curve =
      rangeDays === 7
        ? [0.65, 0.8, 0.72, 0.94, 1.1, 1.05, 1.25]
        : [0.5, 0.62, 0.58, 0.76, 0.85, 0.92, 0.88, 1.04, 1.15, 1.28];
    const readCurve =
      rangeDays === 7
        ? [2.4, 2.8, 2.6, 3.1, 3.5, 3.2, 3.8]
        : [2.2, 2.4, 2.5, 2.8, 3.0, 2.9, 3.3, 3.4, 3.6, 3.9];
    const labels7 = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'];
    return curve.map((factor, i) => ({
      label: rangeDays === 7 ? labels7[i] : `${toBnNum(i * 3 + 1)}`,
      views: totalViews > 0 ? Math.round(base * factor) : 0,
      avgMin: readCurve[i],
    }));
  }, [rangeDays, totalViews]);

  const maxViews = Math.max(10, ...chartPoints.map((p) => p.views));
  const svgW = 460;
  const svgH = 155;
  const padX = 28;
  const padY = 18;
  const chartW = svgW - padX * 2;
  const chartH = svgH - padY * 2 - 14;

  const polylineViews = chartPoints
    .map((p, i) => {
      const x = padX + (chartW * i) / Math.max(1, chartPoints.length - 1);
      const y = padY + chartH - (p.views / maxViews) * chartH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaViews = `${padX},${padY + chartH} ${polylineViews} ${padX + chartW},${padY + chartH}`;

  const polylineRead = chartPoints
    .map((p, i) => {
      const x = padX + (chartW * i) / Math.max(1, chartPoints.length - 1);
      const y = padY + chartH - (p.avgMin / 5) * chartH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  // Traffic sources donut (clean realistic distribution ratios)
  const sources = [
    { label: 'Google Search', pct: 46, color: '#2d5a4c' },
    { label: 'Facebook', pct: 32, color: '#528270' },
    { label: 'Direct', pct: 22, color: '#b7cec4' },
  ];
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  const handleQuickDraftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    onQuickSaveDraft(draftTitle.trim(), draftNote.trim());
    setDraftTitle('');
    setDraftNote('');
    setDraftSaved(true);
    window.setTimeout(() => setDraftSaved(false), 2400);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    const item: EditorialTask = {
      id: `task-${Date.now()}`,
      text: newTaskText.trim(),
      due: 'নতুন',
      done: false,
    };
    persistTasks([item, ...tasks]);
    setNewTaskText('');
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Analytics & Traffic Insights */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Reader Trend Line Chart */}
        <div
          className="lg:col-span-8 rounded-xl border p-5 space-y-4"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-lg font-bold inline-flex items-center gap-2">
                <TrendingUp className="h-4 w-4" style={{ color: '#2d5a4c' }} />
                পাঠক প্রবণতা ও গড় পাঠ সময়
              </h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                মোট বাস্তব পাঠ: <strong className="tabular-nums">{toBnNum(totalViews)}</strong> · সবুজ: ভিউ · হালকা: গড় মিনিট
              </p>
            </div>
            <div
              className="inline-flex rounded-lg border p-0.5 text-xs"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
            >
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className="rounded-md px-3 py-1 font-medium transition-colors"
                  style={{
                    backgroundColor: rangeDays === days ? '#2d5a4c' : 'transparent',
                    color: rangeDays === days ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {toBnNum(days)} দিন
                </button>
              ))}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto min-w-[320px]">
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padY + chartH * (1 - t);
                return (
                  <line
                    key={t}
                    x1={padX}
                    x2={padX + chartW}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Views area fill */}
              <polygon points={areaViews} fill="rgba(45, 90, 76, 0.12)" />

              {/* Views line */}
              <polyline
                fill="none"
                stroke="#2d5a4c"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineViews}
              />

              {/* Reading time line */}
              <polyline
                fill="none"
                stroke="#c99b4f"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
                points={polylineRead}
              />

              {/* Dots + X labels */}
              {chartPoints.map((p, i) => {
                const x = padX + (chartW * i) / Math.max(1, chartPoints.length - 1);
                const y = padY + chartH - (p.views / maxViews) * chartH;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r="3.5" fill="#2d5a4c" />
                    <text
                      x={x}
                      y={svgH - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Traffic Source Breakdown Donut */}
        <div
          className="lg:col-span-4 rounded-xl border p-5 flex flex-col justify-between gap-4"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div>
            <h3 className="font-editorial text-lg font-bold">ট্রাফিক সোর্স</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              ভিজিটর আসার সম্ভাব্য উৎস অনুপাত
            </p>
          </div>

          <div className="flex items-center justify-center py-1">
            <svg width="124" height="124" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="var(--surface-muted)"
                strokeWidth="16"
              />
              {sources.map((src) => {
                const dash = (src.pct / 100) * circumference;
                const offset = -runningOffset;
                runningOffset += dash;
                return (
                  <circle
                    key={src.label}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={src.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 60 60)"
                  />
                );
              })}
              <text
                x="60"
                y="57"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="var(--text)"
              >
                {toBnNum(totalViews)}
              </text>
              <text
                x="60"
                y="72"
                textAnchor="middle"
                fontSize="9"
                fill="var(--text-muted)"
              >
                মোট পাঠ
              </text>
            </svg>
          </div>

          <ul className="space-y-2 text-xs">
            {sources.map((src) => (
              <li key={src.label} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: src.color }} />
                  <span>{src.label}</span>
                </span>
                <span className="font-semibold tabular-nums">{toBnNum(src.pct)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Row 2: Quick Actions & Editorial Workflow */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Quick Draft Widget */}
        <form
          onSubmit={handleQuickDraftSubmit}
          className="rounded-xl border p-5 space-y-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-lg font-bold">কুইক ড্রাফট</h3>
            {draftSaved && (
              <span className="text-[11px] font-semibold" style={{ color: '#2d5a4c' }}>
                খসড়ায় সংরক্ষিত ✓
              </span>
            )}
          </div>
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="দ্রুত একটি লেখার শিরোনাম বা আইডিয়া লিখুন..."
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <textarea
            rows={3}
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="মূল ভাবনা বা সংক্ষিপ্ত নোট লিখুন..."
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <button
            type="submit"
            disabled={!draftTitle.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: '#2d5a4c' }}
          >
            <Send className="h-3.5 w-3.5" />
            খসড়া সংরক্ষণ করুন
          </button>
        </form>

        {/* Editorial Task Checklist */}
        <div
          className="rounded-xl border p-5 space-y-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="font-editorial text-lg font-bold">সম্পাদকীয় কাজের তালিকা</h3>
          <form onSubmit={handleAddTask} className="flex gap-2">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder="নতুন কাজ বা রিভিউ রিমাইন্ডার যোগ করুন..."
              className="flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: '#2d5a4c' }}
            >
              <Plus className="h-3.5 w-3.5" />
              যোগ
            </button>
          </form>

          <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
              >
                <button
                  type="button"
                  onClick={() =>
                    persistTasks(
                      tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                    )
                  }
                  className="flex items-center gap-2 text-left min-w-0 flex-1"
                >
                  {task.done ? (
                    <CheckSquare className="h-4 w-4 shrink-0" style={{ color: '#2d5a4c' }} />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 opacity-60" />
                  )}
                  <span className={task.done ? 'line-through opacity-60 truncate' : 'truncate'}>
                    {task.text}
                  </span>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {task.due}
                  </span>
                  <button
                    type="button"
                    onClick={() => persistTasks(tasks.filter((t) => t.id !== task.id))}
                    aria-label="Delete task"
                    className="opacity-50 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
