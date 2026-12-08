// Fleet management (FLT-01..10): one call registers every fleet route. Sold alone, in bundles or in the full ERP (module key "fleet").
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { books } from './books.ts';
import { registerFleetVehicles } from './vehicles.ts';
import { registerFleetRenewals } from './renewals.ts';
import { registerFleetFuel } from './fuel.ts';
import { registerFleetTrips } from './trips.ts';
import { registerFleetService } from './service.ts';
import { registerFleetCosts } from './costs.ts';
import { registerFleetDriver } from './driver.ts';

export function registerFleet(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  registerFleetVehicles(app, db, B); registerFleetRenewals(app, db); registerFleetFuel(app, db);
  const T = registerFleetTrips(app, db, B); registerFleetService(app, db, B); registerFleetCosts(app, db, B); registerFleetDriver(app, db, B, T);
}
