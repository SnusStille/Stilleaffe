/* @vitest-environment jsdom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFavorites, useFavorites } from '@/lib/favorites';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('useFavorites cross-instance persistence', () => {
  it('synchronizes same-tab hook instances without render-phase updates', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const first = renderHook(() => useFavorites('stille'));
    const second = renderHook(() => useFavorites('stille'));

    act(() => first.result.current.toggle('script:grunden'));

    expect(first.result.current.has('script:grunden')).toBe(true);
    expect(second.result.current.has('script:grunden')).toBe(true);
    expect(loadFavorites('stille')).toEqual(['script:grunden']);
    expect(errors.mock.calls.flat().join(' ')).not.toContain('Cannot update a component');
  });

  it('syncs changes from another tab and keeps each username isolated', () => {
    const stille = renderHook(() => useFavorites('stille'));
    const affe = renderHook(() => useFavorites('affe'));
    const externalValue = ['konk:uc', 'script:story'];

    act(() => {
      window.localStorage.setItem('ll_favs_v1:stille', JSON.stringify(externalValue));
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'll_favs_v1:stille',
          newValue: JSON.stringify(externalValue),
        }),
      );
    });

    expect(stille.result.current.favs).toEqual(externalValue);
    expect(affe.result.current.favs).toEqual([]);
  });
});
