"""Aggregate the facility rows extracted from Ontario LTC CMI master reports."""
import json
import sys
from pathlib import Path
from statistics import median
from decimal import Decimal
base=Path(__file__).resolve().parent
raw=Path(sys.argv[1])
codes=set(json.loads((base/'municipal_codes.json').read_text()))
links=json.loads((base/'links.json').read_text())
# Facilities, classified beds, provincial home-level, SR-limited and funded averages.
checks={2020:(607,77226,1.1028,1.0999,1.0200),2021:(607,77247,1.1112,1.1080,1.0203),
        2023:(600,76336,1.1271,1.1245,1.0214),2024:(601,77610,1.1266,1.1244,1.0218)}
focus={'51243':'Lambton Meadowview Villa','54484':'Marshall Gowland Manor','51240':'North Lambton Lodge'}
out={}
for year,(count,beds,*province) in checks.items():
    records=json.loads((raw/f'{year}.json').read_text())
    roster=codes if year<2024 else (codes-{'53261'})|{'57298'} # Fairvern
    assert len(records)==count and sum(v[0] for n,v in records.values())==beds
    assert len(roster)==102 and roster<=records.keys()
    assert all(records[k][0]==n for k,n in focus.items())
    assert {k for k,(n,v) in records.items() if not v[1]}==({'55515','57368'} if year==2024 else set())
    def summary(keys):
        series=[[Decimal(str(records[k][1][i])) for k in keys if records[k][1][i]>0] for i in (1,3,4)]
        return {'median':[float(median(col)) for col in series],'n':[len(col) for col in series]}
    homes={}
    for code in focus:
        name,(beds_home,reported,pct,sr,funded,*_)=records[code]
        homes[code]=dict(name=name,beds=beds_home,rehab=pct,values=[reported,sr,funded])
    out[year]=dict(homes=homes,ontario=summary(records),municipal=summary(roster),average=province,url=links[str(year)])
print('const series = '+json.dumps(out,indent=2)+';')
