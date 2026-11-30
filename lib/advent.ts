export type AdventDoorKind =
  | 'challenge'
  | 'quiz'
  | 'scratch'
  | 'riddle'
  | 'tip'
  | 'team_gate'
  | 'finale';

export type AdventDoor = {
  day: number; // 1..24
  title: string;
  category: string;
  kind: AdventDoorKind;
  points: number;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  answerText?: string;
  rewardText: string;
};

export function stockholmTodayISO(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isDoorUnlocked(day: number, todayISO = stockholmTodayISO()): boolean {
  if (day < 1 || day > 24) return false;
  const doorDate = `2026-12-${String(day).padStart(2, '0')}`;
  return todayISO >= doorDate;
}

export const ADVENT_DOORS: AdventDoor[] = [
  {
    day: 1,
    title: 'The December Kickoff',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 50,
    prompt: 'Första dagen i december! Registrera dagens resultat och sätt tonen för Road to 100K.',
    rewardText: 'Achievement: December Starter (+50p)',
  },
  {
    day: 2,
    title: 'Brandkollen-quiz',
    category: 'Quiz',
    kind: 'quiz',
    points: 40,
    prompt: 'Vad är det viktigaste i öppningen av ett Brandkollen-samtal enligt Vipo Playbook?',
    options: [
      'Prata pris direkt inom 10 sekunder',
      'Ställa en snabb fråga om när brandskyddet kontrollerades senast',
      'Skicka en PDF innan man presenterar sig',
    ],
    correctIndex: 1,
    rewardText: 'Rätt svar ger +40p till teamet!',
  },
  {
    day: 3,
    title: 'Skraplott: Hemlig Boost',
    category: 'Överraskning',
    kind: 'scratch',
    points: 60,
    prompt: 'Skrapa fram dagens hemliga decemberboost!',
    rewardText: 'Dagens boost: Dubbel energi på eftermiddagens samtal (+60p)',
  },
  {
    day: 4,
    title: 'Fredagsgåtan',
    category: 'Gåta',
    kind: 'riddle',
    points: 45,
    prompt: 'Jag stiger när du gör bra avslut, men sjunker om du bara jagar volym utan kvalitet. Vad är jag?',
    answerText: 'snitt-tb',
    rewardText: 'Rätt! Högt Snitt-TB tar oss till 100K (+45p)',
  },
  {
    day: 5,
    title: 'Loop Close-mästaren',
    category: 'Säljutveckling',
    kind: 'tip',
    points: 35,
    prompt: 'Öva på Loop Close idag: "För att du ska slippa tänka på det här framöver lägger vi upp det direkt från idag. Stämmer din adress?"',
    rewardText: 'Playbook-övning avklarad (+35p)',
  },
  {
    day: 6,
    title: 'Tre-i-topp: Team Gate',
    category: 'Teamutmaning',
    kind: 'team_gate',
    points: 100,
    prompt: 'Alla tre (Andreen, Fredland & Stille) måste öppna och bekräfta denna lucka för att låsa upp Team Bonus!',
    rewardText: 'Secret Team Bonus Unlocked (+100p)',
  },
  {
    day: 7,
    title: 'Monday Takeover',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 60,
    prompt: 'Ny vecka! Målet idag är minst 4 500 kr TB innan dagen är slut.',
    rewardText: 'Monday Takeover Badge (+60p)',
  },
  {
    day: 8,
    title: 'Invändningsduellen',
    category: 'Quiz',
    kind: 'quiz',
    points: 45,
    prompt: 'Kunden säger: "Jag har inte tid just nu." Vad är bästa svaret?',
    options: [
      'Okej, hejdå!',
      'Helt förståeligt – det tar 90 sekunder att se om ni ens är aktuella. Nu eller kl 15:00?',
      'Du måste lyssna på mig nu.',
    ],
    correctIndex: 1,
    rewardText: 'Snyggt hanterat! (+45p)',
  },
  {
    day: 9,
    title: 'Snitt-TB-jakten',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 55,
    prompt: 'Fokusera på kvalitet idag: sikta på minst 500 kr i snitt-TB per affär.',
    rewardText: 'Quality First (+55p)',
  },
  {
    day: 10,
    title: 'Skraplott: Chefernas Överraskning',
    category: 'Överraskning',
    kind: 'scratch',
    points: 75,
    prompt: 'Skrapa fram en personlig hälsning och bonus från Andreen & Fredland!',
    rewardText: 'Andreen & Fredland bjuder på fredagsfika om veckomålet nås (+75p)',
  },
  {
    day: 11,
    title: 'Konsumentkollen-expert',
    category: 'Säljutveckling',
    kind: 'tip',
    points: 40,
    prompt: 'Lyft fram tryggheten: många betalar för tjänster de inte använder. En snabb genomgång sparar både tid och pengar.',
    rewardText: 'Konsumentkollen-insikt sparad (+40p)',
  },
  {
    day: 12,
    title: 'Halvvägs-check',
    category: 'Quiz',
    kind: 'quiz',
    points: 50,
    prompt: 'Vilken nivå är "Main Target" i December 2026 Takeover?',
    options: ['60 000 kr TB', '80 000 kr TB', '100 000 kr TB'],
    correctIndex: 1,
    rewardText: '80 000 kr TB är Main Target – sen kör vi Beast Mode! (+50p)',
  },
  {
    day: 13,
    title: 'Lucia-ljuset',
    category: 'Teamutmaning',
    kind: 'team_gate',
    points: 90,
    prompt: 'Glad Lucia! Alla tre i teamet checkar in här för att tända Lucia-bonusen.',
    rewardText: 'Lucia Team Spirit (+90p)',
  },
  {
    day: 14,
    title: 'Ny Vecka, Nya Rekord',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 60,
    prompt: 'Sätt veckans högsta dagsnotering redan på måndagen.',
    rewardText: 'Pace Setter (+60p)',
  },
  {
    day: 15,
    title: 'Julgåtan #2',
    category: 'Gåta',
    kind: 'riddle',
    points: 45,
    prompt: 'Jag har 24 luckor men inga nycklar, och jag ger energi varje morgon i december. Vad är jag?',
    answerText: 'julkalender',
    rewardText: 'Rätt! Label Lab Christmas 2026 (+45p)',
  },
  {
    day: 16,
    title: 'Mejl-invändningen',
    category: 'Säljutveckling',
    kind: 'tip',
    points: 40,
    prompt: 'När kunden ber om mejl: "Självklart, men för att inte skicka fel villkor behöver jag stämma av två korta saker först."',
    rewardText: 'Mejl-hantering klar (+40p)',
  },
  {
    day: 17,
    title: 'Skraplott: Secret Multiplier',
    category: 'Överraskning',
    kind: 'scratch',
    points: 80,
    prompt: 'Skrapa fram dagens hemliga poängmultiplikator!',
    rewardText: 'Jackpot! +80 poäng rakt in på teamkontot',
  },
  {
    day: 18,
    title: 'Vipo-kunskap',
    category: 'Quiz',
    kind: 'quiz',
    points: 50,
    prompt: 'Hur många personer ingår i kärnteamet i Label Lab?',
    options: ['2 personer', '3 personer (Andreen, Fredland & Stille)', '4 personer'],
    correctIndex: 1,
    rewardText: 'One Team. One Target. (+50p)',
  },
  {
    day: 19,
    title: 'Helgspurten',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 65,
    prompt: 'Avsluta arbetsveckan starkt – varje affär idag tar oss närmare Beast Mode.',
    rewardText: 'Weekend Closer (+65p)',
  },
  {
    day: 20,
    title: 'Fjärde Advent: Team Gate',
    category: 'Teamutmaning',
    kind: 'team_gate',
    points: 110,
    prompt: 'Fjärde advent! Alla tre i teamet måste checka in för att låsa upp slutspurtsbonusen.',
    rewardText: 'Final Push Unlocked (+110p)',
  },
  {
    day: 21,
    title: 'Sista Måndagen',
    category: 'Säljutmaning',
    kind: 'challenge',
    points: 70,
    prompt: 'Sista hela arbetsveckan före jul. Ge allt på telefonen idag!',
    rewardText: 'December Warrior (+70p)',
  },
  {
    day: 22,
    title: 'Skraplott: Guld-luckan',
    category: 'Överraskning',
    kind: 'scratch',
    points: 85,
    prompt: 'Skrapa fram en exklusiv guldöverraskning!',
    rewardText: 'Golden Ticket (+85p)',
  },
  {
    day: 23,
    title: 'Uppesittarkväll',
    category: 'Säljutveckling',
    kind: 'tip',
    points: 50,
    prompt: 'Reflektera över månadens bästa samtal hittills och ta med den känslan in i julafton och mellandagarna.',
    rewardText: 'Redo för Julafton (+50p)',
  },
  {
    day: 24,
    title: 'JULAFTON — THE GRAND FINALE',
    category: 'Julaftonslucka',
    kind: 'finale',
    points: 200,
    prompt: 'God Jul Andreen, Fredland & Stille! Ni har tagit er igenom 24 dagar av December Takeover tillsammans.',
    rewardText: 'Exklusiv Achievement: Label Lab Christmas Legend 2026 (+200p)',
  },
];
