/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — 01. Situation Radar
 *
 * Säljaren väljer vad som händer i samtalet. Radarn visar tre formuleringar,
 * en följdfråga, en naturlig övergång och ett rekommenderat tonläge. Allt
 * kommer från biblioteket eller från den granskade listan nedan. Inget genereras.
 * ------------------------------------------------------------------ */

import { PP_LIBRARY, type Phrase, type PhraseTone } from '@/lib/power-phrases';
import { situationSearch } from '@/lib/power-phrases-intelligence';
import { PP_BRIDGES, bridgesFor, type Bridge, type BridgeTransitionId } from '@/lib/power-phrases-bridges';

export const RADAR_SITUATIONS = [
  { id: 'skeptisk', label: 'Kunden är skeptisk' },
  { id: 'bradrask', label: 'Kunden har bråttom' },
  { id: 'dyrt', label: 'Kunden tycker det är dyrt' },
  { id: 'har-skydd', label: 'Kunden har redan ID-skydd' },
  { id: 'forstar-inte', label: 'Kunden förstår inte tjänsten' },
  { id: 'pratar-mycket', label: 'Kunden pratar mycket' },
  { id: 'negativ', label: 'Kunden är negativ' },
  { id: 'positiv', label: 'Kunden är positiv' },
  { id: 'stannat', label: 'Samtalet har stannat' },
  { id: 'vill-avsluta', label: 'Kunden vill avsluta' },
] as const;

export type RadarSituationId = (typeof RADAR_SITUATIONS)[number]['id'];

type RadarDef = {
  /** Sökfråga mot biblioteket. Samma sökning som Smart Phrase Finder. */
  query: string;
  /** Granskade val när sökningen inte räcker. Id måste finnas i biblioteket. */
  pick?: string[];
  tone: PhraseTone;
  toneWhy: string;
  /** Följdfrågor. Ges i tur och ordning när säljaren klickar "Nästa". */
  followUps: string[];
  bridge: BridgeTransitionId;
};

export const RADAR_DEFS: Record<RadarSituationId, RadarDef> = {
  skeptisk: {
    query: 'skeptisk litar bedragare vem ringer',
    tone: 'empatisk',
    toneWhy: 'Ge utrymme och lugn. Skepsis brukar minska när man inte pressar.',
    followUps: ['Vad är det som gör dig mest tveksam just nu?', 'Vad skulle få dig att känna dig trygg med hur vi kontaktade dig?'],
    bridge: 'losning-invandning',
  },
  bradrask: {
    query: 'hinner tid kort',
    tone: 'direkt',
    toneWhy: 'Kort och konkret. Erbjud ett bättre tillfälle i stället för att fortsätta.',
    followUps: ['Vill du att jag tar det viktigaste nu, eller ringer jag tillbaka när det passar bättre?'],
    bridge: 'oppning-behov',
  },
  dyrt: {
    query: 'dyrt pris kostnad rimlig',
    tone: 'tydlig',
    toneWhy: 'Sakligt och utan försäljningston. Fråga vad som gör priset rimligt för kunden.',
    followUps: ['Vad skulle behöva finnas för att det ska kännas rimligt för dig?', 'Är det kostnaden i sig, eller att du inte vet vad den täcker?'],
    bridge: 'invandning-avslut',
  },
  'har-skydd': {
    query: 'redan skydd hemforsakring',
    tone: 'professionell',
    toneWhy: 'Respektera det kunden har. Fråga vad det täcker i stället för att säga att det inte räcker.',
    followUps: ['Vad ingår i det du har i dag, så långt du vet?', 'Har du koll på om det täcker just ID-kapning?'],
    bridge: 'behov-foretag',
  },
  'forstar-inte': {
    query: 'forsta forklara id-kapning',
    tone: 'empatisk',
    toneWhy: 'Ta det steg för steg. Börja med det kunden redan vet.',
    followUps: ['Vilken del vill du att jag förklarar först?', 'Har du hört talas om det tidigare, eller är det nytt för dig?'],
    bridge: 'foretag-problem',
  },
  'pratar-mycket': {
    query: 'kort fråga',
    pick: ['op-07', 'av-13', 'op-24'],
    tone: 'avslappnad',
    toneWhy: 'Låt kunden prata och bekräfta. Styr sedan tillbaka med en kort sammanfattning.',
    followUps: ['Om jag förstår dig rätt, är det här det viktigaste för dig?', 'Vill du att vi tar en sak i taget, så vi hinner med allt?'],
    bridge: 'oppning-behov',
  },
  negativ: {
    query: 'trygg lugn fortroende',
    pick: ['av-19', 'fo-28', 'av-06'],
    tone: 'empatisk',
    toneWhy: 'Lyssna först och bekräfta känslan. Ingen försvarsposition.',
    followUps: ['Vad är det som gör att det känns så här just nu?', 'Vill du berätta mer om vad som har varit jobbigt?'],
    bridge: 'losning-invandning',
  },
  positiv: {
    query: 'nasta steg intresserad',
    pick: ['in-06', 'sk-28', 'av-10'],
    tone: 'avslappnad',
    toneWhy: 'Håll samma energi, men skynda inte. Positiva kunder vill ofta veta vad som händer härnäst.',
    followUps: ['Vad tänker du om det hittills?', 'Vad skulle du vilja titta närmare på först?'],
    bridge: 'invandning-avslut',
  },
  stannat: {
    query: 'funder tanka tveka',
    tone: 'tydlig',
    toneWhy: 'Hitta vad som hindrar. Ofta är det en enda fråga som saknar svar.',
    followUps: ['Vad behöver falla på plats för att du ska kunna bestämma dig?', 'Finns det något jag kan reda ut åt dig?'],
    bridge: 'problem-losning',
  },
  'vill-avsluta': {
    query: 'avsluta nasta steg',
    tone: 'professionell',
    toneWhy: 'Sammanfatta kort, erbjud ett nästa steg och låt kunden välja.',
    followUps: ['Är det något du vill att jag tar med mig innan vi avslutar?', 'Vill du ha något skriftligt att titta på innan du bestämmer dig?'],
    bridge: 'invandning-avslut',
  },
};

