'use client';

import { useState } from 'react';
import { SpotlightSurface } from './experience-primitives';
import { Icon } from './icons';
import { Badge, Progress } from './ui';
import { f1, fmt, fmtMoney } from '@/lib/calc';
import type { OperationsIntelligencePack } from '@/lib/next-evolution';

export function OperationsHubPanel({
  pack,
  isManager,
  targetTb,
  onToast,
}: {
  pack: OperationsIntelligencePack;
  isManager: boolean;
  targetTb: number;
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info') => void;
}) {
  const [sendingChat, setSendingChat] = useState(false);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} kopierad!`);
    } catch {
      onToast('Kunde inte kopiera automatiskt.', 'err');
    }
  }

  async function postStandupToChat() {
    setSendingChat(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'send', body: pack.morningStandupText }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Kunde inte posta till Gruppchatt.');
      onToast('Morgonbrief skickad till Gruppchatten!');
    } catch (e: any) {
      onToast(e?.message || 'Kunde inte skicka till chatten.', 'err');
    } finally {
      setSendingChat(false);
    }
  }

  const healthTone =
    pack.executiveScorecard.overallHealth === 'Grön'
      ? 'mint'
      : pack.executiveScorecard.overallHealth === 'Bevaka'
        ? 'gold'
        : 'red';

  return (
    <div className="stack" style={{ gap: 18 }}>
      {/* Executive Scorecard + Morning Brief + EOD Recap */}
      <SpotlightSurface className="card ll-ops-card" ariaLabel="Exekutiv Briefing & Automatisering">
        <div className="row-between" style={{ gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <div>
            <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="ll-kicker aqua" style={{ margin: 0 }}>AUTOMATION &amp; CRM INTELLIGENCE SUITE</span>
              <Badge tone={healthTone}>Hälsa: {pack.executiveScorecard.overallHealth}</Badge>
              {pack.executiveScorecard.forecastRiskRatioPct != null && (
                <Badge tone="aqua">Prognostäckning {pack.executiveScorecard.forecastRiskRatioPct}%</Badge>
              )}
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
              Snabbare beslut &amp; automatiserad vardagsanalys
            </h2>
            <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {pack.executiveScorecard.quotaCliffDateNote}
            </p>
          </div>
        </div>

        <div className="grid g-2">
          {/* Morning Brief + 1-click Chat post */}
          <div className="ll-ops-box">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="ll-kicker aqua">Morgonbrief · Redo att dela</span>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => void copyText(pack.morningStandupText, 'Morgonbrief')}
                >
                  <Icon name="copy" size={12} /> Kopiera
                </button>
                {isManager && (
                  <button
                    type="button"
                    className="btn btn-xs btn-primary"
                    disabled={sendingChat}
                    onClick={() => void postStandupToChat()}
                  >
                    <Icon name="send" size={12} /> {sendingChat ? 'Skickar…' : 'Posta i Chatt'}
                  </button>
                )}
              </div>
            </div>
            <pre className="ll-ops-pre">{pack.morningStandupText}</pre>
          </div>

          {/* EOD Recap + Consistency Score */}
          <div className="ll-ops-box">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="ll-kicker mint">Dagsavstämning &amp; Rytmhälsa</span>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => void copyText(pack.eodRecapText, 'Dagsavstämning')}
              >
                <Icon name="copy" size={12} /> Kopiera
              </button>
            </div>
            <pre className="ll-ops-pre" style={{ marginBottom: 10 }}>{pack.eodRecapText}</pre>
            <div className="ll-ops-mini-bar">
              <div className="row-between" style={{ fontSize: 12, marginBottom: 4 }}>
                <span>Konsistensindex: <b>{pack.consistencyScore.score}/100</b> ({pack.consistencyScore.label})</span>
                <span className="num">{pack.consistencyScore.activeWorkdayRatePct}% loggtäckning</span>
              </div>
              <Progress value={pack.consistencyScore.score} tone="aqua" />
              <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                {pack.consistencyScore.volatilityNote}
              </div>
            </div>
          </div>
        </div>
      </SpotlightSurface>

      {/* Missing Logs Guard + Product Mix Margin Drift + Top Form Blueprint + Power Hours */}
      <div className="grid g-2">
        <SpotlightSurface className="card ll-ops-card" ariaLabel="Datatäckning & Produktmix">
          <span className="ll-kicker aqua">DATATÄCKNING &amp; PRODUKTMIX-DRIFT</span>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 4, marginBottom: 10 }}>
            Saknade arbetsdagar &amp; Marginalmix
          </h3>

          <div className="stack" style={{ gap: 10 }}>
            <div className="ll-ops-subbox">
              <strong style={{ fontSize: 13 }}>Saknade loggdagar i månaden</strong>
              <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                {pack.missingWorkdaysBySeller.map((m) => (
                  <div key={m.username} className="row-between" style={{ fontSize: 12.5, gap: 8 }}>
                    <span>{m.displayName}</span>
                    {m.missingDates.length === 0 ? (
                      <Badge tone="mint">100% ifyllt</Badge>
                    ) : (
                      <Badge tone="gold">{m.missingDates.length} saknade ({m.missingDates.slice(-3).join(', ')})</Badge>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="ll-ops-subbox">
              <strong style={{ fontSize: 13 }}>Produktmarginal (Brandkollen · Konsumentkollen · Bolagskollen)</strong>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.5 }}>
                {pack.productMixReport.driftNote}
              </p>
              {pack.productMixReport.hasSplitData && (
                <div className="row-between num" style={{ fontSize: 12, marginTop: 8 }}>
                  <span>Brandkollen: <b>{fmt(pack.productMixReport.brandSales)} st</b> ({pack.productMixReport.brandAvgTb != null ? fmtMoney(pack.productMixReport.brandAvgTb) : '—'}/st)</span>
                  <span>Konsument: <b>{fmt(pack.productMixReport.konsSales)} st</b> ({pack.productMixReport.konsAvgTb != null ? fmtMoney(pack.productMixReport.konsAvgTb) : '—'}/st)</span>
                  {pack.productMixReport.bolagSales > 0 && (
                    <span>Bolagskollen: <b>{fmt(pack.productMixReport.bolagSales)} st</b> ({pack.productMixReport.bolagAvgTb != null ? fmtMoney(pack.productMixReport.bolagAvgTb) : '—'}/st)</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="card ll-ops-card" ariaLabel="Toppdagar Blueprint & Bästa timmar">
          <span className="ll-kicker mint">TOP-25% BLUEPRINT &amp; OPTIMALA RINGTIMMAR</span>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 4, marginBottom: 10 }}>
            Vad dina bästa dagar gör annorlunda
          </h3>

          {pack.topFormBlueprint ? (
            <div className="ll-ops-subbox" style={{ marginBottom: 10 }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <strong style={{ fontSize: 13 }}>Topp-25% pass ({pack.topFormBlueprint.sampleDays} dagar)</strong>
                <Badge tone="aqua">{f1(pack.topFormBlueprint.avgSales)} avtal / dag</Badge>
              </div>
              <div className="ll-ops-mini-grid num">
                <div><span>Snitt-TB</span><b>{fmtMoney(pack.topFormBlueprint.avgTb)}</b></div>
                <div><span>Arbetstid</span><b>{pack.topFormBlueprint.avgHours != null ? `${f1(pack.topFormBlueprint.avgHours)}h` : '—'}</b></div>
                <div><span>Samtal</span><b>{pack.topFormBlueprint.avgCalls != null ? fmt(pack.topFormBlueprint.avgCalls) : '—'}</b></div>
                <div><span>Kontakter</span><b>{pack.topFormBlueprint.avgContacts != null ? fmt(pack.topFormBlueprint.avgContacts) : '—'}</b></div>
              </div>
            </div>
          ) : (
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
              Logga minst 4 arbetsdagar med avslut för att låsa upp din Top-25% formmall.
            </div>
          )}

          <div className="ll-ops-subbox">
            <strong style={{ fontSize: 13 }}>Rekommenderade Power Hours (HeroBase)</strong>
            {pack.optimalPowerHours.length > 0 ? (
              <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                {pack.optimalPowerHours.map((ph) => (
                  <div key={ph.slot} className="row-between num" style={{ fontSize: 12.5 }}>
                    <span><b>{ph.slot}</b> · {fmt(ph.calls)} samtal</span>
                    <Badge tone="aqua">{ph.closeNote}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Synka HeroBase03 timdata för automatisk schemaläggning av starkaste ringtimmar.
              </p>
            )}
          </div>
        </SpotlightSurface>
      </div>

      {/* 2D Goal Sensitivity Matrix */}
      <SpotlightSurface className="card ll-ops-card" ariaLabel="Målkänslighetsmatris">
        <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="ll-kicker aqua">BESLUTSMATRIS · AVTAL/DAG × SNITT-TB</span>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>
              Vilken kombination når månadens TB-budget ({fmtMoney(targetTb)}) snabbast?
            </h3>
          </div>
          <Badge tone="aqua">Grön ruta = över TB-budget</Badge>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="ll-matrix-table num">
            <thead>
              <tr>
                <th>Avtal / dag</th>
                {pack.sensitivityMatrix[0]?.cells.map((c) => (
                  <th key={c.avgTb}>{fmtMoney(c.avgTb)} / avtal</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pack.sensitivityMatrix.map((row) => (
                <tr key={row.dealsPerDay}>
                  <td><strong>{row.dealsPerDay} st/dag</strong></td>
                  {row.cells.map((cell) => (
                    <td key={cell.avgTb} className={cell.hitsTbGoal ? 'hit' : ''}>
                      {fmtMoney(cell.monthlyTb)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SpotlightSurface>
    </div>
  );
}
