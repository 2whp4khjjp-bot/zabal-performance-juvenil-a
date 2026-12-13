import { describe, expect, it } from 'vitest';
import type { MatchRecord } from '../types';
import { matchdayLabel, playerMatchHistory } from './playerMatchHistory';

const game = (id: string, values: Partial<MatchRecord['minutes'][number]> = {}, stage: MatchRecord['stage'] = 'league'): MatchRecord => ({
  id, date: `2026-10-${id.padStart(2, '0')}`, type: 'official', stage, opponent: `J${id}-Rival`, durationMinutes: 90,
  createdAt: '', updatedAt: '', createdBy: 'staff', minutes: [{ playerId: 'p', playerName: 'Jugador', minutes: 0, ...values }],
});

describe('detalle de goles y disciplina', () => {
  it('agrupa los goles por acta y ordena del más reciente al más antiguo', () => {
    const matches = [game('1', { goals: 2 }), game('2', { goals: 0 }), game('3', { goals: 1 })];
    const result = playerMatchHistory(matches, 'p', 'league');
    expect(result.goals).toBe(3);
    expect(result.goalRows.map(row => [row.matchday, row.entry.goals])).toEqual([['Jornada 3', 1], ['Jornada 1', 2]]);
    expect(matches.map(match => match.id)).toEqual(['1', '2', '3']);
  });
  it('respeta el periodo y no mezcla las amarillas de pretemporada con el ciclo de liga', () => {
    const matches = [game('1', { goals: 4, yellowCards: 2 }, 'preseason'), game('2', { goals: 1, yellowCards: 1 })];
    expect(playerMatchHistory(matches, 'p', 'league')).toMatchObject({ goals: 1, yellowCards: 1, cycleBalance: 1 });
    expect(playerMatchHistory(matches, 'p', 'all')).toMatchObject({ goals: 5, yellowCards: 3, cycleBalance: 1 });
    expect(playerMatchHistory(matches, 'p', 'preseason').goals).toBe(4);
  });
  it('conserva las dos amarillas en el historial pero fuera del saldo del ciclo', () => {
    const result = playerMatchHistory([game('1', { yellowCards: 2, redCards: 1, expulsionYellowCards: 2 }), game('2', { yellowCards: 1 })], 'p', 'league');
    expect(result).toMatchObject({ yellowCards: 3, redCards: 1, cycleBalance: 1, needsReview: false });
    expect(result.disciplineRows).toHaveLength(2);
  });
  it('muestra solamente los cumplimientos marcados manualmente en las actas', () => {
    const result = playerMatchHistory([game('1', { redCards: 1 }), game('2'), game('3', { suspensionServed: true })], 'p', 'league');
    expect(result.servedRows.map(row => row.match.id)).toEqual(['3']);
    expect(result.disciplineRows.map(row => row.match.id)).toEqual(['1']);
  });
  it('no presenta como fiable un saldo con una expulsión antigua o sin clasificar', () => {
    expect(playerMatchHistory([game('1', { yellowCards: 2, redCards: 1, expulsionYellowCards: 1 })], 'p', 'league').cycleBalance).toBeNull();
    expect(playerMatchHistory([game('1', { yellowCards: 2, redCards: 1 })], 'p', 'league').needsReview).toBe(true);
  });
  it('reinicia el saldo cada cinco amarillas y no inventa la jornada de un partido', () => {
    expect(playerMatchHistory(Array.from({ length: 6 }, (_, index) => game(String(index + 1), { yellowCards: 1 })), 'p', 'league').cycleBalance).toBe(1);
    expect(matchdayLabel({ opponent: 'Jornada 12 · Rival' })).toBe('Jornada 12');
    expect(matchdayLabel({ opponent: 'Rival' })).toBe('Jornada no indicada');
  });
  it('no incluye datos de otro jugador y permite un historial vacío', () => {
    expect(playerMatchHistory([game('1', { goals: 2 })], 'otro', 'all')).toMatchObject({ goals: 0, goalRows: [], disciplineRows: [], servedRows: [] });
  });
});
