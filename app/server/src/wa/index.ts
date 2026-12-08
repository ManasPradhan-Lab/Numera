// WhatsApp module (WA-01..10): one entry point, so the module can be registered (or left out) with one line.
// Signed-in routes live under /api/wa (switched off with the module by the console gate); no-login routes under
// /api/wa-pub check moduleOn themselves. Other modules reach the service through app.waTicketReply, app.waOtp,
// app.waOtpCheck and the /api/wa/send/* routes (screens show the button only when the module is on).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerWaHook, WA_HOOK_OPEN } from './hook.ts';
import { registerWaSetup } from './setup.ts';
import { registerWaInbox } from './inbox.ts';
import { registerWaSend } from './send.ts';
import { registerWaCommerce, WA_PAY_OPEN } from './commerce.ts';
import { registerWaReports } from './reports.ts';

export const WA_OPEN = [...WA_HOOK_OPEN, ...WA_PAY_OPEN];
export { waSend } from './service.ts';

export function registerWhatsApp(app: FastifyInstance, db: pg.Pool) {
  registerWaHook(app, db); registerWaSetup(app, db); registerWaInbox(app, db); registerWaSend(app, db); registerWaCommerce(app, db); registerWaReports(app, db);
}
