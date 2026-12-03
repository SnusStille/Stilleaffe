/* ------------------------------------------------------------------ *
 * Säljstrategier — manus och samtalsstrategier.
 *
 * Manusen lagras som strukturerade sektioner/block så att rendering
 * (rubriker, fetmarkeringar, punktlistor) och kopiering (ren plaintext)
 * alltid genereras från SAMMA källa — de kan aldrig glida isär.
 *
 * VIKTIGT: Manustexterna är fastställda av teamet och ska återges
 * exakt. Ändra inte ord eller formuleringar här.
 * ------------------------------------------------------------------ */

/* Innehålls-typerna som kan finnas under en tjänst. Flödet i UI:t är
 * alltid: välj tjänst → välj innehåll → arbeta med innehållet. */
export type ContentViewId = 'manus' | 'loop' | 'storytelling' | 'konk' | 'invandningar';

export type ContentViewDef = {
  id: ContentViewId;
  label: string;
  sub: string;
};

export const CONTENT_VIEWS: ContentViewDef[] = [
  { id: 'manus', label: 'Manus', sub: 'Säljmanus för tjänsten' },
  { id: 'loop', label: 'Loop', sub: 'Företagspresentation & nej vid avslut' },
  { id: 'storytelling', label: 'Story telling', sub: 'Berättelser och kundcase' },
  { id: 'konk', label: 'Konk', sub: 'Konkurrentbank — slå upp bolaget kunden nämner' },
  { id: 'invandningar', label: 'Invändningar', sub: 'Svar på vanliga invändningar' },
];

/** Vilka innehålls-typer som finns per tjänst (definieras efter SERVICES). */

/** Ett segment är löpande text; b=true renderas fetmarkerat. */
export type ScriptSegment = { t: string; b?: boolean };
/** Ett stycke är en rad segment som hör ihop. */
export type ScriptParagraph = ScriptSegment[];

/** Ett block är antingen ett stycke eller en punktlista. */
export type ScriptBlock =
  | { kind: 'p'; segments: ScriptSegment[] }
  | { kind: 'list'; items: ScriptSegment[][] };

/** En sektion har valfri rubrik (t.ex. "01. Inledning") och en rad block. */
export type ScriptSection = { heading?: string; blocks: ScriptBlock[] };

/** En invändningskategori med alternativa svar (fliken Invändningar). */
export type ObjectionGroup = {
  title: string;
  alternatives: { label: string; blocks: ScriptBlock[] }[];
};

/** En alternativ inledning (avsnitt 01) som väljs i manusvyn. Tom = text saknas ännu. */
export type IntroVariant = { id: string; label: string; blocks: ScriptBlock[] };

export type SalesScript = {
  id: string;
  title: string;
  sections: ScriptSection[];
  /** Invändningskategorier med alternativa svar (valfritt). */
  groups?: ObjectionGroup[];
  /** Operativa påminnelser som hör till manuset (valfritt). */
  notes?: string[];
  /** Alternativa inledningar för första avsnittet. Första varianten är standard. */
  introVariants?: IntroVariant[];
  /** Personligt manus: ändringar sparas per inloggad användare. */
  personal?: boolean;
  /** Under utveckling — innehållet fylls i av ägaren. */
  draft?: boolean;
};

/* ------------------------------------------------------------------ *
 * Markdown-formatet för redigering:
 *   ## Rubrik        → ny sektion
 *   blankrad         → nytt stycke
 *   **text**         → fetmarkering
 *   - punkt          → punktlista
 * ------------------------------------------------------------------ */

function parseInline(text: string): ScriptSegment[] {
  const segments: ScriptSegment[] = [];
  text.split('**').forEach((part, i) => {
    if (!part) return;
    segments.push(i % 2 === 1 ? { t: part, b: true } : { t: part });
  });
  return segments;
}

function serializeInline(segments: ScriptSegment[]): string {
  return segments.map((s) => (s.b ? `**${s.t}**` : s.t)).join('');
}

/** Redigerbar markdown-text → sektioner med block. */
export function markdownToSections(markdown: string): ScriptSection[] {
  const sections: ScriptSection[] = [];
  let current: ScriptSection = { blocks: [] };
  let para: string[] = [];
  let list: ScriptSegment[][] | null = null;

  const flushPara = () => {
    if (!para.length) return;
    const text = para.join(' ').trim();
    para = [];
    if (!text) return;
    const segments = parseInline(text);
    if (segments.length) current.blocks.push({ kind: 'p', segments });
  };
  const flushList = () => {
    if (list && list.length) current.blocks.push({ kind: 'list', items: list });
    list = null;
  };
  const flushSection = () => {
    flushPara();
    flushList();
    if (current.heading || current.blocks.length) sections.push(current);
    current = { blocks: [] };
  };

  for (const rawLine of markdown.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      flushSection();
      current.heading = line.slice(3).trim();
      continue;
    }
    if (line === '') {
      flushPara();
      flushList();
      continue;
    }
    if (line.startsWith('- ')) {
      flushPara();
      if (!list) list = [];
      const item = parseInline(line.slice(2).trim());
      if (item.length) list.push(item);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushSection();
  return sections;
}

/** Sektioner → redigerbar markdown-text. */
export function sectionsToMarkdown(sections: ScriptSection[]): string {
  return sections
    .map((sec) => {
      const body = sec.blocks
        .map((b) =>
          b.kind === 'list'
            ? b.items.map((item) => `- ${serializeInline(item)}`).join('\n')
            : serializeInline(b.segments),
        )
        .join('\n\n');
      return sec.heading ? `## ${sec.heading}\n\n${body}` : body;
    })
    .join('\n\n');
}

/** Bakåtkompatibla hjälpare för platta stycken. */
export function markdownToParagraphs(markdown: string): ScriptParagraph[] {
  return markdownToSections(markdown)
    .flatMap((s) => s.blocks)
    .filter((b): b is Extract<ScriptBlock, { kind: 'p' }> => b.kind === 'p')
    .map((b) => b.segments);
}

export function paragraphsToMarkdown(paragraphs: ScriptParagraph[]): string {
  return sectionsToMarkdown([{ blocks: paragraphs.map((p) => ({ kind: 'p' as const, segments: p })) }]);
}

/* ------------------------------------------------------------------ *
 * Invändningsgrupper — serialisering för redigering.
 * Format per alternativ: "### Label" följt av block.
 * ------------------------------------------------------------------ */
export function alternativesToMarkdown(alternatives: ObjectionGroup['alternatives']): string {
  return alternatives.map((a) => `### ${a.label}\n\n${sectionsToMarkdown([{ blocks: a.blocks }])}`).join('\n\n');
}

export function markdownToAlternatives(markdown: string): ObjectionGroup['alternatives'] {
  const alternatives: ObjectionGroup['alternatives'] = [];
  let label: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (label == null) return;
    alternatives.push({ label, blocks: markdownToSections(buf.join('\n')).flatMap((s) => s.blocks) });
    label = null;
    buf = [];
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('### ')) {
      flush();
      label = line.slice(4).trim();
      continue;
    }
    buf.push(raw);
  }
  flush();
  // Innehåll utan ###-etikett blir ett namnlöst alternativ
  if (!alternatives.length && buf.join('\n').trim()) {
    alternatives.push({ label: 'Svar', blocks: markdownToSections(buf.join('\n')).flatMap((s) => s.blocks) });
  }
  return alternatives;
}

/** Plaintext för en invändningsgrupp (kopiering i detaljvyn). */
export function groupToPlainText(group: ObjectionGroup): string {
  return [
    group.title,
    ...group.alternatives.map((a) => `${a.label}\n${a.blocks.map(blockToText).join('\n\n')}`),
  ].join('\n\n');
}

function blockToText(block: ScriptBlock): string {
  return block.kind === 'list' ? block.items.map((i) => i.map((s) => s.t).join('')).join('\n') : block.segments.map((s) => s.t).join('');
}

/** Ren plaintext-version av ett manus — rubrik, sektioner, block, grupper. */
export function scriptToPlainText(script: SalesScript): string {
  const body = script.sections
    .map((sec) => [sec.heading, sec.blocks.map(blockToText).join('\n\n')].filter(Boolean).join('\n\n'))
    .join('\n\n');
  const groups = (script.groups || [])
    .map(
      (g) =>
        `${g.title}\n\n${g.alternatives
          .map((a) => `${a.label}\n${a.blocks.map(blockToText).join('\n\n')}`)
          .join('\n\n')}`,
    )
    .join('\n\n');
  return [script.title, body, groups].filter(Boolean).join('\n\n');
}

/* ------------------------------------------------------------------ *
 * LOOP — ViPo – Företagspresentation & Nej vid avslut
 * Exakt formulering enligt fastställt manus. Inleds med den fastställda
 * övergångsfrågan — övrigt innehåll är orört.
 * ------------------------------------------------------------------ */
