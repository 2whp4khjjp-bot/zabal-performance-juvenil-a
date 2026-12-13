import { createDisciplinaryDocument } from '../services/disciplinaryReport';
import { PlayerMatchDetail } from './PlayerMatchDetail';
import { RefereesPanel } from './RefereesPanel';
import { ReportEmailDialog } from './ReportEmailDialog';
import { createMatchDocument, createTotalsDocument } from '../services/teamDocuments';
import { sortTotals, type TotalsSort } from '../utils/totalsSort';
import { emptyMatchDetails, detailsFromMatch, MatchDetailsFields, MatchPdfButton } from './MatchDetailsFields';
import { useTeamSettings } from '../utils/teamSettings';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, CalendarDays, Check, Clock3, FileDown, Goal, History, Medal, Pencil, Save, ShieldAlert, Star, Trash2, Trophy, UsersRound, X } from 'lucide-react';
import type { MatchInput, MatchRecord, MatchStage, MatchType, Player } from '../types';
import { todayKey } from '../utils/date';
import { getMatchStage, matchesInScope, matchScopeLabel, matchStageLabel, type MatchScope } from '../utils/matches';
import { generateMinutesPdf } from '../services/matchReports';

const durationOptions = [40, 50, 60, 70, 80, 90] as const;

type Props = {
  players: Player[];
  matches: MatchRecord[];
  saving: boolean;
  onSave: (input: MatchInput) => Promise<boolean>;
  onUpdate: (matchId: string, input: MatchInput) => Promise<boolean>;
  onDelete: (matchId: string) => Promise<boolean>;
};

const typeLabel = (type: MatchType) => type === 'official' ? 'Oficial' : 'Amistoso';

