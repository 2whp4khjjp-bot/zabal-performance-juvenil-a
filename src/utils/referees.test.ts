import { describe, expect, it } from 'vitest';
import type { MatchRecord } from '../types';
import { matchCards, matchResult, refereeSummaries } from './referees';
const match = (id: string, extra: Partial<MatchRecord> = {}): MatchRecord => ({ id, date: `2026-10-${id.padStart(2, '0')}`, type: 'official', stage: 'league', opponent: 'Rival', durationMinutes: 90, minutes: [], createdAt: '', updatedAt: '', createdBy: '', ...extra });
describe('historial arbitral', () => {
  it('agrupa variaciones de espacios, mayúsculas y tildes sin perder las actas', () => {
    const result = refereeSummaries([match('1', { referee: ' José  Pérez ' }), match('2', { referee: 'JOSE PEREZ' }), match('3', { referee: 'Otro Pérez' })]);
    expect(result.referees).toHaveLength(2);
    expect(result.referees[0].matches.map(m => m.id)).toEqual(['2', '1']);
  });
  it('calcula victorias, empates y derrotas sin convertir un resultado vacío en 0–0', () => {
    const [row] = refereeSummaries([match('1', { referee: 'A', goalsFor: 2, goalsAgainst: 1 }), match('2', { referee: 'A', goalsFor: 0, goalsAgainst: 0 }), match('3', { referee: 'A', goalsFor: 1, goalsAgainst: 3 }), match('4', { referee: 'A' })]).referees;
    expect(row).toMatchObject({ wins: 1, draws: 1, losses: 1, unknownResults: 1 });
    expect(matchResult(match('1'))).toBeNull();
  });
  it('cuenta las tarjetas reales, incluidas las dos de una doble amarilla', () => {
    const game = match('1', { minutes: [{ playerId: 'p', playerName: 'Jugador', minutes: 0, yellowCards: 2, redCards: 1, expulsionYellowCards: 2 }] });
    expect(matchCards(game)).toEqual({ yellow: 2, red: 1, doubleYellow: 1 });
  });
  it('distingue penaltis sin dato de cero y conserva todas las observaciones', () => {
    const [row] = refereeSummaries([match('1', { referee: 'A', penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: 'Criterio registrado' }), match('2', { referee: 'A', penaltiesFor: 2, incidents: 'Incidencia del partido' }), match('3', { referee: 'A' })]).referees;
    expect(row).toMatchObject({ penaltiesFor: 2, penaltiesAgainst: 1, penaltiesForReported: 2, penaltiesAgainstReported: 1, notesMatches: 2 });
    expect(row.matches.find(m => m.id === '1')?.refereeNotes).toBe('Criterio registrado');
  });
  it('separa los partidos sin árbitro y no suma dos veces un ID repetido', () => {
    const game = match('1', { referee: 'A' });
    const result = refereeSummaries([game, game, match('2', { referee: '   ' })]);
    expect(result.referees[0].matches).toHaveLength(1);
    expect(result.unassigned.map(m => m.id)).toEqual(['2']);
  });
});
