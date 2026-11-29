import { NextResponse } from 'next/server';
import { sessionFromRequest } from '@/lib/auth';
import { getAiCoachStatus } from '@/lib/ai-coach';

export const dynamic = 'force-dynamic';
const noStore = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: noStore });
  return NextResponse.json({ status: getAiCoachStatus() }, { headers: noStore });
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Inte inloggad' }, { status: 401, headers: noStore });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Ogiltig förfrågan' }, { status: 400, headers: noStore });
  }

  const prompt = String(body?.prompt || '').trim();
  if (!prompt) return NextResponse.json({ error: 'Skriv en fråga först.' }, { status: 400, headers: noStore });

  // Ärligt läge: ingen fejkad AI-generering sker förrän API-integrationen kopplas in i nästa steg.
  return NextResponse.json(
    {
      connected: false,
      status: getAiCoachStatus(),
      error: 'AI-integrationen är ännu inte ansluten. API-koppling läggs till i nästa steg.',
    },
    { status: 501, headers: noStore },
  );
}
