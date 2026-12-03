/* ------------------------------------------------------------------ *
 * Power Phrases 4.0 — 02. Conversation Bridges
 *
 * Naturliga övergångar mellan samtalets delar. Formuleringarna ska låta
 * spontana och personliga. De innehåller inga siffror, inga löften och inga
 * påståenden om ViPos tjänster.
 * ------------------------------------------------------------------ */

import type { PhraseTone } from '@/lib/power-phrases';

export const BRIDGE_STAGES = [
  { id: 'oppning', label: 'Öppning' },
  { id: 'behov', label: 'Behovsanalys' },
  { id: 'foretag', label: 'Företagspresentation' },
  { id: 'problem', label: 'Problemförståelse' },
  { id: 'losning', label: 'Lösning' },
  { id: 'invandning', label: 'Invändningar' },
  { id: 'avslut', label: 'Avslut' },
] as const;

export type BridgeStageId = (typeof BRIDGE_STAGES)[number]['id'];

export type BridgeTransitionId =
  | 'oppning-behov'
  | 'behov-foretag'
  | 'foretag-problem'
  | 'problem-losning'
  | 'losning-invandning'
  | 'invandning-avslut';

export type BridgeTransition = {
  id: BridgeTransitionId;
  from: BridgeStageId;
  to: BridgeStageId;
  label: string;
};

export const BRIDGE_TRANSITIONS: BridgeTransition[] = [
  { id: 'oppning-behov', from: 'oppning', to: 'behov', label: 'Från öppning till behovsanalys' },
  { id: 'behov-foretag', from: 'behov', to: 'foretag', label: 'Från behovsanalys till företagspresentation' },
  { id: 'foretag-problem', from: 'foretag', to: 'problem', label: 'Från företagspresentation till problemförståelse' },
  { id: 'problem-losning', from: 'problem', to: 'losning', label: 'Från problemförståelse till lösning' },
  { id: 'losning-invandning', from: 'losning', to: 'invandning', label: 'Från lösning till invändningar' },
  { id: 'invandning-avslut', from: 'invandning', to: 'avslut', label: 'Från invändningar till avslut' },
];

export type Bridge = {
  id: string;
  transition: BridgeTransitionId;
  text: string;
  tone: PhraseTone;
};

