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

export type StrategyTabId = 'loop' | 'storytelling' | 'konk';

export type StrategyTab = {
  id: StrategyTabId;
  label: string;
  sub: string;
};

export const STRATEGY_TABS: StrategyTab[] = [
  { id: 'loop', label: 'Loop', sub: 'Företagspresentation & nej vid avslut' },
  { id: 'storytelling', label: 'Story telling', sub: 'Berättelser och kundcase' },
  { id: 'konk', label: 'Konk', sub: 'Konkurrenthantering och invändningar' },
];

/** Ett segment är löpande text; b=true renderas fetmarkerat. */
export type ScriptSegment = { t: string; b?: boolean };
/** Ett stycke är en rad segment som hör ihop. */
export type ScriptParagraph = ScriptSegment[];

export type SalesScript = {
  id: string;
  title: string;
  paragraphs: ScriptParagraph[];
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

/** Ren plaintext-version av ett manus — rubrik, blankrad, stycken med blankrad mellan. */
export function scriptToPlainText(script: SalesScript): string {
  const body = script.paragraphs
    .map((p) => p.map((s) => s.t).join(''))
    .join('\n\n');
  return `${script.title}\n\n${body}`;
}
