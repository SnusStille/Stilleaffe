'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Icon } from '@/components/icons';
import { Badge } from '@/components/ui';
import {
  buildSafeIntelligenceSummaryPrompt,
  type AiIntelligenceDataKind,
  type AiSalesInsight,
  type SalesRadarResult,
} from '@/lib/evolution-engine';

function kindTone(kind: AiIntelligenceDataKind): 'mint' | 'aqua' | 'gold' | 'default' {
  switch (kind) {
    case 'FAKTISK DATA':
      return 'mint';
    case 'BERÄKNING':
      return 'aqua';
    case 'PROGNOS':
      return 'gold';
    case 'DATATÄCKNING':
      return 'default';
  }
}

export function AiIntelligencePanel({
  insights,
  radar,
}: {
  insights: AiSalesInsight[];
  radar: SalesRadarResult;
}) {
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<string | null>(null);

  async function runControlledDeepDive() {
    if (aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    setAiNote('');

    try {
      const prompt = buildSafeIntelligenceSummaryPrompt({ radar, insights });
      const res = await fetch('/api/ai-coach', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt,
          focus: 'strategy',
          mode: 'stream',
          history: [],
        }),
      });

      const ct = res.headers.get('content-type') || '';
      if (!res.ok) {
        const j = await res.json().catch(() => ({ error: 'Kunde inte hämta AI-fördjupning.' }));
        setAiError(j.error || 'AI-fördjupningen är inte tillgänglig.');
        setAiBusy(false);
        return;
      }

      if (ct.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buffer = '';
        let acc = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            try {
              const evt = JSON.parse(line.slice(5).trim());
              if (evt.type === 'delta' && evt.text) {
                acc += evt.text;
                setAiNote(acc);
              } else if (evt.type === 'done' && evt.meta?.model) {
                setAiMeta(`Claude · ${evt.meta.model}`);
              } else if (evt.type === 'error') {
                setAiError(evt.error || 'Okänt AI-fel.');
              }
            } catch {}
          }
        }
      } else {
        const j = await res.json();
        setAiNote(j.reply || '');
        if (j.model) setAiMeta(`Claude · ${j.model}`);
      }
    } catch {
      setAiError('Kunde inte kontakta AI Sales Intelligence just nu.');
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <section className="card ai-intel-card" aria-label="AI Sales Intelligence">
      <div className="row-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <span className="ll-kicker aqua">AI SALES INTELLIGENCE · VERIFIERADE SIGNALER</span>
          <h2 style={{ fontSize: 17, fontWeight: 690, marginTop: 4 }}>
            {insights.length} strukturerade analysinsikter för {radar.displayName}
          </h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Skiljer strikt på faktisk data, beräknade nyckeltal och prognoser. Inga siffror gissas eller fabuleras.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => void runControlledDeepDive()}
          disabled={aiBusy}
        >
          <Icon name="ai" size={14} />
          {aiBusy ? 'Analyserar...' : 'Fördjupa med Claude AI'}
        </button>
      </div>

      <div className="ai-intel-grid">
        {insights.map((ins) => (
          <article key={ins.id} className={`ai-insight-item priority-${ins.priority}`}>
            <div className="row-between" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14, color: 'var(--tx)' }}>{ins.title}</strong>
              <Badge tone={kindTone(ins.dataKind)}>{ins.dataKind}</Badge>
            </div>

            <dl className="ai-insight-dl">
              <div>
                <dt>Vad AI:n upptäckte</dt>
                <dd>{ins.detected}</dd>
              </div>
              <div>
                <dt>Stödjande data</dt>
                <dd className="num">{ins.evidence}</dd>
              </div>
              <div>
                <dt>Varför det är relevant</dt>
                <dd>{ins.relevance}</dd>
              </div>
              <div>
                <dt>Konkret rekommendation</dt>
                <dd className="ai-insight-rec">{ins.recommendation}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      {aiError && (
        <div className="ai-intel-callout err" role="status">
          <Icon name="alert-circle" size={15} />
          <span>{aiError}</span>
        </div>
      )}

      {aiNote && (
        <div className="ai-intel-callout ok">
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span className="ll-kicker aqua">Kontrollerad AI-fördjupning (aggregerad KPI-snapshot)</span>
            {aiMeta && <span className="muted num" style={{ fontSize: 11 }}>{aiMeta}</span>}
          </div>
          <div className="ai-markdown">
            <ReactMarkdown>{aiNote}</ReactMarkdown>
          </div>
        </div>
      )}
    </section>
  );
}
