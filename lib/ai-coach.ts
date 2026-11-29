import type { AiCoachStatus } from '@/lib/types';

export type AiCoachPromptSuggestion = {
  id: string;
  title: string;
  prompt: string;
  category: 'konvertering' | 'takt' | 'tb' | 'samtal';
};

export const AI_COACH_SUGGESTIONS: AiCoachPromptSuggestion[] = [
  {
    id: 'conversion',
    title: 'Analysera min konvertering',
    prompt: 'Analysera min konvertering mellan samtal, kontakter och avslut denna månad och visa var jag tappar minst friktion.',
    category: 'konvertering',
  },
  {
    id: 'pace',
    title: 'Plan för veckans sista sälj',
    prompt: 'Hur många sälj per arbetsdag behöver jag resten av veckan och månaden för att passera mitt mål med god marginal?',
    category: 'takt',
  },
  {
    id: 'tb',
    title: 'Höj mitt snitt-TB per affär',
    prompt: 'Hur kan jag öka snitt-TB per affär i balansen mellan Brandkollen och Konsumentkollen baserat på mina senaste dagar?',
    category: 'tb',
  },
  {
    id: 'opener',
    title: 'Förbättra första 15 sekunderna',
    prompt: 'Ge mig tre konkreta sätt att vässa öppningen de första 15 sekunderna baserat på mitt dagliga fokus.',
    category: 'samtal',
  },
];

export const AI_COACH_ROADMAP = [
  {
    id: 'call-coach',
    title: 'Samtalsanalys & invändningar',
    description: 'Få strukturerad feedback på öppningar, behovsanalys och vanliga invändningar kopplade till din dagsdata.',
    eta: 'Nästa steg',
  },
  {
    id: 'morning-brief',
    title: 'Personlig morgonbriefing',
    description: 'Automatisk sammanfattning av gårdagens rytm och ett konkret förslag till dagens fokusmål vid inloggning.',
    eta: 'Kommande API',
  },
  {
    id: 'forecast-coach',
    title: 'Smart mål- & TB-coach',
    description: 'Löpande simulering av vad 1 extra kontakt eller +150 kr i snitt-TB ger på slutresultatet för månaden.',
    eta: 'Kommande API',
  },
] as const;

/**
 * Clean future integration status hook for Label Lab AI Coach.
 * Note: Intentionally stays explicitly disconnected (`connected: false`) until
 * AI Coach API hookup is activated in the next phase — never fabricates AI answers.
 */
export function getAiCoachStatus(): AiCoachStatus {
  return {
    connected: false,
    provider: 'Anthropic Claude (förberedd)',
    model: null,
    reason: 'AI-integrationen är ännu inte ansluten. API-koppling läggs till i nästa steg.',
  };
}
