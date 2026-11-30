'use client';

import { useEffect, useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts';
import { EChartsView } from './charts/echarts-view';
import { SpotlightSurface } from './experience-primitives';
import { Icon } from './icons';
import { Avatar, Badge } from './ui';
import { fmt, fmtMoney } from '@/lib/calc';
import {
  buildDayReplay,
  listReplayCandidateDates,
  pickDefaultReplayDate,
} from '@/lib/next-evolution';
import type { TeamMember } from '@/lib/types';

export function DayReplayPanel({
  sellers,
  today,
}: {
  sellers: TeamMember[];
  today?: string;
}) {
  const candidateDates = useMemo(() => listReplayCandidateDates(sellers), [sellers]);
  const [selectedDate, setSelectedDate] = useState<string>(() => pickDefaultReplayDate(sellers, today));

  useEffect(() => {
    if (!candidateDates.includes(selectedDate) && candidateDates.length > 0) {
      setSelectedDate(pickDefaultReplayDate(sellers, today));
    }
  }, [candidateDates, selectedDate, sellers, today]);

  const report = useMemo(
    () => buildDayReplay({ sellers, dateIso: selectedDate }),
    [sellers, selectedDate],
  );

  const [scrubberIndex, setScrubberIndex] = useState<number>(Math.max(0, report.hoursTimeline.length - 1));
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setScrubberIndex(Math.max(0, report.hoursTimeline.length - 1));
    setPlaying(false);
  }, [selectedDate, report.hoursTimeline.length]);

  useEffect(() => {
    if (!playing || report.hoursTimeline.length === 0) return;
    const id = window.setInterval(() => {
      setScrubberIndex((idx) => {
        if (idx >= report.hoursTimeline.length - 1) {
          setPlaying(false);
          return idx;
        }
        return idx + 1;
      });
    }, 650);
    return () => window.clearInterval(id);
  }, [playing, report.hoursTimeline.length]);

  const visiblePoints = useMemo(() => {
    if (!report.hasHourlyTimestamps) return [];
    const endIdx = Math.max(0, Math.min(report.hoursTimeline.length - 1, scrubberIndex));
    return report.hoursTimeline.slice(0, endIdx + 1);
  }, [report.hasHourlyTimestamps, report.hoursTimeline, scrubberIndex]);

  const currentFrame = visiblePoints[visiblePoints.length - 1] || null;

  const chartOption = useMemo<EChartsCoreOption>(() => {
    const labels = report.hoursTimeline.map((p) => p.hourLabel);
    const activeSetLen = visiblePoints.length;
    const hourlySales = report.hoursTimeline.map((p, i) => (i < activeSetLen ? p.teamSales : null));
    const cumSales = report.hoursTimeline.map((p, i) => (i < activeSetLen ? p.teamCumSales : null));
    const cumTb = report.hoursTimeline.map((p, i) => (i < activeSetLen ? p.teamCumTb : null));

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(10, 16, 26, 0.94)',
        borderColor: 'rgba(85, 221, 224, 0.28)',
        textStyle: { color: '#EAF2FA', fontSize: 12 },
      },
      legend: { top: 0, textStyle: { color: '#9DB0C4', fontSize: 11 } },
      grid: { left: 42, right: 56, top: 38, bottom: 26 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: 'rgba(255,255,255,0.14)' } },
        axisLabel: { color: '#DCE7F3', fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Avtal',
          nameTextStyle: { color: '#8CA0B6', fontSize: 10 },
          splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
          axisLabel: { color: '#8CA0B6', fontSize: 11 },
        },
        {
          type: 'value',
          name: 'TB (kr)',
          nameTextStyle: { color: '#8CA0B6', fontSize: 10 },
          splitLine: { show: false },
          axisLabel: { color: '#4CE0B3', fontSize: 11 },
        },
      ],
      series: [
        {
          name: 'Avtal / timme',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: 'rgba(85, 221, 224, 0.55)', borderRadius: [4, 4, 0, 0] },
          data: hourlySales,
        },
        {
          name: 'Ackumulerade avtal',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          lineStyle: { color: '#55DDE0', width: 2.5 },
          itemStyle: { color: '#8CF5F7' },
          data: cumSales,
        },
        {
          name: 'TB-utveckling (kr)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 5,
          lineStyle: { color: '#4CE0B3', width: 2, type: 'dashed' },
          itemStyle: { color: '#4CE0B3' },
          data: cumTb,
        },
      ],
    };
  }, [report.hoursTimeline, visiblePoints.length]);

  return (
    <SpotlightSurface className="card ll-replay-card" ariaLabel="Day Replay">
      <div className="row-between" style={{ gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="ll-kicker aqua" style={{ margin: 0 }}>DAY REPLAY · HISTORISK TIMELINE</span>
            <Badge tone={report.hasHourlyTimestamps ? 'mint' : 'default'}>
              {report.hasHourlyTimestamps ? 'Verifierade HeroBase-tidsstämplar' : 'Endast dagssummor tillgängliga'}
            </Badge>
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
            Återspela arbetsdag timme för timme
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            {report.honestyNote}
          </p>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Välj datum för Day Replay"
          >
            {candidateDates.length > 0 ? (
              candidateDates.slice(0, 45).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))
            ) : (
              <option value={selectedDate}>{selectedDate}</option>
            )}
          </select>

          {report.hasHourlyTimestamps && report.hoursTimeline.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (scrubberIndex >= report.hoursTimeline.length - 1 && !playing) {
                  setScrubberIndex(0);
                }
                setPlaying((p) => !p);
              }}
            >
              <Icon name={playing ? 'pause' : 'play'} size={13} />
              {playing ? 'Pausa replay' : 'Spela upp dag'}
            </button>
          )}
        </div>
      </div>

      {/* Day Summary & Peak/Weak Highlights */}
      <div className="ll-replay-stats">
        <div className="ll-twin-stat">
          <span className="ll-kicker">Dagssumma avtal</span>
          <strong className="num">{fmt(report.totalSales)} st</strong>
          <span className="muted num">{report.totalCalls > 0 ? `${fmt(report.totalCalls)} samtal` : '—'}</span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker mint">Dagens TB</span>
          <strong className="num" style={{ color: 'var(--mint)' }}>{fmtMoney(report.totalTb)}</strong>
          <span className="muted num">
            {report.totalSales > 0 ? `${fmtMoney(Math.round(report.totalTb / report.totalSales))}/avtal` : '—'}
          </span>
        </div>
        <div className="ll-twin-stat highlight">
          <span className="ll-kicker aqua">Starkaste period</span>
          <strong className="num" style={{ color: 'var(--aqua-2)' }}>
            {report.strongestPeriod ? `${report.strongestPeriod.hourLabel} (${fmt(report.strongestPeriod.sales)} st)` : 'Saknar timdata'}
          </strong>
          <span className="muted num">
            {report.strongestPeriod ? `${fmt(report.strongestPeriod.calls)} samtal · ~${fmtMoney(report.strongestPeriod.estTb)}` : 'Kräver HeroBase timstämpel'}
          </span>
        </div>
        <div className="ll-twin-stat">
          <span className="ll-kicker">Svagaste aktiva period</span>
          <strong className="num">
            {report.weakestActivePeriod ? `${report.weakestActivePeriod.hourLabel} (${fmt(report.weakestActivePeriod.sales)} st)` : '—'}
          </strong>
          <span className="muted num">
            {report.weakestActivePeriod ? `${fmt(report.weakestActivePeriod.calls)} samtal` : 'Ej tillgängligt'}
          </span>
        </div>
      </div>

      {/* Interactive Timeline Chart + Scrubber when hourly timestamps exist */}
      {report.hasHourlyTimestamps && report.hoursTimeline.length > 0 ? (
        <div className="ll-replay-stage">
          <div className="row-between" style={{ gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 8 }}>
              <Badge tone="aqua">Tidpunkt: {currentFrame?.hourLabel || '—'}</Badge>
              {currentFrame && (
                <span className="num" style={{ fontSize: 12.5, color: 'var(--tx-2)' }}>
                  Hittills fram till {currentFrame.hourLabel}: <b>{fmt(currentFrame.teamCumSales)} avtal</b> · <b>{fmtMoney(currentFrame.teamCumTb)}</b>
                </span>
              )}
            </div>
            <div className="row" style={{ gap: 8, minWidth: 220, flex: '0 1 320px' }}>
              <input
                type="range"
                min={0}
                max={report.hoursTimeline.length - 1}
                step={1}
                value={scrubberIndex}
                onChange={(e) => {
                  setPlaying(false);
                  setScrubberIndex(Number(e.target.value));
                }}
                aria-label="Spola timme i Day Replay"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <EChartsView option={chartOption} height={260} ariaLabel={`Day Replay timkurva för ${report.dateIso}`} />
        </div>
      ) : (
        <div className="ll-info-box" style={{ marginTop: 12, fontSize: 13 }}>
          <strong>Ingen påhittad timhistorik visas:</strong>{' '}
          {report.hasAnyEntries
            ? `För ${report.dateIso} finns verifierade dagsresultat (${fmt(report.totalSales)} sälj, ${fmtMoney(report.totalTb)}), men HeroBase03-tidsstämplar per timme saknas för detta datum. Välj ett datum med HeroBase-timdata eller synka HeroBase03 i Konto.`
            : `Inga dagsregistreringar finns för ${report.dateIso}.`}
        </div>
      )}

      {/* Seller-by-seller side-by-side comparison */}
      {report.sellerSummaries.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <span className="ll-kicker">Säljare jämfört · {report.dateLabel}</span>
          <div className="ll-replay-sellers">
            {report.sellerSummaries.map((s) => (
              <div key={s.username} className="ll-twin-seller-card">
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <Avatar name={s.displayName} role="seller" size="sm" />
                    <div>
                      <strong style={{ fontSize: 13.5 }}>{s.displayName}</strong>
                      <div className="muted num" style={{ fontSize: 11.5 }}>
                        {s.hours != null ? `${s.hours}h arbetat` : 'Timmar ej loggade'}
                      </div>
                    </div>
                  </div>
                  <Badge tone="aqua">{fmt(s.sales)} avtal</Badge>
                </div>
                <div className="row-between num" style={{ fontSize: 12.5 }}>
                  <span style={{ color: 'var(--mint)', fontWeight: 600 }}>{fmtMoney(s.tb)} TB</span>
                  <span className="muted">{s.avgTbPerSale != null ? `${fmtMoney(s.avgTbPerSale)}/avtal` : '—'}</span>
                </div>
                <div className="row-between num muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                  <span>Topp: {s.peakHour ? `${s.peakHour} (${s.peakHourSales} st)` : '—'}</span>
                  <span>Lägst: {s.slowestActiveHour ? `${s.slowestActiveHour} (${s.slowestHourSales} st)` : '—'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </SpotlightSurface>
  );
}
