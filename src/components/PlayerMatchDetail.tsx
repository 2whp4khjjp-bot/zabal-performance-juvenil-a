import { useEffect, useId, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Goal, ShieldAlert, X } from 'lucide-react';
import type { MatchRecord, Player } from '../types';
import { getMatchStage, matchScopeLabel, matchStageLabel, type MatchScope } from '../utils/matches';
import { playerMatchHistory } from '../utils/playerMatchHistory';

type Props = { player: Player; matches: MatchRecord[]; scope: MatchScope; onClose: () => void };
const displayDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });

export function PlayerMatchDetail({ player, matches, scope, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const data = useMemo(() => playerMatchHistory(matches, player.id, scope), [matches, player.id, scope]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  const matchInfo = (row: typeof data.rows[number]) => <div className="player-match-detail__match-info">
    <span className="player-match-detail__matchday">{row.matchday}</span>
    <strong>{row.match.opponent}</strong>
    <small>{displayDate(row.match.date)} · {matchStageLabel(getMatchStage(row.match))}</small>
  </div>;

  return createPortal(<dialog className="player-match-detail" ref={dialogRef} aria-labelledby={titleId} onClose={onClose}>
    <header className="player-match-detail__header">
      <div><p className="eyebrow eyebrow--dark">Detalle del jugador · {matchScopeLabel(scope)}</p><h1 id={titleId}>{player.name}</h1><p>Dorsal {player.number ?? 'sin asignar'} · Goles, tarjetas y sanciones</p></div>
      <form method="dialog"><button type="submit" autoFocus aria-label="Cerrar detalle del jugador"><X size={21} /></button></form>
    </header>
    <div className="player-match-detail__body">
      <div className="player-match-detail__summary" aria-label="Totales del periodo">
        <div><strong>{data.goals}</strong><span>Goles</span></div>
        <div data-feature="cards"><strong>{data.yellowCards}</strong><span>Amarillas totales</span></div>
        <div data-feature="cards"><strong>{data.redCards}</strong><span>Rojas</span></div>
      </div>

      <section aria-labelledby={`${titleId}-goals`}><h2 id={`${titleId}-goals`}><Goal size={19} /> Goles por jornada</h2>
        {data.goalRows.length ? <ul className="player-match-detail__list">{data.goalRows.map(row => <li key={row.match.id}>{matchInfo(row)}<span className="player-match-detail__goal-count">{row.entry.goals}<small>{row.entry.goals === 1 ? 'gol' : 'goles'}</small></span></li>)}</ul> : <p className="player-match-detail__empty">Sin goles registrados en este periodo.</p>}
      </section>

      <section data-feature="cards" aria-labelledby={`${titleId}-cards`}><h2 id={`${titleId}-cards`}><ShieldAlert size={19} /> Tarjetas por partido</h2>
        {scope !== 'preseason' && <p className={`player-match-detail__cycle ${data.cycleBalance === 4 ? 'player-match-detail__cycle--warning' : ''}`}>Saldo del ciclo de Liga: <strong>{data.cycleBalance === null ? 'Revisar actas' : `${data.cycleBalance} / 5`}</strong><small>Sin ciclos cerrados ni amarillas de una expulsión por doble amarilla.</small></p>}
        {data.needsReview && scope !== 'preseason' && <p className="player-match-detail__review">Hay una expulsión sin clasificar correctamente. Revisa el acta antes de interpretar el saldo.</p>}
        {data.disciplineRows.length ? <ul className="player-match-detail__list">{data.disciplineRows.map(row => <li key={row.match.id}>{matchInfo(row)}<div className="player-match-detail__badges">
          {(row.entry.yellowCards ?? 0) > 0 && <span className="player-match-detail__badge player-match-detail__badge--yellow"><i className="card-mark card-mark--yellow" aria-hidden="true" />{row.entry.yellowCards} {row.entry.yellowCards === 1 ? 'amarilla' : 'amarillas'}</span>}
          {(row.entry.redCards ?? 0) > 0 && <span className="player-match-detail__badge player-match-detail__badge--red"><i className="card-mark card-mark--red" aria-hidden="true" />{row.entry.expulsionYellowCards === 2 ? 'Expulsión por doble amarilla' : (row.entry.expulsionYellowCards ?? 0) !== 0 || row.entry.yellowCards === 2 ? 'Expulsión: revisar tipo' : 'Roja directa'}</span>}
          {row.entry.expulsionYellowCards === 2 && <small>Las 2 amarillas no suman al ciclo.</small>}
        </div></li>)}</ul> : <p className="player-match-detail__empty">Sin tarjetas registradas en este periodo.</p>}
      </section>

      <section data-feature="cards" aria-labelledby={`${titleId}-suspensions`}><h2 id={`${titleId}-suspensions`}><CheckCircle2 size={19} /> Cumplimiento de sanciones</h2>
        {data.servedRows.length ? <><p className="player-match-detail__caption">{data.servedRows.length} partido(s) marcado(s) como sanción cumplida.</p><ul className="player-match-detail__list">{data.servedRows.map(row => <li key={row.match.id}>{matchInfo(row)}<span className="player-match-detail__badge player-match-detail__badge--served"><CheckCircle2 size={15} /> Sanción cumplida</span></li>)}</ul></> : <p className="player-match-detail__empty">No consta ningún partido marcado como sanción cumplida en este periodo.</p>}
        <p className="player-match-detail__note">El cumplimiento se muestra según las marcas del cuerpo técnico en las actas. Una expulsión o un saldo de amarillas no confirma por sí solo el estado oficial de una sanción.</p>
      </section>
    </div>
  </dialog>, document.body);
}
