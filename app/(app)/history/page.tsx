'use client';

import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useApp } from '@/components/app-provider';
import { AnimatedNumber } from '@/components/animated-number';
import { SpotlightSurface } from '@/components/experience-primitives';
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
import { PeriodCompareCard } from '@/components/period-compare';
import {
  currentMonthKey,
  dateLabel,
  downloadText,
  f1,
  fmt,
  fmtMoney,
  monthBounds,
  monthLabel,
  monthOptions,
  todayISO,
} from '@/lib/calc';
import type { Entry } from '@/lib/types';
import {
  SERVICE_KEYS,
  SERVICE_LABEL,
  SERVICE_SALES_FIELD,
  SERVICE_TB_FIELD,
  hasServiceSplit,
  serviceSalesSum,
  type ServiceKey,
} from '@/lib/services';

type HistoryRow = Entry & {
  seller_name: string;
  /** False when a service filter is active and the row has no TB registered for that service. */
  tbKnown: boolean;
};

/** Visar vilka tjänster en registrering innehåller. Historik utan delning visas som Ej uppdelat. */
function ServiceChips({ row }: { row: Entry }) {
  if (!hasServiceSplit(row)) return <span className="muted">Ej uppdelat</span>;
  const parts = SERVICE_KEYS.filter((k) => Number(row[SERVICE_SALES_FIELD[k]] || 0) > 0).map((k) => ({
    key: k,
    label: `${SERVICE_LABEL[k]} ${fmt(Number(row[SERVICE_SALES_FIELD[k]] || 0))}`,
  }));
  const unsplit = Math.max(0, Number(row.sales || 0) - serviceSalesSum(row));
  return (
    <span className="hist-service-chips">
      {parts.map((p) => (
        <span key={p.key} className="badge ice">{p.label}</span>
      ))}
      {unsplit > 0 && <span className="badge">Ej uppdelat {fmt(unsplit)}</span>}
    </span>
  );
}

/** Tjänsteuppdelning per rad för CSV: varje dag visar vad som faktiskt såldes, inte filterets namn. */
function serviceCsvText(row: Entry): string {
  if (!hasServiceSplit(row)) return 'Ej uppdelat';
  const parts = SERVICE_KEYS.filter((k) => Number(row[SERVICE_SALES_FIELD[k]] || 0) > 0).map(
    (k) => `${SERVICE_LABEL[k]} ${Number(row[SERVICE_SALES_FIELD[k]] || 0)}`,
  );
  const unsplit = Math.max(0, Number(row.sales || 0) - serviceSalesSum(row));
  if (unsplit > 0) parts.push(`Ej uppdelat ${unsplit}`);
  return parts.join(' + ');
}

const columnHelper = createColumnHelper<HistoryRow>();

function shortWeekday(iso: string): string {
  try {
    return new Intl.DateTimeFormat('sv-SE', { weekday: 'short', timeZone: 'UTC' })
      .format(new Date(`${iso}T12:00:00Z`))
      .replace('.', '');
  } catch {
    return '';
  }
}

function NotePreview({ text }: { text: string | null | undefined }) {
  const [expanded, setExpanded] = useState(false);
  const clean = (text || '').trim();
  if (!clean) return <span className="muted">—</span>;
  const isLong = clean.length > 78;
  const shown = !isLong || expanded ? clean : `${clean.slice(0, 75).trimEnd()}…`;
  return (
    <div className="hist-note-cell">
      <span className="hist-note-text">{shown}</span>
      {isLong && (
        <button
          type="button"
          className="hist-note-toggle"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {expanded ? 'Visa mindre' : 'Visa mer'}
        </button>
      )}
    </div>
  );
}

