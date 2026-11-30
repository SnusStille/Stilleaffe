import type { IconName } from '@/components/icons';
import { addDays, dateLabel, fmt, fmtMoney, monthLabel, todayISO } from './calc';
import type { Entry, Role, TeamMember } from './types';

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1, 12, 0, 0));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export type CommandAction =
  | { type: 'navigate'; href: string }
  | { type: 'register'; date?: string }
  | { type: 'edit-entry'; entry: Entry }
  | { type: 'quick-plus' }
  | { type: 'refresh' }
  | { type: 'copy-day' }
  | { type: 'copy-report' }
  | { type: 'copy-weekly' }
  | { type: 'toggle-sound' }
  | { type: 'toggle-motion' }
  | { type: 'toggle-sidebar' }
  | { type: 'toggle-focus' }
  | { type: 'ask-ai' }
  | { type: 'shortcuts' }
  | { type: 'logout' };

export type CommandGroup = 'Navigera' | 'Säljare' | 'Period' | 'Åtgärder' | 'Registreringar' | 'Inställningar';

export type Command = {
  id: string;
  label: string;
  group: CommandGroup;
  icon: IconName;
  action: CommandAction;
  keywords?: string;
  meta?: string;
  role?: Role;
  hint?: string;
};

export type NavSection = 'ÖVERSIKT' | 'PERSONLIGT' | 'TEAM' | 'VERKTYG' | 'KONTO';

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  section: NavSection;
  keywords: string;
  badge?: 'chat' | 'ai';
};

/**
 * Clean 5-group navigation separating personal work, team views, and interactive tools:
 * - ÖVERSIKT: Dashboard (idag), Sales Radar (lugn daglig överblick & takt)
 * - PERSONLIGT: Månad, Mina mål, Julkalendern, Historik, Motivation
 * - TEAM: Teamöversikt (strikt teamdata), Gruppchatt
 * - VERKTYG: Verktygshubb (What-If Simulator, Snabbfråga, Dags-replay, Pacing, Standup & Digital Twin), AI Coach
 * - KONTO: Konto & säkerhet
 */
export const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Dashboard',
    icon: 'overview',
    section: 'ÖVERSIKT',
    keywords: 'hem översikt start idag ring behov daily focus morgonmål puls',
  },
  {
    href: '/radar',
    label: 'Sales Radar',
    icon: 'activity',
    section: 'ÖVERSIKT',
    keywords: 'sales radar överblick signaler prognos takt',
  },
  {
    href: '/month',
    label: 'Månad',
    icon: 'month',
    section: 'PERSONLIGT',
    keywords: 'månad månadsöversikt mål tb resultat prognos csv kalkyl månadsloppet statistik analys heatmap tratt personligt',
  },
  {
    href: '/goals',
    label: 'Mina mål',
    icon: 'goals',
    section: 'PERSONLIGT',
    keywords: 'mina mål månadsmål veckomål dagsmål målstyrning fokus budget sätta mål personligt',
  },
  {
    href: '/advent',
    label: 'Julkalendern',
    icon: 'calendar',
    section: 'PERSONLIGT',
    keywords: 'julkalender julkalendern lucka luckor arbetstid säljmål fokusområde morgondagens arbetspass 10:00 mission',
  },
  {
    href: '/history',
    label: 'Historik',
    icon: 'history',
    section: 'PERSONLIGT',
    keywords: 'historik tidigare månader år jämförelse gamla mål trender över tid anteckningar tabell',
  },
  {
    href: '/motivation',
    label: 'Motivation',
    icon: 'flame',
    section: 'PERSONLIGT',
    keywords: 'motivation energi citat fokus driv disciplin försäljning mentalitet inspiration radio musik',
  },
  {
    href: '/team',
    label: 'Teamöversikt',
    icon: 'team',
    section: 'TEAM',
    keywords: 'team gemensam mål chef rekord milstolpar arbetsvecka teamstatistik produktmix täckning',
  },
  {
    href: '/team/chat',
    label: 'Gruppchatt',
    icon: 'comments',
    section: 'TEAM',
    keywords: 'chat chatt gruppchatt meddelanden realtid reaktioner svara fäst omnämn',
    badge: 'chat',
  },
  {
    href: '/tools',
    label: 'Verktyg',
    icon: 'wrench',
    section: 'VERKTYG',
    keywords: 'verktyg simulator what-if dagsreplay replay pacing gap operativt standup digital twin snabbfråga',
  },
  {
    href: '/ai-coach',
    label: 'AI Coach',
    icon: 'ai',
    section: 'VERKTYG',
    keywords: 'ai coach rådgivare förslag analys prompt claude verktyg',
    badge: 'ai',
  },
  {
    href: '/settings',
    label: 'Konto',
    icon: 'settings',
    section: 'KONTO',
    keywords: 'konto säkerhet byt lösenord preferenser påminnelser herobase synk inställningar',
  },
];

