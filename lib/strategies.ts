/* ------------------------------------------------------------------ *
 * Säljstrategier — manus och samtalsstrategier.
 *
 * Manusen lagras som strukturerade segment så att rendering (med
 * fetmarkeringar) och kopiering (ren plaintext) alltid genereras från
 * SAMMA källa — de kan aldrig glida isär.
 *
 * VIKTIGT: Manustexterna är fastställda av teamet och ska återges
 * exakt. Ändra inte ord eller formuleringar här.
 * ------------------------------------------------------------------ */

export type StrategyTabId = 'manus' | 'loop' | 'storytelling' | 'konk';

export type StrategyTab = {
  id: StrategyTabId;
  label: string;
  sub: string;
};

export const STRATEGY_TABS: StrategyTab[] = [
  { id: 'manus', label: 'Manus', sub: 'Arbetsdokument & redigering' },
  { id: 'loop', label: 'Loop', sub: 'Företagspresentation & nej vid avslut' },
  { id: 'storytelling', label: 'Story telling', sub: 'Berättelser och kundcase' },
  { id: 'konk', label: 'Konk', sub: 'Konkurrenthantering och invändningar' },
];

/** Ett segment är löpande text; b=true renderas fetmarkerat. */
export type ScriptSegment = { t: string; b?: boolean };
/** Ett stycke är en rad segment som hör ihop. */
export type ScriptParagraph = ScriptSegment[];

/** En vanlig invändning med svar (Konk). */
export type ScriptObjection = {
  /** Kundens invändning, t.ex. "Jag har redan en tjänst och är nöjd." */
  q: string;
  /** Svar som stycken (renderas med fetmarkeringar). */
  a: ScriptParagraph[];
};

export type SalesScript = {
  id: string;
  title: string;
  paragraphs: ScriptParagraph[];
  /** Vanliga invändningar & svar (valfritt — t.ex. Konk). */
  objections?: ScriptObjection[];
  /** Operativa påminnelser som hör till manuset (valfritt). */
  notes?: string[];
};

/* ------------------------------------------------------------------ *
 * LOOP — ViPo – Företagspresentation & Nej vid avslut
 * Exakt formulering enligt fastställt manus.
 * ------------------------------------------------------------------ */
export const LOOP_SCRIPT: SalesScript = {
  id: 'loop-vipo-foretagspresentation',
  title: 'ViPo – Företagspresentation & Nej vid avslut',
  paragraphs: [
    [{ t: 'Jag fattar, så långt som mitt företag går..' }],
    [
      { t: 'ViPo Säkerhetstjänster grundades ' },
      { t: '2016 här nere i Helsingborg', b: true },
      { t: '. Har du själv varit här nere i Helsingborg någon gång?' },
    ],
    [
      { t: 'Vi har växt till över ' },
      { t: '100 000 personnummer', b: true },
      { t: ' som vi bevakar i dagsläget.' },
    ],
    [
      { t: 'Företag som exempelvis ' },
      { t: 'ICA Maxi och MIO', b: true },
      { t: ', som du säkert känner till, är företagskunder hos oss.' },
    ],
    [
      { t: 'Vi är ett företag med ' },
      { t: '25–30 anställda', b: true },
      {
        t: '. Om du ringer till kundtjänst är det Max eller Julia du pratar med, om det är ägaren är det Emil, och om det är mig du söker är det Oliver Stille.',
      },
    ],
    [
      { t: 'Ett ' },
      { t: 'alla-känner-alla-företag', b: true },
      { t: ', vilket är charmigt, eller hur?' },
    ],
    [
      { t: 'Och sedan några år tillbaka gick vi med i ' },
      { t: 'SäkerhetsBranschen', b: true },
      { t: '. Det är en branschorganisation där bland annat Verisure och Securitas är med idag.' },
    ],
    [
      { t: 'Och faktum är att vi är ' },
      { t: 'det enda företaget som sysslar med den här typen av tjänst som är godkänt hos dem', b: true },
      { t: ', och det talar lite sitt eget språk, eller hur?' },
    ],
    [{ t: 'Men detta satte även lite krav på oss som företag.' }],
    [
      { t: 'Först och främst att det ' },
      { t: 'inte ska vara en kostnadsfråga att vara skyddad', b: true },
      { t: ', men också att de kontinuerligt stämmer av hur vattentät tjänsten faktiskt är.' },
    ],
    [
      { t: 'Och sanningen är att vi har ' },
      { t: 'ALDRIG haft en enda kund som blivit återbetalningsskyldig', b: true },
      { t: '.' },
    ],
    [
      {
        t: 'Vi har haft två fall där det gått till rätten, men där vi stått för hela kostnaden och lagt ansvaret på oss.',
      },
    ],
    [
      {
        t: 'Med detta sagt kan jag lova dig att du kommer bli utsatt för en kapning om ett eller två år. Nej, det kan jag inte.',
      },
    ],
    [
      { t: 'Vad jag däremot kan lova är att vi har ' },
      { t: '800 kapningar dagligen', b: true },
      { t: ', där ' },
      { t: '0,8 % av fallen faktiskt blir utredda', b: true },
      { t: ' och om samma statistik fortsätter har gemene svensk blivit utsatt för en kapning inom ' },
      { t: '6–7 år på 150.000kr', b: true },
    ],
    [
      { t: 'Därför är det jag vill här idag att du ska ge ' },
      { t: 'mig chansen, företaget men framför allt dig själv chansen', b: true },
      { t: ' att kolla igenom det här där hemma efter alla samtalen.' },
    ],
    [{ t: 'Och vill du veta vad det bästa med detta är?' }],
    [{ t: 'Du får mig som handläggare!', b: true }],
    [
      { t: 'Så jag hoppas att ' },
      { t: '(kundens adress)', b: true },
      { t: ' låter bekant?' },
    ],
  ],
};

