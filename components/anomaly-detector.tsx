'use client';

import { useMemo, useState } from 'react';
import { SpotlightSurface } from './experience-primitives';
import { Badge } from './ui';
import type { AnomalySeverityClass, SalesAnomaly } from '@/lib/next-evolution';

export function AnomalyDetectorPanel({ anomalies }: { anomalies: SalesAnomaly[] }) {
  const [filter, setFilter] = useState<'all' | AnomalySeverityClass>('all');

  const counts = useMemo(
    () => ({
      actual_issue: anomalies.filter((a) => a.classification === 'actual_issue').length,
      positive_surge: anomalies.filter((a) => a.classification === 'positive_surge').length,
      statistical_variance: anomalies.filter((a) => a.classification === 'statistical_variance').length,
    }),
    [anomalies],
  );

  const visible = useMemo(
    () => (filter === 'all' ? anomalies : anomalies.filter((a) => a.classification === filter)),
    [anomalies, filter],
  );

  return (
    <SpotlightSurface className="card ll-anomaly-card" ariaLabel="Anomaly Detector">
      <div className="row-between" style={{ gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <span className="ll-kicker aqua">ANOMALY DETECTOR · Z-SCORE &amp; TRENDVAKT</span>
          <h2 style={{ fontSize: 19, fontWeight: 720, marginTop: 4 }}>
            Automatisk avvikelsedetektering
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Skiljer tydligt på <b>Statistisk avvikelse</b> (normal variation/litet urval), <b>Faktiskt problem</b> (ihållande tapp) och <b>Positiv prestationstopp</b>.
          </p>
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={`btn btn-xs ${filter === 'all' ? 'on-aqua' : 'btn-ghost'}`} onClick={() => setFilter('all')}>
            Alla ({anomalies.length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filter === 'actual_issue' ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => setFilter('actual_issue')}
          >
            Faktiska problem ({counts.actual_issue})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filter === 'positive_surge' ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => setFilter('positive_surge')}
          >
            Positiva toppar ({counts.positive_surge})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filter === 'statistical_variance' ? 'on-aqua' : 'btn-ghost'}`}
            onClick={() => setFilter('statistical_variance')}
          >
            Statistisk avvikelse ({counts.statistical_variance})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="ll-info-box mint" style={{ fontSize: 13 }}>
          <strong>Lugn bild:</strong> Inga avvikelser matchar filtret just nu — siffrorna följer historisk baslinje utan plötsliga skift.
        </div>
      ) : (
        <div className="ll-anomaly-grid">
          {visible.map((a) => {
            const tone =
              a.classification === 'actual_issue'
                ? 'red'
                : a.classification === 'positive_surge'
                  ? 'mint'
                  : 'gold';
            return (
              <article key={a.id} className={`ll-anomaly-item class-${a.classification}`}>
                <div className="row-between" style={{ gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <Badge tone={tone}>{a.classificationLabel}</Badge>
                    <Badge tone="default">{a.actorName}</Badge>
                  </div>
                  <span className="muted num" style={{ fontSize: 11.5 }}>{a.dateIso}</span>
                </div>

                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>{a.title}</h3>

                <div className="ll-anomaly-why">
                  <span className="ll-kicker">Varför den upptäcktes</span>
                  <p>{a.whyDetected}</p>
                </div>

                <div className="ll-anomaly-meta-row num">
                  <span>Baslinje: <b>{a.baselineDisplay}</b></span>
                  <span>Uppmätt: <b>{a.observedDisplay}</b></span>
                  <span className="muted">{a.sampleNote}</span>
                </div>

                <div className="ll-anomaly-tip">
                  <b>Rekommenderad tolkning:</b> {a.actionTip}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </SpotlightSurface>
  );
}
