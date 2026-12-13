import type { TeamSettings } from '../utils/teamSettings';
import type { AttendanceInput, AttendanceRecord, AuthRole, BirthdayState, BootstrapData, EmailState, InjuryInput, LoginResult, MatchInput, MatchRecord, Measurement, MeasurementInput, Player, PlayerInput, TrainingSession } from '../types';
import type { DataService } from './DataService';
import { DataServiceError } from './DataService';

type ApiResponse<T> = { ok: boolean; data?: T; error?: string; code?: string };

export class GoogleSheetsDataService implements DataService {
  constructor(private readonly endpoint: string) {}
  getTeamSettings(token: string) { return this.request<TeamSettings>('getTeamSettings', { token }); }
  addPlayer(token: string, player: PlayerInput) { return this.request<Player>('addPlayer', { token, player }); }
  removePlayer(token: string, playerId: string) { return this.request<boolean>('removePlayer', { token, playerId }); }
  updatePlayerNumber(token: string, playerId: string, number: number | undefined, expectedNumber: number | null | undefined) { return this.request<Player>('updatePlayerNumber', { token, playerId, number: number ?? null, expectedNumber: expectedNumber ?? null }); }
  saveTeamSettings(token: string, settings: TeamSettings) { return this.request<TeamSettings>('saveTeamSettings', { token, settings }); }
  emailAttendance(token: string, email: string, pdfBase64: string, periodLabel: string, requestId: string) { return this.request<boolean>('emailAttendance', { token, email, pdfBase64, periodLabel, requestId }); }
  getReportRecipients(token: string) { return this.request<string[]>('getReportRecipients', { token }); }
  saveReportRecipients(token: string, emails: string[]) { return this.request<string[]>('saveReportRecipients', { token, emails }); }
  emailMatchPdf(token: string, emails: string[], pdfBase64: string, reportLabel: string, requestId: string) { return this.request<boolean>('emailMatchPdf', { token, emails, pdfBase64, reportLabel, requestId }); }
  getReportSchedule(token: string, reportKind?: 'discipline') { return this.request<import('./DataService').ReportSchedule>('getReportSchedule', { token, reportKind }); }
  saveReportSchedule(token: string, schedule: import('./DataService').ReportSchedule, reportKind?: 'discipline') { return this.request<import('./DataService').ReportSchedule>('saveReportSchedule', { token, schedule, reportKind }); }


  private async request<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    if (!this.endpoint) throw new DataServiceError('Falta configurar la URL de Google Apps Script.', 'CONFIG');
    let response: Response | undefined;
    let serviceReached = false;
    const maxAttempts = 2;
    // Apps Script puede necesitar algo más de margen al despertar y escribir
    // leer o escribir un acta completa, especialmente desde conexiones móviles.
    // Las lecturas también necesitan margen: ocho segundos daban falsos fallos.
    const timeoutMs = 20000;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        const candidate = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, ...payload }),
          credentials: 'omit',
          redirect: 'follow',
          cache: 'no-store',
          signal: controller.signal,
        });
        serviceReached = true;
        if (candidate.ok) {
          response = candidate;
          break;
        }
      } catch {
        // La redirección temporal de Apps Script puede fallar de forma puntual.
      } finally {
        window.clearTimeout(timeout);
      }
      if (attempt < maxAttempts - 1) await new Promise((resolve) => window.setTimeout(resolve, 600 * (attempt + 1)));
    }
    if (!response) {
      if (serviceReached) throw new DataServiceError('No se pudo contactar con el servicio de datos.', 'NETWORK');
      throw new DataServiceError('No hay conexión. El formulario sigue guardado en este dispositivo.', 'OFFLINE');
    }
    const result = (await response.json()) as ApiResponse<T>;
    if (!result.ok || result.data === undefined) throw new DataServiceError(result.error || 'Error de datos.', result.code);
    return result.data;
  }

  authenticate(pin: string, role: AuthRole) {
    return this.request<LoginResult>('authenticate', { pin, role, includeBootstrap: true });
  }

  async logout(token: string) {
    await this.request<boolean>('logout', { token });
  }

  async getBootstrap(token: string) {
    try {
      return await this.request<BootstrapData>('getBootstrap', { token });
    } catch (error) {
      if (!(error instanceof DataServiceError) || error.code !== 'INVALID_ACTION') throw error;
      const [players, measurements, session] = await Promise.all([
        this.getPlayers(token), this.getMeasurements(token), this.getCurrentSession(token),
      ]);
      return { players, measurements, session };
    }
  }

  getPlayers(token: string) {
    return this.request<Player[]>('getPlayers', { token });
  }

  getMeasurements(token: string) {
    return this.request<Measurement[]>('getMeasurements', { token });
  }

  getCurrentSession(token: string) {
    return this.request<TrainingSession>('getCurrentSession', { token });
  }

  saveMeasurement(token: string, input: MeasurementInput) {
    return this.request<Measurement>('saveMeasurement', { token, measurement: input });
  }

  getMatches(token: string) {
    return this.request<MatchRecord[]>('getMatches', { token });
  }

  async saveMatch(token: string, input: MatchInput) {
    const saved = await this.request<MatchRecord>('saveMatch', { token, match: input });
    this.verifyRefereeDetails(saved, input);
    return saved;
  }

  async updateMatch(token: string, matchId: string, input: MatchInput) {
    const saved = await this.request<MatchRecord>('updateMatch', { token, matchId, match: input });
    this.verifyRefereeDetails(saved, input);
    return saved;
  }

  private verifyRefereeDetails(saved: MatchRecord, input: MatchInput) {
    const notes = (input.refereeNotes ?? '').replace(/[<>]/g, '').trim().slice(0, 3000);
    if ((input.penaltiesFor !== undefined && saved.penaltiesFor !== input.penaltiesFor)
      || (input.penaltiesAgainst !== undefined && saved.penaltiesAgainst !== input.penaltiesAgainst)
      || (input.refereeNotes !== undefined && (saved.refereeNotes ?? '') !== notes)) {
      throw new DataServiceError('El acta se ha guardado, pero Google no ha confirmado los penaltis o las observaciones arbitrales. Conservamos el formulario: actualiza el servicio y vuelve a guardar.', 'DETAILS_NOT_CONFIRMED');
    }
  }

  deleteMatch(token: string, matchId: string) {
    return this.request<boolean>('deleteMatch', { token, matchId });
  }

  getAttendance(token: string) {
    return this.request<AttendanceRecord[]>('getAttendance', { token });
  }

  saveAttendance(token: string, input: AttendanceInput) {
    return this.request<AttendanceRecord[]>('saveAttendance', { token, attendance: input });
  }

  setPlayerInjury(token: string, playerId: string, injury: InjuryInput) {
    return this.request<Player>('setPlayerInjury', { token, playerId, injury });
  }

  saveBirthDate(token: string, birthDate: string) {
    return this.request<BirthdayState>('saveBirthDate', { token, birthDate });
  }

  saveEmail(token: string, email: string) {
    return this.request<EmailState>('saveEmail', { token, email });
  }
}
