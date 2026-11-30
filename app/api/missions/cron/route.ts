import { NextResponse } from 'next/server';
import { timingSafeSecretMatch } from '@/lib/herobase';
import { dispatchDailyMissionCronEmail } from '@/lib/mission-email';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

function isAuthorizedCron(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  const auth = req.headers.get('authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return timingSafeSecretMatch(bearer, secret);
}

async function handleCron(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json(
      { error: 'Obehörigt cron-anrop (ogiltig eller saknad CRON_SECRET).' },
      { status: 401, headers: privateHeaders },
    );
  }
  const result = await dispatchDailyMissionCronEmail();
  const status = result.status === 'failed' ? 502 : 200;
  return NextResponse.json(result, { status, headers: privateHeaders });
}

export async function GET(req: Request) {
  return handleCron(req);
}

export async function POST(req: Request) {
  return handleCron(req);
}