export const LOOP_SCRIPT: SalesScript = {
  id: 'loop-vipo-foretagspresentation',
  title: 'ViPo – Företagspresentation & Nej vid avslut',
  sections: [
    {
      heading: '01. Övergången',
      blocks: [
        {
          kind: 'p',
          segments: [
            {
              t: 'Jag hör vad du säger, och jag förstår det, men om jag får ställa en fråga, tycker du idén om att skydda sig låter vettig?',
              b: true,
            },
          ],
        },
      ],
    },
    {
      heading: '02. Företagspresentation',
      blocks: [
        { kind: 'p', segments: [{ t: 'Jag fattar, så långt som mitt företag går..' }] },
        {
          kind: 'p',
          segments: [
            { t: 'ViPo Säkerhetstjänster grundades ' },
            { t: '2016 här nere i Helsingborg', b: true },
            { t: '. Har du själv varit här nere i Helsingborg någon gång?' },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Vi har växt till över ' },
            { t: '100 000 personnummer', b: true },
            { t: ' som vi bevakar i dagsläget.' },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Företag som exempelvis ' },
            { t: 'ICA Maxi och MIO', b: true },
            { t: ', som du säkert känner till, är företagskunder hos oss.' },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Vi är ett företag med ' },
            { t: '25–30 anställda', b: true },
            {
              t: '. Om du ringer till kundtjänst är det Max eller Julia du pratar med, om det är ägaren är det Emil, och om det är mig du söker är det Oliver Stille.',
            },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Ett ' },
            { t: 'alla-känner-alla-företag', b: true },
            { t: ', vilket är charmigt, eller hur?' },
          ],
        },
      ],
    },
    {
      heading: '03. SäkerhetsBranschen',
      blocks: [
        {
          kind: 'p',
          segments: [
            { t: 'Och sedan några år tillbaka gick vi med i ' },
            { t: 'SäkerhetsBranschen', b: true },
            { t: '. Det är en branschorganisation där bland annat Verisure och Securitas är med idag.' },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Och faktum är att vi är ' },
            { t: 'det enda företaget som sysslar med den här typen av tjänst som är godkänt hos dem', b: true },
            { t: ', och det talar lite sitt eget språk, eller hur?' },
          ],
        },
        { kind: 'p', segments: [{ t: 'Men detta satte även lite krav på oss som företag.' }] },
        {
          kind: 'p',
          segments: [
            { t: 'Först och främst att det ' },
            { t: 'inte ska vara en kostnadsfråga att vara skyddad', b: true },
            { t: ', men också att de kontinuerligt stämmer av hur vattentät tjänsten faktiskt är.' },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Och sanningen är att vi har ' },
            { t: 'ALDRIG haft en enda kund som blivit återbetalningsskyldig', b: true },
            { t: '.' },
          ],
        },
        {
          kind: 'p',
          segments: [
            {
              t: 'Vi har haft två fall där det gått till rätten, men där vi stått för hela kostnaden och lagt ansvaret på oss.',
            },
          ],
        },
      ],
    },
    {
      heading: '04. Läget i Sverige',
      blocks: [
        {
          kind: 'p',
          segments: [
            {
              t: 'Med detta sagt kan jag lova dig att du kommer bli utsatt för en kapning om ett eller två år. Nej, det kan jag inte.',
            },
          ],
        },
        {
          kind: 'p',
          segments: [
            { t: 'Vad jag däremot kan lova är att vi har ' },
            { t: '800 kapningar dagligen', b: true },
            { t: ', där ' },
            { t: '0,8 % av fallen faktiskt blir utredda', b: true },
            { t: ' och om samma statistik fortsätter har gemene svensk blivit utsatt för en kapning inom ' },
            { t: '6–7 år på 150.000kr', b: true },
          ],
        },
      ],
    },
    {
      heading: '05. Avslut & adress',
      blocks: [
        {
          kind: 'p',
          segments: [
            { t: 'Därför är det jag vill här idag att du ska ge ' },
            { t: 'mig chansen, företaget men framför allt dig själv chansen', b: true },
            { t: ' att kolla igenom det här där hemma efter alla samtalen.' },
          ],
        },
        { kind: 'p', segments: [{ t: 'Och vill du veta vad det bästa med detta är?' }] },
        { kind: 'p', segments: [{ t: 'Du får mig som handläggare!', b: true }] },
        {
          kind: 'p',
          segments: [
            { t: 'Så jag hoppas att ' },
            { t: '(kundens adress)', b: true },
            { t: ' låter bekant?' },
          ],
        },
      ],
    },
  ],
  notes: [
    'Faktakontroll innan skarpa samtal: grundår och ort (2016, Helsingborg), antal personnummer (100 000), antal anställda (25–30) och kundreferenserna (ICA Maxi, MIO) är inte verifierade.',
    'Faktakontroll innan skarpa samtal: medlemskapet i SäkerhetsBranschen, vilka företag som är med där (Verisure, Securitas) och påståendet att ViPo är det enda godkända företaget är inte verifierade.',
    'Faktakontroll innan skarpa samtal: historiken (ingen återbetalningsskyldig kund, två rättsfall) och siffran 150 000 kr är inte verifierade.',
    'Siffran "0,8 % av fallen faktiskt blir utredda" kunde inte verifieras mot Brå/Åklagarmyndigheten (årsrapport 2019: ca 6–7 % av handlagda bedrägeriärenden redovisades till åklagare). Använd den inte som fakta i samtal förrän källan är bekräftad.',
  ],
};

/* ------------------------------------------------------------------ *
 * MANUS — ID-skydd (huvudmanus vid presentation för ny kund).
 * Färdigbearbetad version — återges exakt.
 * ------------------------------------------------------------------ */
function fromMarkdown(id: string, title: string, markdown: string, extra?: Partial<SalesScript>): SalesScript {
  return { id, title, sections: markdownToSections(markdown), ...extra };
}

/* ------------------------------------------------------------------ *
 * LOOP 2 — Nej i avslut: ta det lugnt (Label Lab 7.0)
 * Används när kunden säger nej i avslutet efter Loop 1. Originaltext i
 * samma ton. Inga påståenden om pris, villkor, täckning eller
 * produktegenskaper. Lägg in verifierade uppgifter först om de behövs.
 * ------------------------------------------------------------------ */
export const LOOP_2_SCRIPT: SalesScript = {
  id: 'loop-2-nej-i-avslut-lugnt',
  title: 'LOOP 2 – Nej i avslut: ta det lugnt',
  sections: [
    {
      heading: 'Inledning',
      blocks: [
        { kind: 'p', segments: [{ t: 'Jag förstår att det kanske kändes lite snabbt där på slutet, och det är helt okej. Jag vill bara förstå vad som gör att det inte känns rätt just nu.' }] },
      ],
    },
    {
      heading: 'Förståelse',
      blocks: [
        { kind: 'p', segments: [{ t: 'Är det tiden som är problemet, eller är det att du inte riktigt sett varför det här skulle vara relevant för ' }, { t: 'just dig', b: true }, { t: '?' }] },
      ],
    },
    {
      heading: 'Bemötande',
      blocks: [
        { kind: 'p', segments: [{ t: 'Då är det ingen fara. Många vill tänka igenom det i lugn och ro, och det är precis rätt. Om det finns något du vill kolla upp först, kan jag skicka det vi pratat om skriftligt.' }] },
      ],
    },
    {
      heading: 'Avslut',
      blocks: [
        { kind: 'p', segments: [{ t: 'Ska vi boka in en kort uppföljning, ' }, { t: '(dag och tid)', b: true }, { t: '? Då tar vi det där, utan att det ska kännas bråttom.' }] },
      ],
    },
  ],
  notes: [
    'Inga faktapåståenden i den här loopen. Lägg inte till statistik, referenser eller villkor utan faktakontroll.',
  ],
};

/* ------------------------------------------------------------------ *
 * LOOP 3 — Nej i avslut: ta ett steg tillbaka (Label Lab 7.0)
 * Ett annat förhållningssätt till samma nej. Inga påståenden om pris,
 * villkor, täckning eller produktegenskaper.
 * ------------------------------------------------------------------ */
export const LOOP_3_SCRIPT: SalesScript = {
  id: 'loop-3-nej-i-avslut-steg-tillbaka',
  title: 'LOOP 3 – Nej i avslut: ta ett steg tillbaka',
  sections: [
    {
      heading: 'Inledning',
      blocks: [
        { kind: 'p', segments: [{ t: 'Helt okej, då släpper jag det här en stund. Innan vi lägger på vill jag bara säga en sak.' }] },
      ],
    },
    {
      heading: 'Förståelse',
      blocks: [
        { kind: 'p', segments: [{ t: 'Du kanske redan har något som fungerar för dig, och då är det värdefullt att veta. Hur gör du idag när det gäller det här?' }] },
      ],
    },
    {
      heading: 'Bemötande',
      blocks: [
        { kind: 'p', segments: [{ t: 'Jag säger inte att du behöver det här. Det jag vill är att du har rätt underlag när du bestämmer dig, och inte bara känner dig pressad i stunden.' }] },
      ],
    },
    {
      heading: 'Avslut',
      blocks: [
        { kind: 'p', segments: [{ t: 'Får jag skicka ett kort mail med det vi pratat om, så kan du titta på det när det passar dig? Och om svaret fortfarande är nej, säg bara till, så stör jag inte mer.' }] },
      ],
    },
  ],
  notes: [
    'Inga faktapåståenden i den här loopen. Lägg inte till statistik, referenser eller villkor utan faktakontroll.',
  ],
};

