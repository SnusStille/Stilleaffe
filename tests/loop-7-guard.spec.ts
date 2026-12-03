import { describe, expect, it } from 'vitest';
import { LOOP_SCRIPT, scriptToPlainText } from '@/lib/strategies';

// Låst text för Loop 1 (befintligt manus). Ändras den här är det ett fel, inte en uppdatering.
describe('Loop 1 är orört', () => {
  it('klartext matchar den fastställda versionen', async () => {
    await expect(scriptToPlainText(LOOP_SCRIPT)).toMatchFileSnapshot('./__snapshots__/loop-1.txt');
  });
});
