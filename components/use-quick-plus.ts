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
  const { data, isOffline, reload, toast, openRegister, sound, haptics, reducedMotion, motionMode } = useApp();
  const [busy, setBusy] = useState(false);

  const plus = useCallback(async () => {
    if (busy) return;
    if (isOffline) {
      toast('Ingen nätverksanslutning — väntar på uppkoppling innan +1 sälj sparas.', 'err');
      return;
    }
    const today = data?.now?.slice(0, 10) || todayISO();
    const row = data?.myEntries.find((e) => e.entry_date === today);
    const prevSales = row?.sales || 0;
    const nextSales = prevSales + 1;
    const tbValue = Number(row?.tb_sek || 0);
    const myMember = data?.team.find((t) => t.username === data.me?.username);
    const dailyGoal = Number(myMember?.goals?.daily_sales ?? 7);
    const body: Record<string, unknown> = {
      action: 'upsert',
      entry_date: today,
      record_hour: true,
      sales: nextSales,
      tb_sek: tbValue,
      hours: row?.hours ?? null,
      note: row?.note ?? null,
      mood: row?.mood ?? null,
      rating: row?.rating ?? null,
      tags: row?.tags || [],
    };
    if (row?.calls != null) body.calls = row.calls;
    if (row?.contacts != null) body.contacts = row.contacts;
    if (row?.avg_call_minutes != null) body.avg_call_minutes = row.avg_call_minutes;
    if (row && (row.brandkollen_sales != null || row.konsumentkollen_sales != null || row.bolagskollen_sales != null)) {
      // Keep the split consistent: the extra sale goes to the service with the largest share.
      // Ties resolve in the order Brandkollen → Konsumentkollen → Bolagskollen.
      const brand = row.brandkollen_sales ?? 0;
      const kons = row.konsumentkollen_sales ?? 0;
      const bolag = row.bolagskollen_sales ?? 0;
      const target = brand >= kons && brand >= bolag ? 'brand' : kons >= bolag ? 'kons' : 'bolag';
      body.brandkollen_sales = brand + (target === 'brand' ? 1 : 0);
      body.konsumentkollen_sales = kons + (target === 'kons' ? 1 : 0);
      // Bolagskollen skickas endast när kolumnen används, så att äldre databaser fungerar.
      if (row.bolagskollen_sales != null) body.bolagskollen_sales = bolag + (target === 'bolag' ? 1 : 0);
      if (row.brandkollen_tb != null || row.konsumentkollen_tb != null) {
        body.brandkollen_tb = row.brandkollen_tb ?? 0;
        body.konsumentkollen_tb = row.konsumentkollen_tb ?? 0;
      }
      if (row.bolagskollen_tb != null) body.bolagskollen_tb = row.bolagskollen_tb;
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
      const tbAction = tbValue === 0 ? { label: 'Fyll i TB', onClick: () => openRegister({ date: today, entry: row ?? null }) } : undefined;
      const tbSuffix = tbValue === 0 ? ' (0 kr TB)' : '';
      if (crossedGoal) {
        if (sound) chime();
        if (haptics) haptic([20, 40, 30]);
        if (!reducedMotion && motionMode !== 'quiet') confetti(false);
        toast(`Dagsmål nått! +1 sälj — ${nextSales} idag${tbSuffix}`, 'ok', tbAction);
      } else {
        if (sound) beep(740, 0.08, 'triangle', 0.05);
        if (haptics) haptic(14);
        toast(`+1 sälj sparad — ${nextSales} idag${tbSuffix}`, 'ok', tbAction);
      }
    } catch {
      toast('Nätverksfel — +1 sälj kunde inte sparas.', 'err');
    } finally {
      setBusy(false);
    }
  }, [busy, isOffline, data, reload, toast, openRegister, sound, haptics, reducedMotion, motionMode]);

  return { plus, busy };
}
