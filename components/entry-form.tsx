'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { Entry, Mood } from '@/lib/types';
import { dateLabel, fmt, fmtMoney, MOOD_LABEL, pct, todayISO } from '@/lib/calc';
import { beep, chime, confetti, haptic } from '@/lib/audio';
import { useApp } from './app-provider';
import { Icon } from './icons';
import { Ring } from './ui';

const COMMON_TAGS = ['ny kund', 'befintlig kund', 'företag', 'ringer tillbaka', 'kampanj', 'mässa', 'telefon', 'besök'];

type EntryDraft = {
  sales: string;
  tb: string;
  brand: string;
  kons: string;
  brandTb: string;
  konsTb: string;
  bolag: string;
  bolagTb: string;
  hours: string;
  calls: string;
  contacts: string;
  avgCallMin: string;
  mood: Mood;
  rating: string;
  tags: string;
  note: string;
};

function draftStorageKey(username: string, date: string) {
  return `ll_entry_draft_v1:${username}:${date}`;
}

export function EntryForm({ initial, date: initialDate, onSaved, onCancel, compact = false }: { initial?: Entry | null; date?: string; onSaved?: () => void; onCancel?: () => void; compact?: boolean }) {
  const { me, data, isOffline, reload, toast, sound, haptics, reducedMotion, motionMode } = useApp();
  const goals = data?.team.find((t) => t.username === me.username)?.goals;
  const [loadedInitial, setLoadedInitial] = useState<Entry | null>(initial ?? null);
  const [date, setDate] = useState(initial?.entry_date || initialDate || todayISO());
  const [sales, setSales] = useState(String(initial?.sales ?? ''));
  const [tb, setTb] = useState(String(initial?.tb_sek ?? ''));
  const [brand, setBrand] = useState(initial?.brandkollen_sales == null ? '' : String(initial.brandkollen_sales));
  const [kons, setKons] = useState(initial?.konsumentkollen_sales == null ? '' : String(initial.konsumentkollen_sales));
  const [brandTb, setBrandTb] = useState(initial?.brandkollen_tb == null ? '' : String(initial.brandkollen_tb));
  const [konsTb, setKonsTb] = useState(initial?.konsumentkollen_tb == null ? '' : String(initial.konsumentkollen_tb));
  const [bolag, setBolag] = useState(initial?.bolagskollen_sales == null ? '' : String(initial.bolagskollen_sales));
  const [bolagTb, setBolagTb] = useState(initial?.bolagskollen_tb == null ? '' : String(initial.bolagskollen_tb));
  const [hours, setHours] = useState(initial?.hours == null ? '' : String(initial.hours));
  const [calls, setCalls] = useState(initial?.calls == null ? '' : String(initial.calls));
  const [contacts, setContacts] = useState(initial?.contacts == null ? '' : String(initial.contacts));
  const [avgCallMin, setAvgCallMin] = useState(initial?.avg_call_minutes == null ? '' : String(initial.avg_call_minutes));
  const [mood, setMood] = useState<Mood>(initial?.mood || null);
  const [rating, setRating] = useState(initial?.rating == null ? '' : String(initial.rating));
  const [tags, setTags] = useState(initial?.tags?.join(', ') || '');
  const [note, setNote] = useState(initial?.note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [restoredDraftDate, setRestoredDraftDate] = useState<string | null>(null);
  const submitGuardRef = useRef(false);

  const activeEntry = loadedInitial;

  function applyEntryFields(entryObj: Entry) {
    setLoadedInitial(entryObj);
    setDate(entryObj.entry_date);
    setSales(String(entryObj.sales ?? ''));
    setTb(String(entryObj.tb_sek ?? ''));
    setBrand(entryObj.brandkollen_sales == null ? '' : String(entryObj.brandkollen_sales));
    setKons(entryObj.konsumentkollen_sales == null ? '' : String(entryObj.konsumentkollen_sales));
    setBrandTb(entryObj.brandkollen_tb == null ? '' : String(entryObj.brandkollen_tb));
    setKonsTb(entryObj.konsumentkollen_tb == null ? '' : String(entryObj.konsumentkollen_tb));
    setBolag(entryObj.bolagskollen_sales == null ? '' : String(entryObj.bolagskollen_sales));
    setBolagTb(entryObj.bolagskollen_tb == null ? '' : String(entryObj.bolagskollen_tb));
    setHours(entryObj.hours == null ? '' : String(entryObj.hours));
    setCalls(entryObj.calls == null ? '' : String(entryObj.calls));
    setContacts(entryObj.contacts == null ? '' : String(entryObj.contacts));
    setAvgCallMin(entryObj.avg_call_minutes == null ? '' : String(entryObj.avg_call_minutes));
    setMood(entryObj.mood || null);
    setRating(entryObj.rating == null ? '' : String(entryObj.rating));
    setTags(entryObj.tags?.join(', ') || '');
    setNote(entryObj.note || '');
    setRestoredDraftDate(null);
    setError(null);
  }

  // Restore local draft for new registrations if user previously lost connection or closed early
  useEffect(() => {
    if (activeEntry || typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem(draftStorageKey(me.username, date));
      if (!raw) {
        setRestoredDraftDate(null);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<EntryDraft>;
      const hasAny = Boolean(
        parsed.sales || parsed.tb || parsed.hours || parsed.calls || parsed.contacts || parsed.note || parsed.tags || parsed.mood,
      );
      if (!hasAny) return;
      if (parsed.sales !== undefined) setSales(parsed.sales);
      if (parsed.tb !== undefined) setTb(parsed.tb);
      if (parsed.brand !== undefined) setBrand(parsed.brand);
      if (parsed.kons !== undefined) setKons(parsed.kons);
      if (parsed.brandTb !== undefined) setBrandTb(parsed.brandTb);
      if (parsed.konsTb !== undefined) setKonsTb(parsed.konsTb);
      if (parsed.bolag !== undefined) setBolag(parsed.bolag);
      if (parsed.bolagTb !== undefined) setBolagTb(parsed.bolagTb);
      if (parsed.hours !== undefined) setHours(parsed.hours);
      if (parsed.calls !== undefined) setCalls(parsed.calls);
      if (parsed.contacts !== undefined) setContacts(parsed.contacts);
      if (parsed.avgCallMin !== undefined) setAvgCallMin(parsed.avgCallMin);
      if (parsed.mood !== undefined) setMood(parsed.mood);
      if (parsed.rating !== undefined) setRating(parsed.rating);
      if (parsed.tags !== undefined) setTags(parsed.tags);
      if (parsed.note !== undefined) setNote(parsed.note);
      setRestoredDraftDate(date);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.username, date, activeEntry]);

  // Persist unsaved draft safely in sessionStorage for new entries
  useEffect(() => {
    if (activeEntry || typeof window === 'undefined') return;
    try {
      const key = draftStorageKey(me.username, date);
      const hasAny = Boolean(sales || tb || hours || calls || contacts || note.trim() || tags.trim() || mood || rating);
      if (!hasAny) {
        sessionStorage.removeItem(key);
        return;
      }
      const payload: EntryDraft = {
        sales, tb, brand, kons, brandTb, konsTb, bolag, bolagTb, hours, calls, contacts, avgCallMin, mood, rating, tags, note,
      };
      sessionStorage.setItem(key, JSON.stringify(payload));
    } catch {}
  }, [activeEntry, me.username, date, sales, tb, brand, kons, brandTb, konsTb, bolag, bolagTb, hours, calls, contacts, avgCallMin, mood, rating, tags, note]);

  function clearDraft() {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(draftStorageKey(me.username, date));
      } catch {}
    }
    setSales('');
    setTb('');
    setBrand('');
    setKons('');
    setBrandTb('');
    setKonsTb('');
    setBolag('');
    setBolagTb('');
    setHours('');
    setCalls('');
    setContacts('');
    setAvgCallMin('');
    setMood(null);
    setRating('');
    setTags('');
    setNote('');
    setRestoredDraftDate(null);
  }

  // Detect if user switched date to a day that already has a saved entry (prevents accidental overwrite)
  const existingForDate = useMemo(() => {
    if (!date) return null;
    const found = (data?.myEntries || []).find((e) => e.entry_date === date);
    if (!found) return null;
    if (activeEntry && activeEntry.id === found.id) return null;
    return found;
  }, [data?.myEntries, date, activeEntry]);

  // Tag suggestions: the seller's own most-used tags first, then the common ones.
  const tagSuggestions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of data?.myEntries || []) for (const t of e.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
    const mine = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
    return [...new Set([...mine, ...COMMON_TAGS])].slice(0, 8);
  }, [data]);
  const currentTags = tags.split(',').map((t) => t.trim()).filter(Boolean);
  const suggestions = tagSuggestions.filter((t) => !currentTags.includes(t)).slice(0, 5);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  const salesN = Number(sales) || 0;
  const tbN = Number(tb) || 0;
  const brandN = brand === '' ? null : Number(brand);
  const konsN = kons === '' ? null : Number(kons);
  const bolagN = bolag === '' ? null : Number(bolag);
  const splitSum = (brandN || 0) + (konsN || 0) + (bolagN || 0);
  const splitTouched = brand !== '' || kons !== '' || bolag !== '';
  const splitError =
    splitTouched &&
    (splitSum > salesN || !Number.isInteger(brandN ?? 0) || !Number.isInteger(konsN ?? 0) || !Number.isInteger(bolagN ?? 0));
  const callsN = calls === '' ? null : Number(calls);
  const contactsN = contacts === '' ? null : Number(contacts);
  const avgCallN = avgCallMin === '' ? null : Number(avgCallMin);
  const activityError =
    callsN != null && contactsN != null && contactsN > callsN
      ? 'Kontakter kan inte överstiga totalt antal samtal.'
      : null;
  const liveConv =
    contactsN != null && contactsN > 0
      ? ((salesN / contactsN) * 100).toFixed(1).replace('.', ',')
      : callsN != null && callsN > 0
        ? ((salesN / callsN) * 100).toFixed(1).replace('.', ',')
        : null;
  const liveAnswerRate =
    callsN != null && callsN > 0 && contactsN != null
      ? Math.round((contactsN / callsN) * 100)
      : null;
  const liveTbPerCall =
    callsN != null && callsN > 0 && tbN > 0
      ? Math.round(tbN / callsN)
      : null;
  const dateError = date > todayISO() ? 'Framtida datum kan inte registreras.' : null;
  const goalPct = goals && goals.daily_sales > 0 ? pct(salesN, goals.daily_sales) : 0;
  const avgTb = useMemo(() => {
    const past = (data?.myEntries || []).filter((e) => e.sales > 0 && e.id !== activeEntry?.id);
    const s = past.reduce((a, e) => a + Number(e.sales), 0);
    return s ? past.reduce((a, e) => a + Number(e.tb_sek), 0) / s : null;
  }, [data, activeEntry?.id]);
  const lastLoggedHours = useMemo(() => {
    const prev = (data?.myEntries || []).find(
      (e) => e.id !== activeEntry?.id && e.hours != null && Number(e.hours) > 0,
    );
    return prev?.hours != null ? Number(prev.hours) : null;
  }, [data?.myEntries, activeEntry?.id]);

  function setSalesInt(n: number) {
    setSales(String(Math.max(0, Math.min(9999, Math.round(n)))));
  }

  /** Put everything on one service and clear the others. */
  function setAll(target: 'brand' | 'kons' | 'bolag') {
    setBrand(target === 'brand' ? String(salesN) : '');
    setKons(target === 'kons' ? String(salesN) : '');
    setBolag(target === 'bolag' ? String(salesN) : '');
  }

  /** Fill the first unfilled service with what is left; if all are set, top up the largest one. */
  function splitRest() {
    const b = brandN || 0;
    const k = konsN || 0;
    const o = bolagN || 0;
    const rest = Math.max(0, salesN - b - k - o);
    const setters = { brand: setBrand, kons: setKons, bolag: setBolag } as const;
    const empty = (brand === '' ? 'brand' : kons === '' ? 'kons' : bolag === '' ? 'bolag' : null);
    if (empty) return setters[empty](String(rest));
    const largest = b >= k && b >= o ? 'brand' : k >= o ? 'kons' : 'bolag';
    setters[largest](String((largest === 'brand' ? b : largest === 'kons' ? k : o) + rest));
  }

  function suggestTb() {
    if (avgTb != null && tb === '') setTb(String(Math.round(avgTb * salesN)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    await save();
  }

  async function save() {
    if (submitGuardRef.current || busy) return;
    setError(null);
    if (dateError) return setError(dateError);
    if (splitError) return setError('Produktuppdelningen kan inte överstiga totalt antal sälj.');
    if (activityError) return setError(activityError);
    if (isOffline) {
      return setError('Du är offline just nu. Dina siffror ligger tryggt sparade som lokalt utkast tills nätet är tillbaka.');
    }
    submitGuardRef.current = true;
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        action: 'upsert',
        entry_date: date,
        sales: salesN,
        tb_sek: tbN,
        hours: hours === '' ? null : Number(hours),
        mood,
        rating: rating === '' ? null : Number(rating),
        tags: currentTags,
        note: note.trim() || null,
      };
      if (date === todayISO() && salesN > Number(activeEntry?.sales || 0)) {
        body.record_hour = true;
      }
      if (calls !== '' || activeEntry?.calls != null) body.calls = callsN;
      if (contacts !== '' || activeEntry?.contacts != null) body.contacts = contactsN;
      if (avgCallMin !== '' || activeEntry?.avg_call_minutes != null) body.avg_call_minutes = avgCallN;
      if (splitTouched) {
        body.brandkollen_sales = brandN ?? 0;
        body.konsumentkollen_sales = konsN ?? 0;
      }
      // Bolagskollen skickas endast när den används eller redan finns på raden.
      if (bolag !== '' || activeEntry?.bolagskollen_sales != null) {
        body.bolagskollen_sales = bolagN ?? 0;
      }
      if (brandTb !== '' || konsTb !== '') {
        body.brandkollen_tb = brandTb === '' ? 0 : Number(brandTb);
        body.konsumentkollen_tb = konsTb === '' ? 0 : Number(konsTb);
      }
      if (bolagTb !== '' || activeEntry?.bolagskollen_tb != null) {
        body.bolagskollen_tb = bolagTb === '' ? 0 : Number(bolagTb);
      }
      if (activeEntry?.id) body.replace_id = activeEntry.id;
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Kunde inte spara.');
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem(draftStorageKey(me.username, date));
        } catch {}
      }
      setRestoredDraftDate(null);
      await reload();
      const reached = goals && goals.daily_sales > 0 && salesN >= goals.daily_sales && (activeEntry ? Number(activeEntry.sales) < goals.daily_sales : true);
      if (reached) {
        if (sound) chime();
        if (haptics) haptic([20, 40, 30]);
        if (!reducedMotion && motionMode !== 'quiet') confetti(salesN >= goals.daily_sales * 1.5);
      } else {
        if (sound) beep(660, 0.08, 'triangle', 0.04);
        if (haptics) haptic(12);
      }
      const dayText = date === todayISO() ? 'idag' : dateLabel(date).toLowerCase();
      toast(
        reached
          ? `Målet nått för ${dayText}: ${fmt(salesN)} sälj · ${fmtMoney(tbN)}`
          : activeEntry
            ? `Uppdaterade ${dayText}: ${fmt(salesN)} sälj · ${fmtMoney(tbN)}`
            : `Sparade ${dayText}: ${fmt(salesN)} sälj · ${fmtMoney(tbN)}`,
      );
      onSaved?.();
    } catch (err: any) {
      const msg = err?.message || 'Nätverksfel — siffrorna är sparade i ditt lokala utkast.';
      setError(msg);
    } finally {
      submitGuardRef.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!activeEntry?.id || submitGuardRef.current || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    submitGuardRef.current = true;
    setBusy(true);
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'delete', id: activeEntry.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Kunde inte ta bort.');
      await reload();
      toast('Registreringen är borttagen.');
      onSaved?.();
    } catch (err: any) {
      setError(err?.message || 'Kunde inte ta bort.');
    } finally {
      submitGuardRef.current = false;
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 14 }} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void save(); } }}>
      {error && (
        <div className="auth-alert" role="alert">
          <Icon name="alert-circle" size={15} />
          <span>{error}</span>
        </div>
      )}

      {restoredDraftDate === date && !activeEntry && (
        <div className="ll-info-box row-between" style={{ gap: 10, flexWrap: 'wrap' }} role="status">
          <span>Osparat utkast återställt för {dateLabel(date).toLowerCase()}.</span>
          <button type="button" className="btn btn-xs btn-ghost" onClick={clearDraft}>Rensa utkast</button>
        </div>
      )}

      {existingForDate && (
        <div className="ll-info-box row-between" style={{ gap: 10, flexWrap: 'wrap', borderColor: 'rgba(245, 194, 107, 0.36)', background: 'rgba(245, 158, 11, 0.08)' }} role="status">
          <span>
            <b>{dateLabel(date)}</b> har redan {fmt(existingForDate.sales)} sälj ({fmtMoney(existingForDate.tb_sek)}). Om du sparar nu ersätts den posten.
          </span>
          <button type="button" className="btn btn-xs btn-primary" onClick={() => applyEntryFields(existingForDate)}>
            Ladda befintlig dag
          </button>
        </div>
      )}

      <div className="entry-top">
        <div className="g-2" style={{ flex: 1 }}>
          <div className="field">
            <label className="label" htmlFor="ef-date">Datum</label>
            <input id="ef-date" className="input" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} required disabled={busy} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ef-hours">
              Timmar (valfritt)
              <span className="row" style={{ gap: 4 }}>
                {lastLoggedHours != null && hours === '' && (
                  <button
                    type="button"
                    className="label-action"
                    onClick={() => setHours(String(lastLoggedHours))}
                    disabled={busy}
                  >
                    Senaste ({lastLoggedHours}h)
                  </button>
                )}
                {[4, 6, 8].map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="label-action"
                    onClick={() => setHours(String(h))}
                    disabled={busy}
                  >
                    {h}h
                  </button>
                ))}
              </span>
            </label>
            <input id="ef-hours" className="input" type="number" min="0" max="24" step="0.25" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="t.ex. 8" disabled={busy} />
          </div>
        </div>
        {goals && (
          <div className="entry-goal" title={`Dagsmål ${goals.daily_sales} sälj`}>
            <Ring value={goalPct} size={74} stroke={7} label={salesN ? `${goalPct}%` : '–'} sub={`av ${goals.daily_sales}`} tone={goalPct >= 100 ? 'mint' : 'ice'} />
          </div>
        )}
      </div>

      <div className="g-2">
        <div className="field">
          <label className="label" htmlFor="ef-sales">Totalt antal sälj</label>
          <div className="stepper stepper-lg">
            <button type="button" onClick={() => setSalesInt(salesN - 1)} disabled={busy || salesN <= 0} aria-label="Minska med 1"><Icon name="minus" size={15} /></button>
            <input id="ef-sales" autoFocus={!activeEntry} type="number" min="0" step="1" inputMode="numeric" value={sales} onChange={(e) => setSales(e.target.value.replace(/^0+(?=\d)/, ''))} onBlur={() => { setSales(salesN ? String(salesN) : ''); suggestTb(); }} required disabled={busy} aria-label="Antal sälj" />
            <button type="button" className="plus" onClick={() => setSalesInt(salesN + 1)} disabled={busy} aria-label="Öka med 1"><Icon name="plus" size={15} /></button>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="ef-tb">
            Totalt TB (kr)
            {avgTb != null && tb === '' && (
              <button type="button" className="label-action" onClick={suggestTb}>Föreslå {Math.round(avgTb * (salesN || 1)).toLocaleString('sv-SE')} (snitt {Math.round(avgTb).toLocaleString('sv-SE')}/sälj)</button>
            )}
          </label>
          <input id="ef-tb" className="input" type="number" min="0" step="1" inputMode="decimal" value={tb} onChange={(e) => setTb(e.target.value)} required disabled={busy} />
        </div>
      </div>

      <div className="ll-form-section">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <div className="card-kicker">Produktuppdelning</div>
            <div className="card-note">Valfritt. Tomma fält visas som &ldquo;Ej uppdelat&rdquo; i statistiken.</div>
          </div>
          {splitTouched && <span className={`badge ${splitError ? 'red' : splitSum === salesN ? 'green' : 'mint'}`}>{splitSum} / {salesN} sälj{splitSum < salesN && !splitError ? ' · resten ej uppdelat' : ''}</span>}
        </div>
        <div className="g-3">
          <div className="field">
            <label className="label" htmlFor="ef-brand"><span className="dot brand" style={{ marginRight: 6 }} />Brandkollen — sälj</label>
            <input id="ef-brand" className="input" type="number" min="0" step="1" inputMode="numeric" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="0" disabled={busy} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ef-kons"><span className="dot kons" style={{ marginRight: 6 }} />Konsumentkollen — sälj</label>
            <input id="ef-kons" className="input" type="number" min="0" step="1" inputMode="numeric" value={kons} onChange={(e) => setKons(e.target.value)} placeholder="0" disabled={busy} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ef-bolag"><span className="dot bolag" style={{ marginRight: 6 }} />Bolagskollen — sälj</label>
            <input id="ef-bolag" className="input" type="number" min="0" step="1" inputMode="numeric" value={bolag} onChange={(e) => setBolag(e.target.value)} placeholder="0" disabled={busy} />
          </div>
        </div>
        <div className="row" style={{ marginTop: 8, gap: 6 }}>
          <button type="button" className="chip-btn" onClick={() => setAll('brand')} disabled={busy || !salesN}>Allt → Brandkollen</button>
          <button type="button" className="chip-btn" onClick={() => setAll('kons')} disabled={busy || !salesN}>Allt → Konsumentkollen</button>
          <button type="button" className="chip-btn" onClick={() => setAll('bolag')} disabled={busy || !salesN}>Allt → Bolagskollen</button>
          <button type="button" className="chip-btn" onClick={splitRest} disabled={busy || !salesN || splitSum >= salesN}>Fördela resten</button>
          {splitTouched && <button type="button" className="chip-btn ghost" onClick={() => { setBrand(''); setKons(''); setBolag(''); setBrandTb(''); setKonsTb(''); setBolagTb(''); }} disabled={busy}>Rensa</button>}
        </div>
        <details style={{ marginTop: 10 }}>
          <summary className="hint" style={{ cursor: 'pointer' }}>Separat TB per produkt (valfritt)</summary>
          <div className="g-3" style={{ marginTop: 8 }}>
            <div className="field">
              <label className="label" htmlFor="ef-brandtb">Brandkollen — TB</label>
              <input id="ef-brandtb" className="input" type="number" min="0" step="1" inputMode="decimal" value={brandTb} onChange={(e) => setBrandTb(e.target.value)} placeholder="0" disabled={busy} />
            </div>
            <div className="field">
              <label className="label" htmlFor="ef-constb">Konsumentkollen — TB</label>
              <input id="ef-constb" className="input" type="number" min="0" step="1" inputMode="decimal" value={konsTb} onChange={(e) => setKonsTb(e.target.value)} placeholder="0" disabled={busy} />
            </div>
            <div className="field">
              <label className="label" htmlFor="ef-bolagtb">Bolagskollen — TB</label>
              <input id="ef-bolagtb" className="input" type="number" min="0" step="1" inputMode="decimal" value={bolagTb} onChange={(e) => setBolagTb(e.target.value)} placeholder="0" disabled={busy} />
            </div>
          </div>
        </details>
        {splitError && <div className="error-text" style={{ marginTop: 8 }}>Summan får inte överstiga totalt antal sälj.</div>}
      </div>

      <div className="ll-form-section">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <div className="card-kicker">Samtalsaktivitet (valfritt)</div>
            <div className="card-note">Låser upp konverteringsgrad och timmönster under Månad → Analys.</div>
          </div>
          <div className="row" style={{ gap: 5 }}>
            {liveAnswerRate != null && <span className="badge ice">{liveAnswerRate}% svar</span>}
            {liveConv != null && <span className="badge aqua">{liveConv}% konv.</span>}
            {liveTbPerCall != null && <span className="badge aqua">{liveTbPerCall} kr/samtal</span>}
          </div>
        </div>
        <div className="ll-call-grid">
          <div className="field">
            <label className="label" htmlFor="ef-calls">Samtal</label>
            <input id="ef-calls" className="input" type="number" min="0" step="1" inputMode="numeric" value={calls} onChange={(e) => setCalls(e.target.value)} placeholder="t.ex. 45" disabled={busy} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ef-contacts">Kontakter</label>
            <input id="ef-contacts" className="input" type="number" min="0" step="1" inputMode="numeric" value={contacts} onChange={(e) => setContacts(e.target.value)} placeholder="t.ex. 16" disabled={busy} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ef-avgcall">Snittid (min)</label>
            <input id="ef-avgcall" className="input" type="number" min="0" max="600" step="0.1" inputMode="decimal" value={avgCallMin} onChange={(e) => setAvgCallMin(e.target.value)} placeholder="t.ex. 3.4" disabled={busy} />
          </div>
        </div>
        <div className="row" style={{ marginTop: 8, gap: 6 }}>
          {[10, 25, 50].map((inc) => (
            <button
              key={inc}
              type="button"
              className="chip-btn"
              onClick={() => setCalls(String((callsN || 0) + inc))}
              disabled={busy}
            >
              +{inc} samtal
            </button>
          ))}
          {(calls !== '' || contacts !== '' || avgCallMin !== '') && (
            <button
              type="button"
              className="chip-btn ghost"
              onClick={() => { setCalls(''); setContacts(''); setAvgCallMin(''); }}
              disabled={busy}
            >
              Rensa aktivitet
            </button>
          )}
        </div>
        {activityError && <div className="error-text" style={{ marginTop: 8 }}>{activityError}</div>}
      </div>

      <div className="field">
        <span className="label">Dagens humör</span>
        <div className="row" role="group" aria-label="Dagens humör">
          {(['fire', 'great', 'ok', 'tired', 'bad'] as Mood[]).map((m) => (
            <button key={m} type="button" className={`btn btn-sm mood-btn ${mood === m ? 'btn-primary' : ''}`} onClick={() => setMood(mood === m ? null : m)} title={MOOD_LABEL[m!]} aria-pressed={mood === m}>
              <span className={`mood-dot mood-${m}`} aria-hidden="true" /> {MOOD_LABEL[m!]}
            </button>
          ))}
        </div>
      </div>

      <div className="g-2">
        <div className="field">
          <label className="label" htmlFor="ef-rating">Dagens rating (1–5)</label>
          <div className="rating" role="radiogroup" aria-label="Dagens rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={Number(rating) === n} className={`rating-star ${rating !== '' && Number(rating) >= n ? 'on' : ''}`} onClick={() => setRating(rating === String(n) ? '' : String(n))} aria-label={`${n} av 5`} disabled={busy}>
                <Icon name="star" size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="ef-tags">Taggar</label>
          <input id="ef-tags" className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="t.ex. företag, ny kund" disabled={busy} />
          {suggestions.length > 0 && (
            <div className="row" style={{ gap: 5, marginTop: 2 }}>
              {suggestions.map((t) => (
                <button key={t} type="button" className="chip-btn" onClick={() => setTags(currentTags.length ? `${currentTags.join(', ')}, ${t}` : t)} disabled={busy}>+ {t}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="field">
        <label className="label" htmlFor="ef-note">Anteckning</label>
        <textarea id="ef-note" className="textarea" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kort notis om dagen…" disabled={busy} />
        <div className="hint" style={{ textAlign: 'right' }}>{note.length}/500</div>
      </div>

      <div className="row" style={{ paddingTop: 2, flexWrap: 'wrap', gap: 8 }}>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          <Icon name="save" size={15} /> {busy ? 'Sparar…' : activeEntry ? 'Uppdatera registrering' : 'Spara registrering'}
        </button>
        {activeEntry && (
          <button className={`btn ${confirmDelete ? 'btn-danger solid' : 'btn-danger'}`} type="button" onClick={remove} disabled={busy}>
            <Icon name="trash" size={15} /> {confirmDelete ? 'Tryck igen för att ta bort' : 'Ta bort'}
          </button>
        )}
        {onCancel && (
          <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={busy}>
            Avbryt
          </button>
        )}
      </div>
      {!compact && (
        <div className="hint">
          En dag utan registrering räknas aldrig som noll. En registrerad dag med 0 sälj är en faktisk nolla.
        </div>
      )}
    </form>
  );
}
