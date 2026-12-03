/* ------------------------------------------------------------------ *
 * Power Phrases 2.0 — bibliotek med formuleringar för säljsamtal.
 *
 * Allmän information om ID-kapning, spärrar och hemförsäkring är kontrollerad
 * mot primära källor (Konsumentverket, Skatteverket, Polisen och Konsumenternas).
 * Källorna och vad som är verifierat, med datum, står i
 * docs/power-phrases-kallor.md. Det som inte är verifierat ska inte användas
 * som fakta. Det gäller till exempel IMY:s sidor om personuppgifter, som inte
 * har öppnats ännu.
 *
 * Formuleringar markerade med `vipo: true` beskriver ViPos erbjudande och
 * måste stämmas av mot aktuella produktvillkor innan de används. ViPo-specifika
 * priser, statistik, ångerrätt och ersättningar ska inte finnas här förrän de
 * är verifierade mot villkoren. Inga siffror eller statistik finns i biblioteket.
 *
 * ID:n är stabila: lägg bara till nya längst ner i en kategori, byt
 * aldrig ett befintligt id (favoriter och senast använda refererar till det).
 * ------------------------------------------------------------------ */

import type { IconName } from '@/components/icons';

export type PhraseCategoryId = 'oppningar' | 'skamtsamma' | 'behovsfragor' | 'invandningar' | 'forklaringar' | 'avslut';

export type PhraseCategory = {
  id: PhraseCategoryId;
  no: string;
  label: string;
  desc: string;
  icon: IconName;
};

export const PP_CATEGORIES: PhraseCategory[] = [
  { id: 'oppningar', no: '01', label: 'Öppningar', desc: 'Komma in naturligt i samtalet', icon: 'phone' },
  { id: 'skamtsamma', no: '02', label: 'Skämtsamma', desc: 'Lätta upp utan att förminska', icon: 'smile' },
  { id: 'behovsfragor', no: '03', label: 'Behovsfrågor', desc: 'Frågor som får kunden att prata', icon: 'bulb' },
  { id: 'invandningar', no: '04', label: 'Invändningar', desc: 'Bemöt invändningen lugnt', icon: 'swords' },
  { id: 'forklaringar', no: '05', label: 'Förklaringar', desc: 'Förklara enkelt, utan att skrämma', icon: 'info' },
  { id: 'avslut', no: '06', label: 'Avslut', desc: 'Gå vidare till nästa steg', icon: 'check-circle' },
];

export type PhraseTone = 'skamtsam' | 'avslappnad' | 'professionell' | 'tydlig' | 'empatisk' | 'direkt';

export const PP_TONES: { id: PhraseTone; label: string }[] = [
  { id: 'skamtsam', label: 'Skämtsam' },
  { id: 'avslappnad', label: 'Avslappnad' },
  { id: 'professionell', label: 'Professionell' },
  { id: 'tydlig', label: 'Tydlig' },
  { id: 'empatisk', label: 'Empatisk' },
  { id: 'direkt', label: 'Direkt' },
];

/** De femton situationerna i underlaget. Används som filter och för att hitta rätt formulering. */
export type PhraseSituation =
  | 'oppning'
  | 'skamt'
  | 'id-kapning'
  | 'behov'
  | 'foljdfraga'
  | 'hemforsakring'
  | 'skeptisk'
  | 'aldrig-drabbad'
  | 'ingen-tid'
  | 'lasa-sjalv'
  | 'varde'
  | 'overgang'
  | 'avslut'
  | 'uppfoljning'
  | 'personligt';

export const PP_SITUATIONS: { id: PhraseSituation; label: string }[] = [
  { id: 'oppning', label: 'Öppningar och isbrytare' },
  { id: 'skamt', label: 'Skämtsamma formuleringar' },
  { id: 'id-kapning', label: 'Förståelse för ID-kapningar' },
  { id: 'behov', label: 'Naturliga behovsfrågor' },
  { id: 'foljdfraga', label: 'Följdfrågor' },
  { id: 'hemforsakring', label: 'Hemförsäkring och befintligt ID-skydd' },
  { id: 'skeptisk', label: 'Skeptiska kunder' },
  { id: 'aldrig-drabbad', label: 'Har aldrig blivit drabbad' },
  { id: 'ingen-tid', label: 'Har inte tid' },
  { id: 'lasa-sjalv', label: 'Vill läsa på själv' },
  { id: 'varde', label: 'Värdet utan att skrämma' },
  { id: 'overgang', label: 'Övergångar' },
  { id: 'avslut', label: 'Avslut och nästa steg' },
  { id: 'uppfoljning', label: 'Återkoppling och uppföljning' },
  { id: 'personligt', label: 'Personliga och humoristiska kommentarer' },
];

export type Phrase = {
  id: string;
  text: string;
  category: PhraseCategoryId;
  situation: PhraseSituation;
  tone: PhraseTone;
  /** Rubrik inom kategorin (t.ex. invändningens namn eller typ av fråga). */
  group?: string;
  /** Kort notering om när formuleringen passar. */
  hint?: string;
  /** true = beskriver ViPos erbjudande — stäm av mot aktuella villkor. */
  vipo?: boolean;
};

/** Egen formulering. Sparas per användare i webbläsaren. */
export type OwnPhrase = Phrase & { own: true; updatedAt: string };

/* ------------------------------------------------------------------ *
 * 01. ÖPPNINGAR
 * ------------------------------------------------------------------ */
