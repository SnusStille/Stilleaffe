'use client';

import { useCallback, useState } from 'react';
import { useApp } from './app-provider';
import { todayISO } from '@/lib/calc';
import { beep, chime, confetti, haptic } from '@/lib/audio';

/**
 * "+1 sälj" from anywhere: reads today's row, adds one, keeps split/TB/notes intact,
 * and never invents a product split for an unsplit day.
 */
export function useQuickPlus() {
  const { data, reload, toast, sound, haptics, reducedMotion, motionMode } = useApp();
  const [busy, setBusy] = useState(false);

  const plus = useCallback(async () => {
    if (busy) return;
    const today = data?.now?.slice(0, 10) || todayISO();
    const row = data?.myEntries.find((e) => e.entry_date === today);
    const prevSales = row?.sales || 0;
    const nextSales = prevSales + 1;
    const myMember = data?.team.find((t) => t.username === data.me?.username);
    const dailyGoal = Number(myMember?.goals?.daily_sales ?? 7);
    const body: Record<string, unknown> = {
      action: 'upsert',
      entry_date: today,
      record_hour: true,
      sales: nextSales,
      tb_sek: row?.tb_sek || 0,
      hours: row?.hours ?? null,
      note: row?.note ?? null,
      mood: row?.mood ?? null,
      rating: row?.rating ?? null,
      tags: row?.tags || [],
    };
    if (row?.calls != null) body.calls = row.calls;
    if (row?.contacts != null) body.contacts = row.contacts;
    if (row?.avg_call_minutes != null) body.avg_call_minutes = row.avg_call_minutes;
    if (row && (row.brandkollen_sales != null || row.konsumentkollen_sales != null)) {
      // Keep the split consistent: the extra sale goes to the product with the larger share.
      const brand = row.brandkollen_sales ?? 0;
      const kons = row.konsumentkollen_sales ?? 0;
      body.brandkollen_sales = brand + (brand >= kons ? 1 : 0);
      body.konsumentkollen_sales = kons + (brand >= kons ? 0 : 1);
      if (row.brandkollen_tb != null || row.konsumentkollen_tb != null) {
        body.brandkollen_tb = row.brandkollen_tb ?? 0;
        body.konsumentkollen_tb = row.konsumentkollen_tb ?? 0;
      }
    }
    setBusy(true);
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return toast(json?.error || 'Kunde inte spara.', 'err');
      await reload();
      const crossedGoal = dailyGoal > 0 && prevSales < dailyGoal && nextSales >= dailyGoal;
      if (crossedGoal) {
        if (sound) chime();
        if (haptics) haptic([20, 40, 30]);
        if (!reducedMotion && motionMode !== 'quiet') confetti(false);
        toast(`Dagsmål nått! +1 sälj — ${nextSales} registrerade idag.`);
      } else {
        if (sound) beep(740, 0.08, 'triangle', 0.05);
        if (haptics) haptic(14);
        toast(`+1 sälj — ${nextSales} registrerade idag.`);
      }
    } finally {
      setBusy(false);
    }
  }, [busy, data, reload, toast, sound, haptics, reducedMotion, motionMode]);

  return { plus, busy };
}