export function MatchesPanel({ players, matches, saving, onSave, onUpdate, onDelete }: Props) {
  const allPlayers = useMemo(() => players.filter((player) => !player.staffMember), [players]);
  const eligiblePlayers = useMemo(() => allPlayers.filter((player) => !player.injured), [allPlayers]);
  const [totalsSort, setTotalsSort] = useState<TotalsSort>({ key: 'number', descending: false });
  const [emailTarget, setEmailTarget] = useState<MatchRecord | 'totals' | 'discipline' | null>(null);
  const [mode, setMode] = useState<'new' | 'history' | 'stats' | 'referees'>('new');
  const [detailPlayer, setDetailPlayer] = useState<Player | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(todayKey());
  const [type, setType] = useState<MatchType>('official');
  const [stage, setStage] = useState<MatchStage>('league');
  const [scope, setScope] = useState<MatchScope>('league');
  const [opponent, setOpponent] = useState('');
  const [details, setDetails] = useState(emptyMatchDetails);
  const [saveRequestId, setSaveRequestId] = useState(() => crypto.randomUUID());
  const teamSettings = useTeamSettings();
  const maxStarters = teamSettings.profile === 'football7' ? 7 : 11;
  const [durationOption, setDurationOption] = useState('90');
  const [customDuration, setCustomDuration] = useState('90');
  const [minutesByPlayer, setMinutesByPlayer] = useState<Record<string, string>>({});
  const [goalsByPlayer, setGoalsByPlayer] = useState<Record<string, string>>({});
  const [calledUpByPlayer, setCalledUpByPlayer] = useState<Record<string, boolean>>({});
  const [starterByPlayer, setStarterByPlayer] = useState<Record<string, boolean>>({});
  const [yellowByPlayer, setYellowByPlayer] = useState<Record<string, string>>({});
  const [redByPlayer, setRedByPlayer] = useState<Record<string, string>>({});
  const [expulsionYellowByPlayer, setExpulsionYellowByPlayer] = useState<Record<string, number>>({});
  const [suspensionByPlayer, setSuspensionByPlayer] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [generatingMinutesPdf, setGeneratingMinutesPdf] = useState(false);
  const editingMatch = editingId ? matches.find((match) => match.id === editingId) : undefined;
  const historicPlayers = editingMatch?.minutes.filter((entry) => !allPlayers.some((player) => player.id === entry.playerId)).map((entry, index): Player => ({ id: entry.playerId, name: entry.playerName, number: entry.number ?? undefined, active: false, order: allPlayers.length + index, joinedAt: editingMatch.date })) ?? [];
  const formPlayers = editingId ? [...allPlayers, ...historicPlayers] : eligiblePlayers;

  useEffect(() => {
    if (editingId) return;
    setCalledUpByPlayer(Object.fromEntries(eligiblePlayers.map((player) => [player.id, true])));
  }, [editingId, eligiblePlayers]);

  const duration = durationOption === 'custom' ? Number(customDuration) : Number(durationOption);
  const enteredValues = Object.values(minutesByPlayer).filter((value) => value !== '');
  const enteredCount = formPlayers.filter((player) => calledUpByPlayer[player.id]).length;
  const starterCount = formPlayers.filter((player) => starterByPlayer[player.id]).length;
  const totalEnteredMinutes = enteredValues.reduce((sum, value) => sum + (Number(value) || 0), 0);
  const scopedMatches = useMemo(() => matchesInScope(matches, scope), [matches, scope]);

  const totals = useMemo(() => {
    const byPlayer = new Map<string, TotalRow>();
    players.filter((player) => !player.staffMember).forEach((player) => byPlayer.set(player.id, { player, callUps: 0, starts: 0, appearances: 0, minutes: 0, goals: 0, yellowCards: 0, accumulationYellowCards: 0, needsReview: false, redCards: 0, suspensionServed: 0 }));
    scopedMatches.forEach((match) => match.minutes.forEach((entry) => {
      if (!byPlayer.has(entry.playerId)) byPlayer.set(entry.playerId, { player: { id: entry.playerId, name: entry.playerName, number: entry.number ?? undefined, active: false, order: 999, joinedAt: match.date }, callUps: 0, starts: 0, appearances: 0, minutes: 0, goals: 0, yellowCards: 0, accumulationYellowCards: 0, needsReview: false, redCards: 0, suspensionServed: 0 });
      const total = byPlayer.get(entry.playerId)!;
      total.minutes += entry.minutes;
      total.goals += entry.goals ?? 0;
      if (entry.calledUp) total.callUps += 1;
      if (entry.starter) total.starts += 1;
      total.yellowCards += entry.yellowCards ?? 0;
      total.accumulationYellowCards += (entry.yellowCards ?? 0) - (entry.expulsionYellowCards ?? 0);
      if (entry.expulsionYellowCards === 1) total.needsReview = true;
      total.redCards += entry.redCards ?? 0;
      if (entry.suspensionServed) total.suspensionServed += 1;
      if (entry.minutes > 0) total.appearances += 1;
    }));
    return [...byPlayer.values()].sort((a, b) => (a.player.number ?? 999) - (b.player.number ?? 999) || a.player.order - b.player.order);
  }, [scopedMatches, players]);

  const sortedTotals = useMemo(() => sortTotals(totals, totalsSort), [totals, totalsSort]);
  const totalHeader = (label: string, key: string) => <th data-feature={key === 'yellowCards' || key === 'redCards' ? 'cards' : undefined} aria-sort={totalsSort.key === key ? (totalsSort.descending ? 'descending' : 'ascending') : 'none'}><button type="button" className="table-sort-button" onClick={() => setTotalsSort((current) => ({ key, descending: current.key === key ? !current.descending : key !== 'name' && key !== 'number' }))}>{label}{totalsSort.key === key ? (totalsSort.descending ? ' ↓' : ' ↑') : ''}</button></th>;

  const rankings = useMemo(() => ({
    scorers: [...totals].filter((item) => item.goals > 0).sort((a, b) => b.goals - a.goals || b.minutes - a.minutes).slice(0, 5),
    callUps: [...totals].sort((a, b) => b.callUps - a.callUps || b.minutes - a.minutes).slice(0, 18),
    starters: [...totals].filter((item) => item.starts > 0).sort((a, b) => b.starts - a.starts || b.minutes - a.minutes).slice(0, 11),
    minutes: [...totals].filter((item) => item.minutes > 0).sort((a, b) => b.minutes - a.minutes).slice(0, 5),
    discipline: totals.filter((item) => item.redCards > 0 || item.needsReview || (!item.needsReview && item.accumulationYellowCards > 0 && (item.accumulationYellowCards % 5 === 4 || item.accumulationYellowCards % 5 === 0))).sort((a, b) => b.accumulationYellowCards - a.accumulationYellowCards || b.redCards - a.redCards),
  }), [totals]);

  const makeEmailPdf = async () => {
    if (emailTarget === 'discipline') return createDisciplinaryDocument(players, matches.filter(m => m.stage === 'league'), 'Liga');
    if ((emailTarget === 'totals' ? scopedMatches : emailTarget ? [emailTarget] : []).some((match) => match.minutes.some((entry) => entry.expulsionYellowCards === 1))) throw new Error('Revisa el tipo de expulsión en el acta antes de generar o enviar el PDF.');
    if (emailTarget === 'totals') return createTotalsDocument(['Jugador', 'Conv.', 'Tit.', 'PJ', 'Minutos', 'Goles', 'TA', 'TA acum.', 'TR', 'Sanc.'], sortedTotals.map((item) => [item.player.name, item.callUps, item.starts, item.appearances, item.minutes, item.goals, item.yellowCards, item.needsReview ? 'Revisar' : item.accumulationYellowCards, item.redCards, item.suspensionServed]), matchScopeLabel(scope));
    if (!emailTarget) throw new Error('Selecciona un informe.');
    const currentMatch = matches.find((match) => match.id === emailTarget.id);
    if (!currentMatch) throw new Error('El partido ya no está disponible.');
    return createMatchDocument(currentMatch, players);
  };
  const emailLabel = emailTarget === 'discipline' ? 'Informe disciplinario · Liga' : emailTarget === 'totals' ? `Acumulado de partidos · ${matchScopeLabel(scope)}` : emailTarget ? `Partido contra ${emailTarget.opponent} · ${emailTarget.date}` : '';

  const validate = () => {
    const next: string[] = [];
    if (!date) next.push('Selecciona la fecha del partido.');
    if (!opponent.trim()) next.push('Introduce el rival.');
    for (const [label, value] of [['a favor', details.penaltiesFor], ['en contra', details.penaltiesAgainst]] as const) {
      if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 20)) next.push(`Revisa los penaltis ${label}: deben estar entre 0 y 20.`);
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 180) next.push('La duración debe estar entre 1 y 180 minutos.');
    if (!enteredCount) next.push('Marca como convocado al menos a un jugador.');
    if (starterCount > maxStarters) next.push(`Puedes marcar como máximo ${maxStarters} titulares.`);
    formPlayers.forEach((player) => {
      const raw = minutesByPlayer[player.id];
      if (raw !== undefined && raw !== '') {
        const value = Number(raw);
        if (!Number.isInteger(value) || value < 0 || value > duration) next.push(`Revisa los minutos de ${player.name}.`);
      }
      const yellow = Number(yellowByPlayer[player.id] || 0);
      const red = Number(redByPlayer[player.id] || 0);
      const expulsionYellow = expulsionYellowByPlayer[player.id] ?? 0;
      const goals = Number(goalsByPlayer[player.id] || 0);
      if (!Number.isInteger(goals) || goals < 0 || goals > 20) next.push(`Revisa los goles de ${player.name}.`);
      if (!Number.isInteger(yellow) || yellow < 0 || yellow > 2) next.push(`Revisa las amarillas de ${player.name}.`);
      if (!Number.isInteger(red) || red < 0 || red > 1) next.push(`Revisa las rojas de ${player.name}.`);
      if (expulsionYellow === 1) next.push(`Revisa la expulsión de ${player.name}: el criterio anterior excluía una sola amarilla. Indica si fue por doble amarilla.`);
      if (expulsionYellow === 2 && (yellow !== 2 || red !== 1)) next.push(`Para marcar doble amarilla de ${player.name}, registra dos amarillas y una roja.`);
      if (suspensionByPlayer[player.id] && (calledUpByPlayer[player.id] || starterByPlayer[player.id] || Number(minutesByPlayer[player.id] || 0) || goals || yellow || red)) next.push(`${player.name} no puede cumplir sanción y participar en el mismo partido.`);
    });
    setErrors(next);
    return !next.length;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    const input: MatchInput = {
      ...details,
      requestId: saveRequestId,
      date,
      type,
      stage,
      opponent: opponent.trim(),
      durationMinutes: duration,
      minutes: formPlayers.map((player) => {
        const raw = minutesByPlayer[player.id];
        const goals = Number(goalsByPlayer[player.id] || 0);
        const yellowCards = Number(yellowByPlayer[player.id] || 0);
        const redCards = Number(redByPlayer[player.id] || 0);
        const expulsionYellowCards = expulsionYellowByPlayer[player.id] ?? 0;
        const previousNumber = editingMatch?.minutes.find((entry) => entry.playerId === player.id)?.number;
        return { playerId: player.id, playerName: player.name, number: previousNumber === undefined ? player.number ?? null : previousNumber, calledUp: Boolean(calledUpByPlayer[player.id]), starter: Boolean(starterByPlayer[player.id]), minutes: Number(raw || 0), goals, yellowCards, redCards, expulsionYellowCards, suspensionServed: Boolean(suspensionByPlayer[player.id]) };
      }),
    };
    const saved = editingId ? await onUpdate(editingId, input) : await onSave({ ...input, requestId: saveRequestId });
    if (saved) {
      setOpponent(''); setDetails(emptyMatchDetails); setSaveRequestId(crypto.randomUUID());
      setMinutesByPlayer({});
      setGoalsByPlayer({});
      setCalledUpByPlayer(Object.fromEntries(eligiblePlayers.map((player) => [player.id, true])));
      setStarterByPlayer({});
      setYellowByPlayer({});
      setRedByPlayer({});
      setExpulsionYellowByPlayer({});
      setSuspensionByPlayer({});
      setErrors([]);
      setEditingId(null);
      setMode('history');
    }
  };

  const editMatch = (match: MatchRecord) => {
    setEditingId(match.id); setDate(match.date); setType(match.type); setStage(getMatchStage(match)); setOpponent(match.opponent); setDetails(detailsFromMatch(match));
    const option = durationOptions.includes(match.durationMinutes as typeof durationOptions[number]) ? String(match.durationMinutes) : 'custom';
    setDurationOption(option); setCustomDuration(String(match.durationMinutes));
    setCalledUpByPlayer(Object.fromEntries(match.minutes.map((entry) => [entry.playerId, Boolean(entry.calledUp)])));
    setStarterByPlayer(Object.fromEntries(match.minutes.filter((entry) => entry.starter).map((entry) => [entry.playerId, true])));
    setMinutesByPlayer(Object.fromEntries(match.minutes.filter((entry) => entry.minutes > 0).map((entry) => [entry.playerId, String(entry.minutes)])));
    setGoalsByPlayer(Object.fromEntries(match.minutes.filter((entry) => (entry.goals ?? 0) > 0).map((entry) => [entry.playerId, String(entry.goals)])));
    setYellowByPlayer(Object.fromEntries(match.minutes.filter((entry) => (entry.yellowCards ?? 0) > 0).map((entry) => [entry.playerId, String(entry.yellowCards)])));
    setRedByPlayer(Object.fromEntries(match.minutes.filter((entry) => (entry.redCards ?? 0) > 0).map((entry) => [entry.playerId, String(entry.redCards)])));
    setExpulsionYellowByPlayer(Object.fromEntries(match.minutes.filter((entry) => (entry.expulsionYellowCards ?? 0) > 0).map((entry) => [entry.playerId, entry.expulsionYellowCards ?? 0])));
    setSuspensionByPlayer(Object.fromEntries(match.minutes.filter((entry) => entry.suspensionServed).map((entry) => [entry.playerId, true])));
    setErrors([]); setMode('new'); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null); setStage('league'); setOpponent(''); setDetails(emptyMatchDetails); setMinutesByPlayer({}); setGoalsByPlayer({}); setYellowByPlayer({}); setRedByPlayer({}); setExpulsionYellowByPlayer({}); setSuspensionByPlayer({}); setStarterByPlayer({}); setErrors([]);
    setCalledUpByPlayer(Object.fromEntries(eligiblePlayers.map((player) => [player.id, true])));
  };

  return (
    <main className="page-shell matches-page">
      <div className="page-heading matches-heading">
        <div><p className="eyebrow eyebrow--dark">Control de competición</p><h1>Partidos y actas</h1><p>Registra convocatorias, minutos, goles y tarjetas de la plantilla.</p></div>
        <div className="matches-switch" role="tablist" aria-label="Vista de partidos">
          <button className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')} role="tab" aria-selected={mode === 'new'}><Trophy size={18} /> Nuevo partido</button>
          <button className={mode === 'history' ? 'active' : ''} onClick={() => setMode('history')} role="tab" aria-selected={mode === 'history'}><History size={18} /> Historial</button>
          <button className={mode === 'stats' ? 'active' : ''} onClick={() => setMode('stats')} role="tab" aria-selected={mode === 'stats'}><BarChart3 size={18} /> Estadísticas</button>
          <button className={mode === 'referees' ? 'active' : ''} onClick={() => setMode('referees')} role="tab" aria-selected={mode === 'referees'}><ShieldAlert size={18} /> Árbitros</button>
        </div>
      </div>

      {mode === 'new' ? <form className="match-form" onSubmit={(event) => void submit(event)} noValidate>
        <section className="panel-card match-details-card">
          <div className="panel-card__heading"><div><p className="eyebrow eyebrow--dark">Datos del encuentro</p><h2>{editingId ? 'Editar partido' : 'Nuevo partido'}</h2></div>{editingId ? <button type="button" className="text-button" onClick={cancelEdit}><X size={17} /> Cancelar edición</button> : <CalendarDays />}</div>
          <div className="match-fields">
            <label>Fecha<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
            <label>Fase<select value={stage} onChange={(event) => setStage(event.target.value as MatchStage)}><option value="league">Liga</option><option value="preseason">Pretemporada</option></select></label>
            <label>Tipo<select value={type} onChange={(event) => setType(event.target.value as MatchType)}><option value="official">Oficial</option><option value="friendly">Amistoso</option></select></label>
            <label className="match-field--wide">Rival<input value={opponent} maxLength={100} onChange={(event) => setOpponent(event.target.value)} placeholder="Nombre del equipo rival" /></label>
            <label className="match-field--wide">Duración total<select value={durationOption} onChange={(event) => setDurationOption(event.target.value)}>{durationOptions.map((value) => <option key={value} value={value}>{value} minutos</option>)}<option value="custom">Personalizado</option></select></label>
            {durationOption === 'custom' && <label className="match-field--wide">Minutos personalizados<input type="number" min="1" max="180" inputMode="numeric" value={customDuration} onChange={(event) => setCustomDuration(event.target.value)} /></label>}
          </div>
          <MatchDetailsFields value={details} onChange={setDetails} players={players} />
        </section>

        <section className="panel-card match-minutes-card">
          <div className="panel-card__heading match-minutes-heading">
            <div><p className="eyebrow eyebrow--dark">Participación y disciplina</p><h2>Acta por jugador</h2><p>Marca la convocatoria e introduce solo los datos que correspondan.</p></div>
            <span className="duration-badge"><Clock3 size={16} /> Máximo {Number.isFinite(duration) ? duration : '—'}</span>
          </div>
          <div className="match-player-list">
            {formPlayers.map((player) => <div className="match-player-row" key={player.id}>
              <span className="match-player-number">{editingMatch?.minutes.find((entry) => entry.playerId === player.id)?.number ?? player.number ?? '—'}</span>
              <span className="match-player-name">{player.name}</span>
              <label className={`match-called-up ${calledUpByPlayer[player.id] ? 'active' : ''}`}><input type="checkbox" checked={Boolean(calledUpByPlayer[player.id])} onChange={(event) => { const checked = event.target.checked; setCalledUpByPlayer((current) => ({ ...current, [player.id]: checked })); if (!checked) setStarterByPlayer((current) => ({ ...current, [player.id]: false })); setErrors([]); }} aria-label={`Convocado: ${player.name}`} /><Check size={16} /><small>Conv.</small></label>
              <label className={`match-starter ${starterByPlayer[player.id] ? 'active' : ''}`}><input type="checkbox" checked={Boolean(starterByPlayer[player.id])} disabled={!starterByPlayer[player.id] && starterCount >= maxStarters} onChange={(event) => { const checked = event.target.checked; setStarterByPlayer((current) => ({ ...current, [player.id]: checked })); if (checked) setCalledUpByPlayer((current) => ({ ...current, [player.id]: true })); setErrors([]); }} aria-label={`Titular: ${player.name}`} /><Star size={16} /><small>Tit.</small></label>
              <span className="match-stat-input"><input type="number" min="0" max={Number.isFinite(duration) ? duration : undefined} step="1" inputMode="numeric" value={minutesByPlayer[player.id] ?? ''} onChange={(event) => { const value = event.target.value; setMinutesByPlayer((current) => ({ ...current, [player.id]: value })); if (value !== '') setCalledUpByPlayer((current) => ({ ...current, [player.id]: true })); setErrors([]); }} aria-label={`Minutos de ${player.name}`} placeholder="—" /><small>min</small></span>
              <span className="match-goal-input"><Goal size={16} /><input type="number" min="0" max="20" step="1" inputMode="numeric" value={goalsByPlayer[player.id] ?? ''} onChange={(event) => { const value = event.target.value; setGoalsByPlayer((current) => ({ ...current, [player.id]: value })); if (value !== '') setCalledUpByPlayer((current) => ({ ...current, [player.id]: true })); setErrors([]); }} aria-label={`Goles de ${player.name}`} placeholder="0" /></span>
              <span data-feature="cards" className="match-card-input match-yellow-input"><span className="card-mark card-mark--yellow" /><input type="number" min="0" max="2" step="1" inputMode="numeric" value={yellowByPlayer[player.id] ?? ''} onChange={(event) => { const value = event.target.value; setYellowByPlayer((current) => ({ ...current, [player.id]: value })); if (value !== '') setCalledUpByPlayer((current) => ({ ...current, [player.id]: true })); setErrors([]); }} aria-label={`Tarjetas amarillas de ${player.name}`} placeholder="0" /></span>
              <span data-feature="cards" className="match-card-input match-red-input"><span className="card-mark card-mark--red" /><input type="number" min="0" max="1" step="1" inputMode="numeric" value={redByPlayer[player.id] ?? ''} onChange={(event) => { const value = event.target.value; setRedByPlayer((current) => ({ ...current, [player.id]: value })); if (value !== '') setCalledUpByPlayer((current) => ({ ...current, [player.id]: true })); setErrors([]); }} aria-label={`Tarjetas rojas de ${player.name}`} placeholder="0" /></span>
              <div className="match-discipline-details">
                {((Number(yellowByPlayer[player.id] || 0) > 0 && Number(redByPlayer[player.id] || 0) > 0) || expulsionYellowByPlayer[player.id]) && <label>Tipo de expulsión<select value={expulsionYellowByPlayer[player.id] ?? 0} onChange={(event) => { setExpulsionYellowByPlayer((current) => ({ ...current, [player.id]: Number(event.target.value) })); setErrors([]); }}><option value={0}>Roja directa o tipo pendiente de confirmar</option>{expulsionYellowByPlayer[player.id] === 1 && <option value={1}>Criterio anterior: revisar antes de guardar</option>}<option value={2}>Doble amarilla: ambas constan en acta, ninguna suma al acumulado</option></select></label>}
                <label><input type="checkbox" checked={Boolean(suspensionByPlayer[player.id])} onChange={(event) => { setSuspensionByPlayer((current) => ({ ...current, [player.id]: event.target.checked })); if (event.target.checked) { setCalledUpByPlayer((current) => ({ ...current, [player.id]: false })); setStarterByPlayer((current) => ({ ...current, [player.id]: false })); } setErrors([]); }} /> Cumple sanción en este partido</label>
              </div>
            </div>)}
          </div>
          <div className="match-form-summary"><span><UsersRound size={17} /> <strong>{enteredCount}</strong> convocados</span><span><Star size={17} /> <strong>{starterCount}/{maxStarters}</strong> titulares</span><span><Clock3 size={17} /> <strong>{totalEnteredMinutes}</strong> minutos acumulados</span></div>
          {errors.length > 0 && <div className="validation-summary" role="alert"><strong>No se puede guardar todavía:</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
          <div className="match-save-bar"><button className="button button--primary button--wide" disabled={saving} type="submit"><Save size={19} /> {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Guardar acta'}</button></div>
        </section>
      </form> : mode === 'history' ? <section className="matches-history" aria-label="Historial de partidos">
        <MatchScopeControl scope={scope} onChange={setScope} count={scopedMatches.length} />
        <div className="matches-history-grid">
          <article className="panel-card match-totals-card">
            <div className="panel-card__heading"><div><p className="eyebrow eyebrow--dark">{matchScopeLabel(scope)}</p><h2>Totales por jugador</h2></div><div className="match-totals-heading-actions"><button type="button" className="button button--secondary" disabled={generatingMinutesPdf || !scopedMatches.length} onClick={() => { setGeneratingMinutesPdf(true); void generateMinutesPdf(players, scopedMatches, matchScopeLabel(scope)).finally(() => setGeneratingMinutesPdf(false)); }}><FileDown size={17} /> {generatingMinutesPdf ? 'Creando…' : 'Informe PDF'}</button><span className="count-badge count-badge--blue">{scopedMatches.length}</span></div></div>
            <button type="button" className="button button--secondary report-email-open" onClick={() => setEmailTarget('discipline')}>Informe disciplinario · Descargar y enviar</button>
            <button type="button" className="button button--secondary report-email-open" disabled={!matches.length} onClick={() => setEmailTarget('totals')}>Enviar acumulado en PDF</button>
            {totals.length ? <div className="table-scroll"><table><thead><tr>{totalHeader('Dorsal', 'number')}{totalHeader('Jugador', 'name')}{totalHeader('Conv.', 'callUps')}{totalHeader('Tit.', 'starts')}{totalHeader('PJ', 'appearances')}{totalHeader('Minutos', 'minutes')}{totalHeader('Goles', 'goals')}{totalHeader('TA', 'yellowCards')}{totalHeader('TA acum.', 'accumulationYellowCards')}{totalHeader('TR', 'redCards')}{totalHeader('Sanc.', 'suspensionServed')}</tr></thead><tbody>{sortedTotals.map((item) => { const warning = !item.needsReview && item.accumulationYellowCards > 0 && (item.accumulationYellowCards % 5 === 4 || item.accumulationYellowCards % 5 === 0); return <tr key={item.player.id} className={warning ? 'discipline-warning-row' : ''}><td>{item.player.number ?? '—'}</td><td><strong>{item.player.name}</strong>{warning && <small className="discipline-warning"><AlertTriangle size={13} /> Revisar acumulación</small>}</td><td>{item.callUps}</td><td>{item.starts}</td><td>{item.appearances}</td><td><strong>{item.minutes}</strong></td><td><strong>{item.goals}</strong></td><td data-feature="cards"><strong>{item.yellowCards}</strong></td><td data-feature="cards"><strong>{item.needsReview ? 'Revisar' : item.accumulationYellowCards}</strong></td><td data-feature="cards"><strong>{item.redCards}</strong></td><td>{item.suspensionServed}</td></tr>; })}</tbody></table></div> : <div className="empty-state compact"><UsersRound size={30} /><h2>Sin actas registradas</h2><p>Los totales aparecerán después de guardar el primer partido.</p></div>}
          </article>
          <article className="panel-card recent-matches-card">
            <div className="panel-card__heading"><div><p className="eyebrow eyebrow--dark">Registro</p><h2>Últimos partidos</h2></div><History /></div>
            {matches.length ? <div className="recent-match-list">{matches.map((match) => <article className="recent-match-row" key={match.id}><span className={`match-type-icon match-type-icon--${match.type}`}><Trophy size={18} /></span><div><strong>{match.opponent}</strong><small>{match.date} · {matchStageLabel(getMatchStage(match))} · {typeLabel(match.type)} · {match.durationMinutes} min</small></div><span><strong>{match.minutes.filter((item) => item.calledUp).length}</strong><small>convocados</small></span><span className="recent-match-actions"><MatchPdfButton match={match} players={players} /><button type="button" className="button button--secondary" onClick={() => setEmailTarget(match)}>Enviar PDF</button><button type="button" onClick={() => editMatch(match)} disabled={saving} aria-label={`Editar partido contra ${match.opponent}`}><Pencil size={16} /></button><button type="button" className="danger" onClick={() => { if (window.confirm(`¿Eliminar el partido contra ${match.opponent}? Esta acción no se puede deshacer.`)) void onDelete(match.id); }} disabled={saving} aria-label={`Eliminar partido contra ${match.opponent}`}><Trash2 size={16} /></button></span></article>)}</div> : <div className="empty-state compact"><Trophy size={30} /><h2>Todavía no hay partidos</h2><button className="text-button" onClick={() => setMode('new')}>Registrar el primero</button></div>}
          </article>
          {emailTarget && <ReportEmailDialog key={emailLabel} label={emailLabel} createPdf={makeEmailPdf} canSchedule={emailTarget === 'totals' || emailTarget === 'discipline'} reportKind={emailTarget === 'discipline' ? 'discipline' : undefined} onClose={() => setEmailTarget(null)} />}
        </div>
      </section> : mode === 'referees' ? <section aria-label="Historial de árbitros"><MatchScopeControl scope={scope} onChange={setScope} count={scopedMatches.length} /><RefereesPanel matches={scopedMatches} players={players} onEdit={editMatch} /></section> : <section aria-label="Estadísticas de partidos">
        <MatchScopeControl scope={scope} onChange={setScope} count={scopedMatches.length} />
        <div className="match-rankings">
        <article className="panel-card ranking-card ranking-card--scorers"><div className="ranking-heading"><span><Goal /></span><div><p className="eyebrow eyebrow--dark">Top 5</p><h2>Máximos goleadores</h2><p className="ranking-detail-hint">Pulsa un jugador para ver goles, tarjetas y sanciones.</p></div></div><RankingList items={rankings.scorers} value={(item) => item.goals} suffix="goles" podium onSelect={setDetailPlayer} /></article>
        <article className="panel-card ranking-card"><div className="ranking-heading"><span><UsersRound /></span><div><p className="eyebrow eyebrow--dark">Top 18</p><h2>Más convocados</h2></div></div><RankingList items={rankings.callUps} value={(item) => item.callUps} suffix="conv." /></article>
        <article className="panel-card ranking-card"><div className="ranking-heading"><span><Star /></span><div><p className="eyebrow eyebrow--dark">Top 11</p><h2>Más titularidades</h2></div></div><RankingList items={rankings.starters} value={(item) => item.starts} suffix="tit." /></article>
        <article className="panel-card ranking-card"><div className="ranking-heading"><span><Clock3 /></span><div><p className="eyebrow eyebrow--dark">Top 5</p><h2>Más minutos</h2></div></div><RankingList items={rankings.minutes} value={(item) => item.minutes} suffix="min" /></article>
        <article className="panel-card ranking-card discipline-ranking"><div className="ranking-heading"><span><ShieldAlert /></span><div><p className="eyebrow eyebrow--dark">Disciplina · {matchScopeLabel(scope)}</p><h2>Alarmas por tarjetas</h2></div></div>{rankings.discipline.length ? <div className="discipline-ranking-list">{rankings.discipline.map((item) => <div key={item.player.id}><strong>{item.player.name}</strong><span><i className="card-mark card-mark--yellow" /> {item.yellowCards} TA ({item.needsReview ? 'revisar' : item.accumulationYellowCards} acum.)</span>{item.redCards > 0 && <span><i className="card-mark card-mark--red" /> {item.redCards} TR</span>}{item.suspensionServed > 0 && <small>{item.suspensionServed} partido(s) de sanción marcados como cumplidos</small>}<small>Revisión manual del delegado</small></div>)}</div> : <div className="ranking-empty"><ShieldAlert size={28} /><p>Sin alarmas por acumulación</p></div>}</article>
        </div>
      </section>}
      {detailPlayer && <PlayerMatchDetail player={detailPlayer} matches={matches} scope={scope} onClose={() => setDetailPlayer(null)} />}
    </main>
  );
}

function MatchScopeControl({ scope, onChange, count }: { scope: MatchScope; onChange: (scope: MatchScope) => void; count: number }) {
  return <div className="match-scope-control"><span><strong>Datos mostrados:</strong> las tarjetas y los acumulados se calculan solo para esta fase.</span><label>Periodo<select value={scope} onChange={(event) => onChange(event.target.value as MatchScope)}><option value="league">Liga</option><option value="preseason">Pretemporada</option><option value="all">Todo el historial</option></select></label><span className="count-badge count-badge--blue">{count}</span></div>;
}

type TotalRow = { player: Player; callUps: number; starts: number; appearances: number; minutes: number; goals: number; yellowCards: number; accumulationYellowCards: number; needsReview: boolean; redCards: number; suspensionServed: number };
function RankingList({ items, value, suffix, podium = false, onSelect }: { items: TotalRow[]; value: (item: TotalRow) => number; suffix: string; podium?: boolean; onSelect?: (player: Player) => void }) {
  if (!items.length) return <div className="ranking-empty"><Medal size={28} /><p>Sin datos suficientes todavía</p></div>;
  return <ol className="ranking-list">{items.map((item, index) => {
    const content = <><span className="ranking-position">{index + 1}</span><span className="ranking-player"><strong>{item.player.name}</strong><small>Dorsal {item.player.number ?? '—'}{onSelect ? ' · Ver detalle' : ''}</small></span><strong className="ranking-value">{value(item)} <small>{suffix}</small></strong></>;
    return <li key={item.player.id} className={podium && index < 3 ? `podium-${index + 1}` : ''}>{onSelect ? <button type="button" className="ranking-player-button" aria-haspopup="dialog" aria-label={`Ver goles, tarjetas y sanciones de ${item.player.name}`} onClick={() => onSelect(item.player)}>{content}</button> : content}</li>;
  })}</ol>;
}
