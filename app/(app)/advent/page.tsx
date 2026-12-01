'use client';

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/app-provider';
import { Skeleton } from '@/components/ui';
import { DailyMissionView, type MissionDashboardData } from '@/components/daily-mission-view';

export default function JulkalendernPage() {
  const { me, data, toast, openRegister } = useApp();
  const [missionData, setMissionData] = useState<MissionDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/advent', { credentials: 'same-origin', cache: 'no-store' });
      const j = await res.json().catch(() => null);
      if (j?.missionData) {
        setMissionData(j.missionData);
      }
    } catch {
      // hanteras mjukt nedan
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">KALENDER · MÅNDAG–FREDAG</span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>
            Kalender
          </h1>
          <p className="ll-subtitle">
            {me.role === 'seller'
              ? 'Dagens lucka styr ditt dagsmål och dina dialtimmar. Nästa lucka låses upp kl 20:00 när dagens siffror är sparade.'
              : 'Varje vardagslucka låses upp automatiskt kl 10:00 svensk tid för både Fredland och Andreen.'}
          </p>
        </div>
      </header>

      {loading ? (
        <div className="stack" style={{ gap: 14 }}>
          <Skeleton height={220} />
          <Skeleton height={240} />
        </div>
      ) : missionData ? (
        <DailyMissionView
          data={missionData}
          onReload={load}
          toast={toast}
          onRegisterToday={
            me.role === 'seller'
              ? () =>
                  openRegister({
                    date: data?.now?.slice(0, 10) || missionData.stockholmNow.isoDate,
                    entry:
                      (data?.myEntries || []).find(
                        (e) =>
                          e.entry_date ===
                          (data?.now?.slice(0, 10) || missionData.stockholmNow.isoDate),
                      ) || null,
                  })
              : undefined
          }
        />
      ) : (
        <div className="card">
          <h2 style={{ fontSize: 17, fontWeight: 650 }}>Kunde inte läsa Julkalendern</h2>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>
            Kontrollera databasanslutningen och kör migrationerna i Supabase om Julkalendern ännu inte initierats.
          </p>
        </div>
      )}
    </div>
  );
}
