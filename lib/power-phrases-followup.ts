/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — 03. Follow-up Generator
 *
 * Från en kundreplik (fri text eller ett valt ämne) ger den fyra delar:
 * en bekräftande formulering, en fördjupande fråga, en följdfråga och en
 * övergång till nästa del. Allt är granskat i förväg och innehåller inga
 * påståenden om produkten, siffror eller garantier.
 * ------------------------------------------------------------------ */

import { fold, queryTokens } from '@/lib/power-phrases-search';
import type { BridgeTransitionId } from '@/lib/power-phrases-bridges';

export type FollowUpCase = {
  id: string;
  label: string;
  /** Ord som signalerar ämnet. Jämförs mot den foldade texten. */
  match: string[];
  confirm: string[];
  deepen: string[];
  follow: string[];
  bridge: BridgeTransitionId;
};

export const FOLLOWUP_CASES: FollowUpCase[] = [
  {
    id: 'hemforsakring',
    label: 'Har redan hemförsäkring',
    match: ['hemforsakring', 'hemforsakringen', 'forsakring', 'forsakringen', 'redan', 'skydd', 'idskydd'],
    confirm: ['Bra att du redan tänkt på det.', 'Då har du redan en grund att utgå från.'],
    deepen: ['Vad ingår i det du har i dag, så långt du vet?', 'Har du koll på om det täcker just ID-kapning?'],
    follow: ['Hur har du tänkt kring det om något skulle hända?', 'Vad skulle du vilja att ett skydd gav dig utöver det du har?'],
    bridge: 'behov-foretag',
  },
  {
    id: 'dyrt',
    label: 'Tycker det är dyrt',
    match: ['dyrt', 'dyr', 'pris', 'kostar', 'kostnad', 'billigt', 'billig', 'betala'],
    confirm: ['Det är ett rimligt sätt att titta på det.', 'Helt begripligt att priset väger tungt.'],
    deepen: ['Vad skulle få det att kännas rimligt för dig?', 'Är det kostnaden i sig, eller att det är svårt att se vad den täcker?'],
    follow: ['Om vi tittar på det tillsammans, vad är viktigast att få ut av det?', 'Skulle det kännas enklare att ta ett steg i taget?'],
    bridge: 'invandning-avslut',
  },
  {
    id: 'aldrig-drabbad',
    label: 'Har aldrig blivit drabbad',
    match: ['aldrig', 'drabbad', 'hant', 'hander', 'inte mig'],
    confirm: ['Det är bra att det inte har hänt dig.', 'Många tänker likadant innan de läser på.'],
    deepen: ['Vad gör att du känner dig trygg i att det inte händer?', 'Har du något sätt att själv kontrollera hur din identitet används?'],
    follow: ['Vad skulle du vilja veta om det, om det någon gång hände?', 'Har du hört om någon i din närhet som blivit drabbad?'],
    bridge: 'behov-foretag',
  },
  {
    id: 'tid',
    label: 'Har inte tid',
    match: ['tid', 'hinner', 'brattom', 'senare', 'upptagen'],
    confirm: ['Självklart, din tid är viktig.', 'Då håller jag mig kort.'],
    deepen: ['När passar det bättre att prata en stund?', 'Vad skulle du helst hinna med först?'],
    follow: ['Ska vi bestämma en tid när vi kan prata lugnt?', 'Vill du ha det kort nu, eller ska jag ringa tillbaka?'],
    bridge: 'oppning-behov',
  },
  {
    id: 'skeptisk',
    label: 'Litar inte på er',
    match: ['litar', 'bedragare', 'skeptisk', 'lurad', 'vem', 'bluff', 'ifragasatt'],
    confirm: ['Det är bra att du ifrågasätter.', 'Helt rimligt att vilja veta vem som ringer.'],
    deepen: ['Vad skulle få dig att känna dig trygg med samtalet?', 'Vill du att vi tar det steg för steg, så att du kan kontrollera varje del?'],
    follow: ['Vilket sätt att kontrollera är enklast för dig?', 'Vill du ta nästa steg själv, i din egen takt?'],
    bridge: 'losning-invandning',
  },
  {
    id: 'forstar-inte',
    label: 'Förstår inte tjänsten',
    match: ['forsta', 'forstar', 'forklara', 'kapning', 'begripa', 'betyder'],
    confirm: ['Det är ett begrepp som många har svårt för.', 'Bra att du frågar, det är en svår del.'],
    deepen: ['Vilken del vill du att jag förklarar först?', 'Har du hört talas om det tidigare?'],
    follow: ['Vad skulle du behöva veta för att det ska kännas begripligt?', 'Vill du att jag tar ett konkret exempel?'],
    bridge: 'foretag-problem',
  },
  {
    id: 'lasa-pa',
    label: 'Vill läsa på själv',
    match: ['las', 'lasa', 'underlag', 'information', 'info', 'skriftligt'],
    confirm: ['Det är helt rätt att läsa på själv.', 'Bra att du vill ha underlag.'],
    deepen: ['Vad vill du helst läsa på om först?', 'Vill du ha underlaget skriftligt?'],
    follow: ['Vad är det viktigaste du vill ha med dig från det du läser?', 'När vill du att vi pratar igen?'],
    bridge: 'foretag-problem',
  },
  {
    id: 'partner',
    label: 'Vill prata med sin partner',
    match: ['partner', 'make', 'sambo', 'fru', 'man', 'tillsammans', 'prata'],
    confirm: ['Det är klokt att prata med någon man litar på.', 'Bra att ni kan ta det tillsammans.'],
    deepen: ['Vad tror du att din partner skulle vilja veta först?', 'Vill ni titta på det tillsammans?'],
    follow: ['Vad skulle ni behöva bestämma tillsammans?', 'Passar det att prata med er båda, om du vill?'],
    bridge: 'invandning-avslut',
  },
  {
    id: 'fundera',
    label: 'Vill fundera',
    match: ['fundera', 'tanka', 'tveka', 'osaker', 'betanketid'],
    confirm: ['Det är bra att ta tid på sig.', 'Självklart, det här ska kännas rätt.'],
    deepen: ['Vad behöver du för att kunna bestämma dig?', 'Finns det något jag kan reda ut nu?'],
    follow: ['Vad vill du ha med dig när du tänker på det?', 'När passar det att prata igen?'],
    bridge: 'invandning-avslut',
  },
];

