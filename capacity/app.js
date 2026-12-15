const $=id=>document.getElementById(id);
const date=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const unique=items=>[...new Set(items)];
const county=r=>r.county_operated==='yes';
const ratio=r=>r.entries/r.licensed_beds;
const q=new URLSearchParams(location.search);
let selected=q.get('home'), all=q.get('scope')==='all'||(!q.has('scope')&&capacityRecords.some(r=>r.id===selected&&!county(r)));
let visible=[];
function options(id,items,value){
 const el=$(id);
 el.replaceChildren(...items.map(([key,label])=>new Option(label,key)));
 if(items.some(([key])=>key===value))el.value=value;
}
function render(place=$('place').value,period=$('period').value){
 const pool=capacityRecords.filter(r=>all||county(r));
 $('county').setAttribute('aria-pressed',!all);
 $('all').setAttribute('aria-pressed',all);
 options('place',[['','All communities'],...unique(pool.map(r=>r.community)).sort().map(c=>[c,c])],place);
 const area=pool.filter(r=>!$('place').value||r.community===$('place').value);
 options('period',[['','Latest per home'],...unique(area.map(r=>r.date)).map(d=>[d,date(d)])],period);
 const ids=unique(area.map(r=>r.id));
 visible=ids.map(id=>area.find(r=>r.id===id&&(!$('period').value||r.date===$('period').value))).filter(Boolean);
 const sort=$('sort').value;
 visible.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='ratio'?ratio(b)-ratio(a):b[sort]-a[sort]);
 const dates=unique(visible.map(r=>r.date)).sort();
 const mixed=dates.length>1,partial=visible.length<ids.length;
 $('summary').className=mixed||partial?'warn':'';
 $('summary').textContent=(mixed?'Mixed dates · '+date(dates[0])+' to '+date(dates.at(-1))+' · Compare individual rows or choose a single date.':date(dates[0])+' · '+visible.length+' of '+ids.length+' homes with data'+(partial?' · Missing homes are excluded.':''));
 const sum=key=>visible.reduce((s,r)=>s+r[key],0);
 $('beds').textContent=sum('licensed_beds').toLocaleString('en-CA');
 $('scope').textContent=visible.length+' '+(visible.length===1?'home':'homes')+(all?' in selection':' operated by the County');
 $('entries').textContent=mixed?'—':sum('entries').toLocaleString('en-CA');
 $('ratio').textContent=mixed?'—':(sum('entries')/sum('licensed_beds')).toFixed(2);
 $('entries').nextElementSibling.textContent=mixed?'No total across different dates':'Applicants may appear on multiple lists';
 $('ratio').nextElementSibling.textContent=mixed?'Choose a single date for a group ratio':'Entries divided by licensed beds';
 const max=Math.max(1,...capacityRecords.map(ratio));
 $('rows').replaceChildren();
 for(const r of visible){
   const tr=$('rows').insertRow();tr.dataset.id=r.id;
   const btn=document.createElement('button'), sub=document.createElement('small');
   btn.textContent=r.name;
   sub.textContent=r.community+(county(r)?' · County-operated':'');
   btn.onclick=()=>{select(r.id);$('focus').focus({preventScroll:true});$('focus').scrollIntoView({block:'center'})};
   tr.insertCell().append(btn,sub);
   for(const [label,value] of [['As of',date(r.date)],['Beds',r.licensed_beds],['Waitlist',r.entries]]){
     const cell=tr.insertCell();cell.dataset.label=label;cell.textContent=value;
   }
   const cell=tr.insertCell();cell.dataset.label='Entries per bed';
   cell.innerHTML='<div class="bar"><span><i class="'+(county(r)?'owned':'')+'" style="width:'+ratio(r)/max*100+'%"></i></span><b>'+ratio(r).toFixed(2)+'</b></div>';
 }
 select(visible.some(r=>r.id===selected)?selected:visible[0].id);
}
function select(id){
 selected=id;
 const r=visible.find(item=>item.id===id);
 for(const tr of $('rows').rows){
   tr.classList.toggle('active',tr.dataset.id===id);
   tr.querySelector('button').setAttribute('aria-pressed',tr.dataset.id===id);
 }
 $('focus').textContent=r.name;
 $('focus').tabIndex=-1;
 $('profile').href=r.source;
 $('profile').textContent='Ministry profile'+(r.source.includes('/fr/')?' (FR)':'')+' ↗';
 const historyRows=capacityRecords.filter(item=>item.id===id);
 $('history').replaceChildren();
 for(const item of historyRows){
   const row=document.createElement('div');row.className='past';
   row.innerHTML='<span>'+date(item.date)+'</span><span>'+item.licensed_beds+' beds</span><b>'+item.entries+' entries</b><span>'+ratio(item).toFixed(2)+' per bed</span>';
   $('history').append(row);
 }
 const prev=historyRows.find(item=>item.date<r.date);
 $('change').textContent=prev?((r.entries>prev.entries?'+':'')+(r.entries-prev.entries)+' entries from '+date(prev.date)+' to '+date(r.date)+'.'):'No earlier observation for this selection.';
 $('add').value=0;model();
 const params=new URLSearchParams({scope:all?'all':'county',home:id,sort:$('sort').value});
 if($('place').value)params.set('place',$('place').value);
 if($('period').value)params.set('date',$('period').value);
 history.replaceState(null,'','?'+params);
}
function model(){
 const r=visible.find(item=>item.id===selected), extra=+$('add').value;
 $('extra').textContent='+'+extra;
 $('model').textContent=date(r.date)+' · '+r.entries+' entries ÷ '+(r.licensed_beds+extra)+' beds = '+(r.entries/(r.licensed_beds+extra)).toFixed(2)+' per bed';
}
$('add').oninput=model;
$('all').onclick=()=>{all=true;render('','')};
$('county').onclick=()=>{all=false;render('','')};
$('reset').onclick=()=>{all=false;selected=null;$('sort').value='ratio';render('','')};
$('place').onchange=()=>render($('place').value,'');
$('sort').onchange=$('period').onchange=()=>render();
$('export').onclick=()=>{
 const keys=Object.keys(capacityRecords[0]);
 const lines=[[...keys,'entries_per_bed'],...visible.map(r=>[...keys.map(k=>r[k]),ratio(r).toFixed(4)])];
 const csv=lines.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 a.download='Lambton-capacity-'+($('period').value||'latest')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
if([...$('sort').options].some(o=>o.value===q.get('sort')))$('sort').value=q.get('sort');
render(q.get('place'),q.get('date'));