/** De tre loopdelarna i ordning. Loop 1 är det befintliga manuset och ändras inte. */
export const LOOP_VIEW_SCRIPTS: { label: string; script: SalesScript }[] = [
  { label: 'Loop 1', script: LOOP_SCRIPT },
  { label: 'Loop 2', script: LOOP_2_SCRIPT },
  { label: 'Loop 3', script: LOOP_3_SCRIPT },
];

export const MANUS_SCRIPT: SalesScript = fromMarkdown(
  'manus-id-skydd',
  'Stille – Lugn',
  `## 01. Inledning

Amen!

Tjena **(kundens namn)**, det var Oliver Stille här från ViPo. Hallå ja!

Jag slår dig en signal då jag sitter som konsult här nere i Helsingborg gällande det här med ID-kapningar, som jag kan tänka mig att du läst eller fått för tok mycket samtal om sedan tidigare?

Precis! Jag förstår att det kan bli tjatigt. Det enda jag inte vill att man ska bortse från är att det faktiskt blivit Sveriges vanligaste brott idag. Så jag ringer främst ut för att se om det är så att du valt att skydda dig?

## 02. Skapa förståelse

Fattar, det är mycket annat som kommer emellan. Jag blev själv nyligen pappa, så jag vet hur det är, hehe.

Du har ett skydd idag, och det är att du låter som en förnuftig människa som inte lämnar ut BankID hur som helst eller klickar på en länk hur som helst.

Då har man ett skydd när det kommer till 80 % av bedrägerier.

**Problemet med just en ID-kapning** är att vårt personnummer ju är offentligt idag.

Du kanske känner till bland annat Mrkoll eller Hitta.se?

Precis, jag personligen, **(kundens namn)**, tycker det är bisarrt att allt ligger så jäkla naket om oss idag.

Och vad tror du själv en kriminell kan göra med enbart ditt personnummer?

Exakt, det kan vara allt från att byta adress i ditt namn.

Vi hade Tareq Taylor, tv-kocken, han blev dödsförklarad i sitt namn. Helt galet!

Men det absolut vanligaste är att de väljer att handla på kredit i vårt namn, det vill säga sätter oss i stora skulder.

Jag ska inte dra någon lång föreläsning om ID-kapningar, då det förmodligen är det sista du vill höra.

Men jag tror vi båda kan skaka hand på att **det är ingen annan som ska kunna dra nytta av dina pengar och särskilt inte sätta dig i skulder.** Eller hur?

## 03. ViPos lösning

Så vad jag och mina kollegor har valt att göra åt det här problemet är ett **ID-skydd**.

Det är något som över 3 miljoner svenskar använder idag, men även något som Polisen och Skatteverket rekommenderar.

Så fort det tas en **kreditupplysning i ditt namn** får du ett larm av oss.

Är det inte du själv som har gjort det här köpet så spärrar vi köpet så bedragarna inte hinner genomföra det.

Men låt oss säga att du missar ett SMS från oss och bedragarna lyckas med gärningen, då kommer vi **axla betalningsansvaret utan någon självrisk.**

## 04. Priset

Och då undrar du säkert: Ja, vafan är haken på det här? Och det är ju som allt annat, att det kostar pengar?

Och då måste jag fråga: **Vad tror du själv det kan kosta dig att vara skyddad mot Sveriges vanligaste brott?**

Absolut, och det är en smart gissning.

Saken är så här, **(kundens namn)**, att vi blev det första företaget som gick med i SäkerhetsBranschen.

Det är bland annat där Securitas och Verisure är med idag.

Vad detta innebär är egentligen inte att det ska kosta dig en förmögenhet att vara skyddad.

Så allt det handlar om är **149 kr i månaden.**

Det är knappt två Bregottpaket på ICA Maxi idag.

## 05. Vad ingår?

Och vad som då ingår i detta är faktiskt **3 delar.**

**1. ID-SKYDDET**

Först och främst är det ID-skyddet, vilket är det viktigaste.

**2. KREDITKOLL**

Den andra saken är en kreditkoll, så du själv kan se din egen kreditvärdighet.

**3. BEDRÄGERIASSISTANS**

Och sen är det även en bedrägeriassistans, vilket innebär att du kommer ha full juridisk support av oss när det kommer till alla bedrägerier i hela Sverige.

Så vad du än blir utsatt för idag har du tryggheten att veta att du har oss från start till slut, vilket kan vara skönt då det händer mycket skit idag liksom.

## 06. Avslut och sammanfattning

Så efter att ha lyssnat på min skånska här några minuter, och du är medveten om att snittet på en kapning ligger på 75k och statistiken talar på att inom 5–6 år kommer varenda svensk ha blivit drabbad, att då lägga **149 kr för att vara skyddad**, det ska någonstans vara en ganska klok idé, eller hur?

Och det vi kommer göra för att allt ska gå tryggt och säkert till är att du ska få läsa om detta i lugn och ro.

Vi skickar all information till dig digitalt direkt efter samtalet, så du kan få gå igenom vad jag har sagt och lovat samt se att det stämmer.

Under tiden du funderar kommer vi ha en preliminär bevakning liggande på ditt personnummer, så att du går trygg och säker.

Och skulle du känna efter dessa **14 dagar** att du inte vill skyddas, så måste du inte heller vara skyddad.

Du hör helt enkelt bara av dig till oss.

Varför vi har gjort det så är för att vi givetvis rättar oss efter svensk lag, och hos oss har man alltid **14 dagars ångerrätt.**

Så under två veckor får du testa tjänsten gratis medan du kan plugga på om oss i din egen takt.

Ångrar du dig så behöver du inte vara orolig, det kostar inget och vår kundtjänst är helt fantastisk.

## 07. Adressbekräftelse

Men då ska vi se, då var det på **(kundens adress)** då?`,
);

/* ------------------------------------------------------------------ *
 * MANUS-BIBLIOTEK PER TJÄNST.
 *
 * Varje manus sparas separat (ll_strategy_scripts_v2:<id>) — ändringar
 * i ett manus kan aldrig skriva över ett annat. Tomma manus är avsiktliga:
 * de fylls i via Redigera när innehållet är fastställt. Hitta ALDRIG på
 * manusinnehåll här.
 * ------------------------------------------------------------------ */

/** Grunden — Konsumentkollens huvudmanus. Verbatim inskickat 2026-11-29.
 * Ändra inte ett ord i brödtexten. Endast avsnittsindelning, numrering
 * och fetmarkering av befintliga ord är gjorda. */
