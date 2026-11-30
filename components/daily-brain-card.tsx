'use client';

import { useState } from 'react';
import { SpotlightSurface } from './experience-primitives';
import { Icon } from './icons';
import { Badge } from './ui';
import type { BrainInsight, DailyBrainReport } from '@/lib/ascension';

function InsightRow({ insight }: { insight: BrainInsight }) {
  const [showData, setShowData] = useState(false);

  return (
    <div className={`ll-brain-item is-${insight.tone}`}>
      <div className="row-between" style={{ gap: 10, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ll-brain-headline">{insight.headline}</div>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 3, lineHeight: 1.45 }}>
            {insight.summary}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          aria-expanded={showData}
          onClick={() => setShowData((v) => !v)}
          style={{ flexShrink: 0 }}
        >
          {showData ? 'Dölj data' : 'Visa data'}
        </button>
      </div>

      {showData && (
        <div className="ll-brain-evidence">
          <div className="ll-brain-points">
            {insight.dataPoints.map((dp) => (
              <div key={`${insight.id}-${dp.label}`} className="ll-brain-point">
                <span className="muted">{dp.label}</span>
                <b className="num">{dp.value}</b>
                <span className="ll-brain-period">{dp.period}</span>
              </div>
            ))}
          </div>
          <div className="ll-brain-tip">{insight.actionHint}</div>
        </div>
      )}
    </div>
  );
}

export function DailyBrainCard({ report }: { report: DailyBrainReport }) {
  const [showAll, setShowAll] = useState(false);

  const visible = showAll
    ? [...report.topInsights, ...report.extraInsights]
    : report.topInsights;

  return (
    <SpotlightSurface className="card ll-brain-card" ariaLabel="The Daily Brain">
      <div className="row-between" style={{ marginBottom: 10, gap: 10, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <Icon name="sparkles" size={14} className="ll-brain-ico" />
          <span className="ll-kicker aqua" style={{ margin: 0 }}>DAILY BRAIN · DAGENS PRIORITERINGAR</span>
          <Badge tone="aqua">{report.topInsights.length} av {report.totalCount}</Badge>
        </div>
        {report.extraInsights.length > 0 && (
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
          >
            {showAll ? 'Visa topp 3' : `Visa ${report.extraInsights.length} fler insikter`}
          </button>
        )}
      </div>

      <div className="stack" style={{ gap: 8 }}>
        {visible.map((ins) => (
          <InsightRow key={ins.id} insight={ins} />
        ))}
      </div>
    </SpotlightSurface>
  );
}
