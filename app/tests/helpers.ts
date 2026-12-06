import 'dotenv/config';
import pg from 'pg';

/** Runs fn inside a transaction that is always rolled back, so tests never leave data behind. */
export async function inTx<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query('begin');
    return await fn(c);
  } finally {
    await c.query('rollback').catch(() => {});
    await c.end();
  }
}

/** Fresh company for a test. Returns ids of useful ledgers and voucher types. */
export async function newCompany(c: pg.Client, constitution = 'pvt_ltd') {
  const t = (await c.query(`insert into tenant (name) values ('test') returning id`)).rows[0].id;
  const id = (await c.query(`select create_company($1,'Test Co',$2,'27','2026-04-01') id`, [t, constitution])).rows[0].id;
  const led = async (sc: string) => (await c.query('select id from ledger where company_id=$1 and system_code=$2', [id, sc])).rows[0].id;
  const vt = async (code: string) => (await c.query('select id from voucher_type where company_id=$1 and code=$2', [id, code])).rows[0].id;
  return { id, tenant: t, led, vt };
}

export async function addVoucher(c: pg.Client, company: string, vtype: string, date: string,
  lines: Array<[string, number, number]>, extra: Record<string, unknown> = {}) {
  const cols = ['company_id', 'voucher_type_id', 'date', ...Object.keys(extra)];
  const vals = [company, vtype, date, ...Object.values(extra)];
  const v = (await c.query(`insert into voucher (${cols.join(',')}) values (${cols.map((_, i) => '$' + (i + 1)).join(',')}) returning id`, vals)).rows[0].id;
  let n = 1;
  for (const [ledger, dr, cr] of lines)
    await c.query('insert into voucher_line (voucher_id, line_no, ledger_id, dr, cr) values ($1,$2,$3,$4,$5)', [v, n++, ledger, dr, cr]);
  return v;
}
