'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui';
import { Icon } from '@/components/icons';
import { dateLabel } from '@/lib/calc';
import { TONE_LABEL, type Insight } from '@/lib/analysis';
import type { AchievementSummary } from '@/lib/achievements';

export function CoachStrip({
  insights,
  achievements,
  missingDays,
  isManager,
  onSelectMissingDay,
}: {
  insights: Insight[];
  achievements: AchievementSummary;
  missingDays: string[];
  isManager: boolean;
  onSelectMissingDay: (iso: string) => void;
}) {
  const topInsights = insights.slice(0, 3);
  const topUnlocked = achievements.badges.filter((b) => b.unlocked).slice(0, 4);

  if (topInsights.length === 0 && missingDays.length === 0 && achievements.currentStreak === 0) {
    return null;
  }

  return (
    <section className="card" aria-label="Coach & Svit">
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="ll-kicker mint">Live Coach &amp; Momentum</span>
          <h2 style={{ fontSize: 16, fontWeight: 650, marginTop: 3 }}>
            {isManager ? 'Teamets puls just nu' : 'Smarta insikter & svit'}
          </h2>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {achievements.currentStreak > 0 && (
            <Badge tone="gold">
              🔥 {achievements.currentStreak} dgr i rad {achievements.bestStreak > achievements.currentStreak ? `· Rekord ${achievements.bestStreak}` : '· Rekordsvit!'}
            </Badge>
          )}
          <Link href="/team" className="badge mint" style={{ textDecoration: 'none' }}>
            🏆 {achievements.unlockedCount} / {achievements.badges.length} utmärkelser
          </Link>
        </div>
      </div>

      {topInsights.length > 0 && (
        <div className="ll-coach-grid">
          {topInsights.map((ins) => {
            const toneColor = ins.tone === 'good' ? 'mint' : ins.tone === 'warn' ? 'gold' : 'ice';
            return (
              <article key={ins.id} className={`ll-coach-item tone-${ins.tone}`}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 16 }}>{ins.emoji}</span>
                  <Badge tone={toneColor}>{TONE_LABEL[ins.tone]}</Badge>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--tx)', lineHeight: 1.35 }}>
                  {ins.title}
                </div>
                <p style={{ fontSize: 12, color: 'var(--mu)', marginTop: 5, lineHeight: 1.45 }}>
                  {ins.body}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {!isManager && missingDays.length > 0 && (
        <div className="ll-missing-bar">
          <span style={{ fontSize: 12, color: 'var(--tx-2)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="calendar" size={13} /> Oregistrerade arbetsdagar:
          </span>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {missingDays.slice(0, 4).map((iso) => (
              <button
                key={iso}
                type="button"
                className="chip-btn"
                onClick={() => onSelectMissingDay(iso)}
              >
                + {dateLabel(iso)}
              </button>
            ))}
          </div>
        </div>
      )}

      {topUnlocked.length > 0 && (
        <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
          {topUnlocked.map((b) => (
            <span key={b.id} className="ll-badge-pill" title={b.desc}>
              <span>{b.emoji}</span>
              <span>{b.title}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
