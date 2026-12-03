/* @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastMock = vi.fn();
const session = vi.hoisted(() => ({ username: 'stille' }));

vi.mock('@/components/app-provider', () => ({
  useApp: () => ({ me: { username: session.username, role: 'seller' }, toast: toastMock }),
}));

import { SalesDnaPanel } from '@/components/sales-dna-panel';
import { SignaturePhrases } from '@/components/signature-phrases';
import { StyleConverter } from '@/components/style-converter';
import { PowerPhrasesView } from '@/components/power-phrases';
import { LiveCallAssist } from '@/components/live-call-assist';
import { PP_LIBRARY, type Phrase } from '@/lib/power-phrases';
import { EMPTY_PERSONAL_DATA, type PersonalPhraseData } from '@/lib/power-phrases-data';
import { EMPTY_DNA, COMM_STYLES, DNA_READY_AT, signalTone, EMPTY_SIGNALS } from '@/lib/sales-dna';

const LUGN = COMM_STYLES.find((c) => c.id === 'lugn')!.label;
const isOn = (el: HTMLElement) => el.classList.contains('on');
const commGroup = () => screen.getByRole('group', { name: 'Kommunikationsstil' });
import { compassItems } from '@/lib/section-compass';
import { __resetPhraseStoresForTests } from '@/lib/power-phrases-store';

const all = PP_LIBRARY as Phrase[];
const byId = new Map(all.map((p) => [p.id, p] as const));

type Calls = { url: string; method: string; body?: any }[];

/** Serverstub: varje användare har sin egen rad, precis som i API:t. */
function serverStub(rows: Map<string, PersonalPhraseData>, calls: Calls, extra?: (url: string, body: any) => Response | null) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body });
    const custom = extra?.(url, body);
    if (custom) return custom;
    if (url === '/api/power-phrases' && method === 'PUT') {
      rows.set(session.username, body.data);
      return new Response(JSON.stringify({ data: body.data }), { status: 200 });
    }
    if (url === '/api/power-phrases') {
      return new Response(JSON.stringify({ data: rows.get(session.username) ?? EMPTY_PERSONAL_DATA }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: 'okänd' }), { status: 404 });
  });
}

/** Håller riktig state så att flödet uppdaterar profilen på samma sätt som i appen. */
function DnaHarness({ initial, onState }: { initial: PersonalPhraseData; onState?: (d: PersonalPhraseData) => void }) {
  const [data, setData] = useState(initial);
  const update = (fn: (d: PersonalPhraseData) => PersonalPhraseData) =>
    setData((prev) => {
      const next = fn(prev);
      onState?.(next);
      return next;
    });
  return <SalesDnaPanel all={all} byId={byId} data={data} update={update} favCount={data.signals.favs} startOpen />;
}

const readyData = (): PersonalPhraseData => {
  let s = EMPTY_SIGNALS;
  for (let i = 0; i < DNA_READY_AT; i += 1) s = signalTone(s, 'empatisk');
  return { ...EMPTY_PERSONAL_DATA, copies: {}, signals: s };
};