export default function HistoryPage() {
  const { me, data, loading, openRegister, toast } = useApp();
  const isManager = me.role === 'manager';
  const curMonth = currentMonthKey();
  const today = data?.now?.slice(0, 10) || todayISO();

  const sellers = useMemo(() => (data?.team || []).filter((t) => t.role === 'seller'), [data]);
  const sellerNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of data?.team || []) map[m.username] = m.display_name;
    return map;
  }, [data?.team]);

  const [scope, setScope] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [service, setService] = useState<'all' | ServiceKey>('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'entry_date', desc: true }]);

  const allEntries = useMemo<Entry[]>(() => {
    if (!data) return [];
    if (!isManager) return (data.myEntries || []) as Entry[];
    if (scope === 'all') {
      const sellerSet = new Set(sellers.map((s) => s.username));
      return data.team.flatMap((t) => t.entries as Entry[]).filter((e) => sellerSet.has(e.seller_username));
    }
    const target = data.team.find((t) => t.username === scope);
    return (target?.entries || []) as Entry[];
  }, [data, isManager, scope, sellers]);

  const months = useMemo(
    () => monthOptions(allEntries, curMonth).slice().reverse(),
    [allEntries, curMonth],
  );

  const monthFiltered = useMemo(() => {
    if (selectedMonth === 'all') return allEntries;
    const { start, end } = monthBounds(selectedMonth);
    return allEntries.filter((e) => e.entry_date >= start && e.entry_date <= end);
  }, [allEntries, selectedMonth]);

  const rows = useMemo<HistoryRow[]>(() => {
    const q = search.trim().toLowerCase();
    const searched = monthFiltered
      .map((e) => ({
        ...e,
        seller_name: sellerNames[e.seller_username] || e.seller_username,
        tbKnown: true,
      }))
      .filter((r) => {
        if (!q) return true;
        if (r.entry_date.includes(q) || dateLabel(r.entry_date).toLowerCase().includes(q)) return true;
        if (isManager && r.seller_name.toLowerCase().includes(q)) return true;
        if (!isManager && r.note && r.note.toLowerCase().includes(q)) return true;
        return false;
      });
    if (service === 'all') return searched;
    // Tjänstfilter: visa endast dagar med sälj i vald tjänst, med tjänstens egna sälj och TB.
    // Dagar utan TB för tjänsten visas med "—" i stället för 0 kr.
    const salesField = SERVICE_SALES_FIELD[service];
    const tbField = SERVICE_TB_FIELD[service];
    return searched
      .filter((r) => Number(r[salesField] || 0) > 0)
      .map((r) => {
        const svcTb = r[tbField];
        return {
          ...r,
          sales: Number(r[salesField] || 0),
          tb_sek: svcTb == null ? 0 : Number(svcTb),
          tbKnown: svcTb != null,
        };
      });
  }, [monthFiltered, search, sellerNames, isManager, service]);

  const totals = useMemo(() => {
    const sales = rows.reduce((s, r) => s + Number(r.sales || 0), 0);
    const tb = rows.reduce((s, r) => s + Number(r.tb_sek || 0), 0);
    // Snitt-TB räknas endast på sälj där TB är registrerad.
    const tbSales = rows.reduce((s, r) => s + (r.tbKnown ? Number(r.sales || 0) : 0), 0);
    const hours = rows.reduce((s, r) => s + Number(r.hours || 0), 0);
    const maxSales = rows.reduce((m, r) => Math.max(m, Number(r.sales || 0)), 1);
    return {
      count: rows.length,
      sales,
      tb,
      hours,
      maxSales,
      avgTbPerSale: tbSales > 0 ? tb / tbSales : null,
    };
  }, [rows]);

  const columns = useMemo<ColumnDef<HistoryRow, any>[]>(() => {
    const list: ColumnDef<HistoryRow, any>[] = [
      columnHelper.accessor('entry_date', {
        id: 'entry_date',
        header: 'Datum',
        cell: (info) => {
          const row = info.row.original;
          const isToday = row.entry_date === today;
          return (
            <div className="hist-date-cell">
              <span className="hist-weekday">{shortWeekday(row.entry_date)}</span>
              <span className="num hist-date-str">{row.entry_date}</span>
              {isToday && <Badge tone="aqua">Idag</Badge>}
              {isManager && scope === 'all' && (
                <span className="hist-seller-tag">{row.seller_name}</span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('sales', {
        id: 'sales',
        header: 'Sälj',
        cell: (info) => {
          const val = Number(info.getValue() || 0);
          const ratio = Math.min(100, Math.round((val / Math.max(1, totals.maxSales)) * 100));
          return (
            <div className="hist-sales-cell num">
              <span className="hist-sales-num">{fmt(val)}</span>
              <span className="hist-sales-bar" aria-hidden="true">
                <span style={{ width: `${ratio}%` }} />
              </span>
            </div>
          );
        },
      }),
      columnHelper.accessor('tb_sek', {
        id: 'tb_sek',
        header: 'TB',
        cell: (info) => (
          <span className="num hist-tb-val">
            {info.row.original.tbKnown ? fmtMoney(info.getValue()) : '—'}
          </span>
        ),
      }),
      columnHelper.accessor((r) => (r.hours != null && Number(r.hours) > 0 ? Number(r.hours) : -1), {
        id: 'hours',
        header: 'Timmar',
        cell: (info) => {
          const h = info.row.original.hours;
          return <span className="num muted">{h != null && Number(h) > 0 ? `${f1(Number(h))} h` : '—'}</span>;
        },
      }),
    ];

    if (!isManager) {
      list.push(
        columnHelper.accessor((r) => r.note || '', {
          id: 'note',
          header: 'Anteckning',
          enableSorting: false,
          cell: (info) => <NotePreview text={info.row.original.note} />,
        }),
      );
      list.push(
        columnHelper.display({
          id: 'edit',
          header: '',
          cell: (info) => {
            const row = info.row.original;
            return (
              <button
                type="button"
                className="btn btn-xs btn-ghost hist-edit-btn"
                onClick={() => openRegister({ date: row.entry_date, entry: row })}
                aria-label={`Redigera ${row.entry_date}`}
              >
                <Icon name="edit" size={13} /> Redigera
              </button>
            );
          },
        }),
      );
    } else {
      list.push(
        columnHelper.accessor((r) => (r.sales > 0 ? r.tb_sek / r.sales : 0), {
          id: 'avg_tb',
          header: 'Snitt-TB/sälj',
          cell: (info) => {
            const row = info.row.original;
            return <span className="num muted">{row.sales > 0 && row.tbKnown ? fmtMoney(row.tb_sek / row.sales) : '—'}</span>;
          },
        }),
      );
    }
    // "Alla tjänster": visa vilken tjänst varje dag innehåller, direkt efter TB.
    if (service === 'all') {
      const tbIndex = list.findIndex((c) => (c as { id?: string }).id === 'tb_sek');
      list.splice(
        tbIndex + 1,
        0,
        columnHelper.display({
          id: 'service',
          header: 'Tjänst',
          cell: (info) => <ServiceChips row={info.row.original} />,
        }),
      );
    }
    return list;
  }, [today, isManager, scope, openRegister, totals.maxSales, service]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const sortedRows = table.getRowModel().rows;

  function exportCsv() {
    if (!rows.length) return toast('Inga rader att exportera i urvalet.', 'info');
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = isManager
      ? ['datum', 'säljare', 'sälj', 'tb_sek', 'tjänst', 'timmar']
      : ['datum', 'säljare', 'sälj', 'tb_sek', 'tjänst', 'timmar', 'anteckning'];
    const lines = [headers.join(';')];
    for (const r of rows) {
      const tbCell = r.tbKnown ? r.tb_sek : '';
      const serviceCell = service === 'all' ? serviceCsvText(r) : SERVICE_LABEL[service];
      const vals = isManager
        ? [r.entry_date, r.seller_name, r.sales, tbCell, serviceCell, r.hours ?? '']
        : [r.entry_date, r.seller_name, r.sales, tbCell, serviceCell, r.hours ?? '', r.note ?? ''];
      lines.push(vals.map(esc).join(';'));
    }
    const suffix = selectedMonth === 'all' ? 'alla-manader' : selectedMonth;
    const serviceSuffix = service === 'all' ? '' : `-${service}`;
    downloadText(`label-lab-historik-${suffix}${serviceSuffix}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast('Historiken exporterades som CSV.');
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={86} />
        <Skeleton height={82} />
        <Skeleton height={340} />
      </div>
    );
  }

  const monthHeading = selectedMonth === 'all' ? 'Alla månader' : monthLabel(selectedMonth);

  return (
    <div className="ll-page">
      <SpotlightSurface className="card hist-hero" ariaLabel="Historikhuvud" beam>
        <div className="row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker aqua">
              {isManager ? 'HISTORIK · TEAMETS LOGGBOK' : 'HISTORIK · MINA ARBETSDAGAR'}
            </span>
            <h1 className="ll-title" style={{ marginTop: 6 }}>Historik</h1>
            <p className="ll-subtitle" style={{ marginTop: 4 }}>
              {isManager
                ? 'Ren, sökbar loggbok över registrerade arbetsdagar i teamet.'
                : 'Stilren loggbok över alla dina arbetsdagar — filtrera, sök och justera på sekunder.'}
            </p>
          </div>

          <div className="ll-actions">
            <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
              <Icon name="download" size={14} /> CSV
            </button>
            {!isManager && (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openRegister()}>
                <Icon name="plus" size={14} /> Registrera dag
              </button>
            )}
          </div>
        </div>

        {/* Stilren kontrollrad integrerad direkt i headern */}
        <div className="hist-controls">
          <div className="hist-filter-pills">
            <select
              className="select hist-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Välj historisk månad"
            >
              <option value="all">Alla månader</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>

            <div className="hist-service-filter" role="group" aria-label="Filtrera på tjänst">
              {(['all', ...SERVICE_KEYS] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`btn btn-sm ${service === k ? 'btn-primary' : ''}`}
                  aria-pressed={service === k}
                  onClick={() => setService(k)}
                >
                  {k === 'all' ? 'Alla tjänster' : SERVICE_LABEL[k]}
                </button>
              ))}
            </div>

            {isManager && sellers.length > 0 && (
              <select
                className="select hist-month-select"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                aria-label="Filtrera säljare"
              >
                <option value="all">Hela teamet</option>
                {sellers.map((s) => (
                  <option key={s.username} value={s.username}>
                    {s.display_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="hist-search-wrap">
            <Icon name="search" size={14} />
            <input
              type="search"
              className="input hist-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isManager ? 'Sök datum eller säljare…' : 'Sök datum eller anteckning…'}
              aria-label="Sök i historiken"
            />
          </div>
        </div>
      </SpotlightSurface>

      {/* 4 rena Studio KPI-tiles */}
      <section className="hist-kpi-grid" aria-label="Summering av urval">
        <div className="hist-kpi-tile">
          <span className="hist-kpi-lbl">Urval</span>
          <strong className="hist-kpi-val" style={{ fontSize: 18 }}>{monthHeading}</strong>
          <span className="hist-kpi-sub num">{fmt(totals.count)} registrerade dagar</span>
        </div>
        <div className="hist-kpi-tile">
          <span className="hist-kpi-lbl">Sälj{service === 'all' ? '' : ` · ${SERVICE_LABEL[service]}`}</span>
          <strong className="hist-kpi-val num">
            <AnimatedNumber value={totals.sales} /> st
          </strong>
          <span className="hist-kpi-sub num">
            {totals.count > 0 ? `${f1(totals.sales / totals.count)} i snitt/dag` : 'Inga rader'}
          </span>
        </div>
        <div className="hist-kpi-tile is-aqua">
          <span className="hist-kpi-lbl">Täckningsbidrag (TB)</span>
          <strong className="hist-kpi-val num" style={{ color: 'var(--aqua-2)' }}>
            {fmtMoney(totals.tb)}
          </strong>
          <span className="hist-kpi-sub num">
            {totals.avgTbPerSale != null ? `Snitt ${fmtMoney(totals.avgTbPerSale)}/affär` : '—'}
          </span>
        </div>
        <div className="hist-kpi-tile">
          <span className="hist-kpi-lbl">Timmar</span>
          <strong className="hist-kpi-val num">
            {totals.hours > 0 ? `${f1(totals.hours)} h` : '—'}
          </strong>
          <span className="hist-kpi-sub num">
            {totals.hours > 0 ? `${f1(totals.sales / totals.hours)} sälj/timme` : 'Ej loggat'}
          </span>
        </div>
      </section>

      {/* Stilren loggbok */}
      <PeriodCompareCard
        entries={allEntries}
        today={today}
        scopeLabel={isManager ? (scope === 'all' ? 'Teamet' : sellerNames[scope] || scope) : 'Dina registreringar'}
      />

      <section className="card hist-table-card" aria-label="Registrerade dagar">
        <div className="row-between hist-table-head">
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <h2 style={{ fontSize: 16.5, fontWeight: 680, margin: 0 }}>Registrerade dagar</h2>
            <Badge tone="aqua">{fmt(sortedRows.length)}</Badge>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            Klicka på rubrik för att sortera
          </span>
        </div>

        {sortedRows.length === 0 ? (
          <div className="hist-empty">
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
              Inga registrerade dagar matchar det aktuella filtret.
            </p>
            {(selectedMonth !== 'all' || search) && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ marginTop: 10 }}
                onClick={() => {
                  setSelectedMonth('all');
                  setSearch('');
                }}
              >
                Visa alla månader
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hist-desktop-table">
              <table className="tbl tbl-history hist-clean-tbl">
                <thead>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => {
                        const canSort = header.column.getCanSort();
                        const sortDir = header.column.getIsSorted();
                        const numeric =
                          header.id === 'sales' ||
                          header.id === 'tb_sek' ||
                          header.id === 'hours' ||
                          header.id === 'avg_tb';
                        return (
                          <th
                            key={header.id}
                            className={numeric ? 'num' : undefined}
                            style={{ width: header.id === 'edit' ? 104 : undefined }}
                          >
                            {canSort ? (
                              <button
                                type="button"
                                className={`hist-sort-btn${sortDir ? ' is-sorted' : ''}`}
                                onClick={header.column.getToggleSortingHandler()}
                              >
                                {flexRender(header.column.columnDef.header, header.getContext())}
                                <span className="hist-sort-ind" aria-hidden="true">
                                  {sortDir === 'asc' ? '↑' : sortDir === 'desc' ? '↓' : '↕'}
                                </span>
                              </button>
                            ) : (
                              flexRender(header.column.columnDef.header, header.getContext())
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {sortedRows.map((row) => (
                    <tr key={`${row.original.seller_username}-${row.original.entry_date}`} className="hist-clean-row">
                      {row.getVisibleCells().map((cell) => {
                        const numeric =
                          cell.column.id === 'sales' ||
                          cell.column.id === 'tb_sek' ||
                          cell.column.id === 'hours' ||
                          cell.column.id === 'avg_tb';
                        return (
                          <td
                            key={cell.id}
                            className={numeric ? 'num' : undefined}
                            style={{ verticalAlign: 'middle' }}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="hist-mobile-list">
              {sortedRows.map((row) => {
                const r = row.original;
                return (
                  <article
                    key={`${r.seller_username}-${r.entry_date}`}
                    className="hist-mobile-card"
                  >
                    <div className="row-between" style={{ gap: 8 }}>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="hist-weekday">{shortWeekday(r.entry_date)}</span>
                        <strong className="num" style={{ fontSize: 14 }}>{r.entry_date}</strong>
                        {r.entry_date === today && <Badge tone="aqua">Idag</Badge>}
                        {isManager && scope === 'all' && (
                          <span className="hist-seller-tag">{r.seller_name}</span>
                        )}
                      </div>
                      {!isManager && (
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost hist-edit-btn"
                          onClick={() => openRegister({ date: r.entry_date, entry: r })}
                        >
                          <Icon name="edit" size={12} /> Redigera
                        </button>
                      )}
                    </div>

                    <div className="hist-mobile-metrics">
                      <div>
                        <span>Sälj</span>
                        <b>{fmt(r.sales)}</b>
                      </div>
                      <div>
                        <span>TB</span>
                        <b style={{ color: 'var(--aqua-2)' }}>{fmtMoney(r.tb_sek)}</b>
                      </div>
                      <div>
                        <span>Timmar</span>
                        <b>{r.hours != null && Number(r.hours) > 0 ? `${f1(Number(r.hours))} h` : '—'}</b>
                      </div>
                    </div>

                    {!isManager && r.note && (
                      <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--bd)' }}>
                        <NotePreview text={r.note} />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