export const GRUNDEN_SCRIPT: SalesScript = fromMarkdown(
  'manus-grunden',
  'Grunden',
  `## 01. Inledning

Hej!

Mitt namn är För- och Efternamn, och sökte efter XXXXX---- XXXXX)

Tar kontakt ifrån **ViPo Säkerhet!**

Jag hoppas först och främst att allt är bra och att jag inte ringer allt för tokigt nu va?

## 02. Skapa förståelse

Anledningen till att jag ringer för att **identitetsbedrägerier ökar lavinartat** och är Sveriges vanliga brott, det kanske du hört eller läst om på nyheterna?

Idag sker det **800 kapningar varje dag** och dessa bedragare varken lagförs eller får konsekvenser vilket är förkastligt, inte sant?

## 03. Undersök kundens befintliga skydd

Snabb fråga har du vidtagit några förebyggande åtgärder?

**Om ja:** Är det Mysafety eller UC?

Kanske svensk säkerhetstjänst, riksskydd eller keycode?

**Om nej:** Helt förståeligt men en snabb fråga bara, vet du hur en id kapning går till?

Okej jag förstår.

## 04. Förklara hur en ID-kapning går till

Vet du hur en ID-kapning går till? ...

Det bedragarna gör är ju att de söker upp (staden kunden bor i) och slumpmässigt får de fram ditt personnr på en upplysningshemsida.

Därefter behöver de ungefär **2 minuter** för att utföra ett fullt bedrägeri där dom i ditt namn och personnummer går in på olika hemsidor och handlar varor, tar lån och allt på kredit.

Och du kanske själv har gjort kreditköp, handlat mot faktura eller hämtat ut en mobiltelefon?

Ja men precis, och där tar det ju mellan **3-5 bankdagar** innan du märker en kreditupplysning på dig. Och bedragarna behöver inte mer än **5 min till 3h** för att göra en stor skada och när du väl blir informerad har du redan fakturor på **tio tusentals kronor** påväg hem till dig.

## 05. Skapa ekonomisk förståelse

Jag menat på att du har jobbat hårt, betalat dina räkningar och faktiskt skött dig ekonomiskt det är absolut inget som någon annan ska få dra nytta av, **ELLEHUR?**

## 06. Presentera Konsumentkollen

Här kommer vi in i bilden för det är vi som hjälper svenska medborgare ha kontroll över vad som händer med deras personuppgifter och med vår tjänst **Konsumentkollen** är vi idag är ett steg före bedragarna och du blir informerad sekunden någon försöker göra något i ditt namn.

Du blir larmad via ett sms och är det inte du som gjort förändringen **spärrar vi ditt personnr direkt** så att bedragarna inte hinner genomföra köpet.

Låt ändå säga att du missar ett sms från oss, och bedragarna lyckats med gärningen, då kommer vi såklart hjälpa dig genom hela processen och bestrida fakturor eller liknande, **utan någon självrisk**.

Och det är väl så det ska vara (Kunds namn)Förresten hur många är ni i hushållet idag?

## 07. Paket och pris

**Singelpaket (1 person):**

Jättebra! Då kommer jag se till så att ni få ta del av vår säkerhetstjänst för endast **149 kr/månaden** och då är det inte bara ditt personnr som vi skyddar utan vi kommer ÄVEN bjuda på en omfattande spärrtjänst till betal- och kreditkort utan extra kostnad för att du ska känna dig extra trygg. Där kan du dessutom lägga till mobilabonnemang och mobiltelefoner helt kostnadsfritt.

**Duopaket (2 personer):**

Jättebra! Då kommer jag se till så att ni få ta del av vår säkerhetstjänst för endast **249 kr/månaden** och då är det inte bara ditt personnr som vi skyddar utan vi kommer ÄVEN bjuda på en omfattande spärrtjänst till betal- och kreditkort utan extra kostnad för att du ska känna dig extra trygg. Där kan du dessutom lägga till mobilabonnemang och mobiltelefoner helt kostnadsfritt.

**Familjepaket (3-5 personer):**

Jättebra! Då kommer jag se till så att ni få ta del av vår säkerhetstjänst för endast **289 kr/månaden** och då är det inte bara ditt personnr som vi skyddar utan vi kommer ÄVEN bjuda på en omfattande spärrtjänst till betal- och kreditkort utan extra kostnad för att du ska känna dig extra trygg. Där kan du dessutom lägga till mobilabonnemang och mobiltelefoner helt kostnadsfritt.

## 08. Trygghet, information och ångerrätt

Och det vi kommer göra för att allt ska gå tryggt och säkert till ska du få läsa om detta i lugn och ro.

Vi skickar all information till dig digitalt direkt efter samtalet så du kan få gå igenom vad jag har sagt o lovat samt se att det stämmer.

Under tiden du funderar kommer vi ha en **preliminär bevakning** liggande på ditt personnummer så att du går trygg och säker och skulle du känna efter dessa 14 dagar att du inte vill skyddas så måste du inte heller vara skyddad.

Du hör helt enkelt bara av dig till oss.

Varför vi har gjort det så är för att vi givetvis rättar oss efter svensk lag och hos oss har man alltid **14 dagar ångerrätt**.

Så under två veckor får du testa tjänsten gratis medans du kan plugga på om oss i din egen takt, ångrar du dig så behöver du inte va orolig, det kostar inget och våran kundtjänst är helt fantastisk.

## 09. Kontaktuppgifter och sammanfattning

Har du penna och papper nära så du kan få mina uppgifter?

Kanon, och larmen ska du ha dom per sms eller epost?

Perfekt!

Det vi gör härifrån är en kort sammanfattning där jag bara går igenom avtalsvillkoren, pris och dina uppgifter och i slutet kommer jag klart och tydligt ta upp dina **14 dagars ångerrätt**.

Har du frågor och funderingar hojtar du bara till, men hör du mig klart och tydligt?

## 10. Inspelning

(INSPELNING)`,
  {
    notes: [
      'Flagga före samtal: "800 kapningar varje dag" och "Sveriges vanliga brott" är inte verifierade mot officiell statistik (Brå/Åklagarmyndigheten) — presentera inte som exakta fakta.',
      'Priserna 149/249/289 kr/mån är hämtade från det inskickade manuset — verifiera mot aktuell ViPo-prislista innan de används.',
      'Övriga formuleringar är verbatim från inskickat manus — ändra inte brödtexten utan nytt beslut.',
    ],
  },
);

/* ------------------------------------------------------------------ *
 * STILLE — ett gemensamt personligt manus med tre valbara inledningar.
 * Inledningarna är fastställda av Stille och återges ordagrant. Avsnitt
 * 02–07 är samma text som Stille – Lugn, oförändrade.
 * ------------------------------------------------------------------ */
const STILLE_INTRO_DAMP_MD = `**Amen!**

Tjena (kundens namn), det var Oliver Stille här från ViPo. Hallå ja!

Jag slår dig en signal då jag sitter som konsult här nere i Helsingborg gällande det här med ID-kapningar, och innan du hugger mig (kundens namn) så kan jag tänka mig att du fått en gäng såna här samtal tidigare, de kan bli lite tjatigt när får sitt 4de samtal på en månad hehe.

**Precis!** Dessvärre har de blivit till Sveriges vanligaste brott, därav ringer jag ut för stämma av om de är så att du har valt att skydda dig eller bara är allmänt vaksam och försiktig på nätet?`;

const STILLE_INTRO_STANDARD_MD = `Amen!

Tjena (kundens namn), det var Oliver Stille här från ViPo. Hallå ja!

Jag slår dig en signal då jag sitter som konsult här nere i Helsingborg gällande det här med ID-kapningar, som jag kan tänka mig att du läst eller fått för tok mycket samtal om sedan tidigare?

Precis! Jag förstår att det kan bli tjatigt. Det enda jag inte vill att man ska bortse från är att det faktiskt blivit Sveriges vanligaste brott idag. Så jag ringer främst ut för att se om det är så att du valt att skydda dig?`;

const STILLE_INTRO_PAPPA_MD = `**Amen!**

Tjena (kundens namn), det var Oliver Stille här från ViPo. Igen, hallå ja!

Minns du mig (kundens namn)?

Då har jag gjort ett dåligt intryck hehe, nä vi va nämligen i kontakt i februari månad gällande det här med offentlighetsprincipen. Jag skulle egentligen återkoppla till dig mycket tidigare än vad jag gör nu men jag blev nämligen pappa för första gången.

**Ajamensam, han kom faktiskt ut på 5 kg så de va ingen liten kille direkt hehe!**

Men för att fräscha upp ditt minne gällde de detta om vårt personnummer, och jag minns dig ganska väl (kundens namn) då du hade fått en del av dessa samtal sedan tidigare och va lite trött på de ellerhur?

**Dessvärre har detta blivit till Sveriges vanligaste brott så jag ringer främst ut för att stämma av om du har valt att skydda dig sedan sist?**`;

export const STILLE_INTRO_VARIANTS: IntroVariant[] = [
  { id: 'standard', label: 'Standard', blocks: markdownToSections(STILLE_INTRO_STANDARD_MD).flatMap((x) => x.blocks) },
  { id: 'pappa', label: 'Pappa', blocks: markdownToSections(STILLE_INTRO_PAPPA_MD).flatMap((x) => x.blocks) },
  { id: 'damp', label: 'Damp', blocks: markdownToSections(STILLE_INTRO_DAMP_MD).flatMap((x) => x.blocks) },
];

export const STILLE_SCRIPT: SalesScript = {
  id: 'manus-stille',
  title: 'Stille',
  sections: [{ heading: '01. Inledning', blocks: STILLE_INTRO_VARIANTS[0].blocks }, ...MANUS_SCRIPT.sections.slice(1)],
  introVariants: STILLE_INTRO_VARIANTS,
  personal: true,
  notes: [
    'Välj inledning överst i avsnitt 01. Valet sparas för dig i den här webbläsaren.',
  ],
};

/** Struktur för Stille – Senaste. Innehållet fylls i av Stille själv. */
const STILLE_SENASTE_STRUCTURE = [
  '01. Inledning',
  '02. Skapa förståelse',
  '03. Företagspresentation',
  '04. Problem och behov',
  '05. Lösning',
  '06. Invändningar',
  '07. Avslut',
];

export const STILLE_SENASTE_SCRIPT: SalesScript = {
  id: 'manus-stille-senaste',
  title: 'Stille – Senaste',
  sections: STILLE_SENASTE_STRUCTURE.map((heading) => ({ heading, blocks: [] })),
  personal: true,
  draft: true,
};

/* ------------------------------------------------------------------ *
 * BRANDKOLLEN — verbatim inskickat manus. Ändra inte ett ord i
 * brödtexten. Endast rubriker, styckeindelning och fetmarkering av
 * befintliga ord är tillåtna.
 * ------------------------------------------------------------------ */