/** Ren plaintext-version av ett manus — rubrik, blankrad, stycken, invändningar. */
export function scriptToPlainText(script: SalesScript): string {
  const body = script.paragraphs
    .map((p) => p.map((s) => s.t).join(''))
    .join('\n\n');
  const objections = (script.objections || [])
    .map((o) => `Kunden: "${o.q}"\n${o.a.map((p) => p.map((s) => s.t).join('')).join('\n')}`)
    .join('\n\n');
  return [script.title, body, objections].filter(Boolean).join('\n\n');
}

/* ------------------------------------------------------------------ *
 * Redigering — manuset serialiseras till markdown-liknande text där
 * **dubbel asterisk** markerar fetstil och blankrad skiljer stycken.
 * Samma format används både i editorn och i den lokala lagringen,
 * så fetmarkeringar och styckeindelning alltid överlever en sparning.
 * ------------------------------------------------------------------ */

/** Stycken (med fetmarkerade segment) → redigerbar markdown-text. */
export function paragraphsToMarkdown(paragraphs: ScriptParagraph[]): string {
  return paragraphs
    .map((p) => p.map((s) => (s.b ? `**${s.t}**` : s.t)).join(''))
    .join('\n\n');
}

/** Redigerbar markdown-text → stycken. Tomma stycken filtreras bort. */
export function markdownToParagraphs(markdown: string): ScriptParagraph[] {
  return markdown
    .split(/\n\s*\n/)
    .map((block) => block.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .map((block) => {
      const segments: ScriptSegment[] = [];
      const parts = block.split('**');
      parts.forEach((part, i) => {
        if (!part) return;
        segments.push(i % 2 === 1 ? { t: part, b: true } : { t: part });
      });
      return segments;
    })
    .filter((p) => p.length > 0);
}

/* ------------------------------------------------------------------ *
 * Lokal lagring av anpassade manus — ett lager ovanpå standardmanuset.
 * Originaltexten i koden är alltid orörd och kan återställas.
 * ------------------------------------------------------------------ */
const OVERRIDE_PREFIX = 'll_strategy_scripts_v1';

export function loadScriptOverride(scriptId: string): string | null {
  try {
    const raw = localStorage.getItem(`${OVERRIDE_PREFIX}:${scriptId}`);
    return raw && raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

export function saveScriptOverride(scriptId: string, markdown: string): void {
  try {
    localStorage.setItem(`${OVERRIDE_PREFIX}:${scriptId}`, markdown);
  } catch {}
}

export function clearScriptOverride(scriptId: string): void {
  try {
    localStorage.removeItem(`${OVERRIDE_PREFIX}:${scriptId}`);
  } catch {}
}

/** Det manus som faktiskt ska visas — anpassat om det finns, annars standard. */
export function resolveScript(base: SalesScript, overrideMarkdown: string | null): SalesScript {
  if (!overrideMarkdown) return base;
  const paragraphs = markdownToParagraphs(overrideMarkdown);
  if (!paragraphs.length) return base;
  return { ...base, paragraphs };
}

/* ------------------------------------------------------------------ *
 * MANUS — Första presentationen (huvudmanus vid ny kundkontakt).
 * Fastställd text; fetmarkeringar markerar nyckelfraserna.
 * ------------------------------------------------------------------ */
function fromMarkdown(id: string, title: string, markdown: string, extra?: Partial<SalesScript>): SalesScript {
  return { id, title, paragraphs: markdownToParagraphs(markdown), ...extra };
}

export const MANUS_SCRIPT: SalesScript = fromMarkdown(
  'manus-forsta-presentationen',
  'Första presentationen',
  `Jag ska vara lite rak med dig. **Jag tänkte faktiskt inte hålla någon lång föreläsning om ID-kapningar**, för det är nog det sista du vill ha just nu, haha.

Men jag vill ändå ställa en enkel fråga.

**Har du någon gång funderat på vad som faktiskt skulle hända om någon började använda dina personuppgifter utan din vetskap?**

Det är lite det som är problemet med ID-kapningar. Det behöver inte börja med att någon stjäl din plånbok eller tar över ditt BankID.

Det kan handla om att någon försöker **handla, ta krediter eller ingå avtal i ditt namn**.

Och det jobbiga är att **man inte alltid märker det direkt**.

Det är där ViPo kommer in.

Vi arbetar med att **bevaka dina personuppgifter** och uppmärksamma dig när något avvikande upptäcks inom tjänstens bevakningsområden.

Tanken är egentligen ganska enkel: du ska inte behöva gå runt och själv kontrollera allt hela tiden.

Jag brukar säga att det är lite som att ha **en extra uppsättning ögon på sin identitet**.

Och jag tycker faktiskt att det är en ganska skön trygghet att ha.

Men jag vill inte bara sitta här och berätta hur bra det är.

**Jag vill hellre visa dig vad det innebär**, vad som ingår och vad det skulle kosta för just dig.

Då kan du själv avgöra om det känns vettigt.

**Låter det som en rimlig plan?**`,
);

/* ------------------------------------------------------------------ *
 * STORY TELLING — Kristina (utkast, inte ett verifierat kundvittnesmål).
 * ------------------------------------------------------------------ */
export const STORY_SCRIPT: SalesScript = fromMarkdown(
  'storytelling-kristina',
  'Kristina',
  `Jag hade tidigare en kund som hette Kristina.

Hon var faktiskt ganska lik många andra jag pratar med. Hon hade hört talas om ID-kapningar, visste ungefär vad det innebar, men tänkte nog precis som de flesta:

**"Det där händer säkert andra, men inte mig."**

Och jag förstår henne. Man går ju inte runt och förväntar sig att någon plötsligt ska börja använda ens personuppgifter.

Men det som gjorde att hon började tänka annorlunda var när hon insåg **hur lite kontroll man faktiskt kan ha över var ens uppgifter hamnar** och hur de kan användas.

Det behöver inte vara en stor dramatisk händelse för att skapa problem.

Det kan räcka med att någon försöker använda dina uppgifter för något du själv aldrig har godkänt.

Och då är det ganska skönt att **inte behöva upptäcka allt på egen hand**.

Det var egentligen det jag ville att Kristina skulle förstå.

Det handlar inte om att gå runt och vara orolig.

Det handlar om **att vara lite förberedd innan något händer**.

För jag brukar tänka så här:

**Man installerar brandvarnare utan att förvänta sig en brand.** Man låser dörren utan att tro att någon ska bryta sig in.

Det är samma grundtanke här.

Man hoppas att man aldrig behöver skyddet, men **det känns bättre att ha tänkt på det innan**.`,
  {
    notes: [
      'Detta är ett utkast till storytelling — inte ett verifierat kundvittnesmål.',
      'Använd inte påhittade händelser, förluster eller resultat som om de faktiskt inträffat.',
      'Vid ett verkligt kundcase: anpassa detaljerna till vad som faktiskt hände och anonymisera kunden — eller få godkännande att berättelsen används.',
    ],
  },
);

/* ------------------------------------------------------------------ *
 * KONK — Konkurrenthantering (kunden har redan en liknande tjänst).
 * ------------------------------------------------------------------ */
export const KONK_SCRIPT: SalesScript = fromMarkdown(
  'konk-konkurrenthantering',
  'Konkurrenthantering',
  `Jaha, **men då är du ju redan lite före mig här!**

Då vet du ju faktiskt vad den här typen av tjänst handlar om.

Men får jag fråga en sak?

**Är du helt nöjd med det du har idag**, både när det gäller priset och vad som faktiskt bevakas?

För det jag vill visa dig är egentligen ganska enkelt.

Vi erbjuder samma typ av grundläggande tjänst, men med **en bredare bevakning** inom de områden som ingår i vårt skydd.

Och det intressanta är att vi dessutom kan erbjuda dig **en lägre månadskostnad**.

Vi bjuder även på **de tre första månaderna**, så att du får möjlighet att komma igång och se över tjänsten utan månadskostnad under den perioden.

Och det bästa är att du inte behöver göra hela bytet själv.

Om du väljer att gå vidare **hjälper vi dig med uppsägningen** av din nuvarande aktör, efter att vi har gått igenom avtalet och fått ditt godkännande.

Så jag tänker egentligen inte att du ska betala för två liknande tjänster.

Jag vill snarare ge dig möjligheten att få **en bredare bevakning, till en lägre kostnad**.

**Ska vi jämföra vad du har idag med vad vi kan erbjuda**, så ser vi om det faktiskt är en bättre lösning för dig?`,
  {
    objections: [
      {
        q: 'Jag har redan en tjänst och är nöjd.',
        a: markdownToParagraphs(
          `Det förstår jag, och det är ju jättebra om du känner dig trygg med den.

Men bara för att man har en tjänst behöver det inte betyda att man har **den bästa lösningen för pengarna**.

Det är egentligen därför jag tycker att det är värt att jämföra. Om du redan har ett skydd vill jag ju helst att du får **så mycket som möjligt för pengarna**.`,
        ),
      },
      {
        q: 'Jag vill inte byta.',
        a: markdownToParagraphs(
          `Nej, och **det behöver du inte bestämma dig för nu heller**.

Jag vill bara visa dig skillnaden. Om du efter det känner att det du har idag är bättre, då har vi åtminstone gjort **en ordentlig jämförelse**.`,
        ),
      },
      {
        q: 'Jag vill inte krångla med uppsägningen.',
        a: markdownToParagraphs(
          `Det förstår jag verkligen. Det är ju det sista man vill lägga tid på.

Om du väljer att byta kan **vi hjälpa dig med uppsägningsprocessen** efter ditt godkännande. Då behöver du inte själv hålla reda på alla steg.`,
        ),
      },
    ],
    notes: [
      'Verifiera mot aktuellt erbjudande: vilka bevakningsområden som faktiskt ingår.',
      'Att priset verkligen är lägre än kundens nuvarande kostnad.',
      'Villkoren för de tre kostnadsfria månaderna — och vad som händer när perioden löper ut.',
      'Vilka uppsägningsvillkor den tidigare aktören har.',
      'Att vi faktiskt har mandat och möjlighet att hjälpa till med uppsägningen.',
      'Lova aldrig att en annan aktör är uppsagd innan det är bekräftat.',
    ],
  },
);
