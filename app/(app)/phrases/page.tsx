'use client';

import { useApp } from '@/components/app-provider';
import { PowerPhrasesView } from '@/components/power-phrases';
import { Skeleton } from '@/components/ui';

export default function PhrasesPage() {
  const { loading } = useApp();

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={64} />
        <Skeleton height={40} />
        <Skeleton height={320} />
      </div>
    );
  }

  return (
    <div className="ll-page pp-page">
      <header className="pp-head">
        <div>
          <span className="ll-kicker aqua">VERKTYG · POWER PHRASES</span>
          <h1 className="ll-title" style={{ marginTop: 4 }}>
            Power Phrases
          </h1>
          <p className="ll-subtitle" style={{ marginTop: 3 }}>
            Rätt formulering vid rätt tillfälle.
          </p>
        </div>
      </header>
      <PowerPhrasesView />
    </div>
  );
}