export const BRANDKOLLEN_SCRIPT: SalesScript = fromMarkdown(
  'manus-brandkollen',
  'Brandkollen',
  `## 01. Öppning

Tja, bla.bla.bla….

Jag ringer ut gällande en otroligt viktig säkerhetsfråga, julen äör runt hörnet och antal bränder har aldreig varit större.

Och för inte allt för längesedan läste jag om branden i (Området). Kanske något du hört talas om?

Precis, därför tänkte jag kolla med dig så att du har fullt fungerande brandvarnare?

**Lysande, är det en klassisk sådan eller är den uppkopplad till larmcentralen?**

(90% svarar klassik)

## 02. Statistik & problemet

Jajamensan, varför frågan ställs grundar sig främst i att brandkåren följer väldigt kontinuerligt upp statistik kring våra bostadsbränder i landet där vi kan se att vi snitt har runt **23 000 bränder årligen**, men siffran som chockerar dem flesta är att **över 45% av dessa bränder sker när människan inte är hemma** i hushållet. **Varför är detta ett problem tror du?**

Exakt, **jag skulle säga att det till stor del handlar om elektronik. Vi har ju mängder av apparater som står inkopplade dygnet runt, och ett elfel eller överhettning kan uppstå även när vi inte är hemma. Det är egentligen ingenting man själv kan kontrollera i stunden.**

**Detta är ett jättestort problem givet att det resulterar i att brandvarnaren tjuter för döva öron där hemma, inte sant?**

Precis, just därför har rekommendationen från brandkårens sida aldrig varit så stark som idag i att man borde använda sig av en uppkopplad brandvarnare.

## 03. Introduktion av Brandkollen

Precis, men det stora problemet har ju varit att det historiskt sett varit väldigt dyrt att ta på sig då man tvingats installera ett hemlarm för 600-700 kr/mån, vilket är oerhört mycket pengar, eller hur?

Exakt, just därför har vi nu tagit fram marknadens mobila uppkopplade brandvarnare, vilket är en extern brand puck man helt trådlöst fäster i taket precis som den klassiska du har idag.

Den kommer färdiginstallerad och synkroniserad till din mobiltelefon och larmcentral vilket just gör att **du blir uppringd sekunden brandvarnaren är aktiv.** På så vis bibehåller du en lika hög brandkoll, oavsett vart du än i världen befinner dig när brandvarnaren är aktiv.

## 04. Kolmonoxid – den livsviktiga funktionen

Inte nog med detta har brandvarnaren två reaktorer. Brandvarnaren reagerar inte endast på rök som den brandvarnaren du har idag utan även kolmonoxid.

**Varför är det viktigt tror du?**

Helt riktigt, kolmonoxid är den gas som idag anses vara det största hotet mot människan i en brand. Du har säkerligen hört talas om de tragiska fallen där människan ligger och sover och sedan inte vaknar igen?

Ja precis, detta eftersom att människan förlorar medvetandet pga av den giftiga gasen innan branden ens startat.

Problematiken är enkel, förutom faktumet att kolmonoxiden har en kvävande samt avsvimmande effekt på människan, är den även osynlig och luktfri.

**"Och ifall varken människan eller sin brandvarnare märker gasen, vem märker den då?"**

Omöjligt ellerhur. Men med hjälp av våran tjänst Brandkollen kommer livet inte riskera att stå på spel i den utsträckningen som det gör idag eftersom att brandvarnaren upptagar så kännsligt som huvudvärksnivåer av kolmonoxid.

Detta resulterar i sin tur i att brandkåren kommer kunna påbörja en förebyggande utryckningsprocess givet att kolmonoxiden släpps ut innan branden startat.

## 05. Pris & erbjudande

Så summeringsvis är det en avsevärd förbättring var det gäller din brandsäkerhet men frågan är kanske till vilken hake?

Jo det kostar pengar precis som allt annat här i världen hahaha…

Däremot kan jag glatt berätta att jag ringer ut den här veckan med en väldigt rabatterad kostnad för tjänsten.

**Detta till innebörd av att istället för att betala 2000 kr för brandvarnaren, kommer du få den gratis. Medan uppkopplingsavgiften till larmcentralen sänks från 350 kr / mån till endast 199.**

Och att investera en knapp 200 hundring för att skydda sitt liv och sin bostad mot bränder är ju inte en jättestor summa, eller vad säger du själv.

## 06. Enkel installation & batterier

Precis. det smidiga här är att du behöver inte ladda ner någon app eller dra massa sladdar i taket utan du får hem en färdiginstallerad brandvarnare som redan är kopplad till din telefon och larmcentralen.

Din enda uppgift är att sätta på knappen och ploppa upp den på en strategisk plats i taket.

Slutligen så kan det vara skönt att veta att problematiken kring ifall batterierna i brandvarnaren är aktiv eller inte kommer aldrig vara ett problem.

Detta eftersom att de i snitt håller i fem år och när batterierna har 3 månaders livslängd kvar kommer vi att skicka ut nya batterier kostnadsfritt till dig så att du alltid har det i omlopp.

## 07. Avslut

**Och detta låter väl som en säkerhetstjänst värd att investera i eller vad säger du själv?**`,
  {
    notes: [
      'Verifiera statistiken innan den används som fakta: "23 000 bränder årligen" och "över 45 % sker när ingen är hemma" — kontrollera mot MSB/SBFF:s aktuella siffror.',
      'Verifiera kampanjpriserna (brandvarnare 2 000 kr → gratis, uppkoppling 350 → 199 kr/mån) mot aktuellt erbjudande innan samtal.',
      'Tekniska påståenden att kontrollera: "två reaktorer", kolmonoxidkänslighet på "huvudvärksnivåer" och att larmcentralen ringer upp direkt.',
    ],
  },
);

/* ------------------------------------------------------------------ *
 * TJÄNSTER — väljaren högst upp i Manus-fliken.
 * ID-skydd är befintligt huvudspår; övriga tjänster har egna ytor.
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 * BOLAGSKOLLEN — första manuset, byggt 2026-11-29.
 *
 * Faktagrund (verifierad mot vipo.se/bolagskollen + ViPos pressmaterial):
 *  - Realtidsbevakning av offentliga register: Bolagsverket,
 *    Kronofogden, Tingsrätt, SPAR och PoIT.
 *  - SMS-/e-postlarm samma stund som något ändras (styrelse,
 *    firmatecknare, adress, verksamhetsbeskrivning, revisor).
 *  - Kreditbevakning: kreditvärdighet, betalningsanmärkningar och
 *    skulder — egna engagemang + upp till 50 externa företag.
 *  - Egen företagskredit syns i plattformen.
 *  - Spärrservice vid förlorade ID-handlingar/kort/abonnemang.
 *  - Juridisk assistans upp till 25 timmar vid bedrägeri.
 *  - "Betrodda av 2000+ företag" (ViPos egen marknadsföring).
 *  - PRIS publiceras inte öppet — sektion 07 är en platshållare.
 * ------------------------------------------------------------------ */
export const BOLAGSKOLLEN_SCRIPT: SalesScript = fromMarkdown(
  'manus-bolagskollen',
  'Bolagskollen',
  `## 01. Inledning

God dag! Mitt namn är För- och Efternamn och jag ringer från **ViPo Säkerhetstjänster**.

Jag ringer gällande (företagets namn) — är det dig jag ska prata med om bolagets säkerhetsfrågor, eller är det någon annan på företaget jag bör prata med?

**Alternativ öppning:** Jag tar kontakt gällande en viktig säkerhetsfråga som rör företag — bolagskapningar och förändringar i företagsuppgifter som många företagare tyvärr upptäcker alldeles för sent. Passar det att prata en kort stund?

## 02. Skapa förståelse

Anledningen till att jag ringer är att **bolagskapningar och bedrägerier mot företag ökar** — och det intressanta är att det nästan alltid börjar på samma ställe: i de offentliga registren.

När någon ändrar en firmatecknare, byter adress eller gör en styrelseändring i ditt bolag syns det hos Bolagsverket — men **ingen meddelar dig**. Det är först när skadan är skedd som de flesta företagare märker något.

Har du själv tänkt på att dina bolagsuppgifter ligger helt öppna för vem som helst att slå upp?

## 03. Undersök företagets situation

Snabb fråga — har ni någon bevakning på bolaget idag?

**Om ja:** Är det UC Håll Koll, Creditsafe eller någon annan tjänst? Vad får du för larm — och får du dem i realtid eller i efterhand?

**Om nej:** Helt förståeligt, de flesta jag pratar med har det inte. Men då är min nästa fråga: hur skulle du märka om någon i morgon ändrade firmatecknaren i ditt bolag?

**Alternativ fråga:** Bevakar ni era kunder och leverantörer idag — eller skulle en konkurs hos en viktig kund komma som en överraskning på fakturan?

**Fördjupa efter företagstyp:**

- **E-handel:** ni lever av kreditköp och fakturaflöden — hur snabbt skulle ni märka om kredituppgifterna för bolaget ändrades?
- **Bygg & hantverk:** stora materialinköp på kredit hos leverantörer — får ni någon varning om en leverantör får betalningsanmärkningar mitt i ett projekt?
- **Konsult & enmansföretag:** bolaget är du — en kapad firmatecknare eller adressändring kan stoppa allt. Vem bevakar det när du är hos kund?
- **Företag med anställda:** styrelse- och firmatecknarändringar kan ligga orörda länge — vem hos er håller koll på registren idag?

## 04. Skapa ett konkret behov

Det här är inga teoretiska risker. Tänk dig till exempel att någon registrerar en ny firmatecknare i ditt bolag. Med den kan personen teckna avtal och ta krediter i företagets namn — och du får reda på det först när kraven börjar komma.

Eller tänk dig att en av era viktigaste kunder får betalningsanmärkningar och går mot konkurs. Om du får veta det **samma dag** hinner du stoppa leveransen. Om du får veta det nästa månad står du där med en obetald faktura.

Poängen är enkel: den som får informationen **i tid** kan agera. Den som får den i efterhand kan bara hantera skadan.

## 05. Presentera Bolagskollen

Och det är precis här **Bolagskollen** kommer in. Det är vår bevakningstjänst för företag, och det den gör är i grunden väldigt enkelt att förklara:

Vi bevakar de offentliga registren åt dig — **Bolagsverket, Kronofogden, Tingsrätt, SPAR och PoIT** — i realtid. I samma stund som något ändras i ditt bolag får du ett **larm direkt per sms eller mejl**. Ändras en styrelse, en firmatecknare eller en adress vet du det direkt — inte månader senare.

Du kan dessutom **bevaka upp till 50 externa företag** — dina viktigaste kunder och leverantörer — och få varningar om kreditvärdighet, betalningsanmärkningar och skulder förändras hos dem.

Och skulle olyckan ändå vara framme ingår **spärrservice** — ett samtal så spärrar vi förlorade ID-handlingar, kort och abonnemang — samt **juridisk assistans upp till 25 timmar** om ni drabbas av bedrägeri.

Du ser även **din egen företagskredit** i plattformen — alltså samma bild som banker och hyresvärdar ser av ditt bolag.

## 06. Förklara värdet

Det här handlar egentligen om tre saker. **Det första är tid:** du får larmet i samma stund som förändringen sker, så du kan agera innan det blivit en skada.

**Det andra är överblick:** i stället för att själv hålla koll på register, kunder och leverantörer har du allt samlat — och kan fatta bättre affärsbeslut.

**Och det tredje är att du inte står ensam** om något händer — du har spärrservice och juridisk hjälp att luta dig mot.

Vi är idag **över 2 000 företag** som använder tjänsten — alltifrån enmansföretag och e-handlare till byggbolag, konsulter och större nätverk. Det som är gemensamt är att de vill veta vad som händer med sitt bolag **innan** det blivit ett problem.

## 07. Pris och erbjudande

**(Platshållare — lägg in aktuellt pris och erbjudande här när prislistan är verifierad av ViPo. Ange aldrig ett pris i samtalet som inte är bekräftat.)**

## 08. Sammanfattning och avslut

Så för att sammanfatta: du får **realtidsbevakning av ditt eget bolag**, du kan **bevaka upp till 50 kunder och leverantörer**, du ser din **egen företagskredit** — och skulle något hända har du **spärrservice och juridisk hjälp** direkt.

Det naturliga nästa steget är att vi går igenom hur det skulle se ut för just ert bolag — vilka företag ni vill bevaka och vem som ska få larmen.

Har du några frågor om själva tjänsten, eller ska vi sätta igång direkt?`,
  {
    notes: [
      'Funktionslistan i avsnitt 05 är verifierad mot vipo.se/bolagskollen (kontrollerad 2026-11-29): register Bolagsverket/Kronofogden/Tingsrätt/SPAR/PoIT, sms-/mejl-larm i realtid, upp till 50 externa företag, egen företagskredit, spärrservice, juridisk assistans upp till 25 timmar.',
      'Avsnitt 07 är avsiktligt en platshållare — ViPo publicerar inga öppna priser för Bolagskollen. Lägg aldrig in ett pris som inte är verifierat.',
      '"Över 2 000 företag" kommer från ViPos egen marknadsföring — säg det som sådan om kunden frågar.',
      'Företagstypsfrågorna i avsnitt 03 är samtalsstöd — välj den som passar kunden, läs inte alla.',
      'Strukturen är byggd för fler manus: nya Bolagskollen-manus läggs till i SERVICES utan designändring.',
    ],
  },
);

