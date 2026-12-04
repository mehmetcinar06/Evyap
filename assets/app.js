(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isNaN(n)?0:n;};
const fmt=(n,d)=>Number(n).toFixed(d==null?2:d);
const uid=()=>'x'+Date.now().toString(36)+Math.floor(Math.random()*46656).toString(36);
const S={
  get(k,d){try{const v=window.Android?Android.load(k):localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}},
  set(k,v){try{const s=JSON.stringify(v);if(window.Android)Android.save(k,s);else localStorage.setItem(k,s);}catch(e){}}
};
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',2600);}
function pad(n){return n<10?'0'+n:''+n;}
function dstr(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function pdate(s){const p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2]);}
function today(){const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate());}

let recipes=S.get('recipes',null);if(!recipes){recipes=window.SEED_RECIPES||[];S.set('recipes',recipes);}
let stock=S.get('stock',null);if(!stock){stock=window.SEED_STOCK||[];S.set('stock',stock);}
let steep=S.get('steep',null);if(!steep){steep=window.SEED_STEEP||[];S.set('steep',steep);}
const defCfg={ml:30,vg:60,nic:9,bnic:12,bvg:70,dvg:1.26,dpg:1.038,dfl:1.038,rid:'',flavors:[]};
let cfg=Object.assign({},defCfg,S.get('cfg',{}));
function saveAll(){S.set('recipes',recipes);S.set('stock',stock);S.set('steep',steep);S.set('cfg',cfg);}
function loadToCfg(r){cfg.rid=r.id;cfg.flavors=r.flavors.map(f=>({name:f.name,pct:f.pct}));S.set('cfg',cfg);}
if(!cfg.flavors.length&&recipes.length)loadToCfg(recipes[0]);

/* ---------- sheet ---------- */
let askCb=null;
function openSheet(h){$('#sheet').innerHTML=h;$('#modal').classList.remove('hidden');}
function closeSheet(){$('#modal').classList.add('hidden');$('#sheet').innerHTML='';}
function ask(msg,cb){askCb=cb;openSheet('<p>'+esc(msg)+'</p><div class="row"><button onclick="A.close()">Vazgeç</button><button class="p" onclick="A.yes()">Evet</button></div>');}

/* ---------- stock helpers ---------- */
function kindOf(t){t=String(t).toLowerCase();if(t.indexOf('nbase')>=0)return 'nb';if(t.indexOf('vg')>=0)return 'vg';if(t.indexOf('pg')>=0)return 'pg';return 'fl';}
function unitCost(i){return i.vol>0?i.price/i.vol:0;}
function findStock(key,name){
  if(key==='fl'){const n=String(name).toLowerCase().trim();return stock.find(s=>s.name.toLowerCase().trim()===n)||null;}
  return stock.find(s=>kindOf(s.type)===key)||null;
}
function canMake(r){return r.flavors.length>0&&r.flavors.every(f=>{const s=findStock('fl',f.name);return s&&s.left>0;});}

