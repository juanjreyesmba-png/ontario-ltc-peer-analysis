"""Rebuild the static dataset from dated, verified Ontario profile observations."""
import csv,json,datetime
from pathlib import Path
base=Path(__file__).resolve().parent
records=[]
seen=set()
with (base/'observations.csv').open(encoding='utf-8-sig') as source:
    for row in csv.DictReader(source):
        key=row['id'],row['date']
        datetime.date.fromisoformat(row['date'])
        assert key not in seen and row['county_operated'] in ('yes','no')
        assert row['source'].startswith(('https://www.ontario.ca/locations/longtermcare/homes/','https://www.ontario.ca/fr/locations/longtermcare/homes/'))
        assert '/'+row['id']+'-' in row['source']
        seen.add(key)
        for col in ['licensed_beds','entries']:
            row[col]=int(row[col])
        assert row['licensed_beds']>0 and row['entries']>=0
        records.append(row)
assert {r['id'] for r in records if r['county_operated']=='yes'}=={'M547','M559','M613'}
assert len({r['id'] for r in records})==10
records.sort(key=lambda r:r['date'],reverse=True)
(base/'data.js').write_text('const capacityRecords = '+json.dumps(records,indent=2)+';\n')
