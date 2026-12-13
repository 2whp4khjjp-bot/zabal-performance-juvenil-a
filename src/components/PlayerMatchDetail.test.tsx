import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { MatchRecord, Player } from '../types';
import { MatchesPanel } from './MatchesPanel';
import { PlayerMatchDetail } from './PlayerMatchDetail';

const player: Player = { id: 'p', name: 'Jugador de prueba', number: 9, active: true, order: 1, joinedAt: '2026-01-01' };
const matches: MatchRecord[] = [
  { id: '1', date: '2026-10-01', opponent: 'J3-Rival', type: 'official', stage: 'league', durationMinutes: 90, createdAt: '', updatedAt: '', createdBy: '', minutes: [{ playerId: 'p', playerName: player.name, minutes: 90, goals: 2, yellowCards: 2, redCards: 1, expulsionYellowCards: 2 }] },
  { id: '2', date: '2026-10-08', opponent: 'J4-Otro rival', type: 'official', stage: 'league', durationMinutes: 90, createdAt: '', updatedAt: '', createdBy: '', minutes: [{ playerId: 'p', playerName: player.name, minutes: 0, suspensionServed: true }] },
];

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function(this: HTMLDialogElement) { this.setAttribute('open', ''); });
  HTMLDialogElement.prototype.close = vi.fn(function(this: HTMLDialogElement) { this.removeAttribute('open'); });
});
afterEach(cleanup);

describe('ficha del jugador desde goleadores', () => {
  it('abre desde el ranking y muestra jornada, doble amarilla y cumplimiento sin guardar nada', () => {
    const onSave = vi.fn(), onUpdate = vi.fn(), onDelete = vi.fn();
    render(<MatchesPanel players={[player]} matches={matches} saving={false} onSave={onSave} onUpdate={onUpdate} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Estadísticas' }));
    fireEvent.click(screen.getByRole('button', { name: `Ver goles, tarjetas y sanciones de ${player.name}` }));
    const dialog = within(screen.getByRole('dialog', { name: player.name }));
    expect(dialog.getByRole('heading', { name: 'Goles por jornada' })).toBeTruthy();
    expect(dialog.getByText('Expulsión por doble amarilla')).toBeTruthy();
    expect(dialog.getByText('Sanción cumplida')).toBeTruthy();
    expect(dialog.getAllByText('Jornada 3')).toHaveLength(2);
    expect(dialog.getByText('Jornada 4')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled(); expect(onUpdate).not.toHaveBeenCalled(); expect(onDelete).not.toHaveBeenCalled();
  });
  it('muestra estados vacíos y no supone que una sanción se ha cumplido', () => {
    render(<PlayerMatchDetail player={player} matches={[]} scope="league" onClose={() => undefined} />);
    expect(screen.getByText('Sin goles registrados en este periodo.')).toBeTruthy();
    expect(screen.getByText('Sin tarjetas registradas en este periodo.')).toBeTruthy();
    expect(screen.getByText('No consta ningún partido marcado como sanción cumplida en este periodo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cerrar detalle del jugador' })).toBeTruthy();
  });
});
