import { NextResponse } from 'next/server';
import { admin } from '@/lib/secrets';
import { sessionFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  Pragma: 'no-cache',
};
const err = (m: string, status = 400) => NextResponse.json({ error: m }, { status, headers: privateHeaders });

const DEFAULT_PLAYBOOK = [
  {
    id: 1,
    category: 'brandkollen',
    title: 'Brandkollen — Öppning & Pitch',
    content:
      'Hej [Namn], jag ringer från Vipo gällande ert brandskydd. Vi hjälper företag och hushåll att ha godkänd, uppdaterad utrustning utan krångel. Hur ser ert brandskydd ut idag – när kontrollerades det senast?',
    tags: ['brandkollen', 'öppning', 'manus'],
    author_username: 'affe',
  },
  {
    id: 2,
    category: 'konsumentkollen',
    title: 'Konsumentkollen — Värde & Behov',
    content:
      'Många betalar för tjänster eller skydd de inte längre använder eller som är felprissatta. Med Konsumentkollen får ni en snabb genomgång och trygghet i att ni inte betalar för mycket.',
    tags: ['konsumentkollen', 'manus', 'behov'],
    author_username: 'fredland',
  },
  {
    id: 3,
    category: 'objections',
    title: 'Invändning: "Jag har inte tid just nu"',
    content:
      'Helt förståeligt, [Namn] – det är precis därför jag ringer kort. Det tar bara 90 sekunder att se om ni ens är aktuella. Passar det bättre om jag tar det blixtsnabbt nu eller kl 15:00?',
    tags: ['invändning', 'tid'],
    author_username: 'affe',
  },
  {
    id: 4,
    category: 'objections',
    title: 'Invändning: "Skicka information på mejl"',
    content:
      'Självklart kan jag skicka en sammanfattning, men för att inte skicka fel villkor behöver jag bara stämma av två korta saker först så att du faktiskt får rätt underlag.',
    tags: ['invändning', 'mejl'],
    author_username: 'stille',
  },
  {
    id: 5,
    category: 'closing',
    title: 'Loop Close — Bekräfta & Lås',
    content:
      'Perfekt, då har vi gått igenom allt. För att du ska slippa tänka på det här framöver lägger vi upp det direkt från idag så får du bekräftelsen på SMS/mejl inom två minuter. Stämmer din adress fortfarande?',
    tags: ['avslut', 'loop close'],
    author_username: 'fredland',
  },
  {
    id: 6,
    category: 'strategy',
    title: 'Högt Snitt-TB — Kvalitet före ren volym',
    content:
      'Kombinera alltid grundpaketet med relevant tillägg när behovet finns. Ett högre snitt-TB per affär gör att vi når 100K-målet snabbare med färre samtal.',
    tags: ['strategi', 'tb', 'december'],
    author_username: 'affe',
  },
];

export async function GET(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);

  try {
    const { data, error } = await admin().from('playbook_entries').select('*').order('updated_at', { ascending: false });
    if (error || !data?.length) {
      return NextResponse.json({ entries: DEFAULT_PLAYBOOK, source: 'default' }, { headers: privateHeaders });
    }
    return NextResponse.json({ entries: data, source: 'db' }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ entries: DEFAULT_PLAYBOOK, source: 'default' }, { headers: privateHeaders });
  }
}

export async function POST(req: Request) {
  const session = sessionFromRequest(req);
  if (!session) return err('Inte inloggad', 401);
  if (session.role !== 'manager') return err('Bara chefer kan lägga till eller redigera i Playbook.', 403);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return err('Ogiltig förfrågan');
  }

  const title = String(b?.title || '').trim();
  const content = String(b?.content || '').trim();
  const category = String(b?.category || 'strategy').trim().toLowerCase();
  const tags = Array.isArray(b?.tags)
    ? b.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
    : String(b?.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  if (!title || !content) return err('Titel och innehåll krävs.');

  try {
    const { data, error } = await admin()
      .from('playbook_entries')
      .insert({
        category,
        title,
        content,
        tags,
        author_username: session.username,
      })
      .select()
      .single();
    if (error) return err('Kunde inte spara: ' + error.message, 500);
    return NextResponse.json({ ok: true, entry: data }, { headers: privateHeaders });
  } catch (e: any) {
    return err('Databasfel: ' + (e?.message || 'okänt fel'), 500);
  }
}