/* ---------- calculator ---------- */
function calc(c){
  const T=num(c.ml),vg=num(c.vg)/100,pg=1-vg,nic=num(c.nic),bnic=num(c.bnic),bvg=num(c.bvg)/100,bpg=1-bvg;
  const dvg=num(c.dvg),dpg=num(c.dpg),dfl=num(c.dfl);
  const fl=c.flavors.filter(f=>(f.name||'').trim()||num(f.pct)>0).map(f=>({name:(f.name||'').trim()||'(adsız)',pct:num(f.pct)}));
  const flPct=fl.reduce((a,f)=>a+f.pct,0),flMl=T*flPct/100;
  const nbMl=bnic>0?T*nic/bnic:0;
  const vgRaw=T*vg-nbMl*bvg,pgRaw=T*pg-nbMl*bpg-flMl;
  const vgMl=Math.max(0,vgRaw),pgMl=Math.max(0,pgRaw);
  const dNb=bvg*dvg+bpg*dpg;
  const rows=[{key:'nb',name:'Nikotinli Nbase',ml:nbMl,g:nbMl*dNb,pct:T?nbMl/T*100:0},
              {key:'vg',name:'Sek VG',ml:vgMl,g:vgMl*dvg,pct:T?vgMl/T*100:0},
              {key:'pg',name:'Sek PG',ml:pgMl,g:pgMl*dpg,pct:T?pgMl/T*100:0}];
  fl.forEach(f=>rows.push({key:'fl',name:f.name,ml:T*f.pct/100,g:T*f.pct/100*dfl,pct:f.pct}));
  let cum=0,cost=0,miss=0;
  rows.forEach(r=>{cum+=r.g;r.cum=cum;r.stock=findStock(r.key,r.name);
    if(r.ml>0){if(r.stock&&r.stock.price>0)cost+=r.ml*unitCost(r.stock);else miss++;}});
  const tot=rows.reduce((a,r)=>a+r.ml,0),warns=[];
  if(bnic>0&&bnic<nic)warns.push('Nbase nikotini hedeften düşük: bu nikotin mümkün değil.');
  if(vgRaw<0)warns.push('VG hedefi, Nbase\'in VG\'sinden düşük kalıyor. VG oranını artırın veya nikotini düşürün.');
  if(pgRaw<0)warns.push('PG hedefi Nbase + aroma PG\'sini karşılamıyor (sek PG 0). VG oranını düşürün.');
  if(T>0&&Math.abs(tot-T)>0.05)warns.push('Toplam hacim '+fmt(tot)+' ml, hedefle ('+fmt(T)+' ml) uyuşmuyor.');
  return {rows,tot,cum,cost,miss,warns,flPct,T};
}
function readCfg(){
  ['ml','vg','nic','bnic','bvg','dvg','dpg','dfl'].forEach(k=>{const e=$('#c-'+k);if(e)cfg[k]=e.value;});
  cfg.flavors=[...document.querySelectorAll('#c-fl .fl')].map(r=>({name:r.children[0].value,pct:r.children[1].value}));
  S.set('cfg',cfg);
}
function flRows(){
  return cfg.flavors.map((f,i)=>'<div class="fl"><input value="'+esc(f.name)+'" placeholder="Aroma adı" oninput="A.cin()"><input inputmode="decimal" value="'+esc(f.pct)+'" placeholder="%" oninput="A.cin()"><button class="d" onclick="A.delFl('+i+')">×</button></div>').join('');
}
function renderCalc(){
  const opts='<option value="">— Manuel —</option>'+recipes.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>'<option value="'+esc(r.id)+'"'+(r.id===cfg.rid?' selected':'')+'>'+esc(r.name)+'</option>').join('');
  const inp=(k,l)=>'<div class="f"><span>'+l+'</span><input id="c-'+k+'" inputmode="decimal" value="'+esc(cfg[k])+'" oninput="A.cin()"></div>';
  $('#p-calc').innerHTML='<h2>🧪 Likit Hesaplayıcı</h2><div class="card"><div class="f"><span>Reçete (koleksiyonundan)</span><select id="c-rid" onchange="A.pick(this.value)">'+opts+'</select></div>'
   +'<div class="grid2">'+inp('ml','Hedef miktar (ml)')+inp('nic','Hedef nikotin (mg/ml)')+inp('vg','Hedef VG (%)')+inp('bnic','Nbase nikotin (mg/ml)')+inp('bvg','Nbase VG (%)')+'</div>'
   +'<details><summary>Özgül ağırlıklar (g/ml)</summary><div class="grid2">'+inp('dvg','VG')+inp('dpg','PG')+inp('dfl','Aroma')+'</div></details></div>'
   +'<div class="card"><h3>Aromalar <span class="mu" id="c-flsum"></span></h3><div id="c-fl">'+flRows()+'</div><button class="s" onclick="A.addFl()">+ Aroma ekle</button></div>'
   +'<div class="card" id="c-res"></div>'
   +'<div class="row"><button class="p" onclick="A.toSteep()">⏳ Demlenmeye ekle</button><button onclick="A.deduct()">📦 Stoktan düş</button></div>'
   +'<div class="row"><button onclick="A.saveAsRecipe()">💾 Koleksiyona kaydet</button></div>';
  renderRes();
}
function renderRes(){
  const r=calc(cfg);
  $('#c-flsum').textContent='(toplam %'+fmt(r.flPct)+')';
  let h='<h3>Karışım tablosu</h3><table><tr><th>#</th><th>Bileşen</th><th>ml</th><th>gram</th><th>damla</th><th>Σ gr</th></tr>';
  r.rows.forEach((x,i)=>{h+='<tr><td>'+(i+1)+'</td><td>'+esc(x.name)+'<small>%'+fmt(x.pct)+'</small></td><td>'+fmt(x.ml)+'</td><td>'+fmt(x.g)+'</td><td>'+Math.round(x.ml*20)+'</td><td>'+fmt(x.cum)+'</td></tr>';});
  h+='<tr><td></td><td><b>Toplam</b></td><td><b>'+fmt(r.tot)+'</b></td><td><b>'+fmt(r.cum)+'</b></td><td></td><td></td></tr></table>';
  h+='<p class="mu">Σ gr: terazide dara almadan sırayla ulaşılacak toplam ağırlık. Damla ≈ 20/ml.</p>';
  h+='<p><b>Tahmini maliyet:</b> '+fmt(r.cost)+' TL'+(r.T>0?' ('+fmt(r.cost/r.T*100)+' TL / 100 ml)':'')+(r.miss?' <span class="mu">· '+r.miss+' kalemin fiyatı stokta yok</span>':'')+'</p>';
  r.warns.forEach(w=>h+='<div class="warn">⚠ '+esc(w)+'</div>');
  $('#c-res').innerHTML=h;
}

