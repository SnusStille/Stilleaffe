'use client';

import { useEffect, useState } from 'react';
import { useApp } from './app-provider';
import { Icon } from './icons';
import { Modal, Progress } from './ui';
import { FOCUS_AREA_SUGGESTIONS, buildDailyFocusReminder, isWorkdayISO } from '@/lib/daily-focus-helpers';
import { dateLabel, fmt, fmtMoney, pct, todayISO } from '@/lib/calc';
import type { DailyFocus } from '@/lib/types';

export function DailyFocusSection({
  todaySales,
  todayTb,
  defaultSalesTarget,
  defaultTbTarget,
}: {
  todaySales: number;
  todayTb: number;
  defaultSalesTarget: number;
  defaultTbTarget: number;
}) {
  const { me, data, reload, toast } = useApp();
  const isManager = me.role === 'manager';
  const today = data?.now?.slice(0, 10) || todayISO();
  const focus = data?.dailyFocusToday ?? null;
  const [modalOpen, setModalOpen] = useState(false);
  const [snoozedKey, setSnoozedKey] = useState(false);

  // Visa morgonens Daily Focus check-in en gång per arbetsdag om den ännu inte fyllts i (endast säljare)
  useEffect(() => {
    if (isManager || !data || focus) return;
    if (!isWorkdayISO(today)) return;
    const key = `ll_df_prompted:${me.username}:${today}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      setModalOpen(true);
    } catch {}
  }, [isManager, data, focus, me.username, today]);

  if (isManager) {
    const sellers = (data?.team || []).filter((m) => m.role === 'seller');
    const loggedTodayCount = sellers.filter((s) => s.entries.some((e) => e.entry_date === today)).length;
    return (
      <div className="card focus-banner focus-banner-manager">
        <div className="focus-banner-head">
          <div className="row" style={{ gap: 10 }}>
            <div className="focus-orb">
              <Icon name="team" size={16} />
            </div>
            <div>
              <div className="ll-kicker aqua">Chefsöversikt · {dateLabel(today)}</div>
              <div className="focus-banner-title">
                {sellers.length > 0
                  ? `${loggedTodayCount} av ${sellers.length} säljare har loggat siffror idag`
                  : 'Inga aktiva säljare konfigurerade'}
              </div>
            </div>
          </div>
          <span className="badge ice">
            <Icon name="shield" size={12} /> Privata anteckningar &amp; humör är säljarens egna
          </span>
        </div>
      </div>
    );
  }

  const reminder = !snoozedKey
    ? buildDailyFocusReminder({
        focus,
        todaySales,
        todayTb,
        today,
      })
    : null;

  async function dismissToday() {
    setSnoozedKey(true);
    try {
      await fetch('/api/daily-focus', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ focus_date: today, dismiss_today: true }),
      });
      await reload();
    } catch {}
  }

  async function muteReminders() {
    setSnoozedKey(true);
    try {
      const res = await fetch('/api/daily-focus', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ focus_date: today, reminders_muted: true }),
      });
      if (res.ok) {
        toast('Påminnelser om dagens fokus är avstängda. Du kan slå på dem igen i Inställningar.', 'info');
        await reload();
      }
    } catch {}
  }

  const target = focus?.sales_target ?? defaultSalesTarget;
  const focusPct = target > 0 ? Math.min(100, pct(todaySales, target)) : 0;

  return (
    <>
      {reminder && (
        <div className={`focus-reminder tone-${reminder.tone}`} role="status">
          <div className="focus-reminder-icon">
            <Icon name={reminder.tone === 'good' ? 'check-circle' : 'bulb'} size={17} />
          </div>
          <div className="focus-reminder-copy">
            <div className="focus-reminder-title">
              <span>{reminder.title}</span>
              <span className="tag tag-accent">{reminder.progressLabel}</span>
            </div>
            <p className="focus-reminder-msg">{reminder.message}</p>
          </div>
          <div className="focus-reminder-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissToday}>
              Stäng idag
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={muteReminders} title="Stäng av påminnelser">
              <Icon name="bell-off" size={13} /> Av
            </button>
          </div>
        </div>
      )}

      <div className="card focus-banner">
        <div className="focus-banner-head">
          <div className="row" style={{ gap: 10 }}>
            <div className="focus-orb">
              <Icon name="target" size={16} />
            </div>
            <div>
              <div className="ll-kicker aqua">Dagens Fokus · {dateLabel(today)}</div>
              <div className="focus-banner-title">
                {focus
                  ? focus.focus_area || focus.goal_text || 'Dagens fokus är satt'
                  : 'Morgonens check-in väntar'}
              </div>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {focus && (
              <span className="tag tag-good">
                <Icon name="check" size={11} /> Sparad för idag
              </span>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(true)}>
              <Icon name={focus ? 'edit' : 'plus'} size={13} />
              {focus ? 'Redigera fokus' : 'Sätt dagens mål & fokus'}
            </button>
          </div>
        </div>

        {focus ? (
          <div className="focus-banner-body">
            <div className="focus-pills">
              <div className="focus-metric-pill">
                <span className="focus-metric-k">Dagens mål (sälj)</span>
                <span className="focus-metric-v num">
                  {todaySales} / {focus.sales_target}
                </span>
              </div>
              <div className="focus-metric-pill">
                <span className="focus-metric-k">Dagens TB-mål</span>
                <span className="focus-metric-v num">
                  {fmtMoney(todayTb)} / {fmtMoney(focus.tb_target)}
                </span>
              </div>
              {focus.goal_text && (
                <div className="focus-metric-pill wide">
                  <span className="focus-metric-k">Dagens målsättning</span>
                  <span className="focus-metric-v">{focus.goal_text}</span>
                </div>
              )}
              {focus.focus_area && (
                <div className="focus-metric-pill wide">
                  <span className="focus-metric-k">Fokusområde under passet</span>
                  <span className="focus-metric-v accent">{focus.focus_area}</span>
                </div>
              )}
            </div>
            {focus.sales_target > 0 && (
              <div className="focus-progress-row">
                <Progress value={focusPct} />
                <span className="focus-progress-pct num">{fmt(focusPct)}% av dagens säljmål</span>
              </div>
            )}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
            Starta arbetsdagen med ett tydligt mål (t.ex. {defaultSalesTarget} sälj / {fmtMoney(defaultTbTarget)}) och ett konkret fokusområde att hålla i huvudet mellan samtalen.
          </p>
        )}
      </div>

      {modalOpen && (
        <DailyFocusModal
          focus={focus}
          today={today}
          defaultSalesTarget={defaultSalesTarget}
          defaultTbTarget={defaultTbTarget}
          onClose={() => setModalOpen(false)}
          onSaved={async () => {
            setModalOpen(false);
            await reload();
          }}
        />
      )}
    </>
  );
}

export function DailyFocusModal({
  focus,
  today,
  defaultSalesTarget,
  defaultTbTarget,
  onClose,
  onSaved,
}: {
  focus: DailyFocus | null;
  today: string;
  defaultSalesTarget: number;
  defaultTbTarget: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { toast } = useApp();
  const [salesTarget, setSalesTarget] = useState(String(focus?.sales_target ?? defaultSalesTarget));
  const [tbTarget, setTbTarget] = useState(String(focus?.tb_target ?? defaultTbTarget));
  const [goalText, setGoalText] = useState(focus?.goal_text ?? '');
  const [focusArea, setFocusArea] = useState(focus?.focus_area ?? '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const res = await fetch('/api/daily-focus', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          focus_date: today,
          sales_target: Number(salesTarget || 0),
          tb_target: Number(tbTarget || 0),
          goal_text: goalText,
          focus_area: focusArea,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.error || 'Kunde inte spara dagens fokus.');
        setSaving(false);
        return;
      }
      toast('Dagens mål och fokus är sparat!', 'ok');
      await onSaved();
    } catch {
      setErr('Nätverksfel – försök igen.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Morgon check-in · Dagens fokus" width={620}>
      <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Sätt dagens riktning för <strong>{dateLabel(today)}</strong>. Sparas en gång per arbetsdag och spåras i din historik.
        </p>

        <div className="grid-2" style={{ gap: 12 }}>
          <div>
            <label className="label" htmlFor="df-sales">Dagens säljmål (antal)</label>
            <input
              id="df-sales"
              type="number"
              min={0}
              max={999}
              className="input num"
              value={salesTarget}
              onChange={(e) => setSalesTarget(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="df-tb">Dagens TB-mål (kr)</label>
            <input
              id="df-tb"
              type="number"
              min={0}
              step={100}
              className="input num"
              value={tbTarget}
              onChange={(e) => setTbTarget(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="df-goal">Vad vill jag uppnå idag?</label>
          <input
            id="df-goal"
            type="text"
            maxLength={300}
            className="input"
            placeholder="T.ex. Klara 5 affärer före kl 15 och hålla högt snitt-TB"
            value={goalText}
            onChange={(e) => setGoalText(e.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="df-focus">Dagens fokusområde (snabbval eller eget)</label>
          <div className="focus-chip-row">
            {FOCUS_AREA_SUGGESTIONS.map((item) => (
              <button
                key={item}
                type="button"
                className={`focus-chip ${focusArea === item ? 'on' : ''}`}
                onClick={() => setFocusArea(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <input
            id="df-focus"
            type="text"
            maxLength={300}
            className="input"
            placeholder="Vad vill jag tänka på eller förbättra under dagens pass?"
            value={focusArea}
            onChange={(e) => setFocusArea(e.target.value)}
          />
        </div>

        {err && <div className="alert-err">{err}</div>}

        <div className="row-between" style={{ marginTop: 4 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Hoppa över just nu
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Icon name="check" size={15} />
            {saving ? 'Sparar…' : focus ? 'Uppdatera dagens fokus' : 'Spara & starta dagen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
