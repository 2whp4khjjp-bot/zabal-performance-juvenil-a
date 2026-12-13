import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { MatchRecord, Player } from '../types';
import { RefereesPanel } from './RefereesPanel';
import { MatchesPanel } from './MatchesPanel';
const player: Player = { id: 'p', name: 'Jugador de prueba', number: 9, active: true, order: 1, joinedAt: '2026-01-01' };
const match: MatchRecord = { id: 'm', date: '2026-10-01', opponent: 'J3-Rival', type: 'official', stage: 'league', durationMinutes: 90, createdAt: '', updatedAt: '', createdBy: '', referee: 'Árbitro de prueba', goalsFor: 2, goalsAgainst: 1, penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: 'Observación arbitral conservada', incidents: 'Incidencia del partido conservada', minutes: [{ playerId: 'p', playerName: player.name, minutes: 90, calledUp: true, goals: 2, yellowCards: 1 }] };
afterEach(cleanup);
describe('listado y campos de árbitros', () => {
  it('incluye resultados, las dos clases de notas y el detalle del acta', () => {
    const onEdit = vi.fn();
    render(<RefereesPanel matches={[match]} players={[player]} onEdit={onEdit} />);
    expect(screen.getByText('Árbitro de prueba')).toBeTruthy();
    expect(screen.getByText('Observación arbitral conservada')).toBeTruthy();
    expect(screen.getByText('Incidencia del partido conservada')).toBeTruthy();
    expect(screen.getByText('Victoria · Zabal – rival')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Editar acta contra J3-Rival', hidden: true }));
    expect(onEdit).toHaveBeenCalledWith(match);
  });
  it('envía los penaltis y observaciones al guardar el formulario', () => {
    const onSave = vi.fn().mockResolvedValue(false);
    render(<MatchesPanel matches={[]} players={[player]} saving={false} onSave={onSave} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Rival'), { target: { value: 'Rival de prueba' } });
    fireEvent.change(screen.getByLabelText('Árbitro'), { target: { value: 'Árbitro de prueba' } });
    fireEvent.change(screen.getByLabelText(/Penaltis a favor/), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Penaltis en contra/), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Observaciones del arbitraje'), { target: { value: 'Observación de prueba' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar acta' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ referee: 'Árbitro de prueba', penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: 'Observación de prueba' }));
  });
  it('abre la pestaña de árbitros y rechaza penaltis negativos antes de guardar', () => {
    const onSave = vi.fn();
    render(<MatchesPanel matches={[match]} players={[player]} saving={false} onSave={onSave} onUpdate={vi.fn()} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Árbitros' }));
    expect(screen.getByRole('heading', { name: 'Árbitros que nos han dirigido' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Nuevo partido' }));
    fireEvent.change(screen.getByLabelText('Rival'), { target: { value: 'Rival' } });
    fireEvent.change(screen.getByLabelText(/Penaltis a favor/), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar acta' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Revisa los penaltis a favor: deben estar entre 0 y 20.')).toBeTruthy();
  });
});