/* ---------- recipe parsing ---------- */
const BAD=/^(vg|pg|nic|nicotine|nikotin|total|toplam|steep|max|min|ratio|flavor total|flavors|rating|votes|average|avg|temp|base|vg\/pg)\b/i;
function parseRecipe(text){
  const out={flavors:[],vg:null,pg:null,steep:null},seen={};
  String(text||'').split(/\r?\n/).forEach(raw=>{
    const l=raw.replace(/\u00a0/g,' ').trim();
    if(l.length<4||l.length>140)return;
    let m,name,pct;
    if((m=l.match(/^[•*\-–—·\s]*([A-Za-z(][^%\t]*?)[\s:\-–—|\t]+(\d{1,2}(?:[.,]\d{1,3})?)\s*%/))){name=m[1];pct=num(m[2]);}
    else if((m=l.match(/^[•*\-–—·\s]*(\d{1,2}(?:[.,]\d{1,3})?)\s*%[\s:\-–—|\t]*([A-Za-z(].*)$/))){name=m[2];pct=num(m[1]);}
    else return;
    name=name.replace(/^[\s:\-–—|•*·]+|[\s:\-–—|•*·(]+$/g,'').trim();
    if(name.length<3||name.length>70||BAD.test(name)||pct<=0||pct>40)return;
    const k=name.toLowerCase();if(seen[k])return;seen[k]=1;
    out.flavors.push({name:name,pct:pct});
  });
  let m=text.match(/(\d{2,3})\s*%?\s*vg\s*[\/,\-]?\s*(\d{1,3})\s*%?\s*pg/i)||text.match(/vg\s*\/\s*pg[^\d]{0,12}(\d{2,3})\s*\/\s*(\d{1,3})/i);
  if(m&&+m[1]+ +m[2]===100){out.vg=+m[1];out.pg=+m[2];}
  m=text.match(/(?:steep\w*|demlen\w*)[^\d\n]{0,25}(\d{1,3})\s*(?:day|gün)/i)||text.match(/(\d{1,3})\s*(?:day|days|gün)\s*(?:steep|demlen)/i);
  if(m)out.steep=+m[1];
  return out;
}
function srcFromHost(h){h=String(h||'').toLowerCase();
  if(h.indexOf('e-liquid-recipes')>=0)return 'ELR';if(h.indexOf('alltheflavors')>=0)return 'ATF';
  if(h.indexOf('reddit')>=0)return 'Reddit';if(h.indexOf('diyordie')>=0)return 'DIYorDIE';return 'Diğer';}

/* ---------- collection ---------- */
const SRC=['ELR','ATF','Reddit','DIYorDIE','Manuel','Diğer'];
let F={q:'',src:'all'};
function renderColl(){
  $('#p-coll').innerHTML='<h2>📚 Koleksiyonum <span class="mu" id="k-cnt"></span></h2><div class="row"><input id="k-q" placeholder="Ara (ad, aroma, kategori)…" value="'+esc(F.q)+'" oninput="A.q(this.value)"><button class="p" style="flex:0 0 auto" onclick="A.edit()">+ Yeni</button></div><div class="chips" id="k-chips"></div><div id="k-list"></div>';
  renderChips();renderList();
}
function renderChips(){
  const c=[['all','Tümü'],['fav','★ Favori'],['make','✅ Yapılabilir']].concat(SRC.map(s=>[s,s]));
  $('#k-chips').innerHTML=c.map(x=>'<div class="chip'+(F.src===x[0]?' on':'')+'" onclick="A.src(\''+x[0]+'\')">'+esc(x[1])+'</div>').join('');
}
function renderList(){
  const q=F.q.toLowerCase().trim();
  let l=recipes.filter(r=>{
    if(F.src==='fav'&&!r.fav)return false;
    if(F.src==='make'&&!canMake(r))return false;
    if(SRC.indexOf(F.src)>=0&&r.source!==F.src)return false;
    if(!q)return true;
    return (r.name+' '+(r.cat||'')+' '+r.flavors.map(f=>f.name).join(' ')).toLowerCase().indexOf(q)>=0;
  }).sort((a,b)=>(b.fav?1:0)-(a.fav?1:0)||a.name.localeCompare(b.name));
  $('#k-cnt').textContent='('+l.length+'/'+recipes.length+')';
  $('#k-list').innerHTML=l.length?l.map(r=>{const t=r.flavors.reduce((a,f)=>a+num(f.pct),0);
    return '<div class="rc" onclick="A.view(\''+esc(r.id)+'\')"><div class="t">'+(r.fav?'★ ':'')+esc(r.name)+'</div><div class="m"><span class="b">'+esc(r.source)+'</span>'+esc(r.cat||'')+' · aroma %'+fmt(t,1)+(r.steep?' · '+r.steep+' gün':'')+'</div></div>';}).join(''):'<p class="mu">Reçete yok. "Siteler" sekmesinden kaydedin veya + Yeni ile ekleyin.</p>';
}
function viewRecipe(id){
  const r=recipes.find(x=>x.id===id);if(!r)return;
  const t=r.flavors.reduce((a,f)=>a+num(f.pct),0);
  openSheet('<h2>'+esc(r.name)+'</h2><p class="mu"><span class="b">'+esc(r.source)+'</span>'+esc(r.cat||'')+(r.steep?' · Demlenme '+r.steep+' gün':'')+'</p>'
   +'<table><tr><th>#</th><th>Aroma</th><th>%</th></tr>'+r.flavors.map((f,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(f.name)+'</td><td>'+fmt(f.pct)+'</td></tr>').join('')+'<tr><td></td><td><b>Toplam</b></td><td><b>'+fmt(t)+'</b></td></tr></table>'
   +(r.notes?'<p style="white-space:pre-wrap">'+esc(r.notes)+'</p>':'')
   +'<div class="row"><button class="p" onclick="A.toCalc(\''+esc(id)+'\')">🧪 Hesapla</button><button onclick="A.fav(\''+esc(id)+'\')">'+(r.fav?'★ Favoriden çıkar':'☆ Favori')+'</button></div>'
   +'<div class="row"><button onclick="A.edit(\''+esc(id)+'\')">✏️ Düzenle</button>'+(r.url?'<button onclick="A.open(\''+esc(id)+'\')">🌐 Siteyi aç</button>':'')+'<button class="d" onclick="A.delRec(\''+esc(id)+'\')">🗑 Sil</button></div>');
}
function efRow(n,p){return '<div class="fl"><input value="'+esc(n)+'" placeholder="Aroma adı"><input inputmode="decimal" value="'+esc(p)+'" placeholder="%" oninput="A.esum()"><button class="d" onclick="this.parentNode.remove();A.esum()">×</button></div>';}
function editRecipe(id,pre){
  const r=id?recipes.find(x=>x.id===id):null;
  const d=r||pre||{name:'',source:'Manuel',url:'',cat:'',steep:14,notes:'',flavors:[],raw:''};
  const opts=SRC.map(s=>'<option'+(s===d.source?' selected':'')+'>'+s+'</option>').join('');
  openSheet('<h2>'+(r?'Reçeteyi düzenle':(pre?'Siteden kaydet':'Yeni reçete'))+'</h2>'
   +'<div class="f"><span>Reçete adı</span><input id="e-name" value="'+esc(d.name)+'"></div>'
   +'<div class="grid2"><div class="f"><span>Kaynak</span><select id="e-src">'+opts+'</select></div><div class="f"><span>Demlenme (gün)</span><input id="e-steep" inputmode="numeric" value="'+esc(d.steep||'')+'"></div></div>'
   +'<div class="f"><span>Kategori / profil</span><input id="e-cat" value="'+esc(d.cat||'')+'"></div>'
   +'<div class="f"><span>Bağlantı</span><input id="e-url" value="'+esc(d.url||'')+'"></div>'
   +'<h3>Aromalar <span class="mu" id="e-sum"></span></h3><div id="e-fl">'+d.flavors.map(f=>efRow(f.name,f.pct)).join('')+'</div>'
   +'<button class="s" onclick="document.getElementById(\'e-fl\').insertAdjacentHTML(\'beforeend\',A.row())">+ Aroma</button>'
   +'<div class="f" style="margin-top:10px"><span>Notlar</span><textarea id="e-notes">'+esc(d.notes||'')+'</textarea></div>'
   +'<details'+(d.raw?' open':'')+'><summary>Metinden aroma ayıkla (siteden yapıştır)</summary><textarea id="e-raw" placeholder="Reçete metnini buraya yapıştır…">'+esc(d.raw||'')+'</textarea><button class="s" onclick="A.extract()">Oranları ayıkla</button></details>'
   +'<div class="row"><button onclick="A.close()">İptal</button><button class="p" onclick="A.saveRec(\''+esc(id||'')+'\')">Kaydet</button></div>');
  esum();
}
function esum(){const e=$('#e-sum');if(!e)return;const t=[...document.querySelectorAll('#e-fl .fl')].reduce((a,r)=>a+num(r.children[1].value),0);e.textContent='(toplam %'+fmt(t)+')';}
function saveRec(id){
  const name=$('#e-name').value.trim();if(!name){toast('Reçete adı gerekli');return;}
  const fl=[...document.querySelectorAll('#e-fl .fl')].map(r=>({name:r.children[0].value.trim(),pct:num(r.children[1].value)})).filter(f=>f.name&&f.pct>0);
  const o={name:name,source:$('#e-src').value,steep:Math.round(num($('#e-steep').value))||0,cat:$('#e-cat').value.trim(),url:$('#e-url').value.trim(),notes:$('#e-notes').value,flavors:fl};
  if(id){const r=recipes.find(x=>x.id===id);Object.assign(r,o);}else{o.id=uid();o.fav=false;recipes.push(o);}
  S.set('recipes',recipes);closeSheet();renderColl();toast('Kaydedildi');
}
function extractIntoEditor(){
  const p=parseRecipe($('#e-raw').value);
  $('#e-fl').innerHTML=p.flavors.map(f=>efRow(f.name,f.pct)).join('');
  if(p.steep)$('#e-steep').value=p.steep;
  if(p.vg){const n=$('#e-notes');if(n.value.indexOf('VG/PG')<0)n.value=(n.value?n.value+'\n':'')+'Siteden VG/PG: '+p.vg+'/'+p.pg;}
  esum();toast(p.flavors.length+' aroma bulundu — kontrol edin');
}
function openFromSite(json){
  let p;try{p=JSON.parse(json);}catch(e){toast('Sayfa okunamadı');return;}
  showPage('coll');
  const parsed=parseRecipe(p.text||'');
  const title=String(p.title||'').split(/\s[|\-–—]\s/)[0].trim();
  editRecipe(null,{name:title,source:srcFromHost(p.host),url:p.url||'',cat:'',steep:parsed.steep||14,notes:parsed.vg?'Siteden VG/PG: '+parsed.vg+'/'+parsed.pg:'',flavors:parsed.flavors,raw:String(p.text||'').substring(0,8000)});
  toast(parsed.flavors.length?parsed.flavors.length+' aroma bulundu — kontrol edin':'Aroma bulunamadı; metni seçip tekrar deneyin veya elle girin');
}

/* ---------- steeping ---------- */
function renderSteep(){
  const items=steep.map(s=>{const rd=new Date(pdate(s.start).getTime());rd.setDate(rd.getDate()+num(s.days));return {s:s,rd:rd,left:Math.round((rd-today())/864e5)};}).sort((a,b)=>a.rd-b.rd);
  $('#p-steep').innerHTML='<h2>⏳ Demlenme Takibi</h2><div class="row"><button class="p" onclick="A.steepEdit()">+ Yeni şişe</button></div>'
   +(items.length?items.map(x=>{const s=x.s,ready=x.left<=0;
     return '<div class="rc" onclick="A.steepEdit(\''+esc(s.id)+'\')"><div class="t">#'+esc(s.no)+' '+esc(s.recipe)+' <span class="'+(ready?'ok':'bad')+'" style="float:right">'+(ready?'HAZIR ✅':x.left+' gün kaldı')+'</span></div><div class="m">'+esc(s.vgpg||'')+' · '+fmt(s.ml,0)+' ml · Başlangıç '+esc(s.start)+' → '+dstr(x.rd)+' ('+esc(s.days)+' gün)</div>'+(s.note?'<div class="m">'+esc(s.note)+'</div>':'')+'</div>';}).join(''):'<p class="mu">Henüz şişe yok.</p>');
}
function steepSheet(id,pre){
  const s=id?steep.find(x=>x.id===id):null;
  const d=s||pre||{no:pad(steep.length+1),recipe:'',vgpg:'',ml:30,start:dstr(today()),days:14,note:''};
  openSheet('<h2>'+(s?'Şişeyi düzenle':'Yeni şişe')+'</h2>'
   +'<div class="grid2"><div class="f"><span>Şişe no</span><input id="s-no" value="'+esc(d.no)+'"></div><div class="f"><span>Miktar (ml)</span><input id="s-ml" inputmode="decimal" value="'+esc(d.ml)+'"></div></div>'
   +'<div class="f"><span>Reçete adı</span><input id="s-rec" list="s-dl" value="'+esc(d.recipe)+'"><datalist id="s-dl">'+recipes.map(r=>'<option value="'+esc(r.name)+'">').join('')+'</datalist></div>'
   +'<div class="f"><span>VG/PG & nikotin</span><input id="s-vgpg" value="'+esc(d.vgpg)+'"></div>'
   +'<div class="grid2"><div class="f"><span>Demleme tarihi</span><input id="s-start" type="date" value="'+esc(d.start)+'"></div><div class="f"><span>Hedef gün</span><input id="s-days" inputmode="numeric" value="'+esc(d.days)+'"></div></div>'
   +'<div class="f"><span>Tadım / kurulum notu</span><textarea id="s-note">'+esc(d.note)+'</textarea></div>'
   +'<div class="row"><button onclick="A.close()">İptal</button>'+(s?'<button class="d" onclick="A.steepDel(\''+esc(id)+'\')">Sil</button>':'')+'<button class="p" onclick="A.steepSave(\''+esc(id||'')+'\')">Kaydet</button></div>');
}
function steepSave(id){
  const o={no:$('#s-no').value.trim()||'-',recipe:$('#s-rec').value.trim(),vgpg:$('#s-vgpg').value.trim(),ml:num($('#s-ml').value),start:$('#s-start').value||dstr(today()),days:Math.round(num($('#s-days').value)),note:$('#s-note').value};
  if(!o.recipe){toast('Reçete adı gerekli');return;}
  if(id){Object.assign(steep.find(x=>x.id===id),o);}else{o.id=uid();steep.push(o);}
  S.set('steep',steep);closeSheet();renderSteep();toast('Kaydedildi');
}

/* ---------- stock ---------- */
function renderStock(){
  const val=stock.reduce((a,s)=>a+(s.vol>0?s.left*unitCost(s):0),0);
  $('#p-stock').innerHTML='<h2>📦 Maliyet & Stok</h2><div class="row"><button class="p" onclick="A.stockEdit()">+ Malzeme</button></div><p class="mu">Kalan stok değeri: <b>'+fmt(val)+' TL</b></p>'
   +(stock.length?stock.map(s=>{const low=s.vol>0&&s.left/s.vol<0.2;
     return '<div class="rc" onclick="A.stockEdit(\''+esc(s.id)+'\')"><div class="t">'+esc(s.name)+' <span class="'+(low?'bad':'ok')+'" style="float:right">'+fmt(s.left,0)+' ml</span></div><div class="m"><span class="b">'+esc(s.type)+'</span>'+fmt(s.price)+' TL / '+fmt(s.vol,0)+' ml · '+fmt(unitCost(s),3)+' TL/ml'+(s.note?' · '+esc(s.note):'')+'</div></div>';}).join(''):'<p class="mu">Malzeme yok.</p>')
   +'<h3 style="margin-top:16px">Yedek</h3><div class="row"><button onclick="A.backup()">📋 Yedeği kopyala</button><button onclick="A.restore()">♻️ Yedekten geri yükle</button></div><p class="mu">Uygulamayı silersen veriler gider. Yedeği bir yere (Notlar, Keep) yapıştırıp sakla.</p>';
}
function stockSheet(id){
  const s=id?stock.find(x=>x.id===id):null;
  const d=s||{name:'',type:'Aroma',vol:30,price:0,left:30,note:''};
  const ty=['Nbase','Baz (VG)','Baz (PG)','Aroma','Diğer'].map(t=>'<option'+(t===d.type?' selected':'')+'>'+t+'</option>').join('');
  openSheet('<h2>'+(s?'Malzemeyi düzenle':'Yeni malzeme')+'</h2><div class="f"><span>Ad (aroma adı, reçetedekiyle aynı yazılırsa eşleşir)</span><input id="t-name" value="'+esc(d.name)+'"></div>'
   +'<div class="grid2"><div class="f"><span>Tür</span><select id="t-type">'+ty+'</select></div><div class="f"><span>Şişe hacmi (ml)</span><input id="t-vol" inputmode="decimal" value="'+esc(d.vol)+'"></div>'
   +'<div class="f"><span>Alış fiyatı (TL)</span><input id="t-price" inputmode="decimal" value="'+esc(d.price)+'"></div><div class="f"><span>Kalan stok (ml)</span><input id="t-left" inputmode="decimal" value="'+esc(d.left)+'"></div></div>'
   +'<div class="f"><span>Tedarikçi / not</span><input id="t-note" value="'+esc(d.note)+'"></div>'
   +'<div class="row"><button onclick="A.close()">İptal</button>'+(s?'<button class="d" onclick="A.stockDel(\''+esc(id)+'\')">Sil</button>':'')+'<button class="p" onclick="A.stockSave(\''+esc(id||'')+'\')">Kaydet</button></div>');
}
function stockSave(id){
  const o={name:$('#t-name').value.trim(),type:$('#t-type').value,vol:num($('#t-vol').value),price:num($('#t-price').value),left:num($('#t-left').value),note:$('#t-note').value};
  if(!o.name){toast('Ad gerekli');return;}
  if(id){Object.assign(stock.find(x=>x.id===id),o);}else{o.id=uid();stock.push(o);}
  S.set('stock',stock);closeSheet();renderStock();toast('Kaydedildi');
}

/* ---------- pages ---------- */
function showPage(n){
  ['calc','coll','steep','stock'].forEach(p=>$('#p-'+p).classList.toggle('hidden',p!==n));
  closeSheet();window.scrollTo(0,0);
  if(n==='calc')renderCalc();else if(n==='coll')renderColl();else if(n==='steep')renderSteep();else renderStock();
}

/* ---------- public API ---------- */
window.showPage=showPage;window.openFromSite=openFromSite;
window.A={
  close:closeSheet,yes:function(){const f=askCb;askCb=null;closeSheet();if(f)f();},
  back:function(){if(!$('#modal').classList.contains('hidden')){closeSheet();return true;}return false;},
  cin:function(){readCfg();renderRes();},
  pick:function(id){const r=recipes.find(x=>x.id===id);if(r){loadToCfg(r);}else{cfg.rid='';S.set('cfg',cfg);}renderCalc();},
  addFl:function(){readCfg();cfg.flavors.push({name:'',pct:''});$('#c-fl').innerHTML=flRows();},
  delFl:function(i){readCfg();cfg.flavors.splice(i,1);S.set('cfg',cfg);$('#c-fl').innerHTML=flRows();renderRes();},
  toSteep:function(){readCfg();const r=recipes.find(x=>x.id===cfg.rid);steepSheet(null,{no:pad(steep.length+1),recipe:r?r.name:'Özel karışım',vgpg:num(cfg.vg)+'/'+(100-num(cfg.vg))+' - '+num(cfg.nic)+'mg',ml:num(cfg.ml),start:dstr(today()),days:r&&r.steep?r.steep:14,note:''});},
  deduct:function(){readCfg();const r=calc(cfg);const used=r.rows.filter(x=>x.stock&&x.ml>0);
    if(!used.length){toast('Stokta eşleşen malzeme yok');return;}
    ask(used.length+' malzemenin stoğundan düşülsün mü?',function(){used.forEach(x=>{x.stock.left=Math.max(0,x.stock.left-x.ml);});S.set('stock',stock);toast('Stok güncellendi');});},
  saveAsRecipe:function(){readCfg();const r=recipes.find(x=>x.id===cfg.rid);
    showPage('coll');editRecipe(null,{name:r?r.name+' (kopya)':'',source:'Manuel',url:'',cat:r?r.cat:'',steep:r?r.steep:14,notes:'',flavors:cfg.flavors.filter(f=>f.name&&num(f.pct)>0).map(f=>({name:f.name,pct:num(f.pct)}))});},
  q:function(v){F.q=v;renderList();},
  src:function(s){F.src=s;renderChips();renderList();},
  view:viewRecipe,edit:function(id){editRecipe(id);},row:function(){return efRow('','');},esum:esum,extract:extractIntoEditor,saveRec:saveRec,
  toCalc:function(id){const r=recipes.find(x=>x.id===id);if(r){loadToCfg(r);showPage('calc');if(window.Android&&Android.tab)Android.tab(0);}},
  fav:function(id){const r=recipes.find(x=>x.id===id);r.fav=!r.fav;S.set('recipes',recipes);viewRecipe(id);renderList();},
  open:function(id){const r=recipes.find(x=>x.id===id);if(r&&r.url){if(window.Android)Android.openUrl(r.url);else window.open(r.url);}},
  delRec:function(id){ask('Bu reçete silinsin mi?',function(){recipes=recipes.filter(x=>x.id!==id);if(cfg.rid===id)cfg.rid='';saveAll();renderColl();});},
  steepEdit:function(id){steepSheet(id);},steepSave:steepSave,
  steepDel:function(id){ask('Şişe kaydı silinsin mi?',function(){steep=steep.filter(x=>x.id!==id);S.set('steep',steep);renderSteep();});},
  stockEdit:stockSheet,stockSave:stockSave,
  stockDel:function(id){ask('Malzeme silinsin mi?',function(){stock=stock.filter(x=>x.id!==id);S.set('stock',stock);renderStock();});},
  backup:function(){const t=JSON.stringify({v:1,recipes:recipes,stock:stock,steep:steep});if(window.Android)Android.copy(t);else if(navigator.clipboard)navigator.clipboard.writeText(t);toast('Yedek panoya kopyalandı');},
  restore:function(){openSheet('<h2>Yedekten geri yükle</h2><p class="mu">Mevcut veriler üzerine yazılır.</p><textarea id="r-txt" placeholder="Yedek metnini yapıştır…"></textarea><div class="row"><button onclick="A.close()">İptal</button><button class="p" onclick="A.doRestore()">Geri yükle</button></div>');},
  doRestore:function(){try{const o=JSON.parse($('#r-txt').value);if(!Array.isArray(o.recipes))throw 0;recipes=o.recipes;stock=o.stock||[];steep=o.steep||[];saveAll();closeSheet();renderStock();toast('Geri yüklendi');}catch(e){toast('Yedek metni geçersiz');}}
};
showPage('calc');
})();
