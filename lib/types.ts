export type Role = 'seller' | 'manager';

export type AuthUser = {
  username: string;
  display_name: string;
  role: Role;
  email?: string | null;
};

export type Mood = 'fire' | 'great' | 'ok' | 'tired' | 'bad' | null;

export type HourlyBucket = {
  calls: number;
  contacts: number;
  sales: number;
};

export type HourlyMap = Record<string, HourlyBucket>;

export type Goals = {
  daily_sales: number;
  daily_tb: number;
  weekly_sales: number;
  weekly_tb: number;
  monthly_sales: number;
  monthly_tb: number;
  planned_hours?: number | null;
};

export type MonthlyGoalRow = {
  month_key: string;
  scope: 'team' | 'personal';
  username: string;
  sales_target: number;
  tb_target: number;
  planned_hours?: number | null;
  goal_note: string;
  updated_by?: string | null;
  updated_at?: string | null;
};

export type ResolvedMonthlyTarget = {
  sales_target: number;
  tb_target: number;
  planned_hours: number | null;
  goal_note: string;
  isExplicit: boolean;
  updated_by: string | null;
  updated_at: string | null;
};

export type ResolvedMonthGoals = {
  month_key: string;
  team: ResolvedMonthlyTarget;
  personal: Record<string, ResolvedMonthlyTarget>;
};

export type Entry = {
  id: number;
  seller_username: string;
  entry_date: string;
  sales: number;
  tb_sek: number;
  hours: number | null;
  calls?: number | null;
  contacts?: number | null;
  avg_call_minutes?: number | null;
  logged_in_minutes?: number | null;
  active_talk_minutes?: number | null;
  pause_minutes?: number | null;
  answered_calls?: number | null;
  unanswered_calls?: number | null;
  hourly_sales?: HourlyMap | null;
  herobase_synced_at?: string | null;
  note: string | null;
  rating: number | null;
  mood: Mood;
  tags: string[];
  brandkollen_sales: number | null;
  konsumentkollen_sales: number | null;
  brandkollen_tb: number | null;
  konsumentkollen_tb: number | null;
  bolagskollen_sales?: number | null;
  bolagskollen_tb?: number | null;
  created_at?: string;
  updated_at?: string;
};

/** What another team member may see: no personal notes, mood, rating or tags. */
export type PublicEntry = Pick<
  Entry,
  | 'id'
  | 'seller_username'
  | 'entry_date'
  | 'sales'
  | 'tb_sek'
  | 'hours'
  | 'calls'
  | 'contacts'
  | 'avg_call_minutes'
  | 'logged_in_minutes'
  | 'active_talk_minutes'
  | 'pause_minutes'
  | 'answered_calls'
  | 'unanswered_calls'
  | 'hourly_sales'
  | 'herobase_synced_at'
  | 'brandkollen_sales'
  | 'konsumentkollen_sales'
  | 'brandkollen_tb'
  | 'konsumentkollen_tb'
  | 'bolagskollen_sales'
  | 'bolagskollen_tb'
>;

export type TeamMember = {
  username: string;
  display_name: string;
  role: Role;
  goals: Goals;
  entries: PublicEntry[];
};

export type Activity = {
  id: number;
  actor_username: string | null;
  actor_name: string;
  event: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export type HeroBaseVerificationStatus = {
  configured: boolean;
  verifiedSyncedDays: number;
  hasHourlyData: boolean;
  lastSyncedAt: string | null;
};

export type DailyFocus = {
  id: number;
  username: string;
  focus_date: string;
  sales_target: number;
  tb_target: number;
  goal_text: string;
  focus_area: string;
  reminders_muted: boolean;
  reminder_dismissed_date?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ChatReactions = Record<string, string[]>;

export type ChatMessage = {
  id: number;
  channel?: import('./chat-constants').ChatChannelId;
  bot_name?: string | null;
  sender_username: string;
  sender_name: string;
  sender_role: Role;
  body: string;
  reply_to_id: number | null;
  reply_preview?: {
    id: number;
    sender_name: string;
    body: string;
  } | null;
  reactions: ChatReactions;
  pinned?: boolean;
  edited_at?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

export type ChatMemberPresence = {
  username: string;
  display_name: string;
  role: Role;
  online: boolean;
  typing: boolean;
  status?: import('./chat-constants').MemberAvailabilityStatus;
  status_text?: string;
  last_seen_at: string | null;
  last_read_id: number;
};

export type AiCoachStatus = {
  connected: boolean;
  provider: string;
  model: string | null;
  reason: string;
};

export type DailyMissionToday = {
  missionDate: string;
  revealed: boolean;
  workHours: number | null;
  salesTarget: number | null;
  shiftLabel: string | null;
  focusTitle: string | null;
};

export type SellerNextDoorState = {
  missionDate: string; // nästa arbetsdags lucka
  referenceDate: string; // arbetsdagen som styr upplåsningen (idag om vardag)
  unlocked: boolean;
  entryRegistered: boolean; // villkor 1: dagens siffror sparade
  timeReached: boolean; // villkor 2: klockan ≥ 20:00 Europe/Stockholm
  unlockAtIsoUtc: string; // 20:00 på referenceDate (Stockholm-tid)
};

export type DailyMissionBridge = {
  viewerRole: Role;
  missionDate: string;
  revealed: boolean;
  openedBySellerAt?: string | null;
  unlockIsoUtc: string;
  remainingSeconds: number;
  shiftLabel: string | null;
  workHours: number | null;
  salesTarget: number | null;
  focusTitle: string | null;
  paceStatus: string | null;
  paceLabel: string | null;
  paceHeadline: string | null;
  todayMission?: DailyMissionToday | null;
  nextDoor?: SellerNextDoorState | null;
};

export type TeamGoalDayStatus = {
  date: string;
  target: number;
  actual: number;
};

export type TeamGoalWeekStatus = {
  weekStart: string;
  weekEnd: string;
  target: number;
  actual: number;
  days: TeamGoalDayStatus[];
};

export type TeamGoalStatus = {
  monthKey: string;
  target: number;
  actualSales: number;
  remaining: number;
  percent: number;
  totalWorkdays: number;
  elapsedWorkdays: number;
  remainingWorkdays: number;
  todayTarget: number;
  todaySales: number;
  todayIsWorkday: boolean;
  weekTarget: number;
  weekSales: number;
  weekStart: string;
  weekEnd: string;
  expectedByToday: number;
  deltaDeals: number;
  pace: 'ahead' | 'ontrack' | 'behind';
  requiredPerDay: number | null;
  goalReached: boolean;
  /** Garanti: dagsmålen summerar alltid exakt till månadsmålet */
  daySumMatches: boolean;
  days: TeamGoalDayStatus[];
  weeks: TeamGoalWeekStatus[];
};

export type DataPayload = {
  me: AuthUser;
  team: TeamMember[];
  myEntries: Entry[];
  monthlyGoals: MonthlyGoalRow[];
  activity: Activity[];
  heroBaseStatus?: HeroBaseVerificationStatus;
  dailyFocusToday?: DailyFocus | null;
  dailyFocusHistory?: DailyFocus[];
  dailyMissionBridge?: DailyMissionBridge | null;
  teamGoalStatus?: TeamGoalStatus | null;
  chatUnreadCount?: number;
  now: string;
};
