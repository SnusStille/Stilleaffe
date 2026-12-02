/* ------------------------------------------------------------------ *
 * Power Phrases 5.0 — 04. Phrase Combos
 *
 * Färdiga samtalsflöden. Varje flöde har fem delar: bekräftelse, perspektiv,
 * fråga, följdfråga och övergång. Förslagen är stöd. Säljaren väljer själv
 * vilka delar som passar, och kan hoppa över eller byta alternativ.
 * Inga siffror, produktpåståenden eller garantier.
 * ------------------------------------------------------------------ */

export const COMBO_SLOTS = [
  { id: 'bekraftelse', label: 'Bekräftelse' },
  { id: 'perspektiv', label: 'Förklaring eller perspektiv' },
  { id: 'fraga', label: 'Fråga' },
  { id: 'foljdfraga', label: 'Följdfråga' },
  { id: 'overgang', label: 'Övergång' },
] as const;

export type ComboSlotId = (typeof COMBO_SLOTS)[number]['id'];

export type ComboFlow = {
  id: string;
  title: string;
  /** Vilket scenario flödet passar. */
  scenario: string;
  slots: Record<ComboSlotId, string[]>;
};

export const COMBO_FLOWS: ComboFlow[] = [
  {
    id: 'skeptisk',
    title: 'Skeptisk kund',
    scenario: 'Kunden ifrågasätter samtalet eller vem som ringer.',
    slots: {
      bekraftelse: ['Det är bra att du ställer den frågan.', 'Jag hör att du vill vara säker innan du säger något.'],
      perspektiv: ['Det är klokt att kontrollera, och det gör många.', 'Det är ingen dum tanke att vilja veta vem som står bakom ett samtal.'],
      fraga: ['Vad är det som gör dig mest tveksam just nu?', 'Vad skulle få dig att känna dig trygg med det här samtalet?'],
      foljdfraga: ['Vill du att vi tar det steg för steg, så att du kan stoppa när du vill?', 'Hur vill du helst kontrollera det jag säger?'],
      overgang: ['Då tar vi det i din takt. Ska jag börja med det som oroar dig mest?', 'Okej. Vi går igenom det tillsammans, en del i taget.'],
    },
  },
  {
    id: 'hemforsakring',
    title: 'Har redan hemförsäkring',
    scenario: 'Kunden säger att hen redan har hemförsäkring.',
    slots: {
      bekraftelse: ['Bra att du redan har tänkt på det.', 'Då har du en bra grund att utgå från.'],
      perspektiv: ['Det finns olika sorters skydd, och det är ofta innehållet som avgör vad som faktiskt täcks.', 'Det kan skilja sig mellan försäkringsbolagen, så det är värt att titta på vad som står i just din.'],
      fraga: ['Har du koll på vad som ingår i din hemförsäkring när det gäller ID-stöld?', 'Vad tror du själv att den täcker?'],
      foljdfraga: ['Vad skulle du vilja att ett skydd gav dig utöver det du har?', 'Har du tittat på villkoren någon gång?'],
      overgang: ['Då kan vi titta på vad du har i dag och vad som eventuellt saknas, om du vill.', 'Ska vi gå igenom det tillsammans, så du ser vad som gäller för dig?'],
    },
  },
  {
    id: 'aldrig-drabbad',
    title: 'Har aldrig blivit drabbad',
    scenario: 'Kunden tycker att det inte är något som kan hända hen.',
    slots: {
      bekraftelse: ['Det är bra att det inte har hänt dig.', 'Det låter som en trygg situation för dig.'],
      perspektiv: ['Det är just därför det är värt att känna till hur det kan gå till, även när det inte har hänt.', 'Det märks ofta inte förrän någon redan har använt ens uppgifter.'],
      fraga: ['Hur brukar du själv hålla koll på din post och dina uppgifter?', 'Vad skulle du vilja veta om det, om det någon gång hände?'],
      foljdfraga: ['Har du hört om någon i din närhet som blivit drabbad?', 'Vad skulle du vilja kunna göra om det hände?'],
      overgang: ['Då kan jag berätta kort hur det brukar gå till, så att du kan avgöra själv.', 'Ska jag visa vad man kan hålla utkik efter, bara så du vet?'],
    },
  },
  {
    id: 'dyrt',
    title: 'Tycker det är dyrt',
    scenario: 'Kunden tycker att priset är för högt.',
    slots: {
      bekraftelse: ['Det är rimligt att titta på kostnaden.', 'Helt begripligt att priset väger tungt.'],
      perspektiv: ['Det hjälper att se vad som faktiskt ingår, så att du kan jämföra med det som är viktigt för dig.', 'Det är lättare att bedöma när man vet vad som ingår och vad man själv skulle behöva.'],
      fraga: ['Vad skulle få det att kännas rimligt för dig?', 'Är det kostnaden i sig, eller att det är svårt att se vad den täcker?'],
      foljdfraga: ['Vad är viktigast för dig att få för pengarna?', 'Skulle det kännas enklare att ta ett steg i taget?'],
      overgang: ['Då kan vi titta på det tillsammans, utan att du behöver bestämma något nu.', 'Ska vi gå igenom vad som ingår, så att du kan räkna på det själv?'],
    },
  },
  {
    id: 'vill-lasa',
    title: 'Vill läsa på själv',
    scenario: 'Kunden vill ha underlag innan hen tar ställning.',
    slots: {
      bekraftelse: ['Det är helt rätt att läsa på själv.', 'Bra att du vill ha underlag innan du bestämmer dig.'],
      perspektiv: ['Det är bra att ha något att gå tillbaka till, så att man inte behöver minnas allt från samtalet.', 'Då har du något att titta på när du har tid.'],
      fraga: ['Vad vill du helst läsa på om först?', 'Vill du ha underlaget skriftligt?'],
      foljdfraga: ['Vad är det viktigaste du vill ha med dig från det du läser?', 'När vill du att vi pratar igen?'],
      overgang: ['Då tar vi det du vill läsa först, och pratar igen när du hunnit titta.', 'Okej. Vilka frågor vill du ha svar på när du läser?'],
    },
  },
  {
    id: 'bradrask',
    title: 'Har bråttom',
    scenario: 'Kunden säger att hen inte har tid just nu.',
    slots: {
      bekraftelse: ['Självklart, din tid är viktig.', 'Då håller jag mig kort.'],
      perspektiv: ['Jag tar det viktigaste först, sedan kan du välja om vi fortsätter.', 'Jag tar bara det som är viktigast för dig just nu.'],
      fraga: ['Vad är det viktigaste för dig att veta just nu?', 'Vill du ha det kort nu, eller hellre vid ett annat tillfälle?'],
      foljdfraga: ['När passar det bättre att prata en stund?', 'Ska jag ringa tillbaka vid en bestämd tid?'],
      overgang: ['Då bokar vi en tid, så att du slipper sitta här nu.', 'Okej. Vi tar det snabbt, och du säger bara till om du vill fortsätta.'],
    },
  },
  {
    id: 'forstar-inte-id-kapning',
    title: 'Förstår inte ID-kapning',
    scenario: 'Kunden förstår inte vad ID-kapning innebär.',
    slots: {
      bekraftelse: ['Det är ett begrepp som många har svårt för.', 'Bra att du frågar, det är en svår del att förstå.'],
      perspektiv: ['I korthet handlar det om att någon använder en annan persons uppgifter, till exempel personnumret, för att få saker i sitt namn.', 'Det handlar om att någon utger sig för att vara dig, och använder dina uppgifter för det.'],
      fraga: ['Har du hört talas om det tidigare, eller är det nytt för dig?', 'Vilken del vill du att jag förklarar först?'],
      foljdfraga: ['Vad skulle du behöva veta för att det ska kännas begripligt?', 'Vill du att jag tar ett konkret exempel?'],
      overgang: ['Då går vi vidare till hur man kan märka att något har hänt.', 'Okej. Ska vi titta på vad man gör om det händer?'],
    },
  },
  {
    id: 'partner',
    title: 'Vill prata med sin partner',
    scenario: 'Kunden vill diskutera det med sin partner först.',
    slots: {
      bekraftelse: ['Det är klokt att prata med någon man litar på.', 'Bra att ni kan ta det tillsammans.'],
      perspektiv: ['Det är ofta enklare att bestämma när två personer har samma information.', 'Det kan vara bra att båda känner till vad som har diskuterats.'],
      fraga: ['Vad tror du att din partner skulle vilja veta först?', 'Vad skulle ni behöva bestämma tillsammans?'],
      foljdfraga: ['Vill ni titta på det tillsammans, om det passar?', 'Passar det att jag hör av mig när ni har pratat?'],
      overgang: ['Då sätter vi upp det här, så att ni båda kan vara med.', 'Okej. Vi tar det när ni har pratat, och jag hjälper gärna till med det ni undrar över.'],
    },
  },
  {
    id: 'positiv-osaker',
    title: 'Positiv men osäker',
    scenario: 'Kunden är positiv men har fortfarande frågetecken.',
    slots: {
      bekraftelse: ['Kul att du känner så.', 'Bra att det känns positivt.'],
      perspektiv: ['Det är helt normalt att vara lite osäker när något är nytt.', 'Osäkerheten brukar gå över när man har fått svar på det man undrar över.'],
      fraga: ['Vad är det som gör dig osäker just nu?', 'Vad skulle hjälpa dig att känna dig helt säker?'],
      foljdfraga: ['Vill du ta det en sak i taget?', 'Vad vill du titta närmare på först?'],
      overgang: ['Då går vi igenom det som väger tyngst, och tar nästa steg när du känner dig redo.', 'Okej. Ska vi börja med det du är mest osäker på?'],
    },
  },
  {
    id: 'vill-avsluta',
    title: 'Vill avsluta samtalet',
    scenario: 'Kunden vill avsluta och säger nej eller att hen vill tänka efter.',
    slots: {
      bekraftelse: ['Okej, då respekterar jag det.', 'Tack för att du tog dig tid att lyssna.'],
      perspektiv: ['Det är helt okej att säga nej, och du behöver inte motivera det.', 'Det viktigaste är att du känner dig bra med ditt beslut.'],
      fraga: ['Är det något du vill att jag tar med mig innan vi avslutar?', 'Finns det något jag borde ha förklarat bättre?'],
      foljdfraga: ['Vill du ha något skriftligt att titta på innan du bestämmer dig?', 'Får jag höra av mig igen om en stund, om du vill?'],
      overgang: ['Då avslutar vi här. Tack igen, och ha en fin dag.', 'Okej. Då sätter vi punkt här, och du hör av dig om du funderar vidare.'],
    },
  },
];

/** Sätter ihop valda delar i ordning. Tomma eller överhoppade delar tas bort. */
export function comboText(picks: Partial<Record<ComboSlotId, string>>): string {
  return COMBO_SLOTS.map((s) => picks[s.id]?.trim()).filter((x): x is string => !!x).join(' ');
}

export function comboFlow(id: string | null | undefined): ComboFlow | null {
  return COMBO_FLOWS.find((f) => f.id === id) ?? null;
}