/* Konsumentkollen ÄR vårt ID-skydd — det finns ingen separat tjänst
 * "ID-skydd" i väljaren. Alla fyra ID-skyddsmanus ligger därför under
 * Konsumentkollen (beslut 2026-11-29). */
export type ServiceId = 'konsumentkollen' | 'brandkollen' | 'bolagskollen';

export type ServiceDef = {
  id: ServiceId;
  label: string;
  sub: string;
  scripts: SalesScript[];
};

export const SERVICES: ServiceDef[] = [
  {
    id: 'konsumentkollen',
    label: 'Konsumentkollen',
    sub: 'ID-skydd & bedrägeriskydd',
    scripts: [GRUNDEN_SCRIPT, STILLE_SCRIPT, STILLE_SENASTE_SCRIPT],
  },
  {
    id: 'brandkollen',
    label: 'Brandkollen',
    sub: 'Uppkopplad brandvarnare',
    scripts: [BRANDKOLLEN_SCRIPT],
  },
  {
    id: 'bolagskollen',
    label: 'Bolagskollen',
    sub: 'Företagsbevakning & bolagsskydd',
    scripts: [BOLAGSKOLLEN_SCRIPT],
  },
];

/** Vilka innehålls-typer varje tjänst har — styr nivå 2 i navigationen. */
export const SERVICE_CONTENT: Record<ServiceId, ContentViewId[]> = {
  konsumentkollen: ['manus', 'loop', 'storytelling', 'invandningar', 'konk'],
  brandkollen: ['manus', 'konk'],
  bolagskollen: ['manus', 'konk'],
};

/** Konkurrentbankens kategori per tjänst (Konsumentkollen = ID-skydd). */
export const SERVICE_KONK_CATEGORY: Record<ServiceId, 'id-skydd' | 'brand' | 'bolag'> = {
  konsumentkollen: 'id-skydd',
  brandkollen: 'brand',
  bolagskollen: 'bolag',
};

/* ------------------------------------------------------------------ *
 * STORY TELLING — Kundcase Katalina.
 * Illustrativt exempel tills vidare — se manusets egna noteringar.
 * ------------------------------------------------------------------ */
export const STORY_SCRIPT: SalesScript = fromMarkdown(
  'storytelling-katalina',
  'Kundcase – Katalina',
  `## 01. Skapa igenkänning

Jag förstår. Jag hade faktiskt tidigare en kund som hette Katalina.

Hon var precis som de flesta jag pratar med. Hon visste att ID-kapningar fanns, men hon tänkte ärligt talat aldrig att det skulle hända just henne.

Och det är lätt att känna igen sig i, eller hur? Man går inte runt och väntar på att någon ska börja använda ens personuppgifter.

## 02. Händelsen – chocken

Men en dag kom det hem papper till Katalina om att hon hade handlat en massa produkter hos Elgiganten. Till ett betydande belopp.

Hon kände inte igen köpen. **Hon hade aldrig genomfört dem.**

Tänk dig själv att få hem fakturor på saker du aldrig har köpt — och att du plötsligt ska behöva reda ut en situation som du inte själv har orsakat.

Det är en riktigt obehaglig känsla.

## 03. När hjälpen inte räckte

Hon gjorde allt man förväntas göra. Hon kontaktade sin försäkring — men den hjälpte henne inte att lösa situationen.

Hon polisanmälde — men ärendet lades ner. Och tyvärr är det inte alltid så enkelt att få ett bedrägeri utrett.

**Hon stod kvar med problemet, trots att hon hade gjort allt rätt.**

## 04. Konsekvenserna

Till slut gick fakturorna vidare till inkasso.

Det påverkade hennes kreditvärdighet. Hon fick problem med så enkla saker som att stå på ett mobilabonnemang — trots att hon inte hade köpt någonting.

Och det är precis det här många missar: **ett ID-bedrägeri handlar inte bara om pengar.** Det kan påverka vardagen långt efter att själva händelsen är över.

**Det är faktiskt just därför jag brukar lyfta fram fyra positiva fördelar med en sådan här tjänst:**

## 05. Koll och kontroll

Du får **bättre koll** på om någon försöker använda dina personuppgifter.

## 06. Ekonomisk trygghet

Du **minskar risken** att drabbas av ekonomiska konsekvenser av ett ID-bedrägeri.

## 07. Tiden man sparar till annat

Du slipper stå helt själv och lägga massa tid på att försöka **reda ut allting**.

## 08. Hjälper samhället

Ju fler som skyddar sina uppgifter, desto **svårare gör vi det för bedragarna**.

## 09. Avslutande övergång

Det är egentligen därför jag tycker att det här är så viktigt. **Man ska inte behöva hamna i Katalinas situation för att förstå värdet av att ha ett skydd på plats.**

För det handlar inte om att tro att något kommer hända — utan om att vara förberedd om det faktiskt gör det.

Så med tanke på det vi har pratat om idag — **vill du att vi ser över hur ett sådant här skydd skulle se ut för just dig?**`,
  {
    notes: [
      'Detta är ett illustrativt exempel tills vidare — presentera det inte som en verifierad kundberättelse.',
      'Ett verkligt kundcase ska alltid vara korrekt, anonymiserat eller använt med kundens godkännande.',
    ],
  },
);

/* ------------------------------------------------------------------ *
 * KONK — Jämförelse & byte från Mysafety.
 * ------------------------------------------------------------------ */
