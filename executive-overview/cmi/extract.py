"""Convert layout-preserving text from a CMI report into build.py input."""
import json,re,sys,subprocess
from pathlib import Path

def extract(text, year):
    rows={}
    # All four master reports end each home row with these five columns.
    tail=r'(\d{1,4})\s+(\d\.\d{4})\s+(\d+(?:\.\d+)?)\s*%\s+(\d\.\d{4})\s+(\d\.\d{4})\s*$'
    for line in text.splitlines():
        start=re.match(r'^\s*(5\d{4})\s+\S+\s+\S+\s+(.+)',line)
        if not start: continue
        code,body=start.groups()
        end=re.search(tail,body)
        if not end: raise ValueError('Check row '+code+' in '+year)
        if code in rows: raise ValueError('Duplicate '+code)
        name=re.split(r'\s{2,}',body[:end.start()].strip())[0]
        beds,*values=end.groups()
        rows[code]=[name,[int(beds),*map(float,values)]]
    return rows

if __name__=='__main__':
    root=Path(sys.argv[1])
    for year in json.loads(Path(__file__).with_name('links.json').read_text()):
        text=subprocess.check_output(['pdftotext','-layout',str(root/(year+'.pdf')),'-'],text=True)
        records=extract(text,year)
        (root/(year+'.json')).write_text(json.dumps(records))
