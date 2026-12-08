// Labour law compliance (LBR-01..10): one call registers every labour route. Sold alone, with HRMS, or in the full ERP
// (module key "labour", menu Compliance > Labour Laws and Labour Registers).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { labDb } from './common.ts';
import { registerLabourSetup } from './setup.ts';
import { registerLabourRegisters } from './registers.ts';
import { registerLabourCases } from './cases.ts';
import { registerLabourChecks, labourCalendar } from './checks.ts';
import { calendarSources } from '../routes/compliance.ts';

export function registerLabour(app: FastifyInstance, db: pg.Pool) {
  const L = labDb(db);
  registerLabourSetup(app, db, L); registerLabourRegisters(app, db, L); registerLabourCases(app, db, L); registerLabourChecks(app, db, L);
  calendarSources.set('labour', labourCalendar);   // wages, PF, ESI, contractor wages, annual return, bonus and notice replies show in CAL1
}