export const KONK_SCRIPT: SalesScript = fromMarkdown(
  'konk-mysafety-byte',
  'Jämförelse & byte från Mysafety',
  `## 01. Inledning – Bekräfta kundens val

Du är steget före mig!

Först och främst vill jag ge dig en eloge för att du har valt att skydda dig mot Sveriges vanligaste brott.

När vi har **800 kapningar dagligen** med en snittsumma på **150 000 kr**, så är det ju faktiskt en klok idé att lägga en slant för att vara skyddad idag.

## 02. Skapa behov – Skillnaden i bevakningen

Men om vi leker lite med tanken att en bedragare skulle välja ut ditt personnummer och försöka kapa dig hos Elgiganten och köpa datorer via Klarna, vilket är ganska vanligt då man lätt kan sälja datorerna via Blocket och liknande sidor.

Tror du att Mysafety kommer skicka ut ett SMS då?

Tyvärr gör de inte detta.

Saken är att Mysafety är ett jättebra företag och skyddet de har är i grund och botten bra och fungerande, då man är bevakad hos en hel del relevanta register samt kreditupplysningsföretaget Bisnode.

**Vi har OCKSÅ bevakning där**, men den stora och framför allt viktiga skillnaden är just att vi även bevakar via **Creditsafe**, vilket är det upplysningsbolag där Klarna, Qliro samt 60 % av alla företag som arbetar med högkostnadskrediter vänder sig.

## 03. Förklara skillnaden

Betyder detta att Mysafety är ett dåligt företag?

Nej, verkligen inte!

Men ID-skydd är en av deras tjänster. De heter ju numera Mysafety Försäkringar, det kanske du har sett där hemma på fakturan?

Därför har de viktiga delarna i just skyddet fallit mellan stolarna.

Sedan antar jag att du, som alla andra kunder, betalar runt **299 kr i månaden**?

## 04. ViPos erbjudande

För hos oss får du alla saker som Mysafety ger dig, **PLUS ett skydd även gällande Creditsafe**, som täcker Klarna och Qliro som sagt.

Men dessutom blir det billigare, då vi enbart kostar **129 kronor i månaden**.

## 05. Gör bytet enkelt

Sen kan jag tänka mig att du bytt telefonabonnemang eller liknande och tycker det är riktigt krångligt att göra själva flytten, eller hur?

Nu ringer jag faktiskt dig och inte tvärtom, och vi har gjort det väldigt enkelt för alla nya kunder som kommer från Mysafety.

Vi kommer faktiskt **säga upp det hela åt dig**.

Och du kanske vet om att man har en månads uppsägningstid?

Just därför kommer vi faktiskt bjuda dig på **hela 3 månader gratis** här i starten, för att du ska slippa dubbelfakturan.

Och gratis är väl gott, eller hur?

## 06. Avslut – Sammanfatta värdet

Så det du får är:

- **Samma typ av tjänst**, fast mer omfattande.
- **Bättre pris** – 129 kr istället för cirka 299 kr.
- **Utökad bevakning** via Creditsafe.
- **Uppsägning via oss**, så du slipper krångla.
- **3 månader gratis** för att slippa dubbelfakturan.

Är det inte en självklarhet att jag ska få hjälpa dig med detta?`,
  {
    notes: [
      'Verifiera mot aktuellt erbjudande: pris (129 kr/mån), bevakningsomfattning (Bisnode + Creditsafe) och villkoren för de 3 kostnadsfria månaderna.',
      'Att vi faktiskt har mandat och möjlighet att hjälpa till med uppsägningen av nuvarande aktör.',
      'Lova aldrig att en annan aktör är uppsagd innan det är bekräftat.',
    ],
  },
);

/* ------------------------------------------------------------------ *
 * INVÄNDNINGAR — fyra huvudkategorier med alternativa svar.
 * ------------------------------------------------------------------ */
function blocksFromMarkdown(markdown: string): ScriptBlock[] {
  return markdownToSections(markdown).flatMap((s) => s.blocks);
}

