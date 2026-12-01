/* ------------------------------------------------------------------ *
 * KONKURRENTBANK — uppslagsverk för samtal där kunden nämner ett
 * annat bolag. Detta är INTE ett manus och matas aldrig in i något
 * säljscript.
 *
 * Datamodellen skiljer strikt på:
 *   1. Vad företaget faktiskt erbjuder (med källa).
 *   2. Verifierade begränsningar.
 *   3. Det som INTE går att verifiera offentligt (fältet `unverified`).
 *
 * Skriv aldrig att en konkurrent saknar en funktion utan källa.
 * Gissa aldrig ett pris — saknas pris: "Inte offentligt publicerat".
 * ------------------------------------------------------------------ */

/* Kategorierna speglar våra tre tjänster — Konsumentkollen ÄR vårt
 * ID-skydd, därför heter kategorin Konsumentkollen (inte ID-skydd). */
export type CompetitorCategory = 'id-skydd' | 'brand' | 'bolag';

export const COMPETITOR_CATEGORIES: { id: CompetitorCategory; label: string; sub: string }[] = [
  { id: 'id-skydd', label: 'Konsumentkollen', sub: 'ID-skydd & bedrägeriskydd' },
  { id: 'brand', label: 'Brandkollen', sub: 'Brandlarm & brandsäkerhet' },
  { id: 'bolag', label: 'Bolagskollen', sub: 'Bolagsbevakning & företagsskydd' },
];

export type CompetitorSource = {
  label: string;
  url: string;
  /** 'official' = företagets egen sida, 'external' = jämförelsesida/omdöme */
  kind: 'official' | 'external';
};

export type Competitor = {
  id: string;
  name: string;
  category: CompetitorCategory;
  /** extra sökord, t.ex. "brandlarm", "bolagskapning" */
  keywords: string[];
  /** Vad erbjuder de? 1–2 meningar. */
  summary: string;
  /** Vilken målgrupp riktar de sig till? */
  target: string;
  /** Vad brukar tjänsten innehålla? */
  includes: string[];
  /** Pris som visats i källan, eller "Inte offentligt publicerat". */
  price: string;
  /** true = priset kommer från företagets egen sida; false = riktpris/extern källa */
  priceVerified: boolean;
  /** Bindningstider och villkor. */
  binding: string;
  /** Verifierade styrkor. */
  strengths: string[];
  /** Verifierade begränsningar/svagheter (med källa). */
  limitations: string[];
  /** Vad som INTE går att verifiera offentligt — säg detta ärligt i samtalet. */
  unverified: string[];
  /** Frågor att ställa för att förstå kundens befintliga skydd. */
  questions: string[];
  /** Skillnader att undersöka mellan deras tjänst och ViPos. */
  compare: string[];
  /** Att känna till inför samtalet — det viktigaste i korthet. */
  knowBefore: string[];
  sources: CompetitorSource[];
  checked: string;
};

const CHECKED = '2026-12-01';

