import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';
import {
  fetchHeroBaseAccount,
  fetchHeroBaseUsers,
  getHeroBaseConfig,
  getHeroBaseWebhookSecret,
} from '@/lib/herobase';
import { getUsers } from '@/lib/users';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

function maskUsername(u: string): string {
  if (!u) return '';
  if (u.length <= 3) return `${u[0]}***`;
  return `${u.slice(0, 3)}***${u.slice(-2)}`;
}

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: privateHeaders });
  if (session.role !== 'manager') {
    return NextResponse.json({ error: 'Bara chefer kan se HeroBase03-status.' }, { status: 403, headers: privateHeaders });
  }

  let cfgError: string | null = null;
  let cfg = null;
  try {
    cfg = getHeroBaseConfig();
  } catch (e: any) {
    cfgError = e?.message || 'Ogiltig HeroBase-konfiguration';
  }

  const webhookConfigured = !!getHeroBaseWebhookSecret();
  const url = new URL(req.url);
  const wantProbe = url.searchParams.get('probe') === '1';

  let liveAccount: any = null;
  let liveUsers: any[] = [];
  let liveError: string | null = cfgError;

  if (wantProbe && cfg) {
    try {
      const [acct, hbUsers] = await Promise.all([
        fetchHeroBaseAccount(cfg),
        fetchHeroBaseUsers(cfg).catch(() => []),
      ]);
      liveAccount = {
        username: acct.account?.username || null,
        projectRights: acct.account?.projectRights || [],
        resourceRights: acct.account?.resourceRights || [],
        leadDefinitionEntryAccess: acct.account?.leadDefinitionEntryAccess || null,
        limits: acct.limits || null,
        counts: acct.counts || null,
      };
      liveUsers = hbUsers.map((u) => ({
        orgCode: u.orgCode || '',
        username: u.username || '',
        name: u.name || '',
        roles: u.roles || [],
      }));
    } catch (e: any) {
      liveError = e?.message || 'Kunde inte nå HeroBase03 API.';
    }
  }

  let userMap: any[] = [];
  let syncRuns: any[] = [];
  let tablesReady = true;

  try {
    const sb = admin();
    const [mRes, rRes] = await Promise.all([
      sb.from('herobase_user_map').select('*').order('herobase_org_code'),
      sb.from('herobase_sync_runs').select('*').order('started_at', { ascending: false }).limit(12),
    ]);
    if (mRes.error || rRes.error) {
      tablesReady = false;
    } else {
      userMap = mRes.data || [];
      syncRuns = rRes.data || [];
    }
  } catch {
    tablesReady = false;
  }

  const sellers = (await getUsers()).filter((u) => u.role === 'seller');

  return NextResponse.json(
    {
      configured: !!cfg,
      baseUrl: cfg?.baseUrl || process.env.HEROBASE_BASE_URL || 'https://wshero03.herobase.com/api',
      usernameMasked: cfg ? maskUsername(cfg.username) : null,
      webhookConfigured,
      tablesReady,
      liveAccount,
      liveUsers,
      liveError,
      userMap,
      syncRuns,
      sellers,
    },
    { headers: privateHeaders },
  );
}