export function buildCommands(): Command[] {
  const nav: Command[] = [
    ...NAV_ITEMS.map((n) => ({
      id: `nav:${n.href}`,
      label: n.label,
      group: 'Navigera' as const,
      icon: n.icon,
      action: { type: 'navigate' as const, href: n.href },
      keywords: n.keywords,
    })),
    {
      id: 'nav:/tools?tool=simulator',
      label: 'Verktyg · What-If Simulator',
      group: 'Navigera',
      icon: 'sliders',
      action: { type: 'navigate', href: '/tools?tool=simulator' },
      keywords: 'what-if simulator simulera timmar svarsfrekvens sälj per timme scenario verktyg',
    },
    {
      id: 'nav:/tools?tool=planner',
      label: 'Verktyg · Dagsplanerare',
      group: 'Navigera',
      icon: 'clock',
      action: { type: 'navigate', href: '/tools?tool=planner' },
      keywords: 'dagsplanerare smart day planner timmar samtal takt idag verktyg',
    },
    {
      id: 'nav:/tools?tool=ask',
      label: 'Verktyg · Snabbfråga (AI)',
      group: 'Navigera',
      icon: 'sparkles',
      action: { type: 'navigate', href: '/tools?tool=ask' },
      keywords: 'ask label lab snabbfråga ai siffror verktyg',
    },
    {
      id: 'nav:/tools?tool=replay',
      label: 'Verktyg · Dags-replay (Timme för timme)',
      group: 'Navigera',
      icon: 'play',
      action: { type: 'navigate', href: '/tools?tool=replay' },
      keywords: 'replay dagsreplay timmar dagsförlopp verktyg',
    },
    {
      id: 'nav:/tools?tool=impact',
      label: 'Verktyg · Pacing & Anomalier',
      group: 'Navigera',
      icon: 'activity',
      action: { type: 'navigate', href: '/tools?tool=impact' },
      keywords: 'pacing anomalier varningar tb effekt revenue impact verktyg',
    },
    {
      id: 'nav:/tools?tool=ops',
      label: 'Verktyg · Standup & Operativ hubb',
      group: 'Navigera',
      icon: 'check-circle',
      action: { type: 'navigate', href: '/tools?tool=ops' },
      keywords: 'standup morgonavstämning eod närvaro konsistens verktyg',
    },
    {
      id: 'nav:/tools?tool=twin',
      label: 'Verktyg · Team Digital Twin',
      group: 'Navigera',
      icon: 'team',
      role: 'manager',
      action: { type: 'navigate', href: '/tools?tool=twin' },
      keywords: 'digital twin team scenario kapacitet bemanning chef verktyg',
    },
    {
      id: 'nav:/month?view=analys',
      label: 'Personligt · Månadsanalys & Seller DNA',
      group: 'Navigera',
      icon: 'stats',
      action: { type: 'navigate', href: '/month?view=analys' },
      keywords: 'statistik grafer timme samtal konvertering tratt heatmap seller dna veckodag',
    },
    {
      id: 'nav:/team?view=analys',
      label: 'Team · Teamets analys & Produktmix',
      group: 'Navigera',
      icon: 'bar-chart',
      action: { type: 'navigate', href: '/team?view=analys' },
      keywords: 'team statistik gemensam utveckling konvertering produktmix heatmap brandkollen konsumentkollen',
    },
  ];
  const actions: Command[] = [
    { id: 'act:register', label: 'Registrera dagens siffror', group: 'Åtgärder', icon: 'plus', action: { type: 'register' }, keywords: 'ny registrering lägg in spara dag', role: 'seller', hint: 'N' },
    { id: 'act:register-yesterday', label: 'Registrera gårdagens siffror', group: 'Åtgärder', icon: 'calendar', action: { type: 'register', date: addDays(todayISO(), -1) }, keywords: 'igår saknad dag retroaktivt lägg in', role: 'seller' },
    { id: 'act:quick-plus', label: '+1 sälj idag', group: 'Åtgärder', icon: 'zap', action: { type: 'quick-plus' }, keywords: 'snabb plus lägg till', role: 'seller' },
    { id: 'act:refresh', label: 'Uppdatera siffrorna', group: 'Åtgärder', icon: 'refresh', action: { type: 'refresh' }, keywords: 'ladda om refresh hämta', hint: 'R' },
    { id: 'act:copy-day', label: 'Kopiera dagens avstämning', group: 'Åtgärder', icon: 'copy', action: { type: 'copy-day' }, keywords: 'dagens avstämning standup check-in kopiera slack whatsapp' },
    { id: 'act:copy-report', label: 'Kopiera månadsrapport', group: 'Åtgärder', icon: 'copy', action: { type: 'copy-report' }, keywords: 'dela whatsapp sammanfattning text rapport' },
    { id: 'act:copy-weekly', label: 'Kopiera veckobrev', group: 'Åtgärder', icon: 'mail', action: { type: 'copy-weekly' }, keywords: 'veckobrev fokus sammanfattning veckorapport' },
    { id: 'act:shortcuts', label: 'Visa kortkommandon', group: 'Åtgärder', icon: 'keyboard', action: { type: 'shortcuts' }, keywords: 'hjälp tangentbord shortcuts', hint: '?' },
    { id: 'act:ask-ai', label: 'Öppna Ask Label Lab (Snabb AI-analys)', group: 'Åtgärder', icon: 'sparkles', action: { type: 'ask-ai' }, keywords: 'ask ai fråga statistik prognos trend svar', hint: 'A' },
    { id: 'act:focus-mode', label: 'Växla Fokusläge (Focus Mode)', group: 'Åtgärder', icon: 'maximize', action: { type: 'toggle-focus' }, keywords: 'fokus focus mode arbetsstation dagens mål radio', hint: 'F' },
    { id: 'set:sidebar', label: 'Växla kompakt sidomeny', group: 'Inställningar', icon: 'panel-left', action: { type: 'toggle-sidebar' }, keywords: 'sidomeny sidebar kollaps rail fokus', hint: '[' },
    { id: 'set:sound', label: 'Slå av/på ljud', group: 'Inställningar', icon: 'volume', action: { type: 'toggle-sound' }, keywords: 'ljud effekt ping notis tyst' },
    { id: 'set:motion', label: 'Växla rörelse (Studio/Tyst)', group: 'Inställningar', icon: 'sparkles', action: { type: 'toggle-motion' }, keywords: 'animation 3d effekt tyst' },
    { id: 'act:logout', label: 'Logga ut', group: 'Inställningar', icon: 'logout', action: { type: 'logout' }, keywords: 'logga ut session stäng' },
  ];
  return [...actions.slice(0, 3), ...nav, ...actions.slice(3)];
}