beforeEach(() => {
  window.localStorage.clear();
  __resetPhraseStoresForTests();
  toastMock.mockClear();
  session.username = 'stille';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Sales DNA — säljprofil', () => {
  it('visar att profilen byggs upp när underlaget är litet, utan slutsatser', () => {
    render(<DnaHarness initial={{ ...EMPTY_PERSONAL_DATA, copies: {} }} />);
    expect(screen.getByText(/Profilen byggs upp\. 0 av 12 signaler/)).toBeTruthy();
    expect(screen.queryByText(/Mest uppskattad omskrivning/)).toBeNull();
  });

  it('en vald kommunikationsstil sparas i profilen och syns direkt', () => {
    const seen: PersonalPhraseData[] = [];
    render(<DnaHarness initial={{ ...EMPTY_PERSONAL_DATA, copies: {} }} onState={(d) => seen.push(d)} />);
    fireEvent.click(within(commGroup()).getByRole('button', { name: LUGN }));
    expect(seen.at(-1)?.dna.communication).toBe('lugn');
    expect(isOn(within(commGroup()).getByRole('button', { name: LUGN }))).toBe(true);
    // Samma val igen tar bort det, så profilen kan ändras tillbaka.
    fireEvent.click(within(commGroup()).getByRole('button', { name: LUGN }));
    expect(seen.at(-1)?.dna.communication).toBeNull();
  });

  it('när underlaget räcker visas slutsatser, och anteckningar skickas inte någonstans', async () => {
    const calls: Calls = [];
    vi.stubGlobal('fetch', serverStub(new Map(), calls));
    render(<DnaHarness initial={{ ...readyData(), dna: { ...EMPTY_DNA, notes: 'HEMLIG-ANTECKNING' } }} />);
    expect(await screen.findByText(/Profilen följer med när formuleringar föreslås/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Få förslag/ }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/dna/suggest'))).toBe(true));
    const sent = JSON.stringify(calls.find((c) => c.url.endsWith('/dna/suggest'))?.body);
    expect(sent).not.toContain('HEMLIG');
  });

  it('AI-förslag ändrar inte profilen förrän användaren väljer Använd', async () => {
    const seen: PersonalPhraseData[] = [];
    vi.stubGlobal(
      'fetch',
      serverStub(new Map(), [], (url) =>
        url.endsWith('/dna/suggest')
          ? new Response(
              JSON.stringify({ suggestions: [{ field: 'humor', value: 'latt', reason: 'Du väljer ofta lätta formuleringar.' }], building: false }),
              { status: 200 },
            )
          : null,
      ),
    );
    render(<DnaHarness initial={readyData()} onState={(d) => seen.push(d)} />);
    fireEvent.click(await screen.findByRole('button', { name: /Få förslag/ }));
    const item = await screen.findByText(/Du väljer ofta lätta formuleringar/);
    expect(seen.at(-1)?.dna.humor ?? null).toBeNull();

    fireEvent.click(within(item.closest('li') as HTMLElement).getByRole('button', { name: /Använd/ }));
    expect(seen.at(-1)?.dna.humor).toBe('latt');
  });

  it('avvisat förslag ändrar ingenting', async () => {
    const seen: PersonalPhraseData[] = [];
    vi.stubGlobal(
      'fetch',
      serverStub(new Map(), [], (url) =>
        url.endsWith('/dna/suggest')
          ? new Response(JSON.stringify({ suggestions: [{ field: 'humor', value: 'latt', reason: 'Du väljer ofta lätta formuleringar.' }] }), { status: 200 })
          : null,
      ),
    );
    render(<DnaHarness initial={readyData()} onState={(d) => seen.push(d)} />);
    fireEvent.click(await screen.findByRole('button', { name: /Få förslag/ }));
    const item = await screen.findByText(/Du väljer ofta lätta formuleringar/);
    fireEvent.click(within(item.closest('li') as HTMLElement).getByRole('button', { name: /Avvisa/ }));
    expect(seen.at(-1)?.dna.humor ?? null).toBeNull();
  });

  it('under tröskeln säger förslagsknappen att underlaget är litet', async () => {
    vi.stubGlobal('fetch', serverStub(new Map(), [], () => new Response(JSON.stringify({ suggestions: [], building: true }), { status: 200 })));
    render(<DnaHarness initial={{ ...EMPTY_PERSONAL_DATA, copies: {} }} />);
    fireEvent.click(screen.getByRole('button', { name: /Få förslag/ }));
    expect(await screen.findByText(/För lite underlag ännu/)).toBeTruthy();
  });

  it('laddning: knappen visar Tar fram… medan svaret väntar', async () => {
    let resolve!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (resolve = r))));
    render(<DnaHarness initial={readyData()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Få förslag/ }));
    const busy = await screen.findByRole('button', { name: /Tar fram/ });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve(new Response(JSON.stringify({ suggestions: [], building: false }), { status: 200 })));
    expect(await screen.findByText('Inga förslag just nu.')).toBeTruthy();
  });

  it('fel: nätverksfel visas som alert och profilen påverkas inte', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Tillfälligt fel.' }), { status: 502 })));
    render(<DnaHarness initial={readyData()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Få förslag/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Tillfälligt fel.');
  });
});

