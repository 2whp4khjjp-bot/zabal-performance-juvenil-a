import type { MatchRecord } from '../types';
import { getMatchStage, matchesInScope, type MatchScope } from './matches';

/** Use the recorded matchday, never infer it from the date/order of postponed fixtures. */
export function matchdayLabel(match: Pick<MatchRecord, 'opponent'>) {
  const round = match.opponent.match(/\bJ(?:ornada)?[\s.:-]*(\d+)\b/i)?.[1];
  return round ? `Jornada ${Number(round)}` : 'Jornada no indicada';
}

export function playerMatchHistory(matches: MatchRecord[], playerId: string, scope: MatchScope) {
  const rows = matchesInScope(matches, scope).flatMap(match => {
    const entry = match.minutes.find(item => item.playerId === playerId);
    return entry ? [{ match, entry, matchday: matchdayLabel(match) }] : [];
  }).sort((a, b) => b.match.date.localeCompare(a.match.date) || b.match.id.localeCompare(a.match.id));
  const leagueRows = matchesInScope(matches, 'league').flatMap(match => match.minutes.filter(entry => entry.playerId === playerId));
  const needsReview = leagueRows.some(entry => {
    const excluded = entry.expulsionYellowCards ?? 0;
    return (excluded !== 0 && excluded !== 2)
      || (excluded === 2 && (entry.yellowCards !== 2 || entry.redCards !== 1))
      || (entry.yellowCards === 2 && entry.redCards === 1 && excluded !== 2);
  });
  const accumulation = leagueRows.reduce((sum, entry) => sum + (entry.yellowCards ?? 0) - (entry.expulsionYellowCards ?? 0), 0);
  return {
    rows,
    goalRows: rows.filter(row => (row.entry.goals ?? 0) > 0),
    disciplineRows: rows.filter(row => (row.entry.yellowCards ?? 0) > 0 || (row.entry.redCards ?? 0) > 0),
    servedRows: rows.filter(row => row.entry.suspensionServed === true),
    goals: rows.reduce((sum, row) => sum + (row.entry.goals ?? 0), 0),
    yellowCards: rows.reduce((sum, row) => sum + (row.entry.yellowCards ?? 0), 0),
    redCards: rows.reduce((sum, row) => sum + (row.entry.redCards ?? 0), 0),
    cycleBalance: needsReview ? null : accumulation % 5,
    needsReview,
    hasLeague: rows.some(row => getMatchStage(row.match) === 'league'),
  };
}
