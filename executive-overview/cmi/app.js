const $=id=>document.getElementById(id);
const years=Object.keys(series), latest=years.at(-1), codes=Object.keys(series[latest].homes);
const fy=y=>y+'–'+String(+y+1).slice(-2);
const num=v=>v.toFixed(4);
const query=new URLSearchParams(location.search);
let home=codes.includes(query.get('home'))?query.get('home'):'51243';
for(const y of [...years].reverse()){
 $('year').add(new Option(fy(y),y));
 const a=document.createElement('a');
 a.href=series[y].url;
 a.textContent=fy(y)+' master report ↗';
 a.target='_blank';a.rel='noopener';
 $('sources').append(a,document.createElement('br'));
}
for(const id of ['year','metric','bench']){
 const el=$(id);
 if([...el.options].some(o=>o.value===query.get(id)))el.value=query.get(id);
 el.onchange=render;
}
function render(){
 const year=$('year').value, metric=+$('metric').value, bench=$('bench').value;
 const report=series[year], selected=report.homes[home];
 const baseline=r=>bench==='average'?r.average[metric]:r[bench].median[metric];
 const label=$('bench').selectedOptions[0].text;
 const measure=$('metric').selectedOptions[0].text;
 history.replaceState(null,'','?'+new URLSearchParams({home,year,metric,bench}));
 $('tiles').replaceChildren();
 for(const code of ['51243','54484','51240']){
   const h=report.homes[code], val=h.values[metric], gap=val-baseline(report);
   const button=document.createElement('button');
   button.setAttribute('aria-pressed',home===code);
   button.innerHTML=h.name+'<strong>'+num(val)+'</strong><small>'+(gap===0?'Equal to benchmark':num(Math.abs(gap))+(gap>0?' above':' below')+' benchmark')+'</small>';
   button.onclick=()=>{home=code;render();$('tiles').querySelector('[aria-pressed=true]').focus({preventScroll:true})};
   $('tiles').append(button);
 }
 $('focus').textContent=selected.name+' · '+measure;
 $('comparison').textContent=label;
 $('chart').replaceChildren();
 const max=Math.ceil(10*Math.max(...Object.values(series).flatMap(r=>[r.homes[home].values[metric],baseline(r)])))/10;
 for(let y=+years[0];y<=+latest;y++){
   const r=series[y], slot=document.createElement(r?'button':'div');
   slot.className='slot';
   if(!r){
     slot.classList.add('empty');
     slot.innerHTML=fy(y)+'<span>Report gap</span>';
   }else{
     const v=r.homes[home].values[metric], ref=baseline(r);
     slot.setAttribute('aria-pressed',+year===y);
     slot.setAttribute('aria-label',fy(y)+' home '+num(v)+', '+label+' '+num(ref));
     slot.innerHTML='<span class="pair"><b>'+num(v)+'</b> <em>'+num(ref)+'</em></span><div class="bars"><i style="height:'+v/max*100+'%"></i><i style="height:'+ref/max*100+'%"></i></div>'+fy(y);
     slot.onclick=()=>{$('year').value=y;render();$('chart').querySelector('[aria-pressed=true]').focus({preventScroll:true})};
   }
   $('chart').append(slot);
 }
 $('context').textContent=fy(year)+' · '+label+' '+num(baseline(report))+(bench==='average'?'':' ('+report[bench].n[metric]+' homes)')+'. '+['Higher CMI indicates greater assessed care needs.','Special rehabilitation is capped at 5% of assessed days.','Funded CMI reflects provincial funding adjustments.'][metric]+' CMI does not measure quality.';
 $('period').textContent='Funding year '+fy(year)+' · Assessments from April '+(year-2)+' through March '+(year-1);
 $('source').textContent='Open '+fy(year)+' report ↗';
 $('source').href=report.url;
 $('results').replaceChildren();
 for(const code of ["51243","54484","51240"]){ const h=report.homes[code];
   const tr=$('results').insertRow();
   if(code===home) tr.className='current';
   for(const val of [h.name,h.beds,num(h.values[0]),h.rehab.toFixed(2)+'%',num(h.values[1]),num(h.values[2])])tr.insertCell().textContent=val;
 }
}
$('download').onclick=()=>{
 const rows=[['funding_year','assessment_year','facility_code','home','classified_beds','special_rehab_pct','measure','home_value','ontario_average','ontario_median','ontario_n','municipal_median','municipal_n','report_url']];
 for(const [y,r] of Object.entries(series))
  for(const [code,h] of Object.entries(r.homes))
   h.values.forEach((v,i)=>rows.push([fy(y),fy(y-2),code,h.name,h.beds,h.rehab,$('metric').options[i].text,num(v),num(r.average[i]),r.ontario.median[i],r.ontario.n[i],r.municipal.median[i],r.municipal.n[i],r.url]));
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 a.download='Lambton-CMI-all-years.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
render();
