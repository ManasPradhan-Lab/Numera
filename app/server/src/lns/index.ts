// Loans and subsidies (LNS-01..07): one call registers every route. Sold alone, in bundles or in the full ERP (module key
// "loansubsidy", Finance › Loans and Subsidies, needs Treasury). Talks to the books only through common.ts; conditions, lock-ins
// and guarantee fees show in the Compliance Calendar.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerLnsClaims } from './claims.ts';
import { registerLnsLoans } from './loans.ts';
import { registerLnsDashboard, lnsCalendarSource } from './dashboard.ts';
import { calendarSources } from '../routes/compliance.ts';

export function registerLoansSubsidies(app: FastifyInstance, db: pg.Pool) {
  registerLnsClaims(app, db); registerLnsLoans(app, db); registerLnsDashboard(app, db);
  calendarSources.set('loansubsidy', lnsCalendarSource(app, db));
}