const OPPNINGAR: Phrase[] = [
  { id: 'op-01', category: 'oppningar', situation: 'oppning', tone: 'avslappnad', text: 'Jag ska inte hålla dig gisslan i telefonen, jag lovar. Jag vill bara stämma av en viktig sak.' },
  { id: 'op-02', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Du får säga till om jag är helt ute och cyklar här, men...' },
  { id: 'op-03', category: 'oppningar', situation: 'oppning', tone: 'tydlig', text: 'Jag tänkte att vi tar det från början så slipper vi prata förbi varandra.' },
  { id: 'op-04', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Har du två minuter så ska jag försöka göra det här begripligt utan att dra en massa försäkringsord.' },
  { id: 'op-05', category: 'oppningar', situation: 'oppning', tone: 'avslappnad', text: 'Jag tänkte inte läsa upp någon telefonkatalog för dig, utan bara gå igenom det som faktiskt är relevant.' },
  { id: 'op-06', category: 'oppningar', situation: 'oppning', tone: 'empatisk', text: 'Vi tar det i lugn och ro. Jag är mer intresserad av att du förstår än att jag pratar fort.' },
  { id: 'op-07', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Du får stoppa mig när som helst om jag börjar låta som en instruktionsbok.' },
  { id: 'op-08', category: 'oppningar', situation: 'oppning', tone: 'avslappnad', text: 'Jag tänkte bara se om du har koll på hur du ligger till med den här biten.' },
  { id: 'op-09', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Jag ska försöka fatta mig kort, även om jag ibland tycker om att höra min egen röst lite för mycket.' },
  { id: 'op-10', category: 'oppningar', situation: 'oppning', tone: 'professionell', vipo: true, text: 'Hej, jag ringer från ViPo. Har du en stund, eller ringer jag ett olämpligt tillfälle?' },
  { id: 'op-11', category: 'oppningar', situation: 'oppning', tone: 'tydlig', text: 'Jag ringer lite i förväg om en fråga som många har fått höra talas om, så jag vill bara kolla läget med dig.' },
  { id: 'op-12', category: 'oppningar', situation: 'oppning', tone: 'tydlig', text: 'Jag ringer inte för att sälja dig något i första andetaget. Jag vill först höra hur du ser på det här med ID-kapningar.' },
  { id: 'op-13', category: 'oppningar', situation: 'oppning', tone: 'professionell', vipo: true, text: 'Jag jobbar med ID-skydd på ViPo, och jag vill gärna veta om det här är något som ligger nära dig.' },
  { id: 'op-14', category: 'oppningar', situation: 'oppning', tone: 'empatisk', text: 'Jag vet att telefonen ringer lite för ofta med okända nummer, så jag tar gärna den korta varianten först.' },
  { id: 'op-15', category: 'oppningar', situation: 'oppning', tone: 'empatisk', text: 'Om du är mitt i något, säg bara till, så ringer jag tillbaka när det passar bättre.' },
  { id: 'op-16', category: 'oppningar', situation: 'oppning', tone: 'avslappnad', text: 'Jag börjar med en enkel fråga, och sen bestämmer vi tillsammans om det finns något mer vi behöver prata om.' },
  { id: 'op-17', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Det här blir ett kort samtal. Jag lovar att inte använda ordet "unik" mer än en gång.' },
  { id: 'op-18', category: 'oppningar', situation: 'oppning', tone: 'skamtsam', text: 'Jag brukar säga att det här är ett samtal om något tråkigt men viktigt. Så vi tar det tråkiga först.' },
  { id: 'op-19', category: 'oppningar', situation: 'oppning', tone: 'direkt', text: 'Säg direkt om det här inte alls är relevant för dig, då slipper vi båda slösa tid.' },
  { id: 'op-20', category: 'oppningar', situation: 'oppning', tone: 'professionell', text: 'Jag ringer för att prata lite om ID-kapning, mest för att höra hur du själv tänker kring det. Det är bara en kort introduktion.' },
  { id: 'op-21', category: 'oppningar', situation: 'personligt', tone: 'empatisk', text: 'Om vi har pratat tidigare ber jag om ursäkt för att jag ringer igen. Då gör jag det här ännu kortare.' },
  { id: 'op-22', category: 'oppningar', situation: 'personligt', tone: 'skamtsam', text: 'Jag ska inte låtsas att det här är det roligaste samtalet på dagen, men jag gör det så trevligt det går.' },
  { id: 'op-23', category: 'oppningar', situation: 'overgang', tone: 'avslappnad', group: 'Övergångar', text: 'Okej, nu byter jag spår lite, från det tekniska till det som faktiskt märks i vardagen.' },
  { id: 'op-24', category: 'oppningar', situation: 'overgang', tone: 'tydlig', group: 'Övergångar', text: 'Bra svar. Då kan vi gå ett steg vidare och titta på vad som händer om något skulle ske.' },
  { id: 'op-25', category: 'oppningar', situation: 'oppning', tone: 'empatisk', group: 'Förtroende', text: 'Jag vill inte gissa vad du redan vet, så jag frågar hellre rakt ut: hur mycket har du hört om det här förut?' },
  { id: 'op-26', category: 'oppningar', situation: 'oppning', tone: 'professionell', group: 'Förtroende', text: 'Jag säger det jag tycker är relevant och inget mer. Om något känns fel, säg bara till så backar vi.' },
];

/* ------------------------------------------------------------------ *
 * 02. SKÄMTSAMMA — humor om bedragare, vardag, telefon och digitala
 * vanor. Aldrig på kundens bekostnad.
 * ------------------------------------------------------------------ */
const SKAMTSAMMA: Phrase[] = [
  { id: 'sk-01', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Vi ska inte måla fan på väggen, den är redan tillräckligt dyr att renovera.' },
  { id: 'sk-02', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Man vill ju helst att ens identitet ska vara exklusiv – inte något som alla kan låna.' },
  { id: 'sk-03', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är lite som att någon försöker låna ditt namn utan att fråga dig – och sedan skicka notan till dig.' },
  { id: 'sk-04', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är ju fantastiskt att vara digital tills det är någon annan som börjar använda ens uppgifter.' },
  { id: 'sk-05', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Jag önskar att bedragare hade samma arbetsmoral som vanliga människor och tog semester ibland.' },
  { id: 'sk-06', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Man vill ju inte direkt ge någon annan möjligheten att shoppa loss på ens bekostnad.' },
  { id: 'sk-07', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är väl ändå du som ska bestämma vad som händer i ditt namn – inte någon främling med för mycket fritid?' },
  { id: 'sk-08', category: 'skamtsamma', situation: 'skamt', tone: 'avslappnad', text: 'Jag försöker inte sälja på dig ett extra huvudbry, jag försöker snarare reda ut om du redan har koll på det här.' },
  { id: 'sk-09', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det ska helst vara lika svårt att kapa din identitet som det är att få tag på en parkeringsplats i centrum.' },
  { id: 'sk-10', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Vi får försöka hålla bedragarna sysselsatta med något annat än ditt personnummer.' },
  { id: 'sk-11', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Lösenord är lite som tandborstar: alla har några, ingen vill dela, och de flesta byter dem för sent.' },
  { id: 'sk-12', category: 'skamtsamma', situation: 'personligt', tone: 'skamtsam', text: 'Mobilen vet nog mer om oss än vi gärna vill erkänna, och den glömmer ingenting.' },
  { id: 'sk-13', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Om någon ska låna ditt namn vill jag i alla fall att de betalar hyra.' },
  { id: 'sk-14', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är ironiskt: vi låser ytterdörren noga och glömmer att brevlådan är öppen för alla.' },
  { id: 'sk-15', category: 'skamtsamma', situation: 'skamt', tone: 'avslappnad', text: 'Ingen vill vara den som blir kapad, men alla vill ha en lugn tisdag. Då är det bra att ha lite plan.' },
  { id: 'sk-16', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Om bedragarna lade lika mycket tid på något lagligt skulle de nog vara ordförande i någon förening vid det här laget.' },
  { id: 'sk-17', category: 'skamtsamma', situation: 'personligt', tone: 'skamtsam', text: 'Det är nästan lite pinsamt att en okänd person kan ha bättre koll på ens adress än man själv.' },
  { id: 'sk-18', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Om ditt personnummer vore en låt skulle den ha spelats lite för ofta på söktjänsterna.' },
  { id: 'sk-19', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Ett bra lösenord ska vara svårt för andra men enkelt för dig. Det är en av få saker där man vill ha lite krångel – fast bara för någon annan.' },
  { id: 'sk-20', category: 'skamtsamma', situation: 'personligt', tone: 'avslappnad', text: 'Jag hoppas att din vecka är betydligt mer spännande än det här samtalet, men låt oss göra det kort ändå.' },
  { id: 'sk-21', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Jag föredrar en tråkig vecka framför en spännande månad med fakturor du inte känner igen.' },
  { id: 'sk-22', category: 'skamtsamma', situation: 'skamt', tone: 'tydlig', text: 'Det är som med dörrlåset: ingen tänker på det förrän någon har provat handtaget.' },
  { id: 'sk-23', category: 'skamtsamma', situation: 'personligt', tone: 'skamtsam', text: 'Vi är nog den första generationen som kan säga "jag minns inte mitt lösenord" och menar det bokstavligt.' },
  { id: 'sk-24', category: 'skamtsamma', situation: 'skamt', tone: 'avslappnad', text: 'Vi kan väl säga att bedragare är duktiga på att söka, men dåliga på att fråga om lov.' },
  { id: 'sk-25', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är lite som att någon lånar din bil och sedan vill att du ska betala bensinen och parkeringsböterna.' },
  { id: 'sk-26', category: 'skamtsamma', situation: 'skamt', tone: 'avslappnad', text: 'Det är skönt att vara den som bestämmer över sina egna uppgifter. Ingen annan ska behöva fråga dig om lov efteråt.' },
  { id: 'sk-27', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Det är lite magiskt hur bedragare hittar nya vägar, medan vi fortfarande kämpar med att komma ihåg lösenordet.' },
  { id: 'sk-28', category: 'skamtsamma', situation: 'skamt', tone: 'skamtsam', text: 'Jag lovar att det här blir det mest tråkiga samtalet du haft idag, och det är nog bästa sortens tråkigt.' },
  { id: 'sk-29', category: 'skamtsamma', situation: 'personligt', tone: 'skamtsam', text: 'Det är ett ovanligt sätt att få post, även om jag förstår att den inte är särskilt efterlängtad.' },
];

/* ------------------------------------------------------------------ *
 * 03. BEHOVSFRÅGOR — öppna frågor, ingen ja/nej-fråga.
 * ------------------------------------------------------------------ */
const BEHOVSFRAGOR: Phrase[] = [
  { id: 'bf-01', category: 'behovsfragor', situation: 'behov', tone: 'avslappnad', group: 'Upptäckande frågor', text: 'Hur brukar du själv hålla koll på sådant här i vardagen?' },
  { id: 'bf-02', category: 'behovsfragor', situation: 'id-kapning', tone: 'tydlig', group: 'Upptäckande frågor', text: 'Har du någon gång fått en kreditupplysning som du inte riktigt känt igen?' },
  { id: 'bf-03', category: 'behovsfragor', situation: 'hemforsakring', tone: 'tydlig', group: 'Frågor om befintligt skydd', text: 'Har du koll på vad som faktiskt ingår i din hemförsäkring när det gäller ID-skydd?' },
  { id: 'bf-04', category: 'behovsfragor', situation: 'behov', tone: 'tydlig', group: 'Upptäckande frågor', text: 'Om det skulle dyka upp en faktura på något du aldrig beställt, vet du vem du skulle kontakta först?' },
  { id: 'bf-05', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Fördjupande frågor', text: 'Vad känns viktigast för dig – att kunna upptäcka något tidigt eller att ha hjälp med vad du ska göra om något händer?' },
  { id: 'bf-06', category: 'behovsfragor', situation: 'hemforsakring', tone: 'avslappnad', group: 'Frågor om befintligt skydd', text: 'Har du någon gång gått igenom vad du faktiskt har för skydd, eller har det bara fått rulla på?' },
  { id: 'bf-07', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Frågor som skapar reflektion', text: 'Vad skulle du själv tycka var mest besvärligt om någon använde dina uppgifter?' },
  { id: 'bf-08', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Fördjupande frågor', text: 'Hur viktigt är det för dig att kunna få hjälp med det praktiska om något skulle inträffa?' },
  { id: 'bf-09', category: 'behovsfragor', situation: 'behov', tone: 'avslappnad', group: 'Frågor som skapar reflektion', text: 'När du tänker på dina personuppgifter, var tror du att de egentligen finns idag?' },
  { id: 'bf-10', category: 'behovsfragor', situation: 'id-kapning', tone: 'tydlig', group: 'Upptäckande frågor', text: 'Hur får du normalt veta att ett brev eller en faktura kommer från någon du inte känner?' },
  { id: 'bf-11', category: 'behovsfragor', situation: 'id-kapning', tone: 'avslappnad', group: 'Upptäckande frågor', text: 'Har du någon gång väntat på post som aldrig kom, och tänkt att det var posten som strulade?' },
  { id: 'bf-12', category: 'behovsfragor', situation: 'id-kapning', tone: 'skamtsam', group: 'Upptäckande frågor', text: 'När du senast fick ett brev från ett kreditupplysningsföretag, tittade du på det eller la du det i högen?' },
  { id: 'bf-13', category: 'behovsfragor', situation: 'behov', tone: 'tydlig', group: 'Fördjupande frågor', text: 'Vad är viktigast att skydda för dig: pengarna, namnet eller din kreditvärdighet?' },
  { id: 'bf-14', category: 'behovsfragor', situation: 'id-kapning', tone: 'tydlig', group: 'Fördjupande frågor', text: 'Om någon tog ett lån i ditt namn idag, hur lång tid tror du det skulle ta innan du märkte det?' },
  { id: 'bf-15', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Fördjupande frågor', text: 'Vad skulle det innebära för dig om en räkning hamnade hos fel person i flera månader?' },
  { id: 'bf-40', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Kring pris och värde', text: 'Vad skulle ett skydd behöva ge dig för att kostnaden ska kännas rimlig?' },
  { id: 'bf-41', category: 'behovsfragor', situation: 'varde', tone: 'tydlig', group: 'Kring pris och värde', text: 'Hur tänker du kring pengarna när det gäller något du hoppas aldrig ska behöva användas?' },
  { id: 'bf-42', category: 'behovsfragor', situation: 'varde', tone: 'avslappnad', group: 'Kring pris och värde', text: 'Om kostnaden är den svåra biten, vad väger tyngst för dig: priset eller tryggheten?' },
  { id: 'bf-16', category: 'behovsfragor', situation: 'id-kapning', tone: 'tydlig', group: 'Frågor som skapar reflektion', text: 'Om någon ringer och låter väldigt seriös och ber dig bekräfta något, vad brukar du göra då?' },
  { id: 'bf-17', category: 'behovsfragor', situation: 'personligt', tone: 'avslappnad', group: 'Personliga frågor', text: 'Hur skulle du helst vilja få hjälp om något hände en fredag eftermiddag?' },
  { id: 'bf-18', category: 'behovsfragor', situation: 'personligt', tone: 'empatisk', group: 'Personliga frågor', text: 'Finns det något i din vardag som gör att det här känns extra viktigt just nu?' },
  { id: 'bf-19', category: 'behovsfragor', situation: 'personligt', tone: 'empatisk', group: 'Personliga frågor', text: 'Har någon i din närhet fått problem med sina uppgifter? Hur löste de det?' },
  { id: 'bf-20', category: 'behovsfragor', situation: 'hemforsakring', tone: 'tydlig', group: 'Frågor om befintligt skydd', text: 'Vet du om du har ett ID-skydd idag, eller är det något som följt med en försäkring utan att du tänkt på det?' },
  { id: 'bf-21', category: 'behovsfragor', situation: 'hemforsakring', tone: 'avslappnad', group: 'Frågor om befintligt skydd', text: 'Har du något annat skydd via banken eller en app som bevakar dina uppgifter?' },
  { id: 'bf-22', category: 'behovsfragor', situation: 'hemforsakring', tone: 'avslappnad', group: 'Frågor om befintligt skydd', text: 'Vet du var du hittar försäkringsbrevet, och har du någon gång läst vad som står om id-stöld där?' },
  { id: 'bf-23', category: 'behovsfragor', situation: 'behov', tone: 'tydlig', group: 'Frågor som skapar reflektion', text: 'Om du fick ett larm idag om något du inte gjort, vad skulle din första reaktion vara?' },
  { id: 'bf-24', category: 'behovsfragor', situation: 'id-kapning', tone: 'tydlig', group: 'Frågor som skapar reflektion', text: 'Hur tänker du när någon ringer och säger sig vara från banken?' },
  { id: 'bf-25', category: 'behovsfragor', situation: 'foljdfraga', tone: 'avslappnad', group: 'Följdfrågor', text: 'Du nämnde att du tar det lugnt med sådant här. Vad menar du med det, konkret?' },
  { id: 'bf-26', category: 'behovsfragor', situation: 'foljdfraga', tone: 'avslappnad', group: 'Följdfrågor', text: 'Och vad gör du när du är osäker på om ett brev är viktigt eller bara reklam?' },
  { id: 'bf-27', category: 'behovsfragor', situation: 'foljdfraga', tone: 'avslappnad', group: 'Följdfrågor', text: 'Vad var det som fick dig att säga just det?' },
  { id: 'bf-28', category: 'behovsfragor', situation: 'foljdfraga', tone: 'avslappnad', group: 'Följdfrågor', text: 'Om vi tar ett exempel från din vardag, var skulle du själv märka att något inte stämmer?' },
  { id: 'bf-29', category: 'behovsfragor', situation: 'behov', tone: 'tydlig', group: 'Anpassat efter kunden', text: 'Vill du först se hela upplägget på papper, eller hellre gå igenom det punkt för punkt?' },
  { id: 'bf-30', category: 'behovsfragor', situation: 'behov', tone: 'direkt', group: 'Anpassat efter kunden', text: 'Ska jag köra en kort version först, och sedan fördjupa om du vill?' },
  { id: 'bf-31', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Anpassat efter kunden', text: 'Om något i det här känns obekvämt, säg det, så tar vi det i din takt.' },
  { id: 'bf-32', category: 'behovsfragor', situation: 'behov', tone: 'avslappnad', group: 'Anpassat efter kunden', text: 'Berätta gärna lite mer om hur din vardag ser ut, så blir det lättare att se vad som passar.' },
  { id: 'bf-33', category: 'behovsfragor', situation: 'behov', tone: 'empatisk', group: 'Reflektion', text: 'När du tänker på dina uppgifter, vad skulle du helst vilja att andra inte kunde se?' },
];

/* ------------------------------------------------------------------ *
 * 04. INVÄNDNINGAR — grupperade efter invändning, flera tonlägen per grupp.
 * ------------------------------------------------------------------ */
type ObjectionAlt = { id: string; tone: PhraseTone; text: string; situation?: PhraseSituation; vipo?: boolean };
type ObjectionGroupDef = { group: string; hint: string; situation: PhraseSituation; alts: ObjectionAlt[] };

const OBJECTIONS: ObjectionGroupDef[] = [
  {
    group: 'Jag har redan hemförsäkring',
    hint: 'När kunden säger att skyddet redan finns i försäkringen.',
    situation: 'hemforsakring',
    alts: [
      { id: 'in-01', tone: 'avslappnad', text: 'Jättebra! Då har du redan en bra utgångspunkt. Vet du vad just din hemförsäkring omfattar när det gäller ID-skydd?' },
      { id: 'in-02', tone: 'tydlig', text: 'Då ska vi absolut inte betala dubbelt för samma sak. Det är precis därför jag vill jämföra vad du redan har.' },
      { id: 'in-03', tone: 'professionell', text: 'Det kan skilja sig mellan försäkringsbolagen, så det är innehållet snarare än namnet på skyddet som är intressant.' },
      { id: 'in-04', tone: 'empatisk', text: 'Ja, och det är bra. Vill du att vi tittar tillsammans på vad som faktiskt står i villkoren, så vet vi båda vad som gäller?' },
    ],
  },
  {
    group: 'Jag har aldrig blivit drabbad',
    hint: 'När kunden känner sig säker för att det aldrig hänt.',
    situation: 'aldrig-drabbad',
    alts: [
      { id: 'in-05', tone: 'empatisk', text: 'Och det hoppas jag verkligen att du slipper också!' },
      { id: 'in-06', tone: 'tydlig', text: 'Det är förstås positivt. Frågan är snarare vad du har för hjälp om det skulle hända.' },
      { id: 'in-07', tone: 'skamtsam', text: 'Man behöver inte ha haft inbrott för att fundera på ett lås heller.' },
      { id: 'in-08', tone: 'avslappnad', text: 'Bra, då har du tur hittills. Min poäng är bara att det är enklare att vara förberedd än att börja leta efter hjälp en onsdagskväll.' },
    ],
  },
  {
    group: 'Det händer inte mig',
    hint: 'När kunden tror att man inte är en måltavla.',
    situation: 'skeptisk',
    alts: [
      { id: 'in-09', tone: 'empatisk', text: 'Jag hoppas verkligen att du har rätt. Men bedragare brukar tyvärr inte fråga vem som är intresserad.' },
      { id: 'in-10', tone: 'tydlig', text: 'Det handlar inte om att vara rädd för internet, utan om att ha lite koll på vad som händer med ens uppgifter.' },
      { id: 'in-11', tone: 'direkt', text: 'Det kan mycket väl vara så. Ska jag hålla det här kort och bara nämna det som är mest konkret?' },
    ],
  },
  {
    group: 'Jag är inte intresserad',
    hint: 'Tidigt i samtalet, när kunden vill avsluta.',
    situation: 'skeptisk',
    alts: [
      { id: 'in-12', tone: 'professionell', text: 'Det är helt okej. Är det själva ämnet du inte känner är relevant, eller har du redan ett skydd som du är nöjd med?' },
      { id: 'in-13', tone: 'empatisk', text: 'Jag förstår. Jag ska inte försöka övertala dig om det inte är aktuellt.' },
      { id: 'in-14', tone: 'avslappnad', text: 'Självklart. Då är jag nöjd med att du sa det direkt. Får jag ändå fråga vad du tycker är viktigast att tänka på i ett sånt här läge?' },
    ],
  },
  {
    group: 'Jag måste fundera',
    hint: 'När kunden vill ha betänketid.',
    situation: 'avslut',
    alts: [
      { id: 'in-15', tone: 'tydlig', text: 'Absolut. Vad är det framför allt du vill fundera över?' },
      { id: 'in-16', tone: 'professionell', text: 'Är det kostnaden du funderar på, eller innehållet i tjänsten?' },
      { id: 'in-17', tone: 'empatisk', text: 'Det är en klok grej att göra. Vill du att jag skickar över det skriftligt så att du har det att läsa i lugn och ro?', vipo: true },
    ],
  },
  {
    group: 'Jag vill läsa på själv',
    hint: 'När kunden vill ha underlag att läsa i förväg.',
    situation: 'lasa-sjalv',
    alts: [
      { id: 'in-18', tone: 'empatisk', text: 'Det tycker jag är klokt. Du ska absolut inte behöva fatta beslut på stående fot.' },
      { id: 'in-19', tone: 'tydlig', text: 'Vad vill du helst läsa mer om – hur ID-kapningar går till eller vad själva tjänsten hjälper till med?' },
      { id: 'in-20', tone: 'skamtsam', text: 'Gör så. Säg bara vad du vill ha, så kan jag peka på rätt sak, så slipper du läsa ett helt bibliotek.' },
    ],
  },
  {
    group: 'Det är för dyrt',
    hint: 'När priset känns för högt. Ta reda på vad kunden jämför med.',
    situation: 'varde',
    alts: [
      { id: 'in-21', tone: 'empatisk', text: 'Jag förstår. Då behöver vi titta på vad du faktiskt får för pengarna och om det är relevant för dig.' },
      { id: 'in-34', tone: 'direkt', text: 'Säg gärna rakt ut om priset är det som väger tyngst, så tittar vi på om nivån passar dig.' },
      { id: 'in-22', tone: 'tydlig', text: 'Är det den månatliga kostnaden som känns hög, eller är du osäker på värdet i förhållande till vad du redan har?' },
      { id: 'in-23', tone: 'professionell', text: 'Det är en rimlig fråga. Jämför gärna med vad en kreditbevakning eller ett försäkringstillägg kostar hos andra, så ser du själv vad som ingår.' },
    ],
  },
  {
    group: 'Jag har inte tid',
    hint: 'När kunden säger att det passar dåligt just nu.',
    situation: 'ingen-tid',
    alts: [
      { id: 'in-24', tone: 'empatisk', text: 'Jag förstår, jag ska inte hålla kvar dig. När passar det bättre att jag återkommer?' },
      { id: 'in-25', tone: 'skamtsam', text: 'Jag vill hellre ta fem vettiga minuter än tjugo minuter där du står med matkassarna i hallen.' },
      { id: 'in-26', tone: 'direkt', text: 'Helt rätt prioritering. Ska jag ringa tillbaka på måndag, eller vill du att jag skickar det viktigaste skriftligt?' },
    ],
  },
  {
    group: 'Jag har redan ett ID-skydd',
    hint: 'När kunden har ett skydd via bank, försäkring eller annan tjänst.',
    situation: 'hemforsakring',
    alts: [
      { id: 'in-27', tone: 'professionell', text: 'Bra att du tänkt på det. Vet du vad ditt nuvarande skydd innehåller, och om det även bevakar kreditupplysningar?' },
      { id: 'in-28', tone: 'tydlig', text: 'Då har du en bra grund. Det vi kan göra är att jämföra vad som ingår, så att du inte betalar två gånger för samma sak.' },
      { id: 'in-29', tone: 'skamtsam', text: 'Nice, då är du ett steg före de flesta. Vill du att jag går igenom vad jag menar med bevakning, bara så vi ser om det är någon skillnad?' },
      { id: 'in-33', tone: 'direkt', text: 'Då gäller frågan inte om du har något, utan vad det faktiskt täcker. Ska vi titta på det tillsammans?' },
    ],
  },
  {
    group: 'Jag litar inte på er',
    hint: 'När kunden ifrågasätter vem som ringer. Var öppen och ge kunden ett sätt att kontrollera.',
    situation: 'skeptisk',
    alts: [
      { id: 'in-30', tone: 'empatisk', text: 'Det är jättebra att ifrågasätta. Ring gärna tillbaka via ett officiellt nummer, eller be om skriftlig information först innan vi går vidare.', vipo: true },
      { id: 'in-35', tone: 'direkt', text: 'Helt rimligt att vara skeptisk. Säg till när du vill att jag pausar, så kontrollerar du det själv.' },
      { id: 'in-31', tone: 'professionell', text: 'Det är en rättvis fråga. Jag kan säga vem jag är och vad jag jobbar med, och sedan kan du själv kontrollera det innan vi går vidare.', vipo: true },
      { id: 'in-32', tone: 'empatisk', text: 'Jag förstår varför du tänker så, det ringer mycket konstigt just nu. Låt oss ta det steg för steg, så kan du stoppa när du vill.' },
    ],
  },
];

const INVANDNINGAR: Phrase[] = (() => {
  return OBJECTIONS.flatMap((g) =>
    g.alts.map((a) => {
      return {
        id: a.id,
        category: 'invandningar' as const,
        situation: a.situation ?? g.situation,
        tone: a.tone,
        group: g.group,
        hint: g.hint,
        text: a.text,
        ...(a.vipo ? { vipo: true } : {}),
      };
    }),
  );
})();

/* ------------------------------------------------------------------ *
 * 05. FÖRKLARINGAR — enkelt språk. Ingen skrämsel, inga påståenden om
 * att skydd förhindrar kapningar.
 * ------------------------------------------------------------------ */
const FORKLARINGAR: Phrase[] = [
  { id: 'fo-01', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Vad är en ID-kapning?', text: 'Det många tänker på när man hör ID-kapning är att någon stjäl ett pass. Men det kan faktiskt vara betydligt mer vardagligt än så.' },
  { id: 'fo-02', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Vad är en ID-kapning?', text: 'Det kan handla om att någon försöker beställa varor, teckna abonnemang eller ansöka om kredit i ditt namn.' },
  { id: 'fo-03', category: 'forklaringar', situation: 'id-kapning', tone: 'avslappnad', group: 'Vad är en ID-kapning?', text: 'Det luriga är att det inte alltid märks direkt. Ibland upptäcker man det först när en faktura eller kreditupplysning dyker upp.' },
  { id: 'fo-04', category: 'forklaringar', situation: 'id-kapning', tone: 'avslappnad', group: 'Vad är en ID-kapning?', text: 'Man behöver inte bli av med plånboken för att någon ska försöka missbruka ens uppgifter.' },
  { id: 'fo-05', category: 'forklaringar', situation: 'varde', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Det handlar inte om att uppgifter finns på nätet och att man automatiskt är drabbad. Det handlar om att förstå riskerna och veta vad man kan göra.' },
  { id: 'fo-06', category: 'forklaringar', situation: 'varde', tone: 'empatisk', group: 'Skydd och hjälp', text: 'Det fina med att ha koll i förväg är att du slipper börja från noll om något skulle inträffa.' },
  { id: 'fo-07', category: 'forklaringar', situation: 'varde', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Det handlar inte bara om själva risken, utan minst lika mycket om vad som händer efteråt.' },
  { id: 'fo-08', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Personnummer och uppgifter', text: 'Det räcker ofta att någon har ditt personnummer för att kunna börja med en ID-kapning. Därför är det bra att veta vad det kan användas till.' },
  { id: 'fo-09', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Personnummer och uppgifter', text: 'Bedragare samlar ofta ihop flera små bitar: ett personnummer, en adress och något läckt lösenord. Det är tillsammans som det blir farligt.' },
  { id: 'fo-10', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Krediter och kreditupplysning', text: 'En kreditupplysning är en sammanställning som företag kan se när de prövar någon. Därför är det viktigt att titta efter om något ser fel ut.' },
  { id: 'fo-11', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Personnummer och uppgifter', text: 'Om någon anmäler flytt till din adress i ditt namn kan post med fakturor och kort hamna hos någon annan. Därför finns en spärr mot obehörig adressändring hos Skatteverket.' },
  { id: 'fo-12', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Spärren mot obehörig adressändring aktiverar du själv i Skatteverkets e-tjänster med din e-legitimation. Det är en av de förebyggande åtgärder man kan ta själv.' },
  { id: 'fo-13', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Adresslåset från Svensk Adressändring är en kostnadsfri tjänst som stoppar obehörig eftersändning av post.' },
  { id: 'fo-14', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Krediter och kreditupplysning', text: 'Har någon tagit kredit i ditt namn kan du be kreditupplysningsföretagen spärra ditt personnummer. Då blir det svårare för någon att låna i ditt namn.' },
  { id: 'fo-15', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Krediter och kreditupplysning', text: 'En faktura för något du inte beställt är inte automatiskt din att betala. Du meddelar företaget skriftligen att du inte tänker betala.' },
  { id: 'fo-16', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Nätbedrägerier', text: 'Om någon ringer och vill ha koder eller en BankID-inloggning: lägg på och ring banken själv på numret du brukar använda.' },
  { id: 'fo-17', category: 'forklaringar', situation: 'id-kapning', tone: 'tydlig', group: 'Nätbedrägerier', text: 'Använd aldrig BankID på uppmaning av någon som hör av sig oväntat, hur seriöst det än låter.' },
  { id: 'fo-18', category: 'forklaringar', situation: 'id-kapning', tone: 'avslappnad', group: 'Nätbedrägerier', text: 'Nätfiske brukar börja med ett mejl, ett sms eller ett samtal som vill att du ska klicka, logga in eller bekräfta något. Stanna upp och kontrollera själv via officiella kanaler.' },
  { id: 'fo-19', category: 'forklaringar', situation: 'id-kapning', tone: 'avslappnad', group: 'Nätbedrägerier', text: 'Lösenord från en dataläcka testas ofta mot andra tjänster. Därför är unika lösenord en riktigt bra vana.' },
  { id: 'fo-20', category: 'forklaringar', situation: 'varde', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Ett ID-skydd kan inte förhindra att någon försöker kapa din identitet. Det handlar mer om att snabbt få rådgivning och assistans, och om rättsskydd om något ändå händer.' },
  { id: 'fo-21', category: 'forklaringar', situation: 'hemforsakring', tone: 'tydlig', group: 'Hemförsäkring och ID-skydd', text: 'Hemförsäkringen kan innehålla ett ID-skydd, men det ingår inte i alla. Då är det värt att kolla i just din försäkring vad som faktiskt gäller.' },
  { id: 'fo-22', category: 'forklaringar', situation: 'hemforsakring', tone: 'professionell', group: 'Hemförsäkring och ID-skydd', text: 'Ett separat ID-skydd kan vara onödigt om hemförsäkringen redan ger samma hjälp. Men det är innehållet som avgör, inte namnet på skyddet.' },
  { id: 'fo-23', category: 'forklaringar', situation: 'varde', tone: 'tydlig', group: 'Skydd och hjälp', text: 'Det är skillnad på att få hjälp med att förebygga och att få hjälp efteråt. Vissa skydd gör främst det ena, och det är värt att kolla vilket du faktiskt får.' },
  { id: 'fo-24', category: 'forklaringar', situation: 'id-kapning', tone: 'professionell', group: 'Skydd och hjälp', text: 'Om du misstänker att din identitet har missbrukats: anmäl till polisen, kontakta banken och be kreditupplysningsföretagen om spärr. Spara en kopia av polisanmälan, den behövs ofta senare.' },
  { id: 'fo-25', category: 'forklaringar', situation: 'varde', tone: 'empatisk', group: 'Skydd och hjälp', text: 'Om någon kopierar din identitet är det inte ditt fel, även om det känns så när man står där med en konstig faktura. Det är bedragaren som gjort fel.' },
  { id: 'fo-26', category: 'forklaringar', situation: 'hemforsakring', tone: 'tydlig', group: 'Hemförsäkring och ID-skydd', text: 'Ett ID-skydd hjälper främst efteråt, med rådgivning, assistans och rättsskydd. Det stoppar inte att någon försöker.' },
  { id: 'fo-27', category: 'forklaringar', situation: 'varde', tone: 'avslappnad', group: 'Hemförsäkring och ID-skydd', text: 'Tänk på ett ID-skydd mer som en telefonlinje och en checklista när något har hänt, än som ett lås på dörren.' },
  { id: 'fo-28', category: 'forklaringar', situation: 'varde', tone: 'empatisk', group: 'Skydd och hjälp', text: 'Du behöver inte vara orolig för det här. Det är bra att veta vad som gäller, så slipper du gissa i ett läge där det är lätt att bli stressad.' },
];

/* ------------------------------------------------------------------ *
 * 06. AVSLUT — mjuka, tydliga, efter invändning, efter positiv respons,
 * återkoppling och betänketid.
 * ------------------------------------------------------------------ */
const AVSLUT: Phrase[] = [
  { id: 'av-01', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Mjukt avslut', text: 'Utifrån det vi gått igenom, känner du att det här är något du vill titta vidare på?' },
  { id: 'av-02', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Mjukt avslut', text: 'Är det något i upplägget du känner dig osäker på innan vi går vidare?' },
  { id: 'av-03', category: 'avslut', situation: 'avslut', tone: 'professionell', group: 'Mjukt avslut', text: 'Om vi jämför det här med vad du redan har, vad tycker du själv verkar mest relevant?' },
  { id: 'av-04', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Tydligt avslut', text: 'Känns det som att vi har reda ut det viktigaste, eller har jag missat någon fråga?' },
  { id: 'av-40', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Kring pris', text: 'Om priset är det som avgör, är det något du vill räkna på i lugn och ro innan du bestämmer dig?' },
  { id: 'av-41', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Kring pris', text: 'Om vi lägger kostnaden bredvid det du faktiskt får, vad känns då rimligast för dig?' },
  { id: 'av-05', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Tydligt avslut', text: 'Jag vill bara säkerställa att du känner dig helt med på vad du får och vad det kostar.', vipo: true },
  { id: 'av-06', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Efter invändning', text: 'Det viktigaste för mig är att det blir rätt för dig, inte att vi bara kommer fram till ett ja.' },
  { id: 'av-07', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Tydligt avslut', text: 'Ska vi gå igenom det sista tillsammans så att du vet exakt vad som gäller?' },
  { id: 'av-08', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Mjukt avslut', text: 'Vill du att vi tar det steg för steg?' },
  { id: 'av-09', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Mjukt avslut', text: 'Om det här känns rätt för dig säger vi till så tar vi nästa steg. Om inte är det också ett fullt okej svar.' },
  { id: 'av-10', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Tydligt avslut', text: 'Vad skulle du behöva veta för att kunna säga ja eller nej till det här idag?' },
  { id: 'av-11', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Betänketid', text: 'Jag skickar gärna över det skriftligt, så att du kan läsa igenom i lugn och ro innan du bestämmer dig.', vipo: true },
  { id: 'av-12', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Betänketid', text: 'Jag tror att det viktigaste nu är att du känner dig trygg med beslutet, inte att vi har kommit fram till något idag.' },
  { id: 'av-13', category: 'avslut', situation: 'uppfoljning', tone: 'tydlig', group: 'Återkoppling', text: 'Nu har vi pratat om en del. Ska jag sammanfatta det i tre punkter, så vet vi att vi förstått varandra?' },
  { id: 'av-14', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Mjukt avslut', text: 'Låt oss sätta ihop det här så att du får en enkel överblick. Sen är det bara att säga vad du tycker.' },
  { id: 'av-15', category: 'avslut', situation: 'avslut', tone: 'direkt', group: 'Efter positiv respons', text: 'Det känns som att du har en ganska tydlig bild nu. Ska vi ta nästa steg, eller vill du tänka på det några dagar först?' },
  { id: 'av-16', category: 'avslut', situation: 'avslut', tone: 'direkt', group: 'Efter positiv respons', text: 'Du verkar ha hängt med på det mesta. Då är det bara att välja: vi går vidare, eller så hör vi av oss när det passar dig.' },
  { id: 'av-17', category: 'avslut', situation: 'avslut', tone: 'avslappnad', group: 'Efter positiv respons', text: 'Bra frågor, och jag tycker att du fått bra svar. Vill du att vi gör det här nu, eller ska jag höra av mig igen på fredag?' },
  { id: 'av-18', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Efter positiv respons', text: 'Det märks att det här är viktigt för dig. Då ska vi se till att du får all info du behöver innan du bestämmer dig.' },
  { id: 'av-19', category: 'avslut', situation: 'uppfoljning', tone: 'empatisk', group: 'Återkoppling', text: 'Jag förstår att det kan kännas mycket på en gång. Vill du att jag ringer tillbaka när du har läst igenom det jag skickar?' },
  { id: 'av-20', category: 'avslut', situation: 'uppfoljning', tone: 'avslappnad', group: 'Återkoppling', text: 'Är det okej att jag hör av mig om en vecka och hör hur du tänkt? Då hinner du läsa och fundera utan att jag står i vägen.' },
  { id: 'av-21', category: 'avslut', situation: 'uppfoljning', tone: 'professionell', group: 'Återkoppling', text: 'Ska jag stämma av med dig nästa vecka, eller är det bättre att du själv hör av dig när du har bestämt dig?' },
  { id: 'av-22', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Betänketid', text: 'Ta den tid du behöver. Ett nej tack är också ett helt okej svar, och jag tar det utan konstigheter.' },
  { id: 'av-23', category: 'avslut', situation: 'avslut', tone: 'professionell', group: 'Efter invändning', text: 'Om jag förstår dig rätt är det kostnaden som väger tyngst. Ska vi titta på om något annat passar dig bättre, eller släpper vi det tills vidare?' },
  { id: 'av-24', category: 'avslut', situation: 'uppfoljning', tone: 'empatisk', group: 'Efter invändning', text: 'Då förstår jag att det inte är rätt läge just nu. Får jag spara att vi pratat, så vi kan ta det igen om något ändras?' },
  { id: 'av-25', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Efter invändning', text: 'Jag har ingen brådska med det här. Hellre att du säger nej och är trygg med det än att du säger ja och känner dig pressad.' },
  { id: 'av-26', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Betänketid', text: 'Det här är inget som måste avgöras idag. Ta den tid du behöver.' },
  { id: 'av-27', category: 'avslut', situation: 'avslut', tone: 'tydlig', group: 'Efter invändning', text: 'Jag vill hellre att du går härifrån med en tydlig bild än med ett ja som du inte är säker på.' },
  { id: 'av-28', category: 'avslut', situation: 'avslut', tone: 'empatisk', group: 'Efter invändning', text: 'Vad är det som gör att du tvekar, egentligen? Då kan vi se om det går att lösa.' },
];

/* ------------------------------------------------------------------ *
 * Biblioteket
 * ------------------------------------------------------------------ */
export const PP_LIBRARY: Phrase[] = [...OPPNINGAR, ...SKAMTSAMMA, ...BEHOVSFRAGOR, ...INVANDNINGAR, ...FORKLARINGAR, ...AVSLUT];

export const PP_MAX_RECENT = 12;
export const PP_TEXT_MIN = 5;
export const PP_TEXT_MAX = 400;
export const PP_HINT_MAX = 160;

const CATEGORY_IDS = new Set<string>(PP_CATEGORIES.map((c) => c.id));
const TONE_IDS = new Set<string>(PP_TONES.map((t) => t.id));
const SITUATION_IDS = new Set<string>(PP_SITUATIONS.map((s) => s.id));

export function categoryOf(id: PhraseCategoryId): PhraseCategory {
  return PP_CATEGORIES.find((c) => c.id === id)!;
}
export function toneLabel(id: PhraseTone): string {
  return PP_TONES.find((t) => t.id === id)?.label ?? id;
}
export function situationLabel(id: PhraseSituation): string {
  return PP_SITUATIONS.find((s) => s.id === id)?.label ?? id;
}

/** Standardsituation när en egen formulering skapas i en kategori. */
export const DEFAULT_SITUATION_BY_CATEGORY: Record<PhraseCategoryId, PhraseSituation> = {
  oppningar: 'oppning',
  skamtsamma: 'skamt',
  behovsfragor: 'behov',
  invandningar: 'skeptisk',
  forklaringar: 'id-kapning',
  avslut: 'avslut',
};

/* ------------------------------------------------------------------ *
 * Egna formuleringar — validering och rena uppdateringar
 * ------------------------------------------------------------------ */
export type PhraseDraft = {
  text: string;
  category: PhraseCategoryId;
  situation: PhraseSituation;
  tone: PhraseTone;
  hint?: string;
};

export function validatePhraseDraft(draft: PhraseDraft): { ok: true; value: PhraseDraft } | { ok: false; error: string } {
  const text = draft.text.replace(/\r\n/g, '\n').trim();
  if (text.length < PP_TEXT_MIN) return { ok: false, error: `Formuleringen behöver vara minst ${PP_TEXT_MIN} tecken.` };
  if (text.length > PP_TEXT_MAX) return { ok: false, error: `Formuleringen får vara högst ${PP_TEXT_MAX} tecken.` };
  if (!CATEGORY_IDS.has(draft.category)) return { ok: false, error: 'Välj en giltig kategori.' };
  if (!SITUATION_IDS.has(draft.situation)) return { ok: false, error: 'Välj en giltig situation.' };
  if (!TONE_IDS.has(draft.tone)) return { ok: false, error: 'Välj ett giltigt tonläge.' };
  const hint = (draft.hint ?? '').trim();
  if (hint.length > PP_HINT_MAX) return { ok: false, error: `Notering får vara högst ${PP_HINT_MAX} tecken.` };
  return { ok: true, value: { text, category: draft.category, situation: draft.situation, tone: draft.tone, hint: hint || undefined } };
}

export function newOwnId(now: number = Date.now(), rand: number = Math.random()): string {
  return `egen-${now.toString(36)}-${Math.floor(rand * 1e6).toString(36)}`;
}

/** Lägger till eller uppdaterar en egen formulering. Övriga rörs inte. */
export function upsertOwnPhrase(list: OwnPhrase[], id: string | null, draft: PhraseDraft, now: string): OwnPhrase[] {
  if (id === null) {
    const created: OwnPhrase = { id: newOwnId(), ...draft, own: true, updatedAt: now };
    return [created, ...list];
  }
  return list.map((p) => (p.id === id ? { ...p, ...draft, own: true, updatedAt: now } : p));
}

export function removeOwnPhrase(list: OwnPhrase[], id: string): OwnPhrase[] {
  return list.filter((p) => p.id !== id);
}

/** Tar bort ogiltiga poster som hamnat i localStorage (t.ex. från en äldre version). */
export function sanitizeOwnPhrases(raw: unknown): OwnPhrase[] {
  if (!Array.isArray(raw)) return [];
  const out: OwnPhrase[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.startsWith('egen-')) continue;
    const v = validatePhraseDraft({
      text: typeof r.text === 'string' ? r.text : '',
      category: r.category as PhraseCategoryId,
      situation: r.situation as PhraseSituation,
      tone: r.tone as PhraseTone,
      hint: typeof r.hint === 'string' ? r.hint : undefined,
    });
    if (!v.ok) continue;
    out.push({ id: r.id, ...v.value, own: true, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Senast använda — håller ordningen, senast använd först.
 * ------------------------------------------------------------------ */
export function recordRecent(ids: string[], id: string, max: number = PP_MAX_RECENT): string[] {
  return [id, ...ids.filter((x) => x !== id)].slice(0, max);
}

/* ------------------------------------------------------------------ *
 * Sök och filter
 * ------------------------------------------------------------------ */
export type LibraryScope = 'alla' | 'favoriter' | 'senast' | 'egna';

export type FilterOptions = {
  query?: string;
  category?: PhraseCategoryId | null;
  tone?: PhraseTone | null;
  situation?: PhraseSituation | null;
  scope?: LibraryScope;
  /** Favoriter i form 'pp:<id>' (samma format som övriga favoriter). */
  favIds?: string[];
  /** Senast använda id i ordning, senast först. */
  recentIds?: string[];
};

function foldText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function searchableText(p: Phrase): string {
  return foldText([p.text, p.group ?? '', p.hint ?? '', categoryOf(p.category).label, situationLabel(p.situation), toneLabel(p.tone)].join(' '));
}

/** Filtrerar biblioteket + egna formuleringar. Egna visas bara när scope är 'alla', 'egna' eller om de är favoriter/senast. */
export function filterPhrases(all: Phrase[], opts: FilterOptions): Phrase[] {
  const scope = opts.scope ?? 'alla';
  const favs = new Set(opts.favIds ?? []);
  const recent = opts.recentIds ?? [];
  const terms = foldText(opts.query ?? '').split(' ').filter(Boolean);

  let list = all.filter((p) => {
    if (scope === 'egna' && !('own' in p && p.own)) return false;
    if (scope === 'favoriter' && !favs.has(`pp:${p.id}`)) return false;
    if (scope === 'senast' && !recent.includes(p.id)) return false;
    if (opts.category && p.category !== opts.category) return false;
    if (opts.tone && p.tone !== opts.tone) return false;
    if (opts.situation && p.situation !== opts.situation) return false;
    if (terms.length) {
      const hay = searchableText(p);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  if (scope === 'senast') {
    const pos = new Map(recent.map((id, i) => [id, i] as const));
    list = [...list].sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
  }
  return list;
}

/** Antal formuleringar per kategori i biblioteket (för kategorikorten). */
export function countByCategory(list: Phrase[]): Record<PhraseCategoryId, number> {
  const out = Object.fromEntries(PP_CATEGORIES.map((c) => [c.id, 0])) as Record<PhraseCategoryId, number>;
  for (const p of list) out[p.category] += 1;
  return out;
}

/** Deterministisk "dagens" formulering: samma dag ger samma förslag. */
export function dailyPhraseIndex(dateKey: string, count: number): number {
  if (count <= 0) return -1;
  let h = 0;
  for (let i = 0; i < dateKey.length; i += 1) h = (h * 31 + dateKey.charCodeAt(i)) >>> 0;
  return h % count;
}

