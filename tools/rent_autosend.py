#!/usr/bin/env python3
"""Monthly auto-send for BuildersPro rent statements + owner ledgers (v6.9.73; repairs only when picked, v6.9.74).
Builds the exact PDFs the app makes, by loading the app headless with the data dumped from Supabase
and calling window.bpRentDocsBuild. Writes the PDFs + manifest.json; the scheduled task then emails
each one from Stan's Gmail and logs it back to Supabase.

  python3 tools/rent_autosend.py --mode stmt|ledger --data /tmp/rd.json --out /tmp/rdout [--month 2027-01]

--data: JSON list of {"kind": "jobs"|"rooms"|"expenses"|"rentdocs", "data": {...}} (see SQL below).
stmt = next month's statements (run on the 25th); ledger = last month's ledgers (run on the 1st).

SQL for the data (Supabase project ilhzkibhgqbrjuecgycb):
  select json_agg(json_build_object('kind', kind, 'data', data)) from bsp_items
  where owner = 'd3484737-d07a-4b57-aebe-f684d29eaf5e' and coalesce(data->>'deleted','') = '' and (
    (kind = 'jobs' and (data->>'rental')::text = 'true') or
    (kind = 'rooms' and (data->>'unit')::text = 'true') or
    (kind = 'expenses' and data->>'jobId' in (select id from bsp_items where kind = 'jobs' and (data->>'rental')::text = 'true')) or
    kind = 'rentdocs');
"""
import argparse, asyncio, base64, datetime, hashlib, json, os, subprocess, sys, time
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--mode', choices=['stmt', 'ledger'], required=True); ap.add_argument('--data', required=True)
ap.add_argument('--out', default='/tmp/rdout'); ap.add_argument('--month'); a = ap.parse_args()
t = datetime.date.today()
if a.month: month = a.month
elif a.mode == 'stmt': month = (t.replace(day=1) + datetime.timedelta(days=32)).strftime('%Y-%m')
else: month = (t.replace(day=1) - datetime.timedelta(days=1)).strftime('%Y-%m')
rows = json.load(open(a.data))
if isinstance(rows, dict) and 'json_agg' in rows: rows = rows['json_agg']
data = {'jobs': [], 'rooms': [], 'expenses': [], 'rentdocs': []}
for r in rows or []:
    k = r.get('kind'); d = r.get('data')
    if k in data and isinstance(d, dict): data[k].append(d)
os.makedirs(a.out, exist_ok=True)
async def main():
    from playwright.async_api import async_playwright
    port = 9179; srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844})
            await pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://localhost:%d/' % port) else r.abort())
            await pg.goto('http://localhost:%d/index.html' % port); await pg.wait_for_timeout(4000)
            res = await pg.evaluate("""(D)=>{ document.getElementById('bp-lock')?.remove(); ['jobs','rooms','expenses','rentdocs'].forEach(k=>{ DB[k]=D[k]; }); return bpRentDocsBuild(%r, %r); }""" % (a.mode, month), data)
            await b.close()
    finally: srv.terminate()
    items = []
    for it in res['items']:
        path = os.path.join(a.out, it['filename']); raw = base64.b64decode(it['pdf']); open(path, 'wb').write(raw)
        skip = 'already sent' if it['sent'] else ('no email on file' if not it['to'] else '')
        items.append({k: it[k] for k in ('type', 'key', 'month', 'to', 'subject', 'body', 'who')} | {'file': path, 'sha256': hashlib.sha256(raw).hexdigest(), 'skip': skip})
    man = {'mode': a.mode, 'month': month, 'auto': bool(res['settings'].get('auto')), 'items': items}
    json.dump(man, open(os.path.join(a.out, 'manifest.json'), 'w'), indent=1)
    print(json.dumps({'mode': a.mode, 'month': month, 'auto': man['auto'], 'send': sum(1 for i in items if not i['skip']), 'skip': [[i['who'], i['skip']] for i in items if i['skip']]}))
asyncio.run(main())