export type RadarResult = {
  situation: RadarSituationId;
  phrases: Phrase[];
  followUp: string;
  bridge: Bridge | null;
  tone: { id: PhraseTone; why: string };
};

/** Väljer tre formuleringar: först sökträffar, sedan fyller med samma tonläge. */
export function radarPhrases(situation: RadarSituationId, phrases: Phrase[] = PP_LIBRARY): Phrase[] {
  const def = RADAR_DEFS[situation];
  const curated = (def.pick ?? []).map((id) => phrases.find((p) => p.id === id)).filter((p): p is Phrase => !!p);
  const picked: Phrase[] = curated.length >= 3 ? curated.slice(0, 3) : [...curated];
  if (picked.length < 3) {
    for (const h of situationSearch(def.query, phrases, { limit: 3, perCategory: 3, minRatio: 0.3 })) {
      if (picked.length >= 3) break;
      if (!picked.includes(h.phrase)) picked.push(h.phrase);
    }
  }
  if (picked.length < 3) {
    for (const p of phrases) {
      if (picked.length >= 3) break;
      if (!picked.includes(p) && p.tone === def.tone) picked.push(p);
    }
  }
  if (picked.length < 3) {
    for (const p of phrases) {
      if (picked.length >= 3) break;
      if (!picked.includes(p)) picked.push(p);
    }
  }
  return picked.slice(0, 3);
}

/**
 * Radarresultatet för en situation. `step` väljer följdfråga och övergång,
 * så att "Nästa" ger ett nytt förslag utan att slumpa.
 */
export function radarFor(situation: RadarSituationId, step = 0, phrases: Phrase[] = PP_LIBRARY): RadarResult {
  const def = RADAR_DEFS[situation];
  const bridges = bridgesFor(def.bridge, PP_BRIDGES);
  return {
    situation,
    phrases: radarPhrases(situation, phrases),
    followUp: def.followUps[step % def.followUps.length],
    bridge: bridges.length ? bridges[step % bridges.length] : null,
    tone: { id: def.tone, why: def.toneWhy },
  };
}

export function radarSituation(id: string | null | undefined): RadarSituationId | null {
  return RADAR_SITUATIONS.find((s) => s.id === id)?.id ?? null;
}
