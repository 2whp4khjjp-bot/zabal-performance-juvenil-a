import { useMemo } from 'react';
import { Pencil, ShieldAlert } from 'lucide-react';
import type { MatchRecord, Player } from '../types';
import { getMatchStage, matchStageLabel } from '../utils/matches';
import { matchdayLabel } from '../utils/playerMatchHistory';
import { matchCards, matchResult, refereeSummaries } from '../utils/referees';

type Props = { matches: MatchRecord[]; players: Player[]; onEdit: (match: MatchRecord) => void };
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('es-ES');
const penalty = (value: number | undefined) => value === undefined ? 'Sin registrar' : String(value);

export function RefereesPanel({ matches, players, onEdit }: Props) {
  const { referees, unassigned } = useMemo(() => refereeSummaries(matches), [matches]);
  return <section className="referees-panel" aria-labelledby="referees-heading">
    <div className="panel-card__heading"><div><p className="eyebrow eyebrow--dark">Historial arbitral</p><h2 id="referees-heading">Árbitros que nos han dirigido</h2><p>Resultados y tarjetas del Zabal, penaltis y observaciones de las actas del periodo seleccionado.</p></div><ShieldAlert aria-hidden="true" /></div>
    {!referees.length && <div className="empty-state compact"><ShieldAlert size={30} /><h3>Sin árbitros registrados</h3><p>Añade el nombre del árbitro en el acta de cada partido para generar este resumen.</p></div>}
    <div className="referee-list">{referees.map(referee => <details className="referee-card" key={referee.key}>
      <summary><span className="referee-card__name">{referee.name}</span><span className="referee-card__count">{referee.matches.length} partido(s)</span><span className="referee-card__results">{referee.wins} V · {referee.draws} E · {referee.losses} D{referee.unknownResults ? ` · ${referee.unknownResults} sin resultado` : ''}</span><span className="referee-card__results" data-feature="cards">{referee.yellowCards} amarillas · {referee.redCards} rojas · Penaltis: {referee.penaltiesForReported ? referee.penaltiesFor : '—'} a favor / {referee.penaltiesAgainstReported ? referee.penaltiesAgainst : '—'} en contra</span></summary>
      <div className="referee-card__body">
        <div className="referee-metrics">
          <div data-feature="cards"><strong><i className="card-mark card-mark--yellow" aria-hidden="true" /> {referee.yellowCards}</strong><span>Amarillas al Zabal</span></div>
          <div data-feature="cards"><strong><i className="card-mark card-mark--red" aria-hidden="true" /> {referee.redCards}</strong><span>Rojas al Zabal</span><small>{referee.doubleYellow} por doble amarilla</small></div>
          <div><strong>{referee.penaltiesForReported ? referee.penaltiesFor : '—'}</strong><span>Penaltis a favor</span><small>Informado en {referee.penaltiesForReported}/{referee.matches.length} actas</small></div>
          <div><strong>{referee.penaltiesAgainstReported ? referee.penaltiesAgainst : '—'}</strong><span>Penaltis en contra</span><small>Informado en {referee.penaltiesAgainstReported}/{referee.matches.length} actas</small></div>
        </div>
        <p className="referee-card__legend">V: victorias · E: empates · D: derrotas. Las tarjetas incluyen las dos amarillas de una expulsión; no son el saldo del ciclo. Los penaltis son los señalados, no solo los marcados.</p>
        <p className="referee-card__notes-count">{referee.notesMatches} acta(s) con observaciones o incidencias.</p>
        <div className="referee-matches">{referee.matches.map(match => <RefereeMatch key={match.id} match={match} players={players} onEdit={onEdit} />)}</div>
      </div>
    </details>)}</div>
    {unassigned.length > 0 && <details className="referee-unassigned"><summary>Partidos sin árbitro registrado ({unassigned.length})</summary><p>No se incluyen en los totales de ningún árbitro.</p>{unassigned.map(match => <div key={match.id}><span>{dateLabel(match.date)} · {match.opponent}</span><button type="button" className="text-button" onClick={() => onEdit(match)}>Completar acta</button></div>)}</details>}
  </section>;
}

function RefereeMatch({ match, players, onEdit }: { match: MatchRecord; players: Player[]; onEdit: Props['onEdit'] }) {
  const cards = matchCards(match), result = matchResult(match);
  const captain = players.find(player => player.id === match.captainId)?.name || match.minutes.find(entry => entry.playerId === match.captainId)?.playerName || 'Sin registrar';
  return <article className="referee-match">
    <div className="referee-match__heading"><div><small>{matchdayLabel(match)} · {dateLabel(match.date)} · {matchStageLabel(getMatchStage(match))}</small><h3>{match.opponent}</h3></div><button type="button" className="button button--secondary" aria-label={`Editar acta contra ${match.opponent}`} onClick={() => onEdit(match)}><Pencil size={15} /> Editar acta</button></div>
    <p className="referee-match__result">{result ? <><strong>{match.goalsFor} – {match.goalsAgainst}</strong><span>{result} · Zabal – rival</span></> : <span>Resultado sin registrar</span>}</p>
    <div className="referee-match__facts"><span data-feature="cards">{cards.yellow} amarillas · {cards.red} rojas ({cards.doubleYellow} por doble amarilla)</span><span>Penaltis a favor: <strong>{penalty(match.penaltiesFor)}</strong> · En contra: <strong>{penalty(match.penaltiesAgainst)}</strong></span><span>{match.type === 'official' ? 'Oficial' : 'Amistoso'} · {match.durationMinutes} minutos · Capitán: {captain}</span></div>
    <div className="referee-match__notes"><h4>Observaciones del arbitraje</h4><p>{match.refereeNotes?.trim() || 'Sin observaciones arbitrales registradas.'}</p><h4>Incidencias del partido</h4><p>{match.incidents?.trim() || 'Sin incidencias registradas.'}</p></div>
    <details className="referee-match__players"><summary>Ver detalle de la plantilla del acta ({match.minutes.length})</summary><ul>{match.minutes.map(entry => <li key={entry.playerId}><strong>{entry.number ? `${entry.number} · ` : ''}{entry.playerName}</strong><span>{entry.starter ? 'Titular' : entry.calledUp === false ? 'No convocado' : entry.calledUp ? 'Convocado' : 'Convocatoria sin indicar'} · {entry.minutes} min · {entry.goals ?? 0} goles</span><span data-feature="cards">{entry.yellowCards ?? 0} amarillas · {entry.redCards ?? 0} rojas{entry.expulsionYellowCards === 2 ? ' · Expulsión por doble amarilla' : ''}{entry.suspensionServed ? ' · Sanción cumplida' : ''}</span></li>)}</ul></details>
  </article>;
}