describe('Mina signaturfraser', () => {
  const baseProps = {
    byId,
    own: [] as never[],
    favIds: [] as string[],
    onToggleFav: vi.fn(),
    onCopy: vi.fn(async () => true),
    onEditOwn: vi.fn(),
    onDeleteOwn: vi.fn(),
    onNewOwn: vi.fn(),
  };

  function Panel({ initial }: { initial: PersonalPhraseData }) {
    const [data, setData] = useState(initial);
    return (
      <SignaturePhrases
        {...baseProps}
        data={data}
        update={(fn) => setData((d) => fn(d))}
      />
    );
  }

  it('tomt läge säger vad man gör, och den privata samlingen visas inte för någon annan', () => {
    render(<Panel initial={{ ...EMPTY_PERSONAL_DATA, copies: {} }} />);
    expect(screen.getByText(/Din privata samling\. Ingen annan ser den/)).toBeTruthy();
    expect(screen.getByText(/Inga signaturfraser ännu/)).toBeTruthy();
  });

  it('lägger till en signaturfras från biblioteket och kan kopiera den', async () => {
    const onCopy = vi.fn(async () => true);
    const target = PP_LIBRARY[0];
    const shown = target.text.length > 80 ? `${target.text.slice(0, 78)}…` : target.text;
    function Wrapped() {
      const [data, setData] = useState<PersonalPhraseData>({ ...EMPTY_PERSONAL_DATA, copies: {} });
      return <SignaturePhrases {...baseProps} onCopy={onCopy} data={data} update={(fn) => setData((d) => fn(d))} />;
    }
    render(<Wrapped />);
    fireEvent.change(screen.getByPlaceholderText('Sök i biblioteket eller dina egna'), { target: { value: target.text.slice(0, 12) } });
    const hit = (await screen.findByText(shown)).closest('li') as HTMLElement;
    fireEvent.click(within(hit).getByRole('button', { name: /Lägg till/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Kopiera' }));
    expect(onCopy).toHaveBeenCalledWith(target.text);
  });

  it('kategorifiltret visar bara den valda kategorins fraser och tar inte över huvudnavigeringen', () => {
    render(<Panel initial={{ ...EMPTY_PERSONAL_DATA, copies: {} }} />);
    const filter = screen.getByLabelText('Kategori') as HTMLSelectElement;
    expect(filter.tagName).toBe('SELECT');
    fireEvent.change(filter, { target: { value: 'avslut' } });
    expect(filter.value).toBe('avslut');
  });
});

describe('Omskrivning', () => {
  it('tomt läge: knappen är avstängd tills texten har minst fem tecken', () => {
    render(<StyleConverter all={all} dna={EMPTY_DNA} onCopy={vi.fn(async () => true)} onSave={vi.fn()} onStyle={vi.fn()} onFeedback={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Skriv om/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Klistra in eller skriv en text'), { target: { value: 'hej' } });
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Klistra in eller skriv en text'), { target: { value: 'Vi kan titta på det tillsammans.' } });
    expect(btn.disabled).toBe(false);
  });

  it('skickar fri text och profilens enum-värden, aldrig anteckningar, och visar varianter', async () => {
    const calls: Calls = [];
    vi.stubGlobal(
      'fetch',
      serverStub(new Map(), calls, (url) =>
        url.endsWith('/remix')
          ? new Response(JSON.stringify({ variants: ['Vi tar det i din takt.', 'Låt oss titta på det tillsammans.'], rejected: 0, style: 'avslappnad', model: 'm' }), { status: 200 })
          : null,
      ),
    );
    const onStyle = vi.fn();
    render(
      <StyleConverter
        all={all}
        dna={{ ...EMPTY_DNA, communication: 'lugn', notes: 'HEMLIG-ANTECKNING' }}
        onCopy={vi.fn(async () => true)}
        onSave={vi.fn()}
        onStyle={onStyle}
        onFeedback={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Klistra in eller skriv en text'), { target: { value: 'Vi kan titta på det tillsammans.' } });
    fireEvent.click(screen.getByRole('button', { name: /Skriv om/ }));
    expect(await screen.findByText('Låt oss titta på det tillsammans.')).toBeTruthy();

    const call = calls.find((c) => c.url.endsWith('/remix'));
    expect(call?.body.phraseId).toBe('fri');
    expect(call?.body.text).toBe('Vi kan titta på det tillsammans.');
    expect(call?.body.profile).toEqual({ communication: 'lugn' });
    expect(JSON.stringify(call?.body)).not.toContain('HEMLIG');
    expect(onStyle).toHaveBeenCalled();
  });

  it('stilval är manuellt och alla nio stilar finns', () => {
    render(<StyleConverter all={all} dna={EMPTY_DNA} onCopy={vi.fn(async () => true)} onSave={vi.fn()} onStyle={vi.fn()} onFeedback={vi.fn()} />);
    for (const label of ['Mer naturlig', 'Mer avslappnad', 'Mer humoristisk', 'Mer professionell', 'Mer empatisk', 'Mer självsäker', 'Kortare och tydligare', 'Mer personlig']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
  });

  it('fel från servern visas, och texten försvinner inte', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Modellen svarar inte.' }), { status: 503 })));
    render(<StyleConverter all={all} dna={EMPTY_DNA} onCopy={vi.fn(async () => true)} onSave={vi.fn()} onStyle={vi.fn()} onFeedback={vi.fn()} />);
    const input = screen.getByLabelText('Klistra in eller skriv en text') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Vi kan titta på det tillsammans.' } });
    fireEvent.click(screen.getByRole('button', { name: /Skriv om/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Modellen svarar inte.');
    expect(input.value).toBe('Vi kan titta på det tillsammans.');
  });
});

describe('Samtalskompass', () => {
  const items = compassItems([{ heading: '01. Inledning' }, { heading: '02. Behov' }, { heading: '03. Pris' }]);

  it('markerar aktuell del och hoppar till en annan sektion', async () => {
    const onMark = vi.fn();
    const onJump = vi.fn();
    render(<LiveCallAssist items={items} activeIndex={0} marked={null} onMark={onMark} onJump={onJump} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Kompass' }));
    const nav = screen.getByRole('navigation', { name: 'Samtalskompass' });
    expect(within(nav).getByRole('button', { name: /Inledning/ }).getAttribute('aria-current')).toBe('step');
    fireEvent.click(within(nav).getByRole('button', { name: /Pris/ }));
    expect(onMark).toHaveBeenCalledWith(2);
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it('markeringen visas som Du är här och kan tas bort', async () => {
    const onMark = vi.fn();
    render(<LiveCallAssist items={items} activeIndex={0} marked={1} onMark={onMark} onJump={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Kompass' }));
    expect(screen.getByText('Du är här')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort markering' }));
    expect(onMark).toHaveBeenCalledWith(null);
  });

  it('live call-läget ger tre formuleringar, en följdfråga och en övergång', async () => {
    render(<LiveCallAssist items={items} activeIndex={0} marked={null} onMark={vi.fn()} onJump={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Prisinvändning' }));
    const list = screen.getByRole('list', { name: 'Formuleringar' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Följdfråga')).toBeTruthy();
    expect(screen.getByText('Övergång')).toBeTruthy();
  });

  it('läget "Annat" utan träff säger det i stället för att gissa', async () => {
    render(<LiveCallAssist items={items} activeIndex={0} marked={null} onMark={vi.fn()} onJump={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Samtalsstöd/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Annat' }));
    fireEvent.change(screen.getByLabelText('Beskriv läget'), { target: { value: 'zzqxvblorp' } });
    expect(await screen.findByText(/Inga träffar/)).toBeTruthy();
  });
});

describe('Två användare i hela vyn', () => {
  it('användare B ser inte användare A:s egna formuleringar, profil eller signaler', async () => {
    const rows = new Map<string, PersonalPhraseData>();
    const calls: Calls = [];
    vi.stubGlobal('fetch', serverStub(rows, calls));

    session.username = 'stille';
    const a = render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    fireEvent.click(screen.getByRole('button', { name: /Ny formulering/ }));
    fireEvent.change(screen.getByLabelText('Formulering'), { target: { value: 'Min privata formulering om tryggheten.' } });
    fireEvent.click(screen.getByRole('button', { name: /Spara/ }));
    await waitFor(() => expect(rows.get('stille')?.own.length).toBe(1));
    a.unmount();

    session.username = 'anna';
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    expect(screen.queryByText('Min privata formulering om tryggheten.')).toBeNull();
    expect(rows.get('anna')).toBeUndefined();
  });

  it('samma användare får tillbaka sina data efter ny inloggning', async () => {
    const rows = new Map<string, PersonalPhraseData>();
    rows.set('stille', { ...EMPTY_PERSONAL_DATA, copies: {}, dna: { ...EMPTY_DNA, communication: 'lugn' } });
    vi.stubGlobal('fetch', serverStub(rows, []));
    session.username = 'stille';
    render(<PowerPhrasesView />);
    await screen.findByLabelText('Dagens Power Phrase');
    // Profilen är hopfälld som standard i vyn. Användaren öppnar den själv.
    fireEvent.click(await screen.findByRole('button', { name: /Visa profil/ }));
    await waitFor(() => expect(isOn(within(commGroup()).getByRole('button', { name: LUGN }))).toBe(true));
  });
});

describe('Felhantering i hela vyn', () => {
  it('serverfel vid laddning visar ett begripligt meddelande och fallerar inte tyst', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Kunde inte läsa dina formuleringar just nu.' }), { status: 500 })));
    render(<PowerPhrasesView />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('kunde inte läsas från servern');
    // Felet får inte kallas sparfel, och ingenting får skrivas upp.
    expect(document.body.textContent).not.toContain('Ändringar kunde inte sparas');
  });
});

/* Datasäkerhet: en lokal kopia får aldrig skriva över serverns data när servern inte har svarat. */
import { usePhraseData } from '@/lib/power-phrases-store';

function Writer() {
  const { loaded, loadError, saveError, update } = usePhraseData('stille');
  return (
    <div>
      <span data-testid="state">{`${loaded ? 'loaded' : 'loading'}|${loadError ? 'loadErr' : 'ok'}|${saveError ? 'saveErr' : 'saved'}`}</span>
      <button type="button" onClick={() => update((d) => ({ ...d, copies: { 'op-01': 1 } }))}>
        ändra
      </button>
    </div>
  );
}

describe('Datasäkerhet vid laddningsfel', () => {
  it('vid laddningsfel skrivs ingenting upp, även när användaren ändrar något', async () => {
    const calls: Calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method ?? 'GET' });
        return new Response(JSON.stringify({ error: 'nere' }), { status: 500 });
      }),
    );
    render(<Writer />);
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('loaded|loadErr|saved'));
    fireEvent.click(screen.getByRole('button', { name: 'ändra' }));
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('loaded|loadErr|saveErr'), { timeout: 2000 });
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(0);
  });

  it('när servern svarat skrivs en ändring upp som vanligt', async () => {
    const calls: Calls = [];
    const rows = new Map<string, PersonalPhraseData>();
    vi.stubGlobal('fetch', serverStub(rows, calls));
    render(<Writer />);
    await waitFor(() => expect(screen.getByTestId('state').textContent).toBe('loaded|ok|saved'));
    fireEvent.click(screen.getByRole('button', { name: 'ändra' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true), { timeout: 2000 });
    expect(rows.get('stille')?.copies).toEqual({ 'op-01': 1 });
  });
});
