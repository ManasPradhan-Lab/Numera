// Staff planning (STP-01..05): one call registers every route. Sold alone, in bundles or in the full ERP (module key
// "staffplan"). Reads HRMS (employees, leave, holidays, roster) and other modules' work (projects, helpdesk teams, service
// tickets, rental bookings, appointments) but writes only its own tables and, on request, the HRMS roster.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerPlnBoard } from './board.ts';
import { registerPlnSelf } from './self.ts';

export function registerStaffPlanning(app: FastifyInstance, db: pg.Pool) { registerPlnBoard(app, db); registerPlnSelf(app, db); }