/**
 * Dynamic Command Center additions: seller quick-jump + period switches (RBAC-safe).
 */
export function buildDynamicPersonAndPeriodCommands(params: {
  role: Role;
  teamMembers: TeamMember[];
  today?: string;
}): Command[] {
  const curMonth = (params.today || todayISO()).slice(0, 7);
  const lastMonth = shiftMonthKey(curMonth, -1);

  const sellers: Command[] =
    params.role === 'seller'
      ? [
          {
            id: 'personal:month-dna',
            label: 'Min månadsprofil & Seller DNA',
            meta: 'Personligt',
            group: 'Period' as const,
            icon: 'user' as const,
            action: { type: 'navigate' as const, href: '/month?view=analys' },
            keywords: 'seller dna min profil månadsanalys personligt',
          },
        ]
      : params.teamMembers
          .filter((m) => m.role === 'seller')
          .map((m) => ({
            id: `seller:${m.username}`,
            label: `Digital Twin · ${m.display_name}`,
            meta: `${m.entries.length} loggar`,
            group: 'Säljare' as const,
            icon: 'wrench' as const,
            action: { type: 'navigate' as const, href: '/tools?tool=twin' },
            keywords: `${m.display_name} ${m.username} digital twin säljare scenario`,
          }));

  const periods: Command[] = [
    {
      id: `period:month-cur`,
      label: `Statistikperiod · ${monthLabel(curMonth)}`,
      meta: 'Denna månad',
      group: 'Period' as const,
      icon: 'month' as const,
      action: { type: 'navigate' as const, href: `/month?month=${curMonth}&view=analys` },
      keywords: `period denna månad ${monthLabel(curMonth)} ${curMonth} statistik gap prognos`,
    },
    {
      id: `period:month-prev`,
      label: `Statistikperiod · ${monthLabel(lastMonth)}`,
      meta: 'Föregående månad',
      group: 'Period' as const,
      icon: 'calendar' as const,
      action: { type: 'navigate' as const, href: `/month?month=${lastMonth}&view=analys` },
      keywords: `period förra föregående månad ${monthLabel(lastMonth)} ${lastMonth} jämför`,
    },
    {
      id: `period:all-history`,
      label: `Statistikperiod · All historik`,
      meta: 'Över tid',
      group: 'Period' as const,
      icon: 'history' as const,
      action: { type: 'navigate' as const, href: '/history' },
      keywords: `period all historik totalt månader`,
    },
  ];

  // Managers and sellers can both jump to team overview & periods,
  // while seller personal planner is only shown for sellers.
  if (params.role === 'seller') {
    periods.push({
      id: 'act:smart-day-planner',
      label: 'Smart Day Planner · Planera resten av dagen',
      meta: 'Verktyg',
      group: 'Åtgärder' as const,
      icon: 'clock' as const,
      action: { type: 'navigate' as const, href: '/tools?tool=planner' },
      keywords: 'smart day planner dagsplan arbetstimmar takt planering idag verktyg',
    });
  }

  return [...sellers, ...periods];
}

