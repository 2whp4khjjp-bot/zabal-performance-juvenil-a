import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleSheetsDataService } from './GoogleSheetsDataService';
import type { MatchInput } from '../types';

describe('servicio remoto', () => {
  it('no confirma silenciosamente campos arbitrales que un backend antiguo no guarda', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: { id: 'm' } }) }));
    const service = new GoogleSheetsDataService('https://example.test/exec');
    await expect(service.saveMatch('token', { penaltiesFor: 0, refereeNotes: 'Nota arbitral' } as MatchInput)).rejects.toMatchObject({ code: 'DETAILS_NOT_CONFIRMED' });
  });
  it('confirma los campos arbitrales cuando Google devuelve los valores guardados', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, data: { id: 'm', penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: 'Nota arbitral' } }) }));
    await expect(new GoogleSheetsDataService('https://example.test/exec').updateMatch('token', 'm', { penaltiesFor: 0, penaltiesAgainst: 1, refereeNotes: ' Nota arbitral ' } as MatchInput)).resolves.toMatchObject({ id: 'm', penaltiesFor: 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reintenta cuando Apps Script devuelve un error HTTP temporal', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, data: { auth: { token: 'token', expiresAt: 123, role: 'staff' } } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const pending = new GoogleSheetsDataService('https://example.test/exec').authenticate('0000', 'staff');
    await vi.runAllTimersAsync();

    await expect(pending).resolves.toMatchObject({ auth: { role: 'staff' } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tolera una lectura lenta de Google sin abortar ni repetir la petición', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url, options: RequestInit) => new Promise((resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      setTimeout(() => resolve({ ok: true, json: async () => ({ ok: true, data: [] }) }), 12000);
    }));
    vi.stubGlobal('fetch', fetchMock);
    const pending = new GoogleSheetsDataService('https://example.test/exec').getMatches('token');
    await vi.advanceTimersByTimeAsync(12000);
    await expect(pending).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('limita cada intento para no dejar la pantalla bloqueada', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    vi.stubGlobal('fetch', fetchMock);

    const pending = new GoogleSheetsDataService('https://example.test/exec').getPlayers('token');
    const expectation = expect(pending).rejects.toMatchObject({ code: 'OFFLINE' });
    await vi.runAllTimersAsync();

    await expectation;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
