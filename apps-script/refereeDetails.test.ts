import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync('apps-script/Code.gs', 'utf8');
const columns = ['partido_id', 'arbitro', 'goles_zabal', 'goles_rival', 'incidencias', 'capitan_id', 'penaltis_favor', 'penaltis_contra', 'observaciones_arbitro', 'columna_personal'];
function service(data: unknown[][] = [columns, ['m', 'Árbitro', 2, 1, 'Incidencia', '', 0, 1, 'Nota previa', 'Conservar']]) {
  const rows = data.map(row => [...row]);
  const sheet = { getLastColumn: () => rows[0].length, getDataRange: () => ({ getValues: () => rows.map(row => Array.from({ length: rows[0].length }, (_, i) => row[i] ?? '')) }), getRange: (r: number, c: number, _nr?: number, nc?: number) => ({ getValues: () => [rows[r - 1].slice(c - 1, c - 1 + (nc ?? 1))], setValue: (value: unknown) => { rows[r - 1][c - 1] = value; }, setValues: (values: unknown[][]) => { values[0].forEach((value, i) => { rows[r - 1][c - 1 + i] = value; }); } }), appendRow: (row: unknown[]) => rows.push(row) };
  const context = vm.createContext({ console, PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'spreadsheet' }) }, SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) } });
  vm.runInContext(source, context);
  return { context, rows, sheet };
}
describe('persistencia de penaltis y observaciones arbitrales', () => {
  it('reserva las observaciones arbitrales al cuerpo técnico', () => {
    const { context } = service();
    expect(context.enrichMatchesWithDetails_([{ id: 'm' }], { role: 'staff' })[0].refereeNotes).toBe('Nota previa');
    expect(context.enrichMatchesWithDetails_([{ id: 'm' }], { role: 'player' })[0].refereeNotes).toBeUndefined();
  });
  it('amplía la hoja antigua sin borrar los seis campos anteriores', () => {
    const { context, rows } = service([columns.slice(0, 6), ['m', 'Árbitro', 0, 0, 'Incidencia', 'p']]);
    context.ensureMatchDetailsSheet_();
    expect(rows[0]).toEqual(columns.slice(0, 9));
    expect(rows[1]).toEqual(['m', 'Árbitro', 0, 0, 'Incidencia', 'p']);
  });
  it('valida penaltis, admite cero y no convierte un valor vacío en cero', () => {
    const { context } = service();
    expect(context.cleanMatchDetails_({ refereeNotes: '', penaltiesFor: 0, penaltiesAgainst: '' })).toMatchObject({ penaltiesFor: 0, penaltiesAgainst: undefined });
    for (const invalid of [-1, 21, 1.5, 'no']) expect(() => context.cleanMatchDetails_({ penaltiesFor: invalid })).toThrow();
  });
  it('guarda y vuelve a leer los campos nuevos, preservando columnas desconocidas', () => {
    const { context, rows } = service();
    const saved = context.persistMatchDetails_({ id: 'm' }, context.cleanMatchDetails_({ referee: 'Otro árbitro', penaltiesFor: 2, penaltiesAgainst: 0, refereeNotes: '  Nueva observación  ' }));
    expect(saved).toMatchObject({ penaltiesFor: 2, penaltiesAgainst: 0, refereeNotes: 'Nueva observación' });
    expect(rows[1][9]).toBe('Conservar');
    expect(context.enrichMatchesWithDetails_([{ id: 'm' }])[0]).toMatchObject({ penaltiesFor: 2, penaltiesAgainst: 0, refereeNotes: 'Nueva observación' });
  });
  it('un cliente antiguo no borra los penaltis ni las notas ya registrados', () => {
    const { context } = service();
    const saved = context.persistMatchDetails_({ id: 'm' }, context.cleanMatchDetails_({ referee: 'Árbitro', goalsFor: 3, goalsAgainst: 1 }));
    expect(saved).toMatchObject({ penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: 'Nota previa' });
  });
  it('permite borrar explícitamente los campos nuevos desde el formulario actualizado', () => {
    const { context } = service();
    const saved = context.persistMatchDetails_({ id: 'm' }, context.cleanMatchDetails_({ refereeNotes: '' }));
    expect(saved).toMatchObject({ penaltiesFor: undefined, penaltiesAgainst: undefined, refereeNotes: '' });
  });
  it('lee correctamente las columnas aunque se reordenen en Sheets', () => {
    const { context } = service();
    expect(context.matchDetailsFromRow_(['Nota', 'm', 0, 'Árbitro'], ['observaciones_arbitro', 'partido_id', 'penaltis_favor', 'arbitro'])).toMatchObject({ referee: 'Árbitro', penaltiesFor: 0, penaltiesAgainst: undefined, refereeNotes: 'Nota' });
  });
});