export const INVANDNINGAR_SCRIPT: SalesScript = {
  id: 'invandningar-svar',
  title: 'Invändningar',
  sections: [],
  groups: [
    {
      title: '01. Jag har skydd via mitt försäkringsbolag',
      alternatives: [
        {
          label: 'Alternativ 1 – Förklara skillnaden',
          blocks: blocksFromMarkdown(
            `Vad härligt att höra!

Jag kan tänka mig att det är via hemförsäkringen då, va?

I en försäkring så är man försäkrad mot alla brott, men av någon anledning porträtteras det som att det är någon typ av proaktivt skydd som ingår, när det enbart är hjälp i efterhand.

Precis som en bilförsäkring hjälper dig när du krockat, så vill man aldrig krocka från första början, eller hur?`,
          ),
        },
        {
          label: 'Alternativ 2 – Utmana resonemanget',
          blocks: blocksFromMarkdown(
            `Jag är inte emot försäkringsbolagen, förstå mig rätt här.

Vi kan hårdra det hela lite till. Även fast du har försäkringar som hjälper dig vid alla möjliga händelser så är deras affärsidé just att man inte ska bli utsatt.

Och om du blir det, med allt från en bilkrock eller brand, så finns det alltid kryphål som gör att man aldrig får den hjälpen man trodde man betalade för.

För jag menar, om försäkringen nu hade varit så fantastisk, hade väl inte medborgare blivit försatta i personlig konkurs idag på grund av ID-kapningar, blivit hemlösa och fått liv förstörda?

Polisen hade nog inte rekommenderat att man ska ha en bevakning på sitt personnummer, utan snarare rekommenderat att du lutar dig tillbaka och ringer försäkringsbolagen när fakturor börjar trilla ner i brevlådan.

**Är du med mig?**

Återgå till huvudmanuset.`,
          ),
        },
        {
          label: 'Alternativ 3 – Brandvarnaren',
          blocks: blocksFromMarkdown(
            `Jag hör absolut vad du säger, och du kan vara lugn i att de flesta tänker som dig när det kommer till hemförsäkring. Även jag en gång i tiden.

Alltså, man har en brandvarnare av en anledning trots sin hemförsäkring.

Och för att luta oss på fakta här så sker det drygt **30 000 bränder per år**, men runt **300 000 ID-kapningar**.

Varför brandvarnaren är mer självklar är för att livet är på spel i en brand. Men i en ID-kapning riskerar man ett stort ekonomiskt lidande där man får betala av skulder man inte ens dragit på sig.

Det finns inga garantier på att du kommer ha en brand hemma, men enligt SIFO kommer alla svenskar utsättas för en ID-kapning inom 10 år.

Så hade det varit som så att man bara kan förlita sig på den retroaktiva hjälpen man kanske kan få från försäkringen, så hade vi inte behövt varken brandvarnare, bilbälten, hemlarm och grannsamverkan idag.

Försäkringssystemet är farligt då det är plåster på öppna sår. Och det är lätt att glömma att affärsidén för försäkringsbolag är att hoppas att du inte behöver dem, medan säkerhetsbolags syfte är att skydda.

**Skillnaden är i teorin hårfin, men i praktiken blir den markant. Är du med mig?**`,
          ),
        },
      ],
    },
    {
      title: '02. Jag vill fundera på detta innan jag tackar ja',
      alternatives: [
        {
          label: 'Alternativ 1 – Trygghet och enkelhet',
          blocks: blocksFromMarkdown(
            `Ja, absolut ska du få göra det!

Det är precis därför jag skickar ut allting till dig. Vi är ett svenskt säkerhetsföretag som förhåller oss till alla rådande lagar.

Du får all information rakt ner i din brevlåda och vi bevakar bara dig preliminärt under **14 dagar**.

Skulle du under dessa dagar känna att du inte vill vara skyddad mot Sveriges vanligaste brott, så slår du bara en signal.

Det är inte Telias kundtjänst du kommer ringa, utan vi svarar på max 2 minuter. Bra va?

Men bor du kvar på ...?`,
          ),
        },
        {
          label: 'Alternativ 2 – Förklara ångerrätten',
          blocks: blocksFromMarkdown(
            `Ja, alltså lagen om distansavtal och den 14 dagars ångerrätten man har är till för just detta.

Man tecknar absolut ett avtal idag, men du säljer inte din själ.

**85 % av våra kunder väljer att fortsätta**, vilket betyder att om vi gjorde detta omvänt, att man ringer ifall man vill ha det, så blir det ett supertryck på kundtjänst och i förlängningen behöver man bemanna upp, vilket ger dyrare priser.

Du får absolut läsa om oss, vår tjänst och brottet. Men det enda kravet är att du ger ett livstecken ifall du vill spela high chaparral med personnumret, och det är väl inte så tokigt va?`,
          ),
        },
      ],
    },
    {
      title: '03. Jag har skydd via banken',
      alternatives: [
        {
          label: 'Alternativ 1 – Förklara skillnaden',
          blocks: blocksFromMarkdown(
            `Jag pratar helt ärligt dagligen med många som tänker som dig och kan vara helt ärlig och säga att jag delade din uppfattning innan jag själv började arbeta med detta.

Sanningen är att banken skyddar din bankdosa, BankID, kort och pengarna på kontot enligt det avtalet du har med dem, även kallat den statliga insättningsgarantin.

Skulle något konstigt hända hos banken så kommer de direkt ringa dig samt låsa kontot temporärt.

Banken är inte överhuvudtaget ansvariga för ditt personnummer och din kreditvärdighet, för det kan de inte se.

Fakturaköp är inte fysiska skulder, och det är precis det som är skillnaden mellan debit och kredit.

**Jag ringer inte om bankbedrägerier utan identitetsbedrägerier. Vet du vad det egentligen är?**`,
          ),
        },
      ],
    },
    {
      title: '04. Sidor kräver BankID',
      alternatives: [
        {
          label: 'Alternativ 1 – Förklara hur det fungerar',
          blocks: blocksFromMarkdown(
            `Det är extremt lätt att tro detta då det generellt sett är så.

Men en bedragare som försörjer sig på kapningar har faktiskt tagit sig tiden att hitta de sidorna som inte gör det.

För 2 år sedan krävde Klarna inte alls BankID. Det ledde till en medial storm utan dess like.

Och eftersom inte alla svenskar har BankID så kommer inte alla sidor kräva det heller.

**Är du med på hur det funkar?**`,
          ),
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ *
 * Lokal lagring av anpassade manus — ett lager ovanpå standardmanuset.
 * Originaltexten i koden är alltid orörd och kan återställas.
 * ------------------------------------------------------------------ */
const OVERRIDE_PREFIX = 'll_strategy_scripts_v2';
const INTRO_SELECTION_PREFIX = 'll_intro_variant';

/** Nyckel för lagrat manus. Personliga manus lagras per användare. */
function overrideKey(scriptId: string, owner?: string): string {
  return owner ? `${OVERRIDE_PREFIX}:${owner}:${scriptId}` : `${OVERRIDE_PREFIX}:${scriptId}`;
}

/** Lagringsnyckel-del för en inledningsvariant (sparas som eget manus-id). */
export function introOverrideId(scriptId: string, variantId: string): string {
  return `${scriptId}:intro:${variantId}`;
}

export function loadScriptOverride(scriptId: string, owner?: string): string | null {
  try {
    const raw = localStorage.getItem(overrideKey(scriptId, owner));
    return raw && raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

/** Händelse när ett manus sparas eller återställs. Sökindexet lyssnar och uppdateras. */
export const SCRIPTS_CHANGED_EVENT = 'll-scripts-changed';

function notifyScriptsChanged(): void {
  try {
    window.dispatchEvent(new Event(SCRIPTS_CHANGED_EVENT));
  } catch {}
}

export function saveScriptOverride(scriptId: string, markdown: string, owner?: string): void {
  try {
    localStorage.setItem(overrideKey(scriptId, owner), markdown);
  } catch {}
  notifyScriptsChanged();
}

export function clearScriptOverride(scriptId: string, owner?: string): void {
  try {
    localStorage.removeItem(overrideKey(scriptId, owner));
  } catch {}
  notifyScriptsChanged();
}

/** Vilken inledning användaren valt för ett manus. Null = standard. */
export function loadIntroVariantId(owner: string, scriptId: string): string | null {
  try {
    return localStorage.getItem(`${INTRO_SELECTION_PREFIX}:${owner}:${scriptId}`);
  } catch {
    return null;
  }
}

export function saveIntroVariantId(owner: string, scriptId: string, variantId: string): void {
  try {
    localStorage.setItem(`${INTRO_SELECTION_PREFIX}:${owner}:${scriptId}`, variantId);
  } catch {}
}

export type IntroState = { variantId: string; introOverride: string | null };

/** Det manus som faktiskt ska visas — anpassat om det finns, annars standard.
 * Manus med inledningsvarianter byter enbart avsnitt 01; övriga avsnitt är oförändrade. */
export function resolveScript(base: SalesScript, overrideMarkdown: string | null, intro?: IntroState): SalesScript {
  if (base.introVariants?.length) {
    const variant = base.introVariants.find((v) => v.id === intro?.variantId) ?? base.introVariants[0];
    const introBlocks = intro?.introOverride
      ? markdownToSections(intro.introOverride).flatMap((x) => x.blocks)
      : variant.blocks;
    const parsed = overrideMarkdown ? markdownToSections(overrideMarkdown) : [];
    const body = parsed.some((x) => x.blocks.length > 0) ? parsed : base.sections.slice(1);
    return { ...base, sections: [{ heading: base.sections[0]?.heading, blocks: introBlocks }, ...body] };
  }
  if (!overrideMarkdown) return base;
  const sections = markdownToSections(overrideMarkdown);
  const hasContent = sections.some((x) => x.blocks.length > 0);
  if (!hasContent) return base;
  return { ...base, sections };
}

/** Delar redigerat utkast i inledning (första avsnittet) och övriga avsnitt.
 * Returnerar ett fel om rubriken saknas eller om något tas bort av misstag. */
export function splitVariantDraft(
  draft: string,
  original: { heading?: string; intro: ScriptBlock[]; body: ScriptSection[] },
): { ok: true; intro: ScriptBlock[]; body: ScriptSection[] } | { ok: false; error: string } {
  const [first, ...rest] = markdownToSections(draft);
  if (original.heading && first?.heading !== original.heading) {
    return { ok: false, error: `Behåll rubriken "${original.heading}" överst i manuset.` };
  }
  const intro = first?.blocks ?? [];
  if (!intro.length && original.intro.length) {
    return { ok: false, error: 'Inledningen kan inte vara tom. Använd Återställ för originaltexten.' };
  }
  const hasBody = rest.some((x) => x.blocks.length > 0);
  const originalHasBody = original.body.some((x) => x.blocks.length > 0);
  if (!hasBody && originalHasBody) {
    return { ok: false, error: 'Avsnitten efter inledningen kan inte vara tomma.' };
  }
  return { ok: true, intro, body: rest };
}

/* ------------------------------------------------------------------ *
 * GLOBAL STRATEGISÖKNING — söker i manus (rubriker + brödtext),
 * invändningar och konkurrentbanken. Returnerar träffar med kontext
 * så användaren ser VAR träffen finns. Ren funktion (testbar).
 * ------------------------------------------------------------------ */
export type StrategyHit = {
  kind: 'manus' | 'invandning' | 'konkurrent';
  /** visad etikett, t.ex. "Grunden — 04. Förklara hur en ID-kapning går till" */
  label: string;
  /** kort kontext runt träffen */
  context: string;
  /** navigation: tjänst + innehålls-vy */
  serviceId: ServiceId;
  viewId: ContentViewId;
  /** manus-träffar: vilket manus + vilken sektion (index) */
  scriptId?: string;
  sectionIndex?: number;
  /** invändnings-träffar: gruppindex */
  groupIndex?: number;
  /** konkurrent-träffar: profil-id */
  competitorId?: string;
};

function snippetAround(text: string, q: string): string {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text.slice(0, 110);
  const start = Math.max(0, i - 40);
  const end = Math.min(text.length, i + q.length + 70);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

export function searchStrategies(query: string, competitors: { id: string; name: string; category: string; summary: string; keywords: string[] }[]): StrategyHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hits: StrategyHit[] = [];

  // Manus — alla tjänster, alla script
  for (const service of SERVICES) {
    for (const script of service.scripts) {
      script.sections.forEach((sec, sectionIndex) => {
        const body = sec.blocks.map(blockToText).join(' ');
        const inHeading = sec.heading?.toLowerCase().includes(q);
        const inBody = body.toLowerCase().includes(q);
        const inTitle = script.title.toLowerCase().includes(q);
        if (!inHeading && !inBody && !inTitle) return;
        hits.push({
          kind: 'manus',
          label: `${script.title} — ${sec.heading ?? service.label}`,
          context: snippetAround(inHeading ? body : inBody ? body : script.title, q),
          serviceId: service.id,
          viewId: 'manus',
          scriptId: script.id,
          sectionIndex,
        });
      });
    }
  }

  // Loop + Story telling (Konsumentkollen-material)
  const extras: { script: SalesScript; viewId: ContentViewId }[] = [
    ...LOOP_VIEW_SCRIPTS.map((l) => ({ script: l.script, viewId: 'loop' as const })),
    { script: STORY_SCRIPT, viewId: 'storytelling' },
  ];
  for (const { script, viewId } of extras) {
    script.sections.forEach((sec, sectionIndex) => {
      const body = sec.blocks.map(blockToText).join(' ');
      if (!sec.heading?.toLowerCase().includes(q) && !body.toLowerCase().includes(q) && !script.title.toLowerCase().includes(q)) return;
      hits.push({
        kind: 'manus',
        label: `${script.title} — ${sec.heading ?? ''}`,
        context: snippetAround(body || script.title, q),
        serviceId: 'konsumentkollen',
        viewId,
        scriptId: script.id,
        sectionIndex,
      });
    });
  }

  // Invändningar
  (INVANDNINGAR_SCRIPT.groups || []).forEach((g, groupIndex) => {
    const body = g.alternatives.map((a) => a.blocks.map(blockToText).join(' ')).join(' ');
    if (!g.title.toLowerCase().includes(q) && !body.toLowerCase().includes(q)) return;
    hits.push({
      kind: 'invandning',
      label: `Invändning: ${g.title.replace(/^\d+\.\s*/, '')}`,
      context: snippetAround(body || g.title, q),
      serviceId: 'konsumentkollen',
      viewId: 'invandningar',
      groupIndex,
    });
  });

  // Konkurrenter
  for (const c of competitors) {
    const hay = `${c.name} ${c.summary} ${c.keywords.join(' ')}`.toLowerCase();
    if (!hay.includes(q)) continue;
    hits.push({
      kind: 'konkurrent',
      label: `Konkurrent: ${c.name}`,
      context: snippetAround(c.summary, q),
      serviceId: c.category === 'brand' ? 'brandkollen' : c.category === 'bolag' ? 'bolagskollen' : 'konsumentkollen',
      viewId: 'konk',
      competitorId: c.id,
    });
  }

  return hits.slice(0, 14);
}
