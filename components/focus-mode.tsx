'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Icon } from './icons';
import { SmartDayPlannerCard } from './smart-day-planner';
import { Badge } from './ui';
import { CommandOrb3D } from './three/command-orb';
import { f1, fmt, fmtMoney, pct } from '@/lib/calc';

export type FocusModeProps = {
  displayName: string;
  today: string;
  isSeller: boolean;
  dailySalesTarget: number;
  dailyTbTarget: number;
  todaySales: number;
  todayTb: number;
  todayHours: number;
  plannedTodayHours: number | null;
  monthWorkedHours: number;
  monthPlannedHours: number | null;
  monthRemainingPlannedHours: number | null;
  hoursSourceLabel: string;
  monthlyRemainingDays: number;
  monthlyNeedPerDay: number | null;
  historicalSalesPerHour?: number | null;
  historicalCallsPerSale?: number | null;
  historicalAvgTb?: number | null;
  quietMotion: boolean;
  soundEnabled: boolean;
  plussing?: boolean;
  onQuickPlus?: () => void;
  onOpenRegister?: () => void;
  onExit: () => void;
};

export function FocusModeView({
  displayName,
  today,
  isSeller,
  dailySalesTarget,
  dailyTbTarget,
  todaySales,
  todayTb,
  todayHours,
  plannedTodayHours,
  monthWorkedHours,
  monthPlannedHours,
  monthRemainingPlannedHours,
  hoursSourceLabel,
  monthlyRemainingDays,
  monthlyNeedPerDay,
  historicalSalesPerHour = null,
  historicalCallsPerSale = null,
  historicalAvgTb = null,
  quietMotion,
  soundEnabled,
  plussing = false,
  onQuickPlus,
  onOpenRegister,
  onExit,
}: FocusModeProps) {
  const safeTarget = Math.max(1, dailySalesTarget);
  const safeTbTarget = Math.max(100, dailyTbTarget);
  const remainingSales = Math.max(0, safeTarget - todaySales);
  const salesPct = Math.min(100, pct(todaySales, safeTarget));
  const tbPct = Math.min(100, pct(todayTb, safeTbTarget));
  const todayAvgTb = todaySales > 0 ? Math.round(todayTb / todaySales) : null;

  const targetDayHours = plannedTodayHours != null && plannedTodayHours > 0 ? plannedTodayHours : 7.5;
  const remainingTodayHours = Math.max(0, Math.round((targetDayHours - todayHours) * 10) / 10);
  const requiredPerHourToday =
    remainingSales === 0
      ? 0
      : remainingTodayHours > 0.2
        ? Math.round((remainingSales / remainingTodayHours) * 10) / 10
        : null;

  // Bonus feature: Built-in Call Sprint Timer (Pomodoro dial block)
  const [sprintMinutes, setSprintMinutes] = useState<25 | 45>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (soundEnabled && typeof window !== 'undefined') {
            try {
              const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
              if (Ctx) {
                const ctx = new Ctx();
                const now = ctx.currentTime;
                [523.25, 659.25].forEach((freq, idx) => {
                  const osc = ctx.createOscillator();
                  const gain = ctx.createGain();
                  osc.frequency.value = freq;
                  osc.type = 'sine';
                  gain.gain.setValueAtTime(0.001, now + idx * 0.14);
                  gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.02);
                  gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.26);
                  osc.connect(gain);
                  gain.connect(ctx.destination);
                  osc.start(now + idx * 0.14);
                  osc.stop(now + idx * 0.14 + 0.28);
                });
                window.setTimeout(() => {
                  try { void ctx.close(); } catch {}
                }, 600);
              }
            } catch {}
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [timerRunning, soundEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('.modal-backdrop, .ll-ask-backdrop, .palette-backdrop')) return;
      onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  // SVG dual-ring geometry
  const outerR = 112;
  const outerC = 2 * Math.PI * outerR;
  const outerOffset = outerC - (salesPct / 100) * outerC;

  const innerR = 88;
  const innerC = 2 * Math.PI * innerR;
  const innerOffset = innerC - (tbPct / 100) * innerC;

  return (
    <motion.section
      className="ll-focus-stage"
      aria-label="Focus Mode — Personlig arbetsstation"
      initial={quietMotion ? false : { opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: quietMotion ? 0 : 0.25 }}
    >
      {/* Top workstation header */}
      <header className="ll-focus-top">
        <div>
          <div className="ll-kicker aqua num">
            <span className="live-dot aqua" />
            FOCUS MODE · ARBETSSTATION · {today}
          </div>
          <h1 className="ll-focus-heading">Fokusläge · {displayName}</h1>
        </div>

        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {isSeller && onQuickPlus && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onQuickPlus}
              disabled={plussing}
            >
              <Icon name="zap" size={14} /> +1 sälj
            </button>
          )}
          {isSeller && onOpenRegister && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenRegister}>
              <Icon name="edit" size={14} /> Logga pass
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm ll-focus-exit-btn"
            onClick={onExit}
            aria-label="Lämna Focus Mode"
          >
            <Icon name="minimize" size={14} /> Lämna Focus Mode
          </button>
        </div>
      </header>

      {/* Central Visual Progress Stage */}
      <div className="ll-focus-center-grid">
        <div className="card ll-focus-ring-card">
          <div className="ll-focus-ring-wrap">
            <svg viewBox="0 0 264 264" className="ll-focus-svg" role="img" aria-label={`Dagens progress: ${salesPct}% av säljmål, ${tbPct}% av TB-mål`}>
              <defs>
                <linearGradient id="focusAquaGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#55DDE0" />
                  <stop offset="100%" stopColor="#8CF5F7" />
                </linearGradient>
                <linearGradient id="focusMintGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#4CE0B3" />
                  <stop offset="100%" stopColor="#55DDE0" />
                </linearGradient>
              </defs>

              <circle cx="132" cy="132" r={outerR} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
              <circle
                cx="132"
                cy="132"
                r={outerR}
                fill="none"
                stroke="url(#focusAquaGrad)"
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={outerC}
                strokeDashoffset={outerOffset}
                transform="rotate(-90 132 132)"
                className="ll-focus-ring-stroke"
              />

              <circle cx="132" cy="132" r={innerR} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="9" />
              <circle
                cx="132"
                cy="132"
                r={innerR}
                fill="none"
                stroke="url(#focusMintGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={innerC}
                strokeDashoffset={innerOffset}
                transform="rotate(-90 132 132)"
                className="ll-focus-ring-stroke"
              />
            </svg>

            <div className="ll-focus-ring-center">
              <span className="ll-kicker aqua" style={{ marginBottom: 4 }}>DAGENS PROGRESS</span>
              <div className="ll-focus-big-num num">
                {fmt(todaySales)}
                <span className="ll-focus-big-denom">/{fmt(safeTarget)}</span>
              </div>
              <div className="ll-focus-ring-sub num">
                {salesPct}% mål · {fmtMoney(todayTb)}
              </div>
              <Badge tone={remainingSales === 0 ? 'mint' : 'aqua'}>
                {remainingSales === 0 ? 'Dagsmål nått!' : `${fmt(remainingSales)} avtal kvar`}
              </Badge>
            </div>
          </div>

          <div className="ll-focus-legend">
            <span><i className="dot aqua" /> Avtal idag ({salesPct}%)</span>
            <span><i className="dot mint" /> TB idag ({tbPct}%)</span>
          </div>
          {todayAvgTb != null && (
            <div className="muted num" style={{ fontSize: 12 }}>
              Snitt-TB idag: <b style={{ color: 'var(--ice)' }}>{fmtMoney(todayAvgTb)}/avtal</b>
            </div>
          )}
        </div>

        {/* Right Cockpit: Focus Metrics + Call Sprint Timer + Ambient 3D Core */}
        <div className="stack" style={{ gap: 16 }}>
          <div className="ll-focus-kpi-grid">
            <div className="card ll-focus-kpi">
              <span className="ll-kicker">Dagens mål</span>
              <strong className="num">{fmt(safeTarget)} avtal</strong>
              <span className="muted num">{fmtMoney(safeTbTarget)} TB</span>
            </div>

            <div className="card ll-focus-kpi">
              <span className="ll-kicker aqua">Uppnådda avtal</span>
              <strong className="num" style={{ color: 'var(--aqua-2)' }}>{fmt(todaySales)} st</strong>
              <span className="muted num">{salesPct}% av dagsmål</span>
            </div>

            <div className="card ll-focus-kpi">
              <span className="ll-kicker">Återstående avtal</span>
              <strong className="num">{fmt(remainingSales)} st</strong>
              <span className="muted num">
                {remainingSales === 0 ? 'Klart för idag!' : 'Kvar till dagsmål'}
              </span>
            </div>

            <div className="card ll-focus-kpi">
              <span className="ll-kicker mint">Dagens TB</span>
              <strong className="num" style={{ color: 'var(--mint)' }}>{fmtMoney(todayTb)}</strong>
              <span className="muted num">{tbPct}% av TB-mål</span>
            </div>

            <div className="card ll-focus-kpi">
              <span className="ll-kicker ice">Nödvändig takt</span>
              <strong className="num">
                {remainingSales === 0
                  ? '0,0 /h'
                  : requiredPerHourToday != null
                    ? `${f1(requiredPerHourToday)} /h`
                    : monthlyNeedPerDay != null
                      ? `${f1(monthlyNeedPerDay)} /dag`
                      : `${fmt(remainingSales)} kvar`}
              </strong>
              <span className="muted num">
                {monthlyNeedPerDay != null
                  ? `Månadskrav: ${f1(monthlyNeedPerDay)}/dag (${fmt(monthlyRemainingDays)} dgr)`
                  : 'Baserat på dagens mål'}
              </span>
            </div>

            <div className="card ll-focus-kpi">
              <span className="ll-kicker">Arbetade / Kvar timmar</span>
              <strong className="num">
                {f1(todayHours)}h <span className="muted" style={{ fontWeight: 400 }}>/ {f1(remainingTodayHours)}h kvar</span>
              </strong>
              <span className="muted num" title={hoursSourceLabel}>
                Månad: {f1(monthWorkedHours)}h
                {monthPlannedHours != null && monthRemainingPlannedHours != null
                  ? ` · ${f1(monthRemainingPlannedHours)}h av ${f1(monthPlannedHours)}h kvar`
                  : ''}
              </span>
            </div>
          </div>

          {/* Bonus Call Sprint Timer + Subtle 3D Pulse */}
          <div className="card ll-focus-sprint-card">
            <div className="row-between" style={{ gap: 14, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 14 }}>
                <div className="ll-focus-orb-mini">
                  <CommandOrb3D quiet={quietMotion} score={salesPct} size={68} />
                </div>
                <div>
                  <span className="ll-kicker aqua">SAMTALSBLOCK · FOCUS SPRINT</span>
                  <div className="ll-focus-timer num">
                    {mins}:{secs}
                  </div>
                  <span className="muted" style={{ fontSize: 12 }}>
                    Obruten ringtid · tryck Esc när som helst för att återgå
                  </span>
                </div>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-xs ${sprintMinutes === 25 ? 'on-aqua' : 'btn-ghost'}`}
                  onClick={() => {
                    setTimerRunning(false);
                    setSprintMinutes(25);
                    setSecondsLeft(25 * 60);
                  }}
                >
                  25m
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${sprintMinutes === 45 ? 'on-aqua' : 'btn-ghost'}`}
                  onClick={() => {
                    setTimerRunning(false);
                    setSprintMinutes(45);
                    setSecondsLeft(45 * 60);
                  }}
                >
                  45m
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    if (!timerRunning && secondsLeft <= 0) {
                      setSecondsLeft(sprintMinutes * 60);
                    }
                    setTimerRunning((r) => !r);
                  }}
                >
                  <Icon name={timerRunning ? 'pause' : 'play'} size={13} />
                  {timerRunning ? 'Pausa block' : 'Starta block'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(sprintMinutes * 60);
                  }}
                  aria-label="Återställ timer"
                >
                  <Icon name="reset" size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isSeller && (
        <div style={{ marginTop: 14 }}>
          <SmartDayPlannerCard
            dailySalesGoal={safeTarget}
            dailyTbGoal={safeTbTarget}
            todaySales={todaySales}
            todayTb={todayTb}
            historicalSalesPerHour={historicalSalesPerHour}
            historicalCallsPerSale={historicalCallsPerSale}
            historicalAvgTb={historicalAvgTb}
            compact
          />
        </div>
      )}
    </motion.section>
  );
}