export const COMPETITORS: Competitor[] = [
  /* ===================== ID-SKYDD & BEDRÄGERISKYDD ===================== */
  {
    id: 'mysafety',
    name: 'mySafety Försäkringar',
    category: 'id-skydd',
    keywords: ['mysafety', 'id-skydd', 'id-kapning', 'försäkring'],
    summary:
      'Specialiserat bolag på ID-skydd och bedrägeriskydd som försäkring: bevakning av kreditupplysningar med realtidsvarning, juridisk experthjälp och ekonomisk ersättning vid identitetsstöld.',
    target: 'Privatpersoner som vill ha ett dedikerat ID-skydd med försäkringsmoment.',
    includes: [
      'Bevakning av kreditupplysningar med varning i realtid när en upplysning tas',
      'Juridisk experthjälp och hjälp att bestrida krav',
      'Ekonomisk ersättning vid ID-kapning',
      'Rättsskydd upp till 500 000 kr (enligt jämförelsesida)',
      'Spärrtjänster (nyckelbricka, kort/ID-handlingar) som separata produkter',
    ],
    price: 'ca 119–129 kr/mån för ID-skydd (riktpris — varierar mellan källor och kampanjer)',
    priceVerified: false,
    binding: 'Historiskt 12 månaders bindningstid (försäkringar regleras av FAL, max 12 mån). Kontrollera aktuella villkor.',
    strengths: [
      'Etablerad specialist med tydligt fokus på ID-skydd',
      'Kombinerar bevakning med försäkring och juridisk hjälp',
      'Rättsskydd upp till 500 000 kr enligt externa källor',
    ],
    limitations: [
      'Enligt äldre jämförelsevillkor: gäller ej kapning av kort-/kontouppgifter och ej inkomstförlust (källa: identitetsskydd.se — äldre villkor, bör om verifieras)',
      'Ersättning kan kräva samråd med mySafety innan betalning',
    ],
    unverified: [
      'Exakt pris och villkor idag — kontrollera mysafety.se',
      'Vilka kreditupplysningsbolag som bevakas i dagsläget (historiskt samarbete med UC)',
    ],
    questions: [
      'Vilket upplysningsbolag bevakar din tjänst — hämtar den larm från fler än ett?',
      'Ingår hjälp att bestrida felaktiga krav och få bort betalningsanmärkningar?',
      'Vad gäller om du blivit kapad via kort- eller kontouppgifter?',
    ],
    compare: [
      'Antal bevakningskällor (ViPo bevakar flera upplysningsbolag — bekräfta mot eget material)',
      'Prisnivå mot ViPos 149/129 kr och vad som ingår i respektive pris',
      'Bindningstid och uppsägningstid',
    ],
    knowBefore: [
      'Kunden har ofta en försäkring + bevakning — fråga vad som faktiskt ingår.',
      'Priserna rör sig (kampanjer) — anta aldrig kundens pris.',
    ],
    sources: [
      { label: 'mysafety.se (officiell)', url: 'https://www.mysafety.se', kind: 'official' },
      { label: 'identitetsskydd.se — jämförelse', url: 'https://www.identitetsskydd.se/jamfor-id-skydd.html', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'uc',
    name: 'UC (Min UC / ID-Skydd)',
    category: 'id-skydd',
    keywords: ['uc', 'upplysningscentralen', 'kreditkollen', 'min uc', 'kreditupplysning', 'id-skydd'],
    summary:
      'Sveriges största kreditupplysningsbolag. Säljer egna konsumenttjänster: Kreditkollen (egen upplysning + score), UC ID-Skydd (larm vid ändringar + assistans + försäkring) och Bedrägerispärr.',
    target: 'Privatpersoner som vill bevaka sin kreditinformation direkt hos källan.',
    includes: [
      'Kreditkollen: egen upplysning och UC-score över tid — 49 kr/mån utan bindningstid',
      'UC ID-Skydd: larm vid ändringar (inom ett dygn), dygnet-runt-assistans, försäkring upp till 500 000 kr vid ID-kapning',
      'Bedrägerispärr: spärrar kreditupplysningar i två veckor, även hos övriga upplysningsbolag (förlängs vid polisanmälan)',
      'Digital brevlåda för upplysningskopior (kostnadsfri)',
    ],
    price: 'Kreditkollen 49 kr/mån. UC ID-Skydd ca 89 kr/mån enligt jämförelsesidor — se aktuellt pris på minuc.se',
    priceVerified: false,
    binding: 'Kreditkollen utan bindningstid. ID-Skydd som månadsabonnemang — kontrollera villkor.',
    strengths: [
      'Egen källa till kreditdata — bevakning direkt i registret',
      'Bedrägerispärren kan spärra kreditupplysningar även hos andra upplysningsbolag',
      'Kreditkollen är billig (49 kr/mån) och utan bindningstid',
    ],
    limitations: [
      'Grundbevakningen ser bara det som sker i UCs eget register — kreditupplysning via annat bolag syns inte utan spärr/tillägg',
    ],
    unverified: [
      'Exakt månadspris för UC ID-Skydd varierar mellan källor (69–99 kr/mån nämns) — verifiera på minuc.se',
      'Om försäkringsmomentet (500 000 kr) fortfarande ingår i samma form',
    ],
    questions: [
      'Är det Kreditkollen eller ID-Skydd du har — larmar den dig, eller visar den bara din upplysning?',
      'Har du aktiverat Bedrägerispärr, eller får du bara besked efteråt?',
      'Vem hjälper dig att bestrida krav om något händer?',
    ],
    compare: [
      'Bevakning i ett register (UC) mot bevakning över flera källor',
      'Reaktiv spärr mot proaktiv bevakning + personlig hjälp',
      'Pris mot vad som faktiskt ingår (försäkring, assistans, bestridande)',
    ],
    knowBefore: [
      'Många kunder säger "jag har UC" men menar Kreditkollen — den varnar inte vid ID-kapning i andra register.',
      'UC är källan mycket annat bygger på — respektera det, skillnaden ligger i bredd och hjälp.',
    ],
    sources: [
      { label: 'minuc.se / uc.se (officiell)', url: 'https://www.uc.se', kind: 'official' },
      { label: 'Jämförelse kreditövervakning 2026', url: 'https://xn--anskomln-g0a9n.nu/jamforelse-av-kreditovervakningstjanster-i-sverige/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'skimsafe',
    name: 'SkimSafe',
    category: 'id-skydd',
    keywords: ['skimsafe', 'id-skydd', 'dark web', 'bedrägeri'],
    summary:
      'Digital tjänst som bevakar personuppgifter i myndighetsregister, på internet och dark web, med varning direkt i mobilen vid misstänkt aktivitet.',
    target: 'Privatpersoner och familjer (familjepaket finns).',
    includes: [
      'Bevakning av personuppgifter i register, på nätet och dark web',
      'Direktvarning i mobilen vid risk för bedrägeri',
      'Hjälp vid bedrägeri enligt paketinformation',
      'Familjepaket (2 vuxna + 3 barn)',
    ],
    price: 'från 129 kr/mån (ord. 149 kr/mån enligt egen kampanjsida)',
    priceVerified: true,
    binding: 'Huvudsidan anger "ingen bindningstid", men kampanjsidor nämner 24 mån prisgaranti/bindning — kontrollera vad kunden skrivit under på.',
    strengths: [
      'Proaktiv bevakning inklusive dark web',
      'Tydlig mobilvarning',
      'Familjepaket finns',
    ],
    limitations: [
      'Villkor varierar mellan kampanjer (bindningstid nämns på vissa landningssidor trots "ingen bindningstid" på huvudsidan)',
    ],
    unverified: [
      'Om kreditupplysningslarm från samtliga upplysningsbolag ingår eller bevakningen fokuserar på digitala uppgifter',
    ],
    questions: [
      'Bevakar din tjänst kreditupplysningar hos alla bolag, eller främst dina uppgifter på nätet?',
      'Har du bindningstid på ditt avtal?',
      'Vem hjälper dig praktiskt om en kapning redan skett?',
    ],
    compare: [
      'Digital uppgiftsbevakning (dark web) mot kreditupplysningslarm i flera register',
      'Villkor och bindningstid — be kunden kolla sitt avtal',
    ],
    knowBefore: [
      'SkimSafe säljer mycket via telefon/kampanj — kunden kan ha kampanjpris med bindning.',
      'Starkt varumärke inom "online-skydd" — håll isär mot kreditbevakning.',
    ],
    sources: [
      { label: 'skimsafe.se (officiell)', url: 'https://www.skimsafe.se', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'kivra',
    name: 'Kivra',
    category: 'id-skydd',
    keywords: ['kivra', 'digital brevlåda', 'post', 'faktura'],
    summary:
      'Kostnadsfri digital brevlåda för myndighets- och företagspost, säkrad med BankID. Det är INTE ett ID-skydd — men kunder nämner det ofta som om det vore ett skydd.',
    target: 'Alla med BankID — myndighetspost, fakturor, besked.',
    includes: [
      'Digital post från anslutna myndigheter och företag',
      'Betalningspåminnelser och betalning med BankID',
      'Krypterad lagring i svenska system',
    ],
    price: 'Kostnadsfritt (avsändarna betalar porto)',
    priceVerified: true,
    binding: 'Ingen — helt frivillig gratistjänst.',
    strengths: [
      'Gratis och mycket utbrett',
      'Minskar risken att känslig post stjäls eller förfalskas i fysisk brevlåda',
      'BankID-inloggning',
    ],
    limitations: [
      'Ingen bevakning av personnummer, kreditupplysningar eller identitetsanvändning — upptäcker inga kapningar',
      'Skyddar postflödet, inte identiteten',
    ],
    unverified: [],
    questions: [
      'Bra att du har koll på posten — men vem larmar dig om någon tar en kreditupplysning på dig?',
      'Har du något som bevakar ditt personnummer, eller bara din post?',
    ],
    compare: [
      'Kivra = säker postlåda. ViPo = bevakning av identiteten. Kompletterar varandra, ersätter inte varandra.',
    ],
    knowBefore: [
      'Kivra nämns ofta som falskt trygghetsargument — var respektfull men tydlig med skillnaden.',
    ],
    sources: [
      { label: 'kivra.se (officiell)', url: 'https://www.kivra.se', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'swedbank',
    name: 'Swedbank/Sparbankerna — ID-skydd (cxLoyalty)',
    category: 'id-skydd',
    keywords: ['swedbank', 'sparbanken', 'banken', 'nyckelkund', 'id-skydd', 'cxloyalty'],
    summary:
      'Bankernas ID-skydd via cxLoyalty: förebyggande rådgivning, ID-jour dygnet runt och hjälp att begränsa skadan efter en händelse. Ingår för Nyckelkunder.',
    target: 'Kunder i Swedbank och Sparbankerna (ingår för Nyckelkund).',
    includes: [
      'Förebyggande tips och rådgivning',
      'ID-jour öppen dygnet runt',
      'Personlig hjälp genom processen efter en ID-kapning',
    ],
    price: '150 kr/år — ingår utan avgift för Nyckelkund',
    priceVerified: true,
    binding: 'Årsvis, kopplat till bankkundskapet.',
    strengths: [
      'Ingår utan extra kostnad för Nyckelkunder',
      'ID-jour 24/7 med personlig hjälp',
    ],
    limitations: [
      'Swedbanks egen text: "Tjänsten ID-skydd innehåller varken bevakning av ditt personnummer eller någon garanti för att din identitet inte kan bli kapad"',
      'Hjälpen är reaktiv — den varnar dig inte innan skadan',
    ],
    unverified: [
      'Exakt omfattning av "hjälp" efter händelse (timmar, juridik) — kontrollera villkoren',
    ],
    questions: [
      'Visste du att bankens egen beskrivning säger att tjänsten inte bevakar ditt personnummer?',
      'Vem varnar dig innan något händer — eller är det hjälp först efteråt?',
    ],
    compare: [
      'Gratis reaktiv hjälp mot proaktiv bevakning med varning i realtid',
      'Bankens egen disclaimer är nyckeln i samtalet',
    ],
    knowBefore: [
      'Kunden tror ofta att "banken skyddar mig" — bankens egen text säger att bevakning inte ingår.',
      '150 kr/år för övriga kunder — billigt, men utan bevakning.',
    ],
    sources: [
      { label: 'swedbank.se — ID-skydd (officiell)', url: 'https://www.swedbank.se/privat/kunderbjudanden/vardagsekonomi/stopservice/id-skydd/', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'folksam',
    name: 'Folksam (hemförsäkring)',
    category: 'id-skydd',
    keywords: ['folksam', 'försäkring', 'hemförsäkring', 'id-stöld'],
    summary:
      'Hjälp vid ID-stöld ingår i Folksams hemförsäkringar — försäkringsbaserad hjälp efter en händelse, inte en bevakningstjänst.',
    target: 'Hemförsäkringskunder.',
    includes: [
      'Hjälp vid ID-stöld ingår i hemförsäkringen (enligt förbundsvillkor: utan självrisk)',
      'Rådgivning och stöd efter en händelse',
    ],
    price: 'Ingår i hemförsäkringen (premien varierar per kund)',
    priceVerified: true,
    binding: 'Följer hemförsäkringen.',
    strengths: [
      'Ingen extra kostnad — ingår i befintlig hemförsäkring',
      'Ingen självrisk för ID-stöldhjälpen (i granskat förbundsvillkor)',
    ],
    limitations: [
      'Försäkring = hjälp i efterhand. Ingen proaktiv bevakning som varnar innan skadan',
    ],
    unverified: [
      'Exakt vad "hjälp vid ID-stöld" omfattar i kundens specifika villkor (ersättningstak, juridiktimmar)',
    ],
    questions: [
      'Din hemförsäkring hjälper dig efteråt — men vem varnar dig innan någon använder dina uppgifter?',
      'Har du koll på vad ditt villkor faktiskt ersätter, och upp till vad?',
    ],
    compare: [
      'Reaktivt försäkringsskydd mot proaktiv bevakning + hjälp',
      'Ersättningstak och självrisker mot tjänstens innehåll',
    ],
    knowBefore: [
      'Kunder upplever hemförsäkringen som tillräcklig — poängtera att försäkringen inte bevakar något.',
    ],
    sources: [
      { label: 'folksam.se — hemförsäkring/villkor (officiell)', url: 'https://www.folksam.se', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'trygg-hansa',
    name: 'Trygg-Hansa (hemförsäkring Stor)',
    category: 'id-skydd',
    keywords: ['trygg-hansa', 'försäkring', 'hemförsäkring', 'nätbedrägeri', 'id-stöld'],
    summary:
      'Trygg-Hansas hemförsäkring Stor innehåller skydd vid nätbedrägeri och ID-stöld: ekonomisk ersättning, juridiskt stöd och bidrag till ID-skyddstjänster.',
    target: 'Hemförsäkringskunder med nivån Stor.',
    includes: [
      'Ersättning vid ID-stöld/nätbedrägeri upp till 50 000 kr per år och hushåll',
      'Juridiskt stöd och rådgivning',
      'Upp till 2 000 kr/år för säkerhetsprogram eller ID-skyddstjänst',
      'Psykologsamtal vid ID-kapning (upp till tio enligt annonsmaterial)',
    ],
    price: 'Ingår i hemförsäkring Stor (premien varierar per kund)',
    priceVerified: true,
    binding: 'Följer hemförsäkringen.',
    strengths: [
      'Reell ekonomisk ersättning (50 000 kr/år)',
      'Bidrar till kostnaden för ID-skyddstjänst (2 000 kr/år)',
      'Juridiskt stöd ingår',
    ],
    limitations: [
      'Reaktivt — ersätter skadan men bevakar inte identiteten i förväg',
      'Gäller nivån Stor — lägre nivåer kan sakna skyddet',
    ],
    unverified: [
      'Undantag och definitioner i det enskilda villkoret (vad som räknas som nätbedrägeri)',
    ],
    questions: [
      'Vet du vilken nivå din hemförsäkring har — skyddet gäller Stor?',
      'Ersättningen hjälper dig efteråt — vad varnar dig innan?',
    ],
    compare: [
      '50 000 kr/år i efterhand mot varning innan skadan + hjälp att undvika den',
      'Noterbart: deras eget villkor kan bidra till kostnaden för en bevakningstjänst',
    ],
    knowBefore: [
      'Ett av de starkaste försäkringsskydden — erkänn det, och för samtalet till vad som saknas: bevakning.',
    ],
    sources: [
      { label: 'trygghansa.se — nätbedrägeri & ID-skydd (officiell)', url: 'https://www.trygghansa.se/forsakringar/hemforsakring/natbedrageri-och-id-skydd', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'hedvig',
    name: 'Hedvig (hemförsäkring)',
    category: 'id-skydd',
    keywords: ['hedvig', 'försäkring', 'hemförsäkring', 'id-skydd'],
    summary:
      'Digitalt försäkringsbolag. Enligt jämförelsesidor ingår ID-skydd/Näthjälpen från nivån Standard i hemförsäkringen.',
    target: 'Privatpersoner, ofta yngre/digitalt mogna hushåll.',
    includes: [
      'ID-skydd med onlinestöd enligt jämförelsesidor (från Standard-nivån)',
      'Juridiskt biträde vid kapning enligt externa källor',
    ],
    price: 'Ingår i hemförsäkringen (premien varierar per kund) — separat pris ej publicerat',
    priceVerified: false,
    binding: 'Följer hemförsäkringen.',
    strengths: [
      'ID-skydd ska ingå redan i grundpaketet (enligt externa jämförelser)',
      'Heldigital upplevelse',
    ],
    limitations: [
      'Försäkringsmoment — hjälp i efterhand snarare än proaktiv bevakning',
    ],
    unverified: [
      'Exakt innehåll i Hedvigs ID-skydd (bevakningskällor, ersättningsnivåer) — kontrollera hedvig.com/villkor',
      'Om någon aktiv bevakning alls ingår eller om det enbart är stöd efter händelse',
    ],
    questions: [
      'Vet du om din Hedvig-nivå har ID-skyddet — och vad det faktiskt bevakar?',
      'Får du larm innan något händer, eller hjälp efteråt?',
    ],
    compare: [
      'Eventuellt ingående försäkringsstöd mot dedikerad bevakning i flera register',
    ],
    knowBefore: [
      'Underlaget är tunt offentligt — låt kunden beskriva vad hen faktiskt har innan du jämför.',
    ],
    sources: [
      { label: 'hedvig.com (officiell)', url: 'https://www.hedvig.com', kind: 'official' },
      { label: 'Extern jämförelse av hemförsäkringar', url: 'https://xn--bstahemfrskringen-qqbj17a.com/hemforsakring-stold-inbrott', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'tryggsam',
    name: 'Tryggsam',
    category: 'id-skydd',
    keywords: ['tryggsam', 'id-skydd', 'kreditbevakning', 'personnummerspärr'],
    summary:
      'Svensk säkerhetsaktör med ID-skydd i två nivåer: personnummerspärr hos större kreditbolag, livebevakning, SMS-larm och (i Premium) juridisk experthjälp och bedrägerihantering.',
    target: 'Privatpersoner; enligt externa källor även brandlarm och företagsbevakning.',
    includes: [
      'Bas: ID-skydd, spärrservice 24/7, kreditkoll, enkel bevakning, SMS-larm',
      'Premium: allt i Bas + juridisk experthjälp, premiumbevakning, bedrägerihantering',
      'Personlig handläggare vid bedrägeri enligt paketinformation',
    ],
    price: 'Bas ca 79 kr/mån, Premium ca 129 kr/mån (årspriser 990/1 290 kr på produktsidan enligt recension)',
    priceVerified: false,
    binding: 'Kontrollera — externa källor anger årspriser, bindning ej bekräftad.',
    strengths: [
      'Personnummerspärr hos de största kreditbolagen dygnet runt',
      'Personlig handläggare vid bedrägeri',
      'Över 50 000 användare enligt konsument.se',
    ],
    limitations: [
      'Priser och paketinnehåll skiljer mellan källor (månads- vs årspris)',
    ],
    unverified: [
      'Aktuella priser och bindningstider — kontrollera tryggsam.se',
      'Omfattningen av "premiumbevakning" och vilka register som täcks',
      'Tryggsams brandlarm/företagsbevakning nämns av extern källa men saknar verifierad produktinfo',
    ],
    questions: [
      'Har du Bas eller Premium — ingår juridisk hjälp i just ditt paket?',
      'Vilka register bevakar din tjänst?',
    ],
    compare: [
      'Paketpriser mot ViPos innehåll — jämför vad som faktiskt ingår per krona',
      'Bevakningsbredd (antalet upplysningsbolag)',
    ],
    knowBefore: [
      'Närmaste typen av konkurrent — var extra noga med fakta och pris innan du jämför.',
    ],
    sources: [
      { label: 'tryggsam.se (officiell)', url: 'https://www.tryggsam.se', kind: 'official' },
      { label: 'konsument.se — ID-skydd', url: 'https://www.konsument.se/id-skydd/', kind: 'external' },
    ],
    checked: CHECKED,
  },

  /* ===================== BRANDLARM & BRANDSÄKERHET ===================== */
  {
    id: 'verisure',
    name: 'Verisure',
    category: 'brand',
    keywords: ['verisure', 'hemlarm', 'brandlarm', 'brandvarnare', 'larmcentral', 'inbrott'],
    summary:
      'Marknadens största helhetslarm: komplett hemlarm med egen larmcentral dygnet runt, där branddetektorer är en komponent i systemet — inte en separat brandvarnare.',
    target: 'Villor och större bostäder som vill ha komplett inbrotts- och brandskydd.',
    includes: [
      'Komplett hemlarmssystem med professionell installation',
      'Egen larmcentral 24/7 med fria utryckningar vid verifierat larm',
      'Rökdetektorer som del av larmsystemet (app-notiser och larmcentral)',
      'Smarta funktioner (kameror, ZeroVision m.m.) som tillval',
    ],
    price: 'Startavgift från 3 990 kr (med 12 mån bindning; 5 990 kr utan). Listpris från ca 599 kr/mån — rapporterat snitt ca 570–578 kr/mån',
    priceVerified: false,
    binding: 'Nyare modell utan bindningstid (12 mån mot lägre startavgift). 3 månaders uppsägningstid. Du hyr utrustningen — du äger den inte.',
    strengths: [
      'Störst i Sverige — bemannad egen larmcentral och väktarutryckning',
      'Helhetslösning inbrott + brand + smart hem',
      'Professionell installation och service ingår',
    ],
    limitations: [
      'Hög totalkostnad — brandskyddet kräver hela larmsystemet (startavgift + ca 570–600 kr/mån)',
      'Hyr-modell: utrustningen ägs inte av kunden',
      'Kolmonoxiddetektering ej verifierat som standardkomponent — kontrollera',
    ],
    unverified: [
      'Om kolmonoxiddetektor kan läggas till och till vilket pris',
      'Aktuella kampanjpriser (varierar kraftigt, 299–908 kr/mån rapporterat)',
    ],
    questions: [
      'Har du ett komplett Verisure-larm — eller bara delar kvar sedan tidigare?',
      'Vad betalar du totalt per månad, och vad skulle enbart brandskyddet kosta dig?',
      'Äger du utrustningen om du säger upp?',
    ],
    compare: [
      'Komplett hemlarm (ca 570–600 kr/mån + start) mot Brandkollens fristående uppkopplade brandvarnare (199 kr/mån, enligt kampanj) — jämför inte som samma produkt',
      'Kolmonoxid: kontrollera om kundens larm har det alls',
      'Hyr kontra äger — och vad som händer vid uppsägning',
    ],
    knowBefore: [
      'Kunden med Verisure har ofta rökdetektorer redan — fråga om CO och vad månadsnotan är.',
      'Verisure är starkt på inbrott — branddelen är en komponent, inte kärnprodukten.',
    ],
    sources: [
      { label: 'verisure.se (officiell)', url: 'https://www.verisure.se', kind: 'official' },
      { label: 'larmkollen.se — Verisure (extern jämförelse)', url: 'https://www.larmkollen.se/hemlarm/verisure/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'sector-alarm',
    name: 'Sector Alarm',
    category: 'brand',
    keywords: ['sector alarm', 'sector', 'hemlarm', 'brandlarm', 'larmcentral'],
    summary:
      'Näst största helhetslarmet: komplett hemlarm med egen larmcentral, rökdetektor som komponent. Publicerar inga priser — allt via personlig offert.',
    target: 'Villaägare och hushåll som vill ha bevakat hemlarm.',
    includes: [
      'Hemlarm med gateway, kontrollpanel, detektorer och rökdetektor (enligt jämförelsesidas paketlistning)',
      'Egen larmcentral dygnet runt med fria utryckningar',
      'Installation av tekniker, service ingår',
    ],
    price: 'Inte offentligt publicerat — offert krävs. Rapporterat snitt ca 497–499 kr/mån; startpaket från ca 990–1 990 kr vid onlinebeställning (externa källor)',
    priceVerified: false,
    binding: 'Enligt externa källor: ingen bindningstid, 3 månaders uppsägningstid. Utrustningen hyrs.',
    strengths: [
      'Stark larmcentral och väktarorganisation',
      'Rapporterat något lägre snittpris än Verisure',
      'Ingen bindningstid enligt externa källor',
    ],
    limitations: [
      'Priser publiceras inte — kunden vet ofta inte vad grannen betalar för samma sak',
      'Brand = komponent i helt hemlarm, inte fristående produkt',
      'Hyr-modell — kunden äger inte utrustningen',
    ],
    unverified: [
      'Kolmonoxiddetektering — kontrollera om det finns som tillval',
      'Aktuell prisbild (offertbaserad)',
    ],
    questions: [
      'Vad står på din månadsfaktura totalt — och vad av det är brandskydd?',
      'Har du fått kolmonoxid ingår, eller bara rök?',
    ],
    compare: [
      'Offertbaserat helhetspris mot Brandkollens fasta kampanjpris (199 kr/mån)',
      'Kolmonoxid och separat brandlösning mot att köpa hela hemlarmet',
    ],
    knowBefore: [
      'Sector säljer via offert/dörrförsäljning — kunden kan ha kampanjpris som stigit.',
      'Be aldrig kunden frambringa pris ur minnet som fakta — be dem kolla fakturan.',
    ],
    sources: [
      { label: 'sectoralarm.se (officiell)', url: 'https://www.sectoralarm.se', kind: 'official' },
      { label: 'larmkollen.se — Sector Alarm (extern jämförelse)', url: 'https://www.larmkollen.se/hemlarm/sector-alarm/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'svenska-alarm',
    name: 'Svenska Alarm',
    category: 'brand',
    keywords: ['svenska alarm', 'hemlarm', 'friköp', 'brandlarm', 'äga utrustning'],
    summary:
      'Friköpsmodell: kunden köper och äger larmutrustningen (engångspris eller avbetalning) och betalar 175 kr/mån för larmtjänsten med larmcentral och app.',
    target: 'Prismedvetna hushåll som vill äga sin utrustning.',
    includes: [
      'Komplett larmsystem som kunden äger (centralapparat, sensorer, siren m.m.)',
      'Larmtjänst 175 kr/mån: larmcentral, app, prisgaranti',
      'Brandövervakning som del av systemet',
    ],
    price: 'Larmtjänst 175 kr/mån (officiellt). Utrustning köps separat — exempel från jämförelse: ca 21 564 kr totalt vid 36 mån avbetalning',
    priceVerified: true,
    binding: 'Ingen bindningstid på larmtjänsten. Hårdvaran kan avbetalas 36–72 mån.',
    strengths: [
      'Kunden äger utrustningen — ingen hyresfälla',
      'Låg och transparent månadskostnad (175 kr) med prisgaranti',
      'Ingen bindningstid på tjänsten',
    ],
    limitations: [
      'Hög initialkostnad för hårdvaran (fem-siffrigt vid avbetalningsexemplet)',
      'Brand är en komponent i hemlarmet — inte en fristående brandvarnartjänst',
    ],
    unverified: [
      'Kolmonoxiddetektering — kontrollera om det erbjuds',
      'Aktuella paketpriser på hårdvara (offert/Exempel)',
    ],
    questions: [
      'Betalade du av utrustningen — eller betalar du fortfarande av den?',
      'Vad kostade hela paketet totalt, och vad fick du för brandskydd i det?',
    ],
    compare: [
      'Ägarmodell med hög startkostnad mot Brandkollens 0 kr i startavgift (kampanj) och 199 kr/mån',
      'Kolmonoxid — kontrollera om kundens system har det',
    ],
    knowBefore: [
      'Svenska Alarm är prisvärt på sikt — erkänn ägarmodellen, men jämför totala brandkostnaden.',
    ],
    sources: [
      { label: 'svenskaalarm.se — priser (officiell)', url: 'https://www.svenskaalarm.se/priser-larm/', kind: 'official' },
      { label: 'byggahus.se — hemlarmsjämförelse (extern)', url: 'https://www.byggahus.se/el/jamforelse-hemlarm', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'safeland',
    name: 'Safeland',
    category: 'brand',
    keywords: ['safeland', 'ajax', 'brandlarm', 'brandvarnare', 'uppkopplad', 'kolmonoxid', 'hemlarm'],
    summary:
      'Ajax-baserade larm med ett av få fristående brandpaket: "Brandlarm med larmcentral" med två smarta brandvarnare, app och valbar larmcentralnivå.',
    target: 'Hushåll som vill bygga upp skyddet stegvis — även separat brandpaket.',
    includes: [
      'Brandpaket "Trygg": 2 smarta brandvarnare, larm till mottagare i app — 119 kr/mån*',
      'Brandpaket "Tryggast": larmcentral som ringer räddningstjänst direkt vid synlig brand — 249 kr/mån*',
      'Kolmonoxid- och vattensensor som TILLVAL',
      'Kompletta hemlarm från 239 kr/mån (*startavgift tillkommer)',
    ],
    price: 'Brandpaket 119–249 kr/mån + startavgift (officiell shop). Hemlarm från 239 kr/mån',
    priceVerified: true,
    binding: 'Kontrollera vid köp — startavgiftens storlek och villkor anges inte öppet.',
    strengths: [
      'Fristående brandpaket finns — ovanligt i branschen',
      'Ajax-systemet är flexibelt och kan byggas ut',
      'Transparenta paketpriser i egen shop',
    ],
    limitations: [
      'Kolmonoxid är tillval — ingår inte i brandpaketen som standard',
      'Startavgift tillkommer (storlek ej publicerad)',
      'Lägsta paketet larmar till app/mottagare — larmcentral som ringer räddningstjänsten kräver dyrare paketet (249 kr/mån)',
    ],
    unverified: [
      'Startavgiftens storlek och eventuella bindningstider',
      'Vem som äger utrustningen vid paketköp',
    ],
    questions: [
      'Har ditt brandpaket larmcentral som ringer räddningstjänsten — eller bara notiser i appen?',
      'Ingick kolmonoxidsensor, eller är det tillval du saknar?',
      'Vad var startavgiften totalt?',
    ],
    compare: [
      'Safeland Tryggast (249 kr/mån + startavgift, CO som tillval) mot Brandkollen (199 kr/mån, brandvarnare gratis i kampanj, CO enligt manus inbyggt — verifiera internt)',
      'App-notis kontra direkt uppringning',
    ],
    knowBefore: [
      'Viktigaste brandkonkurrenten med fristående paket — känn till skillnaden app-notis/larmcentral och att CO är tillval.',
    ],
    sources: [
      { label: 'shop.safeland.se — brandlarmsystem (officiell)', url: 'https://shop.safeland.se/brandlarmsystem/', kind: 'official' },
      { label: 'safeland.se — hemlarm (officiell)', url: 'https://www.safeland.se/hemlarm/', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'securitas-home',
    name: 'Securitas Home (SecuritasHome)',
    category: 'brand',
    keywords: ['securitas', 'securitashome', 'hemlarm', 'självinstallera', 'brandlarm'],
    summary:
      'Gör-det-själv-hemlarm: kunden köper och monterar hårdvaran själv, betalar månadsavgift för larmcentral och väktare. Lägre månadspris men 24 månaders bindning och operatörslåst system.',
    target: 'Prismedvetna hushåll som är bekväma med egen installation.',
    includes: [
      'Hemlarmssystem med självinstallation (telefonsupport)',
      'Larmcentral och väktarutryckning via Securitas egna väktare',
      'Alarm.com-app och smart hem-integration',
      'Brandskydd som komponent i systemet',
    ],
    price: 'Startkostnad 995–1 995 kr; månadsavgift 349–399 kr/mån (externa tester)',
    priceVerified: false,
    binding: '24 månaders bindningstid. Hårdvaran friköps men är operatörslåst till Securitas larmcentral.',
    strengths: [
      'Lägre månadskostnad än de största aktörerna',
      'Securitas egna väktare',
      'Historiskt färre prishöjningar än konkurrenterna (enligt externa tester)',
    ],
    limitations: [
      '24 mån bindningstid',
      'Operatörslåst — kan inte bytas till annan larmcentral efter bindningen',
      'Självinstallation — inte alla kunder klarar/vill det',
    ],
    unverified: [
      'Kolmonoxiddetektering — kontrollera',
      'Exakt vad som ingår i "Lilla" kontra "Stora" abonnemanget för brand',
    ],
    questions: [
      'Installerade du själv — hur länge är du bunden?',
      'Vet du att larmet är låst till Securitas även efter att du betalat av det?',
    ],
    compare: [
      'Bundet hemlarm (349–399 kr/mån, 24 mån) mot fristående Brandkollen (199 kr/mån enligt kampanj)',
      'Självinstallation mot färdiginstallerad produkt',
    ],
    knowBefore: [
      'Kunden kan vara bunden — fråga när avtalet tecknades innan du pratar byte.',
    ],
    sources: [
      { label: 'securitashome.se (officiell)', url: 'https://www.securitashome.se', kind: 'official' },
      { label: 'larmkollen.se — Securitas hemlarm (extern)', url: 'https://www.larmkollen.se/hemlarm/securitas-hemlarm/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'larmify',
    name: 'Larmify',
    category: 'brand',
    keywords: ['larmify', 'lägenhetslarm', 'hemlarm', 'diy', 'billigt larm'],
    summary:
      'Prisvärt DIY-larm med lägenhetsfokus: kunden äger utrustningen (engångsköp/delbetalning) och betalar 199 kr/mån för larmcentral och väktarutryckning. Ingen bindningstid.',
    target: 'Framför allt lägenhetsboende och prismedvetna hushåll.',
    includes: [
      'Trådlöst larmsystem med appstyrning (Zigbee-standard, utbyggbart)',
      'Larmcentral + väktarutryckning via Avarn Security — 199 kr/mån',
      'Brand- och vattenskydd som komponenter',
      'Ingen bindningstid — avsluta när du vill',
    ],
    price: '199 kr/mån för larmcentral/väktare; hårdvara köps separat (eller 0 kr start vid hyra av baspaket)',
    priceVerified: true,
    binding: 'Ingen bindningstid.',
    strengths: [
      'Mycket prisvärt och transparent (199 kr/mån)',
      'Kunden äger utrustningen',
      'Ingen bindningstid, certifierad larmcentral',
    ],
    limitations: [
      'DIY-installation',
      'Fokus lägenhet/mindre bostad',
      'Brandvarnare är komponent — kolmonoxid ej verifierat',
    ],
    unverified: [
      'Kolmonoxidsensor i sortimentet — kontrollera',
      'Utrymme för rikstäckande väktarutryckning i glesbygd',
    ],
    questions: [
      'Vad har du för brandskydd i paketet — och vem larmas om du inte svarar på notisen?',
    ],
    compare: [
      'Samma prisnivå som Brandkollens kampanj (199 kr/mån) — men Larmify är ett inbrottslarm med brandtillägg, inte en dedikerad brandtjänst; jämför CO och uppringning',
    ],
    knowBefore: [
      'Prisvärt och sympatiskt — erkänn det. Skillnaden ligger i brandfokus och CO.',
    ],
    sources: [
      { label: 'larmify.se (officiell)', url: 'https://www.larmify.se', kind: 'official' },
      { label: 'hemlarmsofferten.se — Larmify (extern)', url: 'https://hemlarmsofferten.se/larmbolag/larmify/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'larmgiganten',
    name: 'Larmgiganten',
    category: 'brand',
    keywords: ['larmgiganten', 'hemlarm', 'brandlarm'],
    summary:
      'Hemlarmsleverantör med hyrmodell. Officiell prisinfo är sparsam — externa jämförelser anger från 299 kr/mån med hög startavgift.',
    target: 'Villaägare och hushåll som vill ha installerat hemlarm.',
    includes: [
      'Komplett hemlarm med larmcentral (enligt extern jämförelse)',
      'Brandvarnare kan ingå som komponent',
    ],
    price: 'Inte offentligt publicerat tydligt — extern jämförelse anger från 299 kr/mån och startavgift ca 9 990 kr (overifierat)',
    priceVerified: false,
    binding: '12 månaders bindningstid enligt extern jämförelse (overifierat).',
    strengths: [
      'Komplett hemlarmslösning med larmcentral',
    ],
    limitations: [
      'Hög rapporterad startavgift (ca 9 990 kr enligt extern källa)',
      'Brand är komponent i hemlarm — inte fristående',
    ],
    unverified: [
      'Samtliga priser och villkor — kontrollera larmgiganten.se direkt',
      'Kolmonoxid, ägande av utrustning, uppsägningstid',
    ],
    questions: [
      'Vad betalade du i startavgift — och vad står det om bindning i ditt avtal?',
    ],
    compare: [
      'Rapporterad startavgift + månadspris mot Brandkollens kampanj (0 kr start, 199 kr/mån) — men verifiera kundens faktiska avtal först',
    ],
    knowBefore: [
      'Tunt offentligt underlag — låt kunden berätta sitt pris och sina villkor innan du jämför.',
    ],
    sources: [
      { label: 'krimradar.se — alternativ/jämförelse (extern)', url: 'https://krimradar.se/alternativ/larmgiganten/', kind: 'external' },
    ],
    checked: CHECKED,
  },

  /* ===================== BOLAGSBEVAKNING & FÖRETAGSSKYDD ===================== */
  {
    id: 'uc-hall-koll',
    name: 'UC Håll Koll',
    category: 'bolag',
    keywords: ['uc', 'håll koll', 'bolagskapning', 'bolagsbevakning', 'företag', 'organisationsnummer'],
    summary:
      'UC:s bevakningstjänst mot bolagskapning: full insyn i vad som är registrerat på företaget och aviseringar vid ändringar (styrelse, firmatecknare, rating, betalningsanmärkningar m.m.).',
    target: 'Företagare som vill skydda sitt bolag mot kapning.',
    includes: [
      'Bevakning av företagsnamn/adress, aktiekapital, status (konkurs/fusion), moms- och F-skatt',
      'Kreditbetyg/rating, betalningsanmärkningar och skuldsaldo',
      'Styrelsemedlemmar, revisor, firmatecknare',
      'Aviseringar vid ändringar',
    ],
    price: 'Small 2 495 kr/år exkl. moms · Medium 3 995 kr/år · Large 5 995 kr/år (officiell sida)',
    priceVerified: true,
    binding: 'Årsabonnemang — kontrollera förnyelse- och uppsägningsvillkor.',
    strengths: [
      'UC:s egen data — stark registerkälla',
      'Tydliga paketpriser publicerade öppet',
      'Fokus just på bolagskapning',
    ],
    limitations: [
      'Bevakning och avisering — det är kunden själv som måste agera på larmet',
    ],
    unverified: [
      'Om personlig hjälp/assistans ingår vid misstänkt kapning, eller bara aviseringar',
      'Antal användare/företag per paket',
    ],
    questions: [
      'Får du bara aviseringar — eller någon som hjälper dig agera när något händer?',
      'Vilket paket har du, och vad bevakar det egentligen?',
    ],
    compare: [
      'Aviseringstjänst (2 495–5 995 kr/år exkl. moms) mot Bolagskollens innehåll — jämför exkl./inkl. moms och vad hjälpen omfattar',
    ],
    knowBefore: [
      'UC är trovärdig källa — deras svaga punkt är vad som händer EFTER larmet.',
    ],
    sources: [
      { label: 'uc.se — Håll koll (officiell)', url: 'https://www.uc.se/hall-koll', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'uc-direkt',
    name: 'UC Direkt',
    category: 'bolag',
    keywords: ['uc direkt', 'uc', 'kreditupplysning', 'företagsupplysning', 'bevakning'],
    summary:
      'UC:s kreditupplysnings- och bevakningsverktyg för företag: ett antal kreditupplysningar per år plus bevakning av kunder, leverantörer och konkurrenter.',
    target: 'Företag som tar kreditupplysningar löpande och vill bevaka affärspartners.',
    includes: [
      'Medium: 15 upplysningar + bevakning — 2 995 kr/år exkl. moms',
      'Large: 25 upplysningar + bevakning — 3 495 kr/år exkl. moms',
      'Realtidsbevakning av företag med aviseringar vid riskförändringar',
    ],
    price: '2 995–3 495 kr/år exkl. moms (via återförsäljarlistning — kontrollera uc.se)',
    priceVerified: false,
    binding: '12 månader, förnyas automatiskt — UC notifierar 30 dagar före förnyelse.',
    strengths: [
      'Kombinerar kreditupplysningar med bevakning',
      'Tydliga årspaket',
    ],
    limitations: [
      'Det är ett kreditupplysningsverktyg — bevakningen är av affärspartners risk, inte ett kapningsskydd för det egna bolaget',
      'Automatisk förnyelse — kunden kan vara bunden utan att tänka på det',
    ],
    unverified: [
      'Om eget bolag kan bevakas mot kapning i samma paket',
    ],
    questions: [
      'Använder du det för att kolla kunder — eller för att skydda ditt eget bolag?',
      'Vet du att det förnyas automatiskt varje år?',
    ],
    compare: [
      'Kreditverktyg för andras bolag mot bevakning av det egna bolaget (kapningsskydd)',
    ],
    knowBefore: [
      'Kunder blandar ofta ihop "jag kan kolla andra" med "jag är skyddad själv" — det är olika saker.',
    ],
    sources: [
      { label: 'allabolag.se — UC Direkt (återförsäljarlistning)', url: 'https://www.allabolag.se/produkter/ucdirekt', kind: 'external' },
      { label: 'uc.se (officiell)', url: 'https://www.uc.se', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'creditsafe',
    name: 'Creditsafe',
    category: 'bolag',
    keywords: ['creditsafe', 'kreditupplysning', 'företagsbevakning', 'kreditbevakning'],
    summary:
      'Global kreditupplysningsjätte med företagsdata på hundratals miljoner bolag, bevakningslistor och realtidslarm. Priser i Sverige är offertbaserade.',
    target: 'Företag med kreditbedömning och bevakning av kunder/leverantörer, ofta större organisationer.',
    includes: [
      'Företags- och kreditinformation globalt (430+ miljoner bolag enligt extern källa)',
      'Bevakningsportföljer med realtidslarm vid förändringar',
      'API och integrationer (CRM m.m.)',
      'Även konsument-ID-skydd enligt jämförelsesida (från 99 kr/mån — overifierat)',
    ],
    price: 'Företag: offert krävs / inte offentligt publicerat. Konsument-ID-skydd från 99 kr/mån enligt jämförelsesida (overifierat)',
    priceVerified: false,
    binding: 'Offertbaserat — kontrollera avtalet.',
    strengths: [
      'Enorm datatäckning internationellt',
      'Kraftfulla bevaknings- och API-funktioner för företag',
    ],
    limitations: [
      'Pris inte offentligt — svårt för kunden att jämföra',
      'Verktyg för att bevaka ANDRA bolag snarare än kapningsskydd för det egna',
    ],
    unverified: [
      'Svensk prissättning och minsta paket',
      'Om assistans vid bolagskapning ingår',
      'Konsumenttjänstens faktiska omfattning i Sverige',
    ],
    questions: [
      'Vad betalar du — och bevakar det ditt eget org.nr, eller dina kunder?',
      'Ingår någon hjälp om just ditt bolag kapas?',
    ],
    compare: [
      'Offertbaserat kreditverktyg mot Bolagskollens paket — jämför vad som bevakar det egna bolaget och vad hjälpen vid händelse innehåller',
    ],
    knowBefore: [
      'Creditsafe-kunder är ofta företag med kreditflöden — deras behov (bevaka kunder) skiljer sig från kapningsskydd.',
    ],
    sources: [
      { label: 'creditsafe.se (officiell)', url: 'https://www.creditsafe.com/se/sv.html', kind: 'official' },
      { label: 'idskydd.ai — Creditsafe (extern)', url: 'https://idskydd.ai/tjanster/creditsafe', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'dun-bradstreet',
    name: 'Dun & Bradstreet (Min Upplysning, tid. Bisnode)',
    category: 'bolag',
    keywords: ['dun & bradstreet', 'bisnode', 'min upplysning', 'företagsbevakning', 'kreditupplysning'],
    summary:
      'Före detta Bisnode. Tjänsten Min Upplysning erbjuder företagsbevakning: upp till 10 valfria aktiebolag bevakas mot händelser hos Bolagsverket och SCB:s företagsregister.',
    target: 'Företagare och privatpersoner som vill bevaka bolag de är engagerade i.',
    includes: [
      'Företagsbevakning: upp till 10 aktiebolag, notiser vid händelser hos Bolagsverket/SCB',
      'Bevakning av styrelse, firmatecknare, betalningsanmärkningar, skuldsaldo, rating m.m.',
      'ID-bevakning som tilläggstjänst för privatpersoner',
      'Kostnadsfri egen kreditupplysning',
    ],
    price: 'Företagsbevakning 2 995 kr/år (officiell sida)',
    priceVerified: true,
    binding: 'Årsvis — kontrollera förnyelsevillkor.',
    strengths: [
      'Tydligt årspris, upp till 10 bolag',
      'Bevakar Bolagsverket + SCB — rätt register för kapningsspår',
      'Lång historik (Bisnode-arv)',
    ],
    limitations: [
      'Aviseringar — kunden agerar själv på larmet',
    ],
    unverified: [
      'Om personlig assistans vid misstänkt kapning ingår',
      'Antal användare per abonnemang',
    ],
    questions: [
      'Vem hjälper dig om du faktiskt får ett larm om styrelseändring?',
      'Bevakar du upp till 10 bolag — eller bara ditt eget?',
    ],
    compare: [
      '2 995 kr/år för aviseringar mot Bolagskollens innehåll — jämför vad som händer efter larmet',
    ],
    knowBefore: [
      'Många känner igen "Bisnode" men inte "Dun & Bradstreet" — samma bolag.',
    ],
    sources: [
      { label: 'minupplysning.se — tjänster (officiell)', url: 'https://www.minupplysning.se/Om/Tjanster', kind: 'official' },
      { label: 'bisnode.se — Min Upplysning (officiell)', url: 'https://www.bisnode.se/produkter-och-tjanster/min-upplysning/', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'syna',
    name: 'Syna (UC)',
    category: 'bolag',
    keywords: ['syna', 'uc', 'kreditupplysning', 'företagsupplysning', 'bevakning'],
    summary:
      'UC:s varumärke för företagsupplysning och marknadsinformation: kreditupplysningar styckvis eller i abonnemang samt bevakning av kunder och affärspartners.',
    target: 'Företag som behöver kreditupplysningar och registerdata löpande.',
    includes: [
      'Kreditupplysningar på företag och personer',
      'Bevakning av kunder, leverantörer och partners',
      'Registervård och marknadsurval',
    ],
    price: 'Abonnemang från 349 kr/mån enligt extern jämförelse — kontrollera syna.se',
    priceVerified: false,
    binding: 'Kontrollera — abonnemangsform varierar.',
    strengths: [
      'Bygger på UC:s data',
      'Flexibelt: styckvis eller abonnemang',
      'Lång erfarenhet (grundat 1947 enligt egen text)',
    ],
    limitations: [
      'Kreditupplysningsverktyg — bevakningen riktar sig mot affärspartners, inte kapningsskydd för eget bolag',
    ],
    unverified: [
      'Aktuell prislista och paketinnehåll (officiell prislista ej funnen i snabbkoll)',
      'Om eget-bolagsbevakning mot kapning ingår',
    ],
    questions: [
      'Använder du Syna för att kolla andra — eller för att skydda ditt eget org.nr?',
    ],
    compare: [
      'Upplysningsverktyg från 349 kr/mån (extern källa) mot dedikerad bolagsbevakning med hjälp vid händelse',
    ],
    knowBefore: [
      'Syna = UC. Kunden kan ha både Syna och UC utan att veta att det är samma koncern.',
    ],
    sources: [
      { label: 'syna.se (officiell)', url: 'https://www.syna.se', kind: 'official' },
      { label: 'saasverket.se — jämförelse (extern)', url: 'https://saasverket.se/inkasso/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'alltid-id',
    name: 'Alltid-ID',
    category: 'bolag',
    keywords: ['alltid-id', 'alltid id', 'alltid', 'bolagsbevakning', 'id-bevakning', 'brandlarm'],
    summary:
      'Svensk bevakningsaktör med identitetsbevakning via TRE upplysningsbolag (Bisnode, Creditsafe och Valitive) samt bolagsbevakning och brandlarm (AlltiD Trygg). Hjälp att bestrida krav vid tvist.',
    target: 'Privatpersoner och företag — säljs mycket via telefon.',
    includes: [
      'ID-bevakning via Bisnode, Creditsafe och Valitive (tre källor — brett)',
      'Bolagsbevakning: betalningsanmärkningar, skuldsaldo, rating, F-skatt, styrelse-/revisors-/firmatecknarförändringar, bokslut, konkursförvaltare, varningssignaler',
      'Hjälp och råd vid tvist: informerar och hjälper att bestrida krav',
      'Även brandlarm (AlltiD Trygg)',
    ],
    price: 'Inte offentligt publicerat — kundomdömen nämner 99–349 kr/mån (overifierat, extern källa)',
    priceVerified: false,
    binding: 'Kundomdömen rapporterar 12 månaders bindningstid och upplevda oklarheter vid tecknande — kontrollera alltid kundens avtal (extern källa, overifierat).',
    strengths: [
      'Bevakning via tre upplysningsbolag — bredast av de granskade',
      'Hjälper kunden bestrida krav vid kapning',
      'Samlad produktfamilj (ID, bolag, brand)',
    ],
    limitations: [
      'Pris publiceras inte öppet',
      'Trustpilot-omdömen (extern källa) nämner bindningstid och försäljningssätt som återkommande klagomål — utgångsläge för frågor, inte fakta att slå i bordet med',
    ],
    unverified: [
      'Aktuellt pris och bindningstid — kontrollera avtalet',
      'Exakt vad "hjälp att bestrida" omfattar (juridik, ersättning)',
    ],
    questions: [
      'Vad betalar du per månad — och står det samma i avtalet som du fick höra i telefon?',
      'Hur lång bindningstid har du?',
      'Vilka upplysningsbolag bevakar din tjänst?',
    ],
    compare: [
      'Tre bevakningskällor är starkt — jämförelsen handlar om pris, villkor och vad som ingår i hjälpen',
    ],
    knowBefore: [
      'Alltid-ID är den mest lika konkurrenten — sälj aldrig mot dem med påståenden, bara med verifierade skillnader och kundens eget avtal.',
    ],
    sources: [
      { label: 'alltid-id.se — kundservice/FAQ (officiell)', url: 'https://www.alltid-id.se/kundservice', kind: 'official' },
      { label: 'Trustpilot — Alltid Id (extern)', url: 'https://se.trustpilot.com/review/alltid-id.se', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'bevakia',
    name: 'Bevakia',
    category: 'bolag',
    keywords: ['bevakia', 'bolagsbevakning', 'företagsbevakning'],
    summary:
      'Bevakia AB finns registrerat (Kista, del av FB Säkerhetstjänster AB), men produkt- och prisinformation kunde inte verifieras offentligt vid genomgången.',
    target: 'Okänt — underlag saknas.',
    includes: [],
    price: 'Inte offentligt publicerat / ej verifierat',
    priceVerified: false,
    binding: 'Okänt — kontrollera kundens avtal.',
    strengths: [],
    limitations: [],
    unverified: [
      'Hela produktinnehållet: vad som bevakas, priser, villkor och assistans — kontrollera direkt med bolaget eller kundens avtal innan någon jämförelse görs',
    ],
    questions: [
      'Kan du beskriva vad din Bevakia-tjänst gör — vad får du för aviseringar?',
      'Vad betalar du, och vad står i avtalet?',
    ],
    compare: [
      'Ingen jämförelse bör göras förrän innehållet är verifierat — markera detta i samtalet som ärlighet',
    ],
    knowBefore: [
      'Säg inte att tjänsten saknar något — underlaget är för tunt. Låt kunden berätta.',
    ],
    sources: [
      { label: 'allabolag.se — Bevakia AB (extern)', url: 'https://www.allabolag.se/befattningshavare/bevakia-ab/kista/bevakningsf%C3%B6retag/2KGWNAXI5YCZJ', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'riksskydd',
    name: 'Riksskydd',
    category: 'id-skydd',
    keywords: ['riksskydd', 'id-skydd', 'hemligadress', 'kreditbevakning'],
    summary:
      'ID-skydd med kreditbevakning i tre nivåer (Bas, Plus, Premium) samt sidotjänsten HemligAdress som tar bort uppgifter från personsöksajter.',
    target: 'Privatpersoner; HemligAdress riktar sig till den som vill minska sin exponering på personsöksajter.',
    includes: [
      'Realtidsbevakning med sms-larm vid kreditupplysning eller ändrade uppgifter (Plus/Premium)',
      'Spärrservice 24/7 och personlig handläggare vid bedrägeri',
      'Adressövervakning och kreditkoll (Plus)',
      'HemligAdress: radering från Hitta.se, Eniro, Ratsit, Mrkoll m.fl. (69 kr/mån, separat tjänst)',
    ],
    price: 'Bas fr. 99 kr/mån · Plus fr. 139 kr/mån · Premium fr. 239 kr/mån · HemligAdress 69 kr/mån (riksskydd.se)',
    priceVerified: true,
    binding:
      '12 månaders avtalsperiod på Bas/Plus/Premium enligt företagets sida; larmpoolen anger 3 mån uppsägning på Bas. HemligAdress utan bindningstid.',
    strengths: [
      'Tre tydliga prisnivåer plus separat adressskydd',
      'Spärrservice dygnet runt och sms-larm i realtid',
      'Ingen självrisk på Plus-nivån enligt företagets sida',
    ],
    limitations: [
      '12 månaders avtalsperiod på huvudtjänsterna (företagets egen prissida: "Period 12 månader")',
      'HemligAdress är en separat tjänst — ingår inte i ID-skyddsnivåerna Bas/Plus',
    ],
    unverified: [
      'Exakt vilka kreditupplysningsbolag som bevakas framgår inte av den publika sidan',
      'I Riksskydds egen jämförelse mot SkimSafe anges att kortbedrägerier inte bestrids — egen marknadsföring, ej oberoende verifierat',
    ],
    questions: [
      'Vilken nivå har du — Bas, Plus eller Premium?',
      'Får du sms-larm samma sekund som en kreditupplysning tas?',
      'Har du HemligAdress också, eller bara bevakningen?',
      'Hur lång avtalsperiod återstår på ditt avtal?',
    ],
    compare: [
      'Jämför nivå mot nivå: Plus (139 kr/mån) mot Konsumentkollen (149 kr/mån) — vad ingår i respektive?',
      'Kolla om kundens avtal är bundet 12 månader — påverkar när ett byte är möjligt',
      'Undersök om spärrtjänsten även omfattar betal-/kreditkort och mobilabonnemang',
    ],
    knowBefore: [
      'Nämns ofta i telefonförsäljning — finns med i Grunden-manusets motfråga',
      'Tre nivåer + separat HemligAdress gör att "Riksskydd" kan betyda mycket olika skydd',
      'Fråga alltid vilken nivå kunden har innan du jämför innehåll',
    ],
    sources: [
      { label: 'Riksskydd — ID-skydd (priser & villkor)', url: 'https://riksskydd.se/id-skydd/', kind: 'official' },
      { label: 'Larmpoolen — ID-skydd: behövs det, och vad kostar kreditbevakning?', url: 'https://larmpoolen.se/guider/id-skydd', kind: 'external' },
      { label: 'BudgetDoktorn — Riksskydd omdöme 2026', url: 'https://budgetdoktorn.com/recensioner/riksskydd-omdome/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'sinfrid',
    name: 'Sinfrid',
    category: 'id-skydd',
    keywords: ['sinfrid', 'id-bevakning', 'bedrägeriskydd', 'sgbab'],
    summary:
      'Bedrägeriskydd med ID-Bevakning, kreditskydd och ID-stöldförsäkring — även Bolagsskydd för företag. Varumärke under Scandinavian Good Business AB (SGBAB).',
    target: 'Privatpersoner (singel/duo/familj) och företag; säljer bl.a. via dörrförsäljning och offentliga platser.',
    includes: [
      'ID-Bevakning med kreditskydd och kreditanalys',
      'ID-stöldförsäkring upp till 200 000 kr samt dark web-bevekning (Bedrägeriskydd-paketet)',
      'Juridisk experthjälp och spärrservice 24/7 (Premium Familj)',
      'Antiskimming-kort vid vissa erbjudanden',
    ],
    price:
      'ID-Bevakning: Singel 179 · Duo 239 · Familj 308 kr/mån ord. pris (kampanj 109/159/209 kr/mån) — sinfrid.se. Bedrägeriskydd: Singel 179 (ord. 229) · Duo 239 (ord. 319) kr/mån',
    priceVerified: true,
    binding:
      '12 månader på ID-Bevakning-paketen; 30 dagars ångerrätt på vissa erbjudanden (smartsenior23), 14 dagar på andra (stepler-kop2) — villkoren varierar mellan kampanjer.',
    strengths: [
      'ID-stöldförsäkring som ersätter förluster (upp till 200 000 kr)',
      'Familjepaket för 3–5 användare',
      'Erbjuder även Bolagsskydd för företag (från 199–699 kr/mån)',
    ],
    limitations: [
      '12 månaders avtalsperiod på huvudpaketen (företagets egna sidor)',
      'Priser och ångerrätt skiljer mellan kampanjer — kundens avtal måste verifieras individuellt',
      'UNT rapporterade 2026-10 om många anmälningar och kunder som upplevt sig bundna efter "gratis provperiod" (extern källa)',
    ],
    unverified: [
      'Kampanjprisernas giltighet och exakt kampanjperiod',
      'Vilka kreditupplysningsbolag som bevakas i praktiken',
    ],
    questions: [
      'Tecknades ditt avtal via dörrförsäljning eller telefon?',
      'Betalar du kampanj- eller ordinariepris — och vet du när kampanjen tar slut?',
      'Har du 14 eller 30 dagars ångerrätt i ditt avtal?',
      'Ingår juridisk hjälp i just ditt paket, eller bara på Familj-nivån?',
    ],
    compare: [
      'Sinfrid Singel 179 kr/mån mot Konsumentkollen 149 kr/mån — jämför vad som ingår',
      'Sinfrid har ID-stöldförsäkring som ersättningsmoment — jämför mot ViPos löfte om assistans utan självrisk',
      'Kolla bindningstiden: Sinfrid 12 månader — när löper kundens avtal ut?',
    ],
    knowBefore: [
      'Finns med i Grunden-manusets motfråga — kunder kan nämna namnet',
      'Varumärke under Scandinavian Good Business AB; säljs bl.a. via dörrförsäljning',
      'Medierapportering om anmälningar finns — använd aldrig som påstående i samtal, men var förberedd om kunden själv lyfter det',
    ],
    sources: [
      { label: 'Sinfrid — ID-Bevakning Premium (priser)', url: 'https://sinfrid.se/home/', kind: 'official' },
      { label: 'Sinfrid — Bedrägeriskydd med ID-stöldförsäkring', url: 'https://sinfrid.se/stepler-kop2/', kind: 'official' },
      { label: 'UNT — "Klara-Linn sa ja till gratis provperiod – blev bunden i två år"', url: 'https://www.unt.se/nyheter/uppsala/artikel/sa-ja-till-bedrageriskydd-kanner-sig-lurad/lzdpyo2r', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'keycode',
    name: 'Key Code Security',
    category: 'id-skydd',
    keywords: ['keycode', 'key code', 'spärrtjänst', 'kortskydd', 'nyckelbrickan'],
    summary:
      'Göteborgsbaserat säkerhetsföretag (grundat 1983) med spärrtjänst för kort/ID-handlingar, ID-bevakning av personuppgifter i offentliga register och kortskydd — för både privatpersoner och företag.',
    target: 'Privatpersoner och företag; starkt fokus på företagsbevakning på den publika sajten.',
    includes: [
      'Spärrtjänst: spärra kort och ID-handlingar med ett samtal, dygnet runt (020-900 900)',
      'ID-bevakning: sms/e-post när personuppgifter ändras i offentliga register',
      'Enligt äldre företagsinformation (2015): bevakning av stora mobiloperatörer mot abonnemangskapning',
      'Företag: bevakning av bolagsuppgifter + juridisk hjälp upp till 100 000 kr',
    ],
    price: 'Inte offentligt publicerat — offert krävs',
    priceVerified: false,
    binding: 'Ej offentligt publicerat.',
    strengths: [
      'Lång historik — verksamma sedan 1983, eget spärrnummer dygnet runt',
      'Ett-samtals-spärr av samtliga kort och ID-handlingar',
      'Bevakar enligt egen uppgift även mobiloperatörer (vanlig kapningsväg)',
    ],
    limitations: [
      'Priser för privatpersoner publiceras inte öppet — svårt att jämföra kostnad utan att kontakta dem',
      'Företagsfokus på sajten; privatpersonserbjudandet är mindre tydligt dokumenterat',
    ],
    unverified: [
      'Aktuella privatpriser och bindningstider',
      'Exakt vilka register som bevakas idag (den detaljerade beskrivningen är från 2015)',
    ],
    questions: [
      'Har du Keycodes spärrtjänst, ID-bevakning eller båda?',
      'Får du ett sms samma dag som någon tar en kreditupplysning på dig?',
      'Vet du vad tjänsten kostar per månad och när avtalet löper ut?',
    ],
    compare: [
      'Kostnaden är sällan känd hos kunden — be dem kolla fakturan innan prisjämförelse',
      'Jämför bevakningsbredden: bevakar avtalet även mobilabonnemang och betalkort, som Konsumentkollen?',
    ],
    knowBefore: [
      'Nämns i Grunden-manusets motfråga ("keycode")',
      'Om kunden har Keycode: fråga vilket av paketen — spärrtjänst och bevakning är olika produkter',
      'Erbjuder företagspaket — relevant även i Bolagskollen-samtal',
    ],
    sources: [
      { label: 'Key Code Security — Företag/hem', url: 'https://keycode.se/', kind: 'official' },
      { label: 'Key Code — Säkerhetsguide (bedrägerispärr)', url: 'https://keycode.se/sakerhetsguide/', kind: 'official' },
      { label: 'Cision News — "Id-skydd, så fungerar det" (2015)', url: 'https://news.cision.com/se/key-code/r/id-skydd--sa-fungerar-det,c9958286', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'sst',
    name: 'Svensk Säkerhetstjänst (SST)',
    category: 'id-skydd',
    keywords: ['svensk säkerhetstjänst', 'sst', 'id-bevakning', 'nyckelbricka'],
    summary:
      'ID-Bevakning i tre nivåer (BAS, PLUS, KOMPLETT) med kreditbevakning, sms-larm i realtid och spärrtjänst 24/7 — samt nyckelbricka och skyddskort. Verksamma sedan 1956.',
    target: 'Privatpersoner; kampanjavtal riktas bl.a. till HSB-medlemmar och seniorer.',
    includes: [
      'Kreditbevakning med rapportering i realtid (sms & e-post)',
      'Rådgivning dygnet runt vid brott',
      'Spärrtjänst 24/7 (från PLUS-nivån)',
      'RFID-skyddskort och ID-brickor (KOMPLETT)',
    ],
    price: 'BAS 99 kr/mån · PLUS 129 kr/mån · KOMPLETT 199 kr/mån (sst.se); HSB-kampanj: 99/169/229 kr/mån för 1/2/3–5 pers',
    priceVerified: true,
    binding:
      'Varierar per erbjudande: HSB-avtalet har 12 mån bindning (ingen uppsägningstid därefter, ingen automatisk prishöjning); seniorerbjudandet anger "ingen bindningstid". Aviavgift 29 kr vid månadsfaktura.',
    strengths: [
      'Mycket lång historik — sedan 1956, startade i samarbete med polisen',
      'Tre tydliga nivåer med publicerade priser',
      'Spärrtjänst 24/7 ingår redan från PLUS',
    ],
    limitations: [
      'Kampanjavtal (t.ex. HSB) har 12 månaders bindningstid enligt företagets egen villkorstext',
      'Aviavgift 29 kr tillkommer vid månadsfaktura (autogiro undviker den)',
    ],
    unverified: [
      'Vilka kreditupplysningsbolag som bevakas — sajten anger bara "de största aktörerna i Sverige"',
    ],
    questions: [
      'Vilken nivå har du — BAS, PLUS eller KOMPLETT?',
      'Är ditt avtal ett kampanjavtal (t.ex. via HSB) med 12 månaders bindning?',
      'Får du larm per sms i samma stund som en kreditupplysning tas?',
    ],
    compare: [
      'PLUS 129 kr/mån mot Konsumentkollen 149 kr/mån — jämför spärrtjänstens omfattning (kort, mobil)',
      'Fråga om bindningstiden på kundens kampanjavtal — påverkar när byte kan ske',
    ],
    knowBefore: [
      'Nämns i Grunden-manusets motfråga ("svensk säkerhetstjänst")',
      'Olika erbjudanden har olika villkor — fråga alltid vilket avtal kunden faktiskt har',
      'Säljer även nyckelbricka och skyddskort separat — kunden kan ha produkt utan bevakning',
    ],
    sources: [
      { label: 'SST — ID-Bevakning (nivåer & priser)', url: 'https://sst.se/vara-tjanster/id-bevakning-info', kind: 'official' },
      { label: 'SST — HSB-erbjudande (villkor)', url: 'https://sst.se/hsb', kind: 'official' },
      { label: 'SST — Frågor & svar', url: 'https://sst.se/kundservice/fragor-och-svar', kind: 'official' },
    ],
    checked: CHECKED,
  },
  {
    id: 'forebygg',
    name: 'Förebygg',
    category: 'bolag',
    keywords: ['förebygg', 'bolagsbevakning', 'id-skydd företag', 'kreditupplysning företag'],
    summary:
      'Bolagsbevakning som larmar i realtid vid förändringar (betalningsanmärkningar, styrelseförändringar, bokslut m.m.) — med personligt ID-skydd för användarna via tre kreditupplysningsbolag.',
    target: 'Företagare som vill bevaka eget bolag, kunder och leverantörer — plus skydda sig själva och medarbetare.',
    includes: [
      'Bevakning av samtliga egna bolagsengagemang + 10–50 externa företag',
      'Obegränsat antal kreditupplysningar, larm i realtid',
      'Personlig ID-bevakning via Dun & Bradstreet, Creditsafe och Valitive',
      'Spärrservice 24/7 och assistans vid kapning',
    ],
    price: 'Bolagsbevakning Enkel 595 kr/mån · Plus fr. 995 kr/mån (forebygg.se); ID-Skydd separat 159–299 kr/mån',
    priceVerified: true,
    binding: '"Testa kostnadsfritt" och öppet köp marknadsförs; detaljerade uppsägningstider framgår inte öppet.',
    strengths: [
      'Tre kreditupplysningskällor (D&B, Creditsafe, Valitive) — ovanligt brett',
      'Kombinerar bolagsbevakning med personligt ID-skydd för användarna',
      'Publicerade månadspriser — ovanligt transparent i företagssegmentet',
    ],
    limitations: [
      'Priset styrs av antal användare (595–995 kr/mån för 3–5 användare)',
      'Enkel-nivån bevakar max 10 externa företag',
    ],
    unverified: [
      'Exakta uppsägnings- och bindningsvillkor publiceras inte öppet',
    ],
    questions: [
      'Hur många externa bolag bevakar du idag — kunder och leverantörer?',
      'Får du larm vid styrelseförändringar och betalningsanmärkningar i realtid?',
      'Ingår personligt ID-skydd för dig själv, eller bara bolagsbevakning?',
    ],
    compare: [
      'Paketerar bolagsbevakning + personligt ID-skydd — relevant om kunden jämför med Bolagskollen',
      'Jämför antal bevakade externa bolag och vilka kreditkällor som ingår',
    ],
    knowBefore: [
      'Kan nämnas som "bolagsbevakning" utan att kunden minns namnet — fråga efter Förebygg',
      'Stark på kombinationen bolag + person — ha koll på vad Bolagskollen faktiskt omfattar innan jämförelse',
    ],
    sources: [
      { label: 'Förebygg — Bolagsbevakning (priser & innehåll)', url: 'https://forebygg.se/bolagsbevakning/', kind: 'official' },
      { label: 'VKB Retail — Bolagsbevakning Plus (återförsäljare)', url: 'https://retail.vkb.se/bolagsbevakning/', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'kreddy',
    name: 'Kreddy (Lendo)',
    category: 'id-skydd',
    keywords: ['kreddy', 'lendo', 'kreditbetyg', 'uc id-skydd', 'app'],
    summary:
      'Gratis app från Lendo för kreditbetyg och låneöversikt — med UC:s ID-skydd som betald tilläggstjänst (ersättning upp till 200 000 kr + rättsskydd upp till 500 000 kr).',
    target: 'Privatpersoner som vill se sitt kreditbetyg gratis och kan lägga till ID-skydd.',
    includes: [
      'Gratis: UC-kreditbetyg, översikt över lån och krediter i appen',
      'Tillägg: UC ID-skydd — bevakning av kreditupplysningar och identitetshändelser',
      'Ersättning upp till 200 000 kr vid ID-kapning + rättsskydd upp till 500 000 kr (enligt Kreddys egen sida)',
      'Telefonassistans dygnet runt vid misstänkt identitetsintrång',
    ],
    price: 'Appen gratis · UC ID-skydd som tillägg 79 kr/mån (App Store) — extern guide anger 49–79 kr/mån',
    priceVerified: true,
    binding: 'Prenumeration via Apple/Google-konto; första månaden gratis enligt Kreddys sida.',
    strengths: [
      'Gratis kreditbetyg och låneöversikt sänker tröskeln — kunden kanske redan har appen',
      'Ersättningsnivåer dokumenterade (200 000 kr + 500 000 kr rättsskydd)',
    ],
    limitations: [
      'ID-skyddet är UCs tjänst via appen — inte en fristående bevakningstjänst',
      'Bevakningen sker i appen — inget nämnt om sms-larm i realtid på de publika sidorna',
    ],
    unverified: [
      'Exakt pris varierar mellan källor (49–79 kr/mån) — be kunden kolla sin prenumeration',
      'Hur snabbt larm når användaren jämfört med sms i realtid',
    ],
    questions: [
      'Har du bara gratisfunktionerna i Kreddy, eller betalar du för ID-skyddet?',
      'Får du ett larm samma sekund som någon tar en kreditupplysning — eller ser du det först i appen?',
      'Vet du vilken ersättning som gäller om du faktiskt blir kapad?',
    ],
    compare: [
      'Kreddys styrka är gratis kreditbetyg — men fråga om larmvägen (app-notis vs sms i realtid)',
      'Jämför ersättningsnivåerna 200 000/500 000 kr mot vad Konsumentkollen erbjuder i praktiken',
    ],
    knowBefore: [
      'Kunder kan säga "jag har Kreddy" och mena gratisappen — då har de inget ID-skydd alls',
      'ID-skyddet är UCs tjänst — samma bevakningskälla som UC ID-Skydd direkt',
    ],
    sources: [
      { label: 'Kreddy — Så skyddar du dig mot id-kapning', url: 'https://www.kreddy.se/artiklar/sa-skyddar-du-dig-mot-id-kapning', kind: 'official' },
      { label: 'App Store — Kreddy (Lendo AB, pris 79 kr)', url: 'https://apps.apple.com/se/app/kreddy/id1194955165', kind: 'external' },
    ],
    checked: CHECKED,
  },
  {
    id: 'verisure-idskydd',
    name: 'Verisure ID-skydd',
    category: 'id-skydd',
    keywords: ['verisure', 'id-skydd', 'larm', 'ingår'],
    summary:
      'ID-skydd som ingår utan extra kostnad i Verisures larmpaket — kreditövervakning och identitetslarm för befintliga larmkunder.',
    target: 'Befintliga Verisure-larmkunder; kan inte tecknas separat.',
    includes: [
      'Kreditövervakning och identitetslarm (enligt oberoende recensioner)',
      'Ingår i larmpaketet utan extra kostnad',
    ],
    price: 'Ingår i larmpaketet enligt externa recensioner — säljs inte separat; ej verifierat mot Verisures egen sida',
    priceVerified: false,
    binding: 'Följer larmabonnemangets villkor (3 mån uppsägning enligt externa källor).',
    strengths: [
      'Ingen extra kostnad för den som redan har Verisure-larm',
      'Ett företag att förhålla sig till för både larm och ID-skydd',
    ],
    limitations: [
      'Kan inte tecknas utan larmabonnemang — ID-skyddet är en bifogad tjänst',
      'Saknar dark web-scanning enligt oberoende jämförelse (idskydd.ai) — ej verifierat mot Verisures egen sida',
    ],
    unverified: [
      'Exakt omfattning av bevakningen — Verisure publicerar ingen separat produktsida för ID-skyddet',
      'Larmväg och svarstider för ID-larmen',
    ],
    questions: [
      'Har du aktiverat ID-skyddet i ditt Verisure-abonnemang — eller bara larmet?',
      'Får du något larm om någon tar en kreditupplysning på dig?',
      'Vad händer om du blir ID-kapad — finns det hjälp att få, eller bara en varning?',
    ],
    compare: [
      'ID-skyddet är ett gratis tillägg i larmet — jämför vad en dedikerad bevakning ger utöver grundlarmet',
      'Fråga om hjälpen EFTER ett bedrägeri — det är där skillnaderna brukar synas',
    ],
    knowBefore: [
      'Kunden kan tro att de har "full ID-skydd" via Verisure — det är ett grundläggande tillägg, inte en dedikerad tjänst',
      'Säg aldrig att det saknar funktioner utan att fråga vad kunden faktiskt har aktiverat',
    ],
    sources: [
      { label: 'idskydd.ai — Verisure ID-skydd recension 2026', url: 'https://idskydd.ai/tjanster/verisure-idskydd', kind: 'external' },
      { label: 'idskydd.ai — Jämför ID-skydd 2026', url: 'https://idskydd.ai/jamfor', kind: 'external' },
    ],
    checked: CHECKED,
  },
];

export function searchCompetitors(query: string, category: CompetitorCategory | 'alla'): Competitor[] {
  const q = query.trim().toLowerCase();
  return COMPETITORS.filter((c) => {
    if (category !== 'alla' && c.category !== category) return false;
    if (!q) return true;
    const hay = [c.name, c.summary, c.target, ...c.keywords, ...c.includes].join(' ').toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}
