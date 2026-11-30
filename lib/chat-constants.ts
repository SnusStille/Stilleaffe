export const ALLOWED_CHAT_REACTIONS = ['👍', '🔥', '🎯', '🎉', '🚀', '💪', '💡', '❤️', '👏', '👀'] as const;

export type ChatChannelId = 'allmant' | 'salj' | 'mal' | 'taktik' | 'pepp';

export type ChatChannelDef = {
  id: ChatChannelId;
  hash: string;
  label: string;
  description: string;
  aiFeature: string;
};

export const CHAT_CHANNELS: readonly ChatChannelDef[] = [
  {
    id: 'allmant',
    hash: '#allmänt',
    label: 'allmänt',
    description: 'Teamets huvudflöde — snack, avstämningar & pinnade beslut',
    aiFeature: 'Team-puls',
  },
  {
    id: 'salj',
    hash: '#sälj',
    label: 'sälj',
    description: 'Live sälj-feed — Sälj-AI firar & analyserar varje nytt sälj automatiskt',
    aiFeature: 'Auto Sälj-AI',
  },
  {
    id: 'mal',
    hash: '#mål-takt',
    label: 'mål-takt',
    description: 'Dagsmål, milstolpar, månadstakt & smarta måluppdateringar',
    aiFeature: 'Auto Målpuls',
  },
  {
    id: 'taktik',
    hash: '#taktik',
    label: 'taktik',
    description: 'Invändningar, pitch-sparring & AI-rådgivning i realtid',
    aiFeature: 'AI Taktiker',
  },
  {
    id: 'pepp',
    hash: '#rekord-pepp',
    label: 'rekord-pepp',
    description: 'Personbästa, streaks, vinnar-energi & Julkalender-pepp',
    aiFeature: 'Rekord-bot',
  },
] as const;

export const CHAT_CHANNEL_IDS = new Set<ChatChannelId>(CHAT_CHANNELS.map((c) => c.id));

export function normalizeChatChannel(raw?: unknown): ChatChannelId {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'salj' || s === 'sälj') return 'salj';
  if (s === 'mal' || s === 'mål' || s === 'mål-takt') return 'mal';
  if (s === 'taktik') return 'taktik';
  if (s === 'pepp' || s === 'rekord' || s === 'rekord-pepp') return 'pepp';
  return 'allmant';
}

export type MemberAvailabilityStatus = 'available' | 'calling' | 'focus' | 'dnd' | 'away';

export type MemberStatusDef = {
  id: MemberAvailabilityStatus;
  label: string;
  shortLabel: string;
  tone: 'ok' | 'aqua' | 'violet' | 'dnd' | 'away';
};

export const MEMBER_STATUSES: readonly MemberStatusDef[] = [
  { id: 'available', label: 'Tillgänglig', shortLabel: 'Tillgänglig', tone: 'ok' },
  { id: 'calling', label: 'I samtal', shortLabel: 'I samtal', tone: 'aqua' },
  { id: 'focus', label: 'Fokusläge', shortLabel: 'Fokus', tone: 'violet' },
  { id: 'dnd', label: 'Stör ej', shortLabel: 'Stör ej', tone: 'dnd' },
  { id: 'away', label: 'Paus / borta', shortLabel: 'Paus', tone: 'away' },
] as const;

export const MEMBER_STATUS_IDS = new Set<MemberAvailabilityStatus>(MEMBER_STATUSES.map((s) => s.id));

export function normalizeMemberStatus(raw?: unknown): MemberAvailabilityStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'calling' || s === 'focus' || s === 'dnd' || s === 'away') return s;
  return 'available';
}

export function getMemberStatusDef(raw?: unknown): MemberStatusDef {
  const id = normalizeMemberStatus(raw);
  return MEMBER_STATUSES.find((s) => s.id === id) || MEMBER_STATUSES[0];
}
