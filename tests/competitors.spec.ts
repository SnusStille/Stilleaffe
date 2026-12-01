import { describe, expect, it } from 'vitest';
import {
  COMPETITORS,
  COMPETITOR_CATEGORIES,
  searchCompetitors,
} from '@/lib/competitors';

describe('Konkurrentbank — dataintegritet', () => {
  it('alla tre kategorier finns och har profiler', () => {
    expect(COMPETITOR_CATEGORIES.map((c) => c.id)).toEqual(['id-skydd', 'brand', 'bolag']);
    // Kategorierna speglar våra tjänster — Konsumentkollen ÄR vårt ID-skydd
    expect(COMPETITOR_CATEGORIES.map((c) => c.label)).toEqual(['Konsumentkollen', 'Brandkollen', 'Bolagskollen']);
    for (const cat of COMPETITOR_CATEGORIES) {
      expect(COMPETITORS.filter((c) => c.category === cat.id).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('varje profil har källa, kontrolldatum och "att känna till"-sektion', () => {
    for (const c of COMPETITORS) {
      expect(c.sources.length, `${c.id} saknar källa`).toBeGreaterThanOrEqual(1);
      expect(c.checked, `${c.id} saknar kontrolldatum`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.knowBefore.length, `${c.id} saknar knowBefore`).toBeGreaterThanOrEqual(1);
      for (const s of c.sources) {
        expect(s.url).toMatch(/^https:\/\//);
        expect(['official', 'external']).toContain(s.kind);
      }
    }
  });

  it('inga priser är påhittade — overifierade priser är markerade', () => {
    for (const c of COMPETITORS) {
      if (!c.priceVerified) {
        const flagged =
          /riktpris|inte offentligt|ej publicerat|offert|overifierat|kontrollera|enligt|ca |extern/i.test(c.price);
        expect(flagged, `${c.id} har overifierat pris utan markering: ${c.price}`).toBe(true);
      }
      // Svagheter får aldrig vara tomma påståenden utan möjlighet till spårbarhet
      for (const l of c.limitations) {
        expect(l.length).toBeGreaterThan(10);
      }
    }
  });

  it('unika id:n och profiler går att söka fram', () => {
    const ids = new Set(COMPETITORS.map((c) => c.id));
    expect(ids.size).toBe(COMPETITORS.length);

    expect(searchCompetitors('mysafety', 'alla').map((c) => c.id)).toContain('mysafety');
    expect(searchCompetitors('verisure', 'brand').map((c) => c.id)).toEqual(['verisure']);
    expect(searchCompetitors('bolagskapning', 'alla').map((c) => c.id)).toContain('uc-hall-koll');
    expect(searchCompetitors('finnsintexyz', 'alla')).toEqual([]);
    expect(searchCompetitors('', 'bolag').every((c) => c.category === 'bolag')).toBe(true);
  });

  it('grundmanusets motfråge-bolag finns: Riksskydd, Sinfrid, Keycode, Svensk Säkerhetstjänst', () => {
    // Grunden-manuset nämner dessa — de MÅSTE gå att slå upp under samtalet
    expect(searchCompetitors('riksskydd', 'alla').map((c) => c.id)).toContain('riksskydd');
    expect(searchCompetitors('sinfrid', 'alla').map((c) => c.id)).toContain('sinfrid');
    expect(searchCompetitors('keycode', 'alla').map((c) => c.id)).toContain('keycode');
    expect(searchCompetitors('svensk säkerhetstjänst', 'alla').map((c) => c.id)).toContain('sst');
    // Alla fyra hör hemma under Konsumentkollen (id-skydd-kategorin)
    for (const id of ['riksskydd', 'sinfrid', 'keycode', 'sst']) {
      expect(COMPETITORS.find((c) => c.id === id)!.category).toBe('id-skydd');
    }
  });

  it('Kreddy och Verisure ID-skydd är sökbara och ärligt källhänvisade', () => {
    expect(searchCompetitors('kreddy', 'alla').map((c) => c.id)).toContain('kreddy');
    expect(searchCompetitors('lendo', 'alla').map((c) => c.id)).toContain('kreddy');
    const verisureId = COMPETITORS.find((c) => c.id === 'verisure-idskydd')!;
    expect(verisureId.category).toBe('id-skydd');
    // Verisure ID-skydds pris är inte publikt verifierbart — flaggat
    expect(verisureId.priceVerified).toBe(false);
    expect(verisureId.unverified.length).toBeGreaterThan(0);
  });

  it('Bevakia är ärligt markerad som overifierad — inget påhittat innehåll', () => {
    const bevakia = COMPETITORS.find((c) => c.id === 'bevakia')!;
    expect(bevakia.includes).toEqual([]);
    expect(bevakia.unverified.length).toBeGreaterThan(0);
    expect(bevakia.priceVerified).toBe(false);
  });
});