const GENERAL: FollowUpCase = {
  id: 'allman',
  label: 'Allmänt',
  match: [],
  confirm: ['Det är bra att du säger det.'],
  deepen: ['Vad är det som väger tyngst för dig just nu?'],
  follow: ['Vad skulle hjälpa dig att gå vidare?'],
  bridge: 'behov-foretag',
};

export type FollowUpResult = {
  caseId: string;
  label: string;
  confirm: string;
  deepen: string;
  follow: string;
  bridge: BridgeTransitionId;
  /** Antal alternativ per del. Används för "Visa annan". */
  variants: number;
};

function matchScore(tokens: string[], words: string[]): number {
  let n = 0;
  for (const tok of tokens) {
    for (const w of words) {
      const f = fold(w);
      if (tok === f || (tok.length >= 4 && f.length >= 4 && (tok.startsWith(f) || f.startsWith(tok)))) {
        n += 1;
        break;
      }
    }
  }
  return n;
}

/** Hittar rätt ämne för kundrepliken. Faller tillbaka på en neutral fråga. */
export function followUpCaseFor(input: string, cases: FollowUpCase[] = FOLLOWUP_CASES): FollowUpCase {
  const tokens = queryTokens(input);
  let best: FollowUpCase | null = null;
  let bestScore = 0;
  for (const c of cases) {
    const s = matchScore(tokens, c.match);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  return best ?? GENERAL;
}

/** Ett ämne direkt (från knapp). `step` ger nästa alternativ i varje del. */
export function followUpFor(caseId: string, step = 0, cases: FollowUpCase[] = FOLLOWUP_CASES): FollowUpResult {
  const c = cases.find((x) => x.id === caseId) ?? (caseId === GENERAL.id ? GENERAL : null) ?? GENERAL;
  const at = (arr: string[]) => arr[step % arr.length];
  const variants = Math.max(c.confirm.length, c.deepen.length, c.follow.length);
  return {
    caseId: c.id,
    label: c.label,
    confirm: at(c.confirm),
    deepen: at(c.deepen),
    follow: at(c.follow),
    bridge: c.bridge,
    variants,
  };
}

/** Från fri text: vilket ämne det gäller och de fyra delarna. */
export function followUpFromText(input: string, step = 0): FollowUpResult {
  return followUpFor(followUpCaseFor(input).id, step);
}

export const FOLLOWUP_TOPICS = FOLLOWUP_CASES.map((c) => ({ id: c.id, label: c.label }));
