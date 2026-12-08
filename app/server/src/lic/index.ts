// Licences and renewals (LIC-01..08): one call registers every licence route. Sold alone, in bundles or in the full ERP
// (module key "licences", Compliance menu). Talks to the books, users and mail only through common.ts.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerLicences } from './licences.ts';
import { registerLicRenewals } from './renewals.ts';
import { registerLicReturns, licenceCalendar } from './returns.ts';
import { registerLicDashboard } from './dashboard.ts';
import { calendarSources } from '../routes/compliance.ts';

export function registerLicencesModule(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  const L = registerLicences(app, db);
  registerLicRenewals(app, db, L.licence); registerLicReturns(app, db, L.licence); registerLicDashboard(app, db, opts);
  calendarSources.set('licences', licenceCalendar);   // renewals, licence returns and replies due show in the Compliance Calendar (CAL1)
}