/**
 * Dynamic Command Center entries: searches recent entries so users can jump straight to a past day in ⌘K.
 * Respects RBAC: managers only search public team KPIs (never private notes/mood/tags).
 */
export function buildDynamicEntryCommands(params: {
  role: Role;
  myEntries: Entry[];
  teamMembers: TeamMember[];
}): Command[] {
  const { role, myEntries, teamMembers } = params;
  if (role === 'seller') {
    return myEntries
      .slice()
      .sort((a, b) => b.entry_date.localeCompare(a.entry_date))
      .slice(0, 25)
      .map((e) => {
        const tagText = Array.isArray(e.tags) ? e.tags.join(' ') : '';
        return {
          id: `entry:${e.id}:${e.entry_date}`,
          label: `${dateLabel(e.entry_date)} · ${fmt(e.sales)} sälj`,
          meta: fmtMoney(e.tb_sek),
          group: 'Registreringar' as const,
          icon: 'edit' as const,
          action: { type: 'edit-entry' as const, entry: e },
          keywords: `${e.entry_date} ${dateLabel(e.entry_date)} ${tagText} ${e.note || ''} redigera dag`,
        };
      });
  }

  const nameByUser: Record<string, string> = {};
  for (const m of teamMembers) nameByUser[m.username] = m.display_name;
  return teamMembers
    .filter((m) => m.role === 'seller')
    .flatMap((m) => m.entries)
    .slice()
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date))
    .slice(0, 25)
    .map((e) => {
      const sellerName = nameByUser[e.seller_username] || e.seller_username;
      return {
        id: `team-entry:${e.id}:${e.entry_date}`,
        label: `${sellerName} · ${dateLabel(e.entry_date)}`,
        meta: `${fmt(e.sales)} st · ${fmtMoney(e.tb_sek)}`,
        group: 'Registreringar' as const,
        icon: 'history' as const,
        action: { type: 'navigate' as const, href: '/history' },
        keywords: `${sellerName} ${e.entry_date} ${dateLabel(e.entry_date)} historik`,
      };
    });
}

export function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}%+]+/gu, ' ')
    .trim();
}

function tokenScore(token: string, haystack: string, label: string): number {
  if (!token) return 0;
  if (label === token) return 120;
  if (label.startsWith(token)) return 100;
  const labelWords = label.split(' ');
  if (labelWords.some((w) => w.startsWith(token))) return 90;
  const idx = label.indexOf(token);
  if (idx >= 0) return 65 - Math.min(idx, 15);
  if (haystack.split(' ').some((w) => w.startsWith(token))) return 70;
  if (haystack.includes(token)) return 40;
  if (token.length < 4) return 0;
  let li = 0;
  let span = 0;
  for (const ch of token) {
    const at = haystack.indexOf(ch, li);
    if (at < 0) return 0;
    span += at - li + 1;
    li = at + 1;
  }
  return span <= token.length * 2.5 ? 20 : 0;
}

export function scoreCommand(query: string, c: Command): number {
  const q = fold(query);
  if (!q) return 1;
  const label = fold(c.label);
  const haystack = fold(`${c.label} ${c.keywords || ''} ${c.group}`);
  const tokens = q.split(' ').filter(Boolean);
  let total = 0;
  for (const t of tokens) {
    const s = tokenScore(t, haystack, label);
    if (!s) return 0;
    total += s;
  }
  return total;
}

export function searchCommands(query: string, commands: Command[], limit = 9): Command[] {
  const q = fold(query);
  if (!q) return commands.slice(0, limit);
  return commands
    .map((c, i) => ({ c, s: scoreCommand(q, c), i }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.c);
}

export function commandsFor(commands: Command[], role: Role): Command[] {
  return commands.filter((c) => !c.role || c.role === role);
}
