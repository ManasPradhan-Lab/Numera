// TReDS invoice discounting (TRD-01..07): one call registers every route. Sold alone, in bundles or in the full ERP (module key
// "treds", Finance › TReDS). Talks to the books only through common.ts; buyer dues show in the Compliance Calendar.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerTrdUnits } from './units.ts';
import { registerTrdDashboard, tredsCalendar } from './dashboard.ts';
import { calendarSources } from '../routes/compliance.ts';

export function registerTreds(app: FastifyInstance, db: pg.Pool) {
  registerTrdUnits(app, db); registerTrdDashboard(app, db);
  calendarSources.set('treds', tredsCalendar);
}