const RAW: Record<BridgeTransitionId, { tone: PhraseTone; text: string }[]> = {
  'oppning-behov': [
    { tone: 'avslappnad', text: 'Innan jag berättar mer vill jag fråga hur det ser ut för dig i dag.' },
    { tone: 'avslappnad', text: 'Okej, då vet jag ungefär var vi står. Hur mycket har du tänkt på det här själv?' },
    { tone: 'empatisk', text: 'Det låter bra. Vad är det som gör att du tänker på det just nu?' },
    { tone: 'avslappnad', text: 'Jag tar en sak i taget. Berätta gärna lite om hur det ser ut hemma hos dig.' },
    { tone: 'tydlig', text: 'Jag får nog ändå fråga först, så jag vet vad som faktiskt är relevant för dig.' },
    { tone: 'empatisk', text: 'Låt mig höra lite mer om din situation innan jag säger något om lösningar.' },
    { tone: 'avslappnad', text: 'Tack. Vad har du för vanor kring det här, om jag får fråga?' },
    { tone: 'tydlig', text: 'Innan vi går vidare: vad har du redan koll på sedan tidigare?' },
  ],
  'behov-foretag': [
    { tone: 'avslappnad', text: 'Då kan jag berätta lite om oss, så du ser vem du pratar med.' },
    { tone: 'tydlig', text: 'Det du sa gör att jag vill visa hur vi jobbar, så du kan bedöma själv.' },
    { tone: 'avslappnad', text: 'Okej, då tar jag en kort presentation av oss, så du vet varför jag ringer just dig.' },
    { tone: 'avslappnad', text: 'Bra att du nämner det. Låt mig berätta lite om vilka vi är och hur vi arbetar.' },
    { tone: 'empatisk', text: 'Jag tycker det är rimligt att du får veta vem du pratar med innan vi går längre.' },
    { tone: 'tydlig', text: 'Då passar det att visa lite av bakgrunden till hur vi arbetar med det här.' },
    { tone: 'direkt', text: 'Tack, då vet jag mer. Jag berättar kort vad vi gör, så att du kan avgöra om det passar.' },
    { tone: 'avslappnad', text: 'Innan jag går in på detaljer kan jag säga några ord om vilka vi är.' },
  ],
  'foretag-problem': [
    { tone: 'tydlig', text: 'Och det är just den här biten som många undrar över, så låt mig förklara varför.' },
    { tone: 'empatisk', text: 'Det är ofta här det blir lite oklart, så jag tar det steg för steg.' },
    { tone: 'avslappnad', text: 'Så vad är det egentligen som kan hända, om vi tittar på det tillsammans?' },
    { tone: 'tydlig', text: 'Nästa fråga blir vad som händer om det inte är skyddat i dag.' },
    { tone: 'avslappnad', text: 'Vi har pratat om oss, och nu tycker jag det är viktigare att prata om problemet.' },
    { tone: 'empatisk', text: 'Det låter enkelt, men det finns en del i det som är värt att titta närmare på.' },
    { tone: 'empatisk', text: 'Låt mig ta det från din sida: hur skulle det kännas om något hände?' },
    { tone: 'avslappnad', text: 'Ska vi titta på vad som faktiskt kan gå fel, så ser du vad jag menar?' },
  ],
  'problem-losning': [
    { tone: 'tydlig', text: 'Okej, då är frågan hur man faktiskt kan skydda sig mot det.' },
    { tone: 'avslappnad', text: 'Nu när vi har gått igenom det, kan vi titta på vad som hjälper.' },
    { tone: 'tydlig', text: 'Då blir nästa steg att se vad som kan göras åt det här.' },
    { tone: 'avslappnad', text: 'Det var precis därför jag ringde. Så här kan det se ut i praktiken.' },
    { tone: 'avslappnad', text: 'Här kommer den delen som gör skillnad, om du vill höra den.' },
    { tone: 'empatisk', text: 'Låt mig visa hur det kan fungera för någon i din situation.' },
    { tone: 'empatisk', text: 'Om vi vänder på det: hur skulle du vilja att det var skyddat?' },
    { tone: 'empatisk', text: 'Vad skulle du vilja ha för skydd för att känna dig lugn?' },
  ],
  'losning-invandning': [
    { tone: 'avslappnad', text: 'Det låter bra. Finns det något som gör dig tveksam?' },
    { tone: 'empatisk', text: 'Jag förstår om du funderar på något. Säg gärna vad det är.' },
    { tone: 'empatisk', text: 'Det är helt rimligt att vilja fråga något innan du bestämmer dig.' },
    { tone: 'avslappnad', text: 'Vad skulle få dig att tveka, om vi säger så?' },
    { tone: 'tydlig', text: 'Innan du säger något mer: är det något i det här som inte stämmer för dig?' },
    { tone: 'empatisk', text: 'Jag hör att du kanske har en fundering. Den får gärna komma fram.' },
    { tone: 'avslappnad', text: 'Om något av det här känns fel, säg till. Då tar vi den delen först.' },
    { tone: 'avslappnad', text: 'Hur låter det för dig hittills? Finns det något du vill ha mer svar på?' },
  ],
  'invandning-avslut': [
    { tone: 'avslappnad', text: 'Så om vi har svarat på det, är det här något som känns rimligt för dig?' },
    { tone: 'tydlig', text: 'Då vet vi båda var vi står. Vill du ta nästa steg, eller vill du fundera först?' },
    { tone: 'empatisk', text: 'Tack för att du lyssnade på allt det här. Hur vill du gå vidare?' },
    { tone: 'avslappnad', text: 'Det var en bra fråga. Ska vi titta på hur nästa steg kan se ut?' },
    { tone: 'tydlig', text: 'Jag tycker vi har gått igenom det viktigaste. Vad känns rätt för dig nu?' },
    { tone: 'tydlig', text: 'Om det här känns bra kan vi ta nästa steg. Om inte, går vi tillbaka till det som saknas.' },
    { tone: 'avslappnad', text: 'Då kan vi sätta upp det här, eller så tar du en stund och hör av dig till mig.' },
    { tone: 'avslappnad', text: 'Vad säger du, ska vi göra det så här?' },
  ],
};

export const PP_BRIDGES: Bridge[] = BRIDGE_TRANSITIONS.flatMap((t) =>
  RAW[t.id].map((b, i) => ({ id: `br-${t.id}-${String(i + 1).padStart(2, '0')}`, transition: t.id, text: b.text, tone: b.tone })),
);

export function bridgesFor(transition: BridgeTransitionId, list: Bridge[] = PP_BRIDGES): Bridge[] {
  return list.filter((b) => b.transition === transition);
}

export function transitionById(id: string | null | undefined): BridgeTransition | null {
  return BRIDGE_TRANSITIONS.find((t) => t.id === id) ?? null;
}
