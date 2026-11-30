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
import { Icon } from '@/components/icons';
import { Badge, Skeleton } from '@/components/ui';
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

type HistoryRow = Entry & {
  seller_name: string;
};

const columnHelper = createColumnHelper<HistoryRow>();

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
    return monthFiltered
      .map((e) => ({
        ...e,
        seller_name: sellerNames[e.seller_username] || e.seller_username,
      }))
      .filter((r) => {
        if (!q) return true;
        if (r.entry_date.includes(q) || dateLabel(r.entry_date).toLowerCase().includes(q)) return true;
        if (isManager && r.seller_name.toLowerCase().includes(q)) return true;
        if (!isManager && r.note && r.note.toLowerCase().includes(q)) return true;
        return false;
      });
  }, [monthFiltered, search, sellerNames, isManager]);

  const totals = useMemo(() => {
    const sales = rows.reduce((s, r) => s + Number(r.sales || 0), 0);
    const tb = rows.reduce((s, r) => s + Number(r.tb_sek || 0), 0);
    const hours = rows.reduce((s, r) => s + Number(r.hours || 0), 0);
    return {
      count: rows.length,
      sales,
      tb,
      hours,
      avgTbPerSale: sales > 0 ? tb / sales : null,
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
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="num" style={{ fontWeight: 600 }}>{row.entry_date}</span>
              {isToday && <Badge tone="aqua">Idag</Badge>}
              {isManager && scope === 'all' && (
                <span className="muted" style={{ fontSize: 12 }}>· {row.seller_name}</span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('sales', {
        id: 'sales',
        header: 'Sälj',
        cell: (info) => <span className="num" style={{ fontWeight: 650 }}>{fmt(info.getValue())}</span>,
      }),
      columnHelper.accessor('tb_sek', {
        id: 'tb_sek',
        header: 'TB',
        cell: (info) => (
          <span className="num" style={{ fontWeight: 600, color: 'var(--aqua-2)' }}>
            {fmtMoney(info.getValue())}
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
            return <span className="num muted">{row.sales > 0 ? fmtMoney(row.tb_sek / row.sales) : '—'}</span>;
          },
        }),
      );
    }
    return list;
  }, [today, isManager, scope, openRegister]);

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
      ? ['datum', 'säljare', 'sälj', 'tb_sek', 'timmar']
      : ['datum', 'säljare', 'sälj', 'tb_sek', 'timmar', 'anteckning'];
    const lines = [headers.join(';')];
    for (const r of rows) {
      const vals = isManager
        ? [r.entry_date, r.seller_name, r.sales, r.tb_sek, r.hours ?? '']
        : [r.entry_date, r.seller_name, r.sales, r.tb_sek, r.hours ?? '', r.note ?? ''];
      lines.push(vals.map(esc).join(';'));
    }
    const suffix = selectedMonth === 'all' ? 'alla-manader' : selectedMonth;
    downloadText(`label-lab-historik-${suffix}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast('Historiken exporterades som CSV.');
  }

  if (loading) {
    return (
      <div className="ll-page">
        <Skeleton height={56} />
        <Skeleton height={86} />
        <Skeleton height={340} />
      </div>
    );
  }

  const monthHeading = selectedMonth === 'all' ? 'Alla månader' : monthLabel(selectedMonth);

  return (
    <div className="ll-page">
      <header className="ll-header">
        <div>
          <span className="ll-kicker aqua">
            {isManager ? 'HISTORIK · TEAMETS REGISTRERINGAR' : 'PERSONLIGT · REGISTRERADE DAGAR'}
          </span>
          <h1 className="ll-title" style={{ marginTop: 6 }}>Historik</h1>
          <p className="ll-subtitle">
            {isManager
              ? 'Filtrera teamets registrerade dagar per månad eller säljare. Privata anteckningar delas aldrig.'
              : 'Alla dina registrerade arbetsdagar — filtrera på månad, läs anteckningar och redigera vid behov.'}
          </p>
        </div>

        <div className="ll-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={exportCsv}>
            <Icon name="download" size={14} /> Exportera CSV
          </button>
          {!isManager && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openRegister()}>
              <Icon name="plus" size={14} /> Registrera dag
            </button>
          )}
        </div>
      </header>

      {/* Enkelt filterfält */}
      <div className="hist-toolbar">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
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

          {isManager && sellers.length > 0 && (
            <select
              className="select"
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

      {/* Kompakt totalsummering för aktivt urval */}
      <section className="ll-strip" aria-label="Summering av urval">
        <div className="ll-strip-item">
          <span className="ll-strip-label">Urval</span>
          <span className="ll-strip-val" style={{ fontSize: 18 }}>{monthHeading}</span>
          <span className="ll-strip-sub">{fmt(totals.count)} registrerade dagar</span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Sälj</span>
          <span className="ll-strip-val">{fmt(totals.sales)} st</span>
          <span className="ll-strip-sub">
            {totals.count > 0 ? `${f1(totals.sales / totals.count)} i snitt/dag` : 'Inga rader'}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Täckningsbidrag (TB)</span>
          <span className="ll-strip-val" style={{ color: 'var(--aqua-2)' }}>{fmtMoney(totals.tb)}</span>
          <span className="ll-strip-sub">
            {totals.avgTbPerSale != null ? `Snitt ${fmtMoney(totals.avgTbPerSale)}/affär` : '—'}
          </span>
        </div>
        <div className="ll-strip-item">
          <span className="ll-strip-label">Arbetade timmar</span>
          <span className="ll-strip-val">{totals.hours > 0 ? `${f1(totals.hours)} h` : '—'}</span>
          <span className="ll-strip-sub">
            {totals.hours > 0 ? `${f1(totals.sales / totals.hours)} sälj/timme` : 'Ej loggade timmar'}
          </span>
        </div>
      </section>

      {/* Ren, luftig tabell för registrerade dagar */}
      <section className="card hist-table-card" aria-label="Registrerade dagar">
        <div className="row-between" style={{ marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
          <div>
            <span className="ll-kicker">Loggbok</span>
            <h2 style={{ fontSize: 17, fontWeight: 650, marginTop: 3 }}>
              Registrerade dagar
            </h2>
          </div>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {fmt(sortedRows.length)} {sortedRows.length === 1 ? 'dag' : 'dagar'} · Klicka på kolumnrubrik för att sortera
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
            {/* Desktop table */}
            <div className="hist-desktop-table">
              <table className="tbl tbl-history">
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
                                className="hist-sort-btn"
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
                    <tr key={`${row.original.seller_username}-${row.original.entry_date}`}>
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
                            style={{ verticalAlign: 'top' }}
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

            {/* Mobile cards */}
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
                        <strong className="num" style={{ fontSize: 14 }}>{r.entry_date}</strong>
                        {r.entry_date === today && <Badge tone="aqua">Idag</Badge>}
                        {isManager && scope === 'all' && (
                          <span className="muted" style={{ fontSize: 12 }}>· {r.seller_name}</span>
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
