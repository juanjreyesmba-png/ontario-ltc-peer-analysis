const get = id => document.getElementById(id);
const date = iso => new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
async function read(path){
  const r=await fetch(path,{cache:'no-cache'});
  if(!r.ok) throw Error(path);
  return path.endsWith('.csv') ? r.text() : r.json();
}
async function start(){
 const [homes,snapshot,meta,csv]=await Promise.all(['data/homes.json','data/reports.json','quality-indicators/data/snapshot.json','quality-indicators/data/comparisons.csv'].map(read));
 const year=meta.years.at(-1);
 const short=y=>y.slice(0,5)+y.slice(-2);
 const [header,...lines]=csv.trim().split(/\r?\n/);
 const keys=header.split(',');
 const measures=lines.map(line=>{
   const fields=line.split(',');
   if(fields.length!==keys.length)throw Error('Unexpected columns');
   return Object.fromEntries(keys.map((key,i)=>[key,fields[i]]));
 }).filter(row=>row.fiscal_year===year);
 get('measures').textContent=new Set(measures.map(row=>row.indicator)).size;
 get('years').textContent='FY '+short(meta.years[0])+' to '+short(year);
 get('fy').textContent='· '+short(year);
 function draw({reports,checked}){
   const sorted=[...reports].sort((a,b)=>b.date.localeCompare(a.date));
   get('count').textContent=sorted.length;
   get('range').textContent=sorted.at(-1).date.slice(0,4)+'–'+sorted[0].date.slice(0,4);
   get('dates').textContent='Inspections checked '+date(checked)+'   ·   CIHI data retrieved '+date(meta.accessed);
   get('rows').replaceChildren();
   for(const [index,name] of meta.homes.entries()){
     const home=homes.find(h=>h.name===name);
     const list=sorted.filter(r=>r.home===home.id);
     const valid=measures.filter(r=>r.home===name && r.peer_gap_pp?.trim() && Number.isFinite(+r.peer_gap_pp));
     const good=valid.filter(r=>r.preferred==='higher'? +r.peer_gap_pp>=0 : +r.peer_gap_pp<=0).length;
     const tr=document.createElement('tr');
     tr.innerHTML='<th scope="row"><div class="home"><span class="building"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 21h20M5 21V4h10v17m0-12h5v12M8 8h4m-4 4h4m-4 9v-5h4v5"/></svg></span><div>'+name+'<small>'+home.city+'</small></div></div></th>'+
      '<td data-label="Reports"><a href="inspections/?home='+home.id+'">'+list.length+' reports</a></td>'+
      '<td data-label="Latest inspection">'+(list.length?'<a href="inspections/?report='+encodeURIComponent(list[0].id)+'">'+date(list[0].date)+' →</a>':'—')+'</td>'+
      '<td data-label="At or better than peers · '+short(year)+'"><a class="meter" href="quality-indicators/?home='+index+'&year='+year.slice(0,4)+'"><span class="track"><i style="width:'+(valid.length?good/valid.length*100:0)+'%"></i></span>'+(valid.length?good+' of '+valid.length:'Unavailable')+' →</a></td>';
     const cell=tr.insertCell();
     cell.dataset.label='Home CMI';
     if(typeof series!=='undefined'){
       const latest=Object.keys(series).at(-1);
       const label=latest+'–'+String(+latest+1).slice(-2);
       get('cmiYear').textContent=cell.dataset.label='Home CMI · '+label;
       get('cmiCount').textContent=Object.keys(series).length;
       get('cmiLatest').textContent='Latest FY '+label;
       const code=home.cmiFacilityCode;
       const link=document.createElement('a');
       link.className='cmi';
       link.href='cmi/?home='+code+'&year='+latest;
       link.textContent=series[latest].homes[code].values[0].toFixed(4)+' →';
       cell.append(link);
     }else cell.textContent='Unavailable';
     const access=tr.insertCell();
     access.dataset.label='Waitlist / beds';
     const obs=typeof capacityRecords==='undefined'?null:capacityRecords.find(r=>r.id===home.id);
     if(obs){
       const a=document.createElement('a'), stamp=document.createElement('small');
       a.className='demand';
       a.href='capacity/?home='+home.id;
       a.textContent=obs.entries+' / '+obs.licensed_beds+' →';
       stamp.textContent=date(obs.date);
       access.append(a,stamp);
     }else access.textContent='Unavailable';
     get('rows').append(tr);
   }
   get('note').textContent='The bars count indicators that meet or outperform each home’s matched peer median. Select a result to see the comparison.';
 }
 draw(snapshot);
 if(location.protocol==='https:'){
   try{
     const next=await read('https://raw.githubusercontent.com/juanjreyesmba-png/ontario-ltc-peer-analysis/main/inspection-demo/data/reports.json');
     if(next.checked>snapshot.checked && /^\d{4}-\d\d-\d\d$/.test(next.checked) && next.reports?.length && next.reports.every(r=>typeof r.id==='string' && /^\d{4}-\d\d-\d\d$/.test(r.date))) draw(next);
   }catch{/* Keep the bundled snapshot. */}
 }
}
start().catch(()=>get('note').textContent='Summary unavailable. Open either dashboard above for details.');
