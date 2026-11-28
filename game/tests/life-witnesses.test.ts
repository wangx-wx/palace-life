import { describe, expect, it } from 'vitest';
import witnesses from './fixtures/life-witnesses.json';
import { createGame, choose, advance } from '../src/core/game';
import { parseSave } from '../src/storage/local';
import { eventById } from '../src/data';

describe('真实开局到不同归属', () => {
  for (const witness of witnesses) it(witness.name, () => {
    let run = createGame('清禾', witness.origin, witness.allocation, witness.talents, witness.seed);
    for (const row of witness.trace) {
      expect(run.currentEventId).toBe(row.event);
      const event = eventById.get(row.event)!;
      const index = row.id ? event.choices.findIndex(c => c.id === row.id) : row.choice;
      run = choose(run, index);
      expect(parseSave(JSON.stringify(run))).toEqual(run);
      run = advance(run);
      expect(parseSave(JSON.stringify(run))).toEqual(run);
    }
    expect(run.phase).toBe('finished');
    expect(run.ending?.kind).toBe(witness.expectedKind);
    expect(run.age).toBe(witness.expectedAge);
    expect(() => choose(run, 0)).toThrow();
  });
});
