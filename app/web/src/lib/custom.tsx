// PLT-06: the company's own fields on a record (ledger, item, voucher, order, lead), shown as a small card.
import { useEffect, useState } from 'react';
import { send } from './ui';

export function CustomFields({ entity, id, toast, readOnly }: { entity: string; id: string; toast: (m: string) => void; readOnly?: boolean }) {
  const [fields, setFields] = useState<any[] | null>(null); const [vals, setVals] = useState<Record<string, any>>({}); const [err, setErr] = useState('');
  useEffect(() => { let on = true; send('GET', `/api/custom/${entity}/${id}`).then((f: any[]) => { if (!on) return; setFields(f); setVals(Object.fromEntries(f.map(x => [x.key, x.value ?? '']))); }).catch(() => setFields([])); return () => { on = false; }; }, [entity, id]);
  if (!fields?.length) return null;
  const save = async () => { try { const f = await send('PUT', `/api/custom/${entity}/${id}`, { values: vals }); setFields(f); setErr(''); toast('Extra fields saved'); } catch (e: any) { setErr(e.message); } };
  return <div className="cd custom-f"><h2>More Details</h2><div className="fg">
    {fields.map(f => <label key={f.key} className="fld"><span>{f.label}{f.required && <i> *</i>}</span>
      {f.type === 'choice' ? <select className="in" disabled={readOnly} value={vals[f.key] ?? ''} onChange={e => setVals({ ...vals, [f.key]: e.target.value })}><option value="">—</option>{f.options.map((o: string) => <option key={o}>{o}</option>)}</select>
        : f.type === 'yes_no' ? <select className="in" disabled={readOnly} value={vals[f.key] === true ? 'yes' : vals[f.key] === false ? 'no' : ''} onChange={e => setVals({ ...vals, [f.key]: e.target.value === '' ? '' : e.target.value === 'yes' })}><option value="">—</option><option value="yes">Yes</option><option value="no">No</option></select>
        : <input className={'in' + (f.type === 'number' ? ' num' : '')} disabled={readOnly} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} value={vals[f.key] ?? ''} onChange={e => setVals({ ...vals, [f.key]: e.target.value })} />}</label>)}
  </div>{err && <ul className="errs"><li>{err}</li></ul>}
    {!readOnly && <div className="foot"><span className="r"></span><button className="btn" onClick={save}>Save Details</button></div>}</div>;
}
