import type { MatchRecord } from '../types';

export const refereeKey = (name: string) => name.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
export function matchResult(match: MatchRecord) {
  if (!Number.isInteger(match.goalsFor) || !Number.isInteger(match.goalsAgainst)) return null;
  return match.goalsFor! > match.goalsAgainst! ? 'Victoria' : match.goalsFor === match.goalsAgainst ? 'Empate' : 'Derrota';
}
export function matchCards(match: MatchRecord) {
  return match.minutes.reduce((sum, entry) => ({ yellow: sum.yellow + (entry.yellowCards ?? 0), red: sum.red + (entry.redCards ?? 0), doubleYellow: sum.doubleYellow + (entry.expulsionYellowCards === 2 ? 1 : 0) }), { yellow: 0, red: 0, doubleYellow: 0 });
}
export function refereeSummaries(matches: MatchRecord[]) {
  const grouped = new Map<string, { name: string; matches: MatchRecord[] }>();
  const unassigned: MatchRecord[] = [];
  const seen = new Set<string>();
  [...matches].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).forEach(match => {
    if (seen.has(match.id)) return;
    seen.add(match.id);
    const name = (match.referee ?? '').trim().replace(/\s+/g, ' ');
    if (!name) { unassigned.push(match); return; }
    const key = refereeKey(name);
    if (!grouped.has(key)) grouped.set(key, { name, matches: [] });
    grouped.get(key)!.matches.push(match);
  });
  const referees = [...grouped.entries()].map(([key, group]) => {
    const totals = group.matches.reduce((total, match) => {
      const result = matchResult(match), cards = matchCards(match);
      if (result === 'Victoria') total.wins++;
      else if (result === 'Empate') total.draws++;
      else if (result === 'Derrota') total.losses++;
      else total.unknownResults++;
      total.yellowCards += cards.yellow; total.redCards += cards.red; total.doubleYellow += cards.doubleYellow;
      if (Number.isInteger(match.penaltiesFor)) { total.penaltiesFor += match.penaltiesFor!; total.penaltiesForReported++; }
      if (Number.isInteger(match.penaltiesAgainst)) { total.penaltiesAgainst += match.penaltiesAgainst!; total.penaltiesAgainstReported++; }
      if (match.refereeNotes?.trim() || match.incidents?.trim()) total.notesMatches++;
      return total;
    }, { wins: 0, draws: 0, losses: 0, unknownResults: 0, yellowCards: 0, redCards: 0, doubleYellow: 0, penaltiesFor: 0, penaltiesAgainst: 0, penaltiesForReported: 0, penaltiesAgainstReported: 0, notesMatches: 0 });
    return { key, ...group, ...totals };
  }).sort((a, b) => b.matches.length - a.matches.length || a.name.localeCompare(b.name, 'es'));
  return { referees, unassigned };
}
