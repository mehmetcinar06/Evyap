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
let sheetHistory=[];
function openSheet(h,replace){
  const sheet=$('#sheet'),modal=$('#modal');
  if(!modal.classList.contains('hidden')&&!replace)sheetHistory.push({html:sheet.innerHTML,scrollTop:sheet.scrollTop});
  sheet.innerHTML='<div class="sheet-toolbar"><button class="sheet-back" type="button" onclick="A.back()" aria-label="Önceki ekrana dön"><span aria-hidden="true">‹</span> Geri</button></div>'+h;
  modal.classList.remove('hidden');sheet.scrollTop=0;
}
function closeSheet(){sheetHistory=[];$('#modal').classList.add('hidden');$('#sheet').innerHTML='';}
function backSheet(){
  const sheet=$('#sheet'),previous=sheetHistory.pop();
  if(previous){sheet.innerHTML=previous.html;sheet.scrollTop=previous.scrollTop;return true;}
  closeSheet();return true;
}
function ask(msg,cb){askCb=cb;openSheet('<p>'+esc(msg)+'</p><div class="row"><button onclick="A.back()">Vazgeç</button><button class="p" onclick="A.yes()">Evet</button></div>');}

/* ---------- stock helpers ---------- */
function kindOf(t){t=String(t).toLowerCase();if(t.indexOf('nbase')>=0)return 'nb';if(t.indexOf('vg')>=0)return 'vg';if(t.indexOf('pg')>=0)return 'pg';return 'fl';}
function unitCost(i){return i.vol>0?i.price/i.vol:0;}
function findStock(key,name){
  if(key==='fl'){const n=String(name).toLowerCase().trim();return stock.find(s=>s.name.toLowerCase().trim()===n)||null;}
  return stock.find(s=>kindOf(s.type)===key)||null;
}
function canMake(r){
  if(!r||!Array.isArray(r.flavors)||!r.flavors.length)return false;
  const test=calc(Object.assign({},cfg,{rid:r.id,flavors:r.flavors}));
  return test.rows.filter(x=>x.ml>0.0001).every(x=>x.stock&&num(x.stock.left)>=x.ml-0.0001);
}

/* ---------- visual header ---------- */
function screenHeader(kicker,title,subtitle,art){
  // Each module receives its own supplied artwork; use the dedicated module banner
  // only as a safe fallback when a caller has no specific image.
  const image=/^img\/[a-z0-9_-]+\.(?:jpg|png)$/i.test(String(art||''))?art:'img/bg_module_header.jpg';
  return '<header class="screen-head" style="--head-art:url(\''+image+'\')"><div class="head-copy"><div class="eyebrow">'+esc(kicker)+'</div><h2>'+title+'</h2><p class="mu">'+subtitle+'</p></div></header>';
}

/* ---------- calculator ---------- */
function calc(c){
  const T=num(c.ml),vg=num(c.vg)/100,pg=1-vg,nic=num(c.nic),bnic=num(c.bnic),bvg=num(c.bvg)/100,bpg=1-bvg;
  const dvg=num(c.dvg),dpg=num(c.dpg),dfl=num(c.dfl);
  const fl=(Array.isArray(c.flavors)?c.flavors:[]).filter(f=>(f.name||'').trim()||num(f.pct)>0).map(f=>({name:(f.name||'').trim()||'(adsız)',pct:num(f.pct)}));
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
  if(T<=0)warns.push('Hedef hacim sıfırdan büyük olmalı.');
  if(T>500)warns.push('Hedef hacim en fazla 500 ml olabilir.');
  if(nic<0||nic>100)warns.push('Hedef nikotin değeri geçersiz.');
  if(nic>0&&bnic<=0)warns.push('Nikotin hedefi var ancak Nbase nikotin değeri sıfır. Nbase değerini girin.');
  else if(bnic>0&&bnic<nic)warns.push('Nbase nikotini hedeften düşük: bu nikotin seviyesi bu bazla elde edilemez.');
  if(vg<0||vg>1||bvg<0||bvg>1)warns.push('VG oranları %0–100 aralığında olmalı.');
  if(fl.some(f=>f.pct<0||f.pct>100))warns.push('Her aroma yüzdesi %0–100 aralığında olmalı.');
  if(flPct>100)warns.push('Toplam aroma oranı %100 değerini aşamaz.');
  if(dvg<=0||dpg<=0||dfl<=0)warns.push('Gram hesabı için yoğunluk değerleri sıfırdan büyük olmalı.');
  if(vgRaw< -0.0001)warns.push('VG hedefi, Nbase’in VG katkısından düşük kalıyor. VG oranını artırın veya nikotini düşürün.');
  if(pgRaw< -0.0001)warns.push('PG hedefi Nbase + aroma PG katkısını karşılamıyor. VG oranını düşürün veya aroma oranını kontrol edin.');
  if(T>0&&Math.abs(tot-T)>0.05)warns.push('Toplam hacim '+fmt(tot)+' ml, hedefle ('+fmt(T)+' ml) uyuşmuyor.');
  return {rows,tot,cum,cost,miss,warns,flPct,T};
}
function readCfg(){
  ['ml','vg','nic','bnic','bvg','dvg','dpg','dfl'].forEach(k=>{const e=$('#c-'+k);if(e){cfg[k]=e.value;const field=e.closest?e.closest('.f'):e.parentNode;const range=field?field.querySelector('.range'):null;if(range)range.value=e.value;}});
  const flBox=$('#c-fl');if(flBox)cfg.flavors=[...flBox.querySelectorAll('.fl')].map(r=>({name:r.children[0].value,pct:r.children[1].value}));
  S.set('cfg',cfg);
}
function flRows(){
  return cfg.flavors.map((f,i)=>'<div class="fl"><input value="'+esc(f.name)+'" placeholder="Aroma adı" oninput="A.cin()"><input inputmode="decimal" value="'+esc(f.pct)+'" placeholder="%" oninput="A.cin()"><button class="d" onclick="A.delFl('+i+')">×</button></div>').join('');
}
let calcMode='volume',calcStep=0;
let weighIndex=Math.max(0,Number(cfg.weighIndex)||0);
let weighActual=Array.isArray(cfg.weighActual)?cfg.weighActual.slice():[];
function saveWeighState(){cfg.weighIndex=weighIndex;cfg.weighActual=weighActual.slice();S.set('cfg',cfg);}
function updateFlavorSummary(){const e=$('#c-flsum');if(e){const total=cfg.flavors.reduce((a,f)=>a+num(f.pct),0);e.textContent='Toplam aroma: %'+fmt(total,1)+' · '+cfg.flavors.filter(f=>String(f.name||'').trim()).length+' aroma';}}
function calcOverview(){
  const vg=Math.max(0,Math.min(100,num(cfg.vg)));
  return '<section class="calc-overview" aria-label="Canlı karışım özeti"><div class="calc-overview-head"><span>CANLI HEDEF</span><small>Değerler değiştikçe güncellenir</small></div><div class="calc-overview-metrics"><div><small>Hacim</small><b id="calc-sum-ml">'+fmt(num(cfg.ml),0)+' <i>ml</i></b></div><div><small>Nikotin</small><b id="calc-sum-nic">'+fmt(num(cfg.nic),1)+' <i>mg/ml</i></b></div><div><small>VG / PG</small><b id="calc-sum-vg">'+fmt(vg,0)+' / '+fmt(100-vg,0)+' <i>%</i></b></div></div><div class="calc-ratio" role="img" aria-label="VG yüzde '+fmt(vg,0)+', PG yüzde '+fmt(100-vg,0)+'"><i id="calc-sum-bar" style="width:'+vg+'%"></i></div></section>';
}
function updateCalcOverview(){
  const ml=$('#calc-sum-ml'),nic=$('#calc-sum-nic'),vgNode=$('#calc-sum-vg'),bar=$('#calc-sum-bar'),ratio=$('.calc-ratio');
  const vg=Math.max(0,Math.min(100,num(cfg.vg)));
  if(ml)ml.innerHTML=fmt(num(cfg.ml),0)+' <i>ml</i>';
  if(nic)nic.innerHTML=fmt(num(cfg.nic),1)+' <i>mg/ml</i>';
  if(vgNode)vgNode.innerHTML=fmt(vg,0)+' / '+fmt(100-vg,0)+' <i>%</i>';
  if(bar)bar.style.width=vg+'%';
  if(ratio)ratio.setAttribute('aria-label','VG yüzde '+fmt(vg,0)+', PG yüzde '+fmt(100-vg,0));
}
function renderCalc(){
  const opts='<option value="">— Manuel —</option>'+recipes.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>'<option value="'+esc(r.id)+'"'+(r.id===cfg.rid?' selected':'')+'>'+esc(r.name)+'</option>').join('');
  const inp=(k,l,min,max,unit)=>'<div class="f"><span>'+l+'</span><div class="input-unit"><input id="c-'+k+'" inputmode="decimal" value="'+esc(cfg[k])+'" oninput="A.cin()">'+(unit?'<small>'+unit+'</small>':'')+'</div>'+(min!=null?'<input class="range" type="range" min="'+min+'" max="'+max+'" step="0.1" value="'+esc(cfg[k])+'" oninput="A.slide(\''+k+'\',this.value)">':'')+'</div>';
  const tabs='<div class="seg"><button class="'+(calcMode==='volume'?'active':'')+'" onclick="A.mode(\'volume\')">◉ Hacim <small>ml</small></button><button class="'+(calcMode==='weight'?'active':'')+'" onclick="A.mode(\'weight\')">◎ Terazi <small>gram</small></button></div>';
  if(calcMode==='weight'){renderWeightScreen(tabs);return;}
  const names=['Hedef','Aromalar','Dağılım','Karışım'];
  const steps='<div class="calc-steps" aria-label="Karışım adımları">'+names.map((n,i)=>'<div class="calc-step '+(calcStep===i?'current':calcStep>i?'done':'')+'" aria-current="'+(calcStep===i?'step':'false')+'"><b>'+(i+1)+'</b><span>'+n+'</span></div>').join('')+'</div>';
  let body='';
  if(calcStep===0){
    body='<div class="card calc-panel"><div class="panel-kicker">01 / HEDEFİ TANIMLA</div><h3>Hedefini kur</h3><p class="mu">Önce parti miktarını ve istediğin karışım profilini seç.</p><div class="f calc-recipe"><span>Başlangıç reçetesi <small>İstersen manuel devam et</small></span><select id="c-rid" onchange="A.pick(this.value)">'+opts+'</select></div>'
    +'<div class="calc-input-grid">'+inp('ml','Parti hacmi',1,500,'ml')+inp('nic','Nikotin hedefi',0,30,'mg/ml')+inp('vg','VG oranı',0,100,'%')+'</div>'
    +'<details class="calc-advanced"><summary>Nbase ve yoğunluk ayarları</summary><div class="grid2">'+inp('bnic','Nbase nikotin',0,100,'mg/ml')+inp('bvg','Nbase VG oranı',0,100,'%')+inp('dvg','VG yoğunluğu',1,1.5,'g/ml')+inp('dpg','PG yoğunluğu',1,1.5,'g/ml')+inp('dfl','Aroma yoğunluğu',1,1.5,'g/ml')+'</div></details></div>';
  } else if(calcStep===1){
    body='<div class="card calc-panel"><div class="panel-kicker">02 / AROMALARI SEÇ</div><h3>Aroma reçeten</h3><p class="mu">Her aromanın yüzdesini gir. Kaydırıcıyı kullanabilir veya değere dokunup sayı yazabilirsin.</p><div id="c-fl">'+flRows()+'</div><button class="s" onclick="A.addFl()">＋ Aroma ekle</button><p class="mu" id="c-flsum"></p></div>';
  } else if(calcStep===2){
    const r=calc(cfg), total=r.rows.reduce((a,x)=>a+x.ml,0)||1;
    let cursor=0; const colors=['#f4b942','#d58a20','#8d5b1e','#e8d19b','#a9a08e','#c87828'];
    const stops=r.rows.map((x,i)=>{const a=cursor;cursor+=Math.max(0,x.ml)/total*100;return colors[i%colors.length]+' '+a.toFixed(2)+'% '+cursor.toFixed(2)+'%';}).join(',');
    body='<div class="card calc-panel"><div class="panel-kicker">03 / DAĞILIMI KONTROL ET</div><h3>Karışım dağılımı</h3><p class="mu">Hesaplanan baz ve aroma oranlarını karıştırmadan önce kontrol et.</p><div class="distribution"><div class="donut" style="background:conic-gradient('+stops+')"><div><b>'+fmt(total,1)+'</b><small>ml toplam</small></div></div><div class="distribution-legend">'+r.rows.map((x,i)=>'<div><i style="background:'+colors[i%colors.length]+'"></i><span>'+esc(x.name)+'</span><b>'+fmt(x.ml)+' ml</b></div>').join('')+'</div></div>'+(r.warns.length?'<div class="warn">'+r.warns.map(esc).join('<br>')+'</div>':'<div class="success-note">Dağılım hesaplandı. Son karışım tablosuna geçebilirsin.</div>')+'</div>';
  } else {
    body='<div class="card calc-panel" id="c-res"></div><div class="row"><button class="p" onclick="A.toSteep()">⏳ Demlenmeye ekle</button><button onclick="A.deduct()">📦 Stoktan düş</button></div><div class="row"><button onclick="A.saveAsRecipe()">💾 Koleksiyona kaydet</button></div>';
  }
  $('#p-calc').classList.add('calc-page');
  $('#p-calc').innerHTML=screenHeader('EVYAP LİKİT • PRECISION MIX','Karışım stüdyosu','Her adımda kontrollü, hassas karışım.','img/bg_header_bottle.jpg')+tabs+'<div class="calc-progress"><span>ADIM '+(calcStep+1)+' / 4</span><i><b style="width:'+(((calcStep+1)/4)*100)+'%"></b></i><strong>'+names[calcStep]+'</strong></div>'+steps+(calcStep<3?calcOverview():'')+body
    +'<div class="row step-actions">'+(calcStep>0?'<button onclick="A.step(-1)">Geri</button>':'<button onclick="A.go(\'home\')">Ana sayfa</button>')+(calcStep<3?'<button class="p" onclick="A.step(1)">Devam et →</button>':'<button class="p" onclick="A.mode(\'weight\')">Tartıma geç →</button>')+'</div>';
  if(calcStep===1)updateFlavorSummary();
  updateCalcOverview();
  if(calcStep===3)renderRes();
}
function renderRes(){
  const box=$('#c-res'); if(!box)return;
  const r=calc(cfg);
  const cost=r.miss?'<div class="calc-cost incomplete"><div><small>Tahmini parti maliyeti</small><b>Eksik fiyat bilgisi</b></div><span>'+r.miss+' malzeme için stok eşleşmesi veya alış fiyatı eksik.</span></div>':'<div class="calc-cost"><div><small>Tahmini parti maliyeti</small><b>'+fmt(r.cost)+' TL</b></div><span>'+fmt(r.tot>0?r.cost/r.tot:0,2)+' TL / ml</span></div>';
  box.innerHTML='<div class="panel-kicker">04 / KARIŞIMA HAZIR</div><h3>Karışım tablon</h3><p class="mu">Malzemeleri aşağıdaki sırayla ekle.</p><div class="mix-table">'+r.rows.map((x,i)=>'<div class="mix-line"><span><i>'+(i+1)+'</i>'+esc(x.name)+'</span><b>'+fmt(x.ml)+' ml</b><strong>'+fmt(x.g)+' g</strong></div>').join('')+'</div><div class="mix-total"><span>Toplam hedef</span><b>'+fmt(r.tot)+' ml · '+fmt(r.cum)+' g</b></div>'+cost+(r.warns.length?'<div class="warn">'+r.warns.map(esc).join('<br>')+'</div>':'');
}
function renderWeightScreen(tabs){
  const r=calc(cfg), rows=r.rows.filter(x=>x.g>0.0001);
  if(r.warns.length){
    $('#p-calc').innerHTML=screenHeader('EVYAP LİKİT • SCALE MODE','Tartım öncesi kontrol','Önce hesaplama uyarılarını düzelt.','img/bg_header_bottle.jpg')+tabs+'<div class="card"><div class="warn">'+r.warns.map(esc).join('<br>')+'</div><button class="p" onclick="A.mode(&quot;volume&quot;)">Hesaplamaya dön</button></div>';
    return;
  }
  if(!rows.length){$('#p-calc').innerHTML='<h2>Hesaplayıcı</h2>'+tabs+'<div class="card">Önce Hacim sekmesinde karışım değerlerini girin.</div><button class="p" onclick="A.mode(\'volume\')">Hacim ayarlarına dön</button>';return;}
  if(weighIndex>=rows.length){
    $('#p-calc').innerHTML=screenHeader('EVYAP LİKİT • SCALE MODE','Tartım tamamlandı','Tüm malzeme adımlarını tamamladınız.','img/bg_header_bottle.jpg')+tabs+'<div class="card"><h3>Karışım özeti</h3>'+rows.map(v=>'<div class="weigh-row complete"><span>✓ '+esc(v.name)+'</span><b>'+fmt(v.g)+' g</b></div>').join('')+'<div class="weigh-row"><b>Toplam</b><b>'+fmt(r.cum)+' g</b></div></div><button class="p" onclick="A.mode(\'volume\')">Hacim moduna dön</button>';
    return;
  }
  const x=rows[weighIndex], actual=num(weighActual[weighIndex]||0), remain=Math.max(0,x.g-actual), pct=Math.min(100,x.g>0?actual/x.g*100:0);
  const done=weighIndex===rows.length-1&&actual>=x.g;
  let list=rows.map((v,i)=>'<div class="weigh-row '+(i<weighIndex?'complete':i===weighIndex?'selected':'')+'"><span>'+(i<weighIndex?'✓':(i+1))+'. '+esc(v.name)+'</span><b>'+fmt(v.g)+' g</b></div>').join('');
  $('#p-calc').innerHTML=screenHeader('EVYAP LİKİT • SCALE MODE','Hassas tartım','Malzemeleri doğru sırayla tart.','img/bg_header_bottle.jpg')+tabs
    +'<div class="stepbar"><span class="current">ADIM '+(weighIndex+1)+' / '+rows.length+'</span><i></i><span>'+esc(x.name)+'</span></div>'
    +'<div class="card weight-focus"><div class="weight-gauge"><svg viewBox="0 0 220 220" role="img" aria-label="Tartım tamamlanma yüzdesi"><circle class="gauge-track" cx="110" cy="110" r="88"></circle><circle class="gauge-value" cx="110" cy="110" r="88" style="stroke-dasharray:553;stroke-dashoffset:'+((553*(1-pct/100)).toFixed(1))+'"></circle></svg><div class="gauge-center"><div class="mu">HEDEF MİKTAR</div><div class="weight-number">'+fmt(x.g)+' <small>g</small></div><div class="gauge-percent">'+Math.round(pct)+'% tamamlandı</div></div></div><div class="grid2"><div><span class="mu">Tartılan</span><h3>'+fmt(actual)+' g</h3></div><div><span class="mu">Kalan</span><h3>'+fmt(remain)+' g</h3></div></div>'
    +'<div class="f"><span>Terazideki değer (g) — dokunup yazın</span><input id="w-actual" inputmode="decimal" type="number" step="0.01" value="'+fmt(actual)+'" onchange="A.weigh(this.value)"></div>'
    +(pct>=85&&pct<100?'<div class="warn">Hedefe yaklaştınız — yavaş ekleyin.</div>':'')
    +'<div class="row"><button onclick="A.tare()">DARA / SIFIRLA</button><button onclick="A.weigh(\'0\')">Değeri temizle</button></div></div>'
    +'<div class="card"><h3>Karışım sırası</h3>'+list+'</div>'
    +'<div class="row"><button onclick="A.weighStep(-1)" '+(weighIndex===0?'disabled':'')+'>Önceki</button><button class="p" onclick="A.weighStep(1)">'+(weighIndex===rows.length-1?'Tartımı bitir':'Sonraki malzeme')+'</button></div>'
    +'<p class="mu">Not: İlk sürümde terazi değeri elle girilir. Telefon kendi başına ağırlık ölçmez.</p>';
}

/* ---------- recipe parsing ---------- */
const BAD=/^(vg|pg|nic|nicotine|nikotin|total|toplam|steep|max|min|ratio|flavor total|flavors|rating|votes|average|avg|temp|base|vg\/pg)\b/i;
function parseRecipe(text){
  const out={flavors:[],vg:null,pg:null,steep:null},seen={};
  const lines=String(text||'').replace(/\u00a0/g,' ').split(/\r?\n/);
  const ingredientHeading=/^(?:ingredients?|ingredient list|aromas?|aroma list|flavou?rs?|flavou?ring(?:s)?|bileşenler|malzemeler)\s*:?[\s]*$/i;
  const sectionEnd=/^(?:totals?|total base|notes?|comments?|reviews?|ratings?|discussion|user comments?|recipe notes|yorumlar?|kullanıcı yorumları|değerlendirmeler|tartışma|notlar|açıklama)\b/i;
  const heading=lines.findIndex(line=>ingredientHeading.test(line.trim()));
  let sourceLines=heading>=0?lines.slice(heading+1):lines;
  const end=sourceLines.findIndex(line=>sectionEnd.test(line.trim()));
  if(end>=0)sourceLines=sourceLines.slice(0,end);
  sourceLines.forEach(raw=>{
    const l=raw.replace(/\u00a0/g,' ').trim();
    if(l.length<4||l.length>140||sectionEnd.test(l))return;
    let m,name,pct;
    if((m=l.match(/^[•*\-–—·\s]*([A-Za-z(][^%\t]*?)[\s:\-–—|\t]*[([]?\s*(\d{1,2}(?:[.,]\d{1,3})?)\s*%\s*[)\]]?/))){name=m[1];pct=num(m[2]);}
    else if((m=l.match(/^[•*\-–—·\s]*(\d{1,2}(?:[.,]\d{1,3})?)\s*%[\s:\-–—|\t]*([A-Za-z(].*)$/))){name=m[2];pct=num(m[1]);}
    else return;
    name=name.replace(/^[\s:\-–—|•*·]+|[\s:\-–—|•*·(]+$/g,'').trim();
    if(name.length<3||name.length>70||BAD.test(name)||/^(?:i\b|we\b|my\b|our\b|you\b|your\b|also\b|added\b|add(?:ed|ing)?\b|try\b|can add\b|for me\b|ben\b|bence\b|ben de\b|ekledim\b|ekleyin\b|yorum\b)/i.test(name)||/[.!?]/.test(name)||pct<=0||pct>40)return;
    const k=name.toLowerCase();if(seen[k])return;seen[k]=1;
    out.flavors.push({name:name,pct:pct});
  });
  const safeText=String(text||'').split(/\n\s*(?:comments?|reviews?|user comments?|yorumlar?|kullanıcı yorumları|değerlendirmeler)\s*\n/i)[0];
  let m=safeText.match(/(\d{2,3})\s*%?\s*vg\s*[\/,\-]?\s*(\d{1,3})\s*%?\s*pg/i)||safeText.match(/vg\s*\/\s*pg[^\d]{0,12}(\d{2,3})\s*\/\s*(\d{1,3})/i);
  if(m&&+m[1]+ +m[2]===100){out.vg=+m[1];out.pg=+m[2];}
  m=safeText.match(/(?:steep\w*|demlen\w*)[^\d\n]{0,25}(\d{1,3})\s*(?:day|gün)/i)||safeText.match(/(\d{1,3})\s*(?:day|days|gün)\s*(?:steep|demlen)/i);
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
  $('#p-coll').innerHTML=screenHeader('EVYAP LİKİT • TARİF ARŞİVİ','Koleksiyonum <span class="mu" id="k-cnt"></span>','Favori karışımlarını keşfet ve yönet','img/bg_card_collection.jpg')+'<div class="row"><input id="k-q" placeholder="Ara (ad, aroma, kategori)…" value="'+esc(F.q)+'" oninput="A.q(this.value)"><button class="p" style="flex:0 0 auto" onclick="A.edit()">+ Yeni</button><button style="flex:0 0 auto" onclick="A.sites()">Siteler</button></div><div class="chips" id="k-chips"></div><div id="k-list"></div>';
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
  $('#k-list').innerHTML=l.length?l.map(r=>{
    const t=r.flavors.reduce((a,f)=>a+num(f.pct),0),visual=window.EVYAPVisuals.matchRecipe(r);
    const flavors=r.flavors.slice(0,3).map(f=>esc(f.name)).join(' · ');
    return '<article class="rc recipe-card" onclick="A.view(\''+esc(r.id)+'\')" style="--recipe-art:url(\''+visual.image+'\')"><div class="recipe-art"><span>'+esc(visual.label)+'</span><small>'+r.flavors.length+' aroma · %'+fmt(t,1)+'</small></div><div class="recipe-copy"><div class="t">'+(r.fav?'★ ':'')+esc(r.name)+'</div><div class="m"><span class="b">'+esc(r.source)+'</span>'+esc(r.cat||'')+(r.steep?' · '+r.steep+' gün':'')+'</div><div class="recipe-flavors">'+flavors+'</div></div></article>';
  }).join(''):'<p class="mu">Reçete yok. "Siteler" sekmesinden kaydedin veya + Yeni ile ekleyin.</p>';
}
function viewRecipe(id,replace){
  const r=recipes.find(x=>x.id===id);if(!r)return;
  const t=r.flavors.reduce((a,f)=>a+num(f.pct),0),visual=window.EVYAPVisuals.matchRecipe(r);
  openSheet('<div class="recipe-detail-art" style="--recipe-art:url(\''+visual.image+'\')"><span>'+esc(visual.label)+'</span></div><h2>'+esc(r.name)+'</h2><p class="mu"><span class="b">'+esc(r.source)+'</span>'+esc(r.cat||'')+(r.steep?' · Demlenme '+r.steep+' gün':'')+'</p>'
   +'<table><tr><th>#</th><th>Aroma</th><th>%</th></tr>'+r.flavors.map((f,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(f.name)+'</td><td>'+fmt(f.pct)+'</td></tr>').join('')+'<tr><td></td><td><b>Toplam</b></td><td><b>'+fmt(t)+'</b></td></tr></table>'
   +(r.notes?'<p style="white-space:pre-wrap">'+esc(r.notes)+'</p>':'')
   +'<div class="row"><button class="p" onclick="A.toCalc(\''+esc(id)+'\')">🧪 Hesapla</button><button onclick="A.fav(\''+esc(id)+'\')">'+(r.fav?'★ Favoriden çıkar':'☆ Favori')+'</button></div>'
   +'<div class="row"><button onclick="A.edit(\''+esc(id)+'\')">✏️ Düzenle</button>'+(r.url?'<button onclick="A.open(\''+esc(id)+'\')">🌐 Siteyi aç</button>':'')+'<button class="d" onclick="A.delRec(\''+esc(id)+'\')">🗑 Sil</button></div>',!!replace);
}
function efRow(n,p){return '<div class="fl"><input value="'+esc(n)+'" placeholder="Aroma adı"><input inputmode="decimal" value="'+esc(p)+'" placeholder="%" oninput="A.esum()"><button class="d" onclick="this.parentNode.remove();A.esum()">×</button></div>';}
function editRecipe(id,pre){
  const r=id?recipes.find(x=>x.id===id):null;
  const d=r||pre||{name:'',source:'Manuel',url:'',cat:'',steep:14,notes:'',flavors:[],raw:''};
  const opts=SRC.map(s=>'<option'+(s===d.source?' selected':'')+'>'+s+'</option>').join('');
  openSheet('<h2>'+(r?'Reçeteyi düzenle':(pre?'Siteden kaydet':'Yeni reçete'))+'</h2>'
   +(d.importHint?'<div class="'+(d.importVerified?'success-note':'warn import-review-note')+'">'+esc(d.importHint)+'</div>':'')
   +'<div class="f"><span>Reçete adı</span><input id="e-name" value="'+esc(d.name)+'"></div>'
   +'<div class="grid2"><div class="f"><span>Kaynak</span><select id="e-src">'+opts+'</select></div><div class="f"><span>Demlenme (gün)</span><input id="e-steep" inputmode="numeric" value="'+esc(d.steep||'')+'"></div></div>'
   +'<div class="f"><span>Kategori / profil</span><input id="e-cat" value="'+esc(d.cat||'')+'"></div>'
   +'<div class="f"><span>Bağlantı</span><input id="e-url" value="'+esc(d.url||'')+'"></div>'
   +'<h3>Aromalar <span class="mu" id="e-sum"></span></h3><div id="e-fl">'+d.flavors.map(f=>efRow(f.name,f.pct)).join('')+'</div>'
   +'<button class="s" onclick="document.getElementById(\'e-fl\').insertAdjacentHTML(\'beforeend\',A.row())">+ Aroma</button>'
   +'<div class="f" style="margin-top:10px"><span>Notlar</span><textarea id="e-notes">'+esc(d.notes||'')+'</textarea></div>'
   +'<details'+(d.raw?' open':'')+'><summary>Metinden aroma ayıkla (siteden yapıştır)</summary><textarea id="e-raw" placeholder="Reçete metnini buraya yapıştır…">'+esc(d.raw||'')+'</textarea><button class="s" onclick="A.extract()">Oranları ayıkla</button></details>'
   +'<div class="row"><button onclick="A.back()">İptal</button><button class="p" onclick="A.saveRec(\''+esc(id||'')+'\')">Kaydet</button></div>');
  esum();
}
function esum(){const e=$('#e-sum');if(!e)return;const t=[...document.querySelectorAll('#e-fl .fl')].reduce((a,r)=>a+num(r.children[1].value),0);e.textContent='(toplam %'+fmt(t)+')';}
function saveRec(id){
  const name=$('#e-name').value.trim();if(!name){toast('Reçete adı gerekli');return;}
  const fl=[...document.querySelectorAll('#e-fl .fl')].map(r=>({name:r.children[0].value.trim(),pct:num(r.children[1].value)})).filter(f=>f.name&&f.pct>0);
  if(fl.some(f=>f.pct<0||f.pct>100)){toast('Aroma yüzdeleri %0–100 aralığında olmalı');return;}
  if(fl.reduce((a,f)=>a+f.pct,0)>100){toast('Toplam aroma oranı %100 değerini aşamaz');return;}
  const o={name:name,source:$('#e-src').value,steep:Math.max(0,Math.round(num($('#e-steep').value))||0),cat:$('#e-cat').value.trim(),url:$('#e-url').value.trim(),notes:$('#e-notes').value,flavors:fl,visualKey:window.EVYAPVisuals.matchRecipe({flavors:fl}).key};
  if(id){const r=recipes.find(x=>x.id===id);if(!r){toast('Reçete kaydı bulunamadı');return;}Object.assign(r,o);}else{o.id=uid();o.fav=false;recipes.push(o);}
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
  const structured=Array.isArray(p.flavors)?p.flavors.map(f=>({name:String(f.name||'').trim(),pct:num(f.pct)})).filter(f=>f.name&&f.pct>0&&f.pct<=40):[];
  if(!p.fromSel&&p.fromStructured&&structured.length)parsed.flavors=structured;
  const title=String(p.title||'').split(/\s[|\-–—]\s/)[0].trim();
  const raw=p.flavorText||p.text||'';
  const importHint=p.fromStructured&&structured.length?'Tarif tablosundan '+structured.length+' aroma alındı. Kaydetmeden önce listeyi kontrol et.':(p.fromSel?'Seçili metinden '+parsed.flavors.length+' aroma bulundu. Listeyi kontrol et.':'Sayfa metninden '+parsed.flavors.length+' aroma bulundu. Yorumlardan gelen öneriler ayıklandı; listeyi kontrol et.');
  editRecipe(null,{name:title,source:srcFromHost(p.host),url:p.url||'',cat:'',steep:parsed.steep||14,notes:parsed.vg?'Siteden VG/PG: '+parsed.vg+'/'+parsed.pg:'',flavors:parsed.flavors,raw:String(raw).substring(0,8000),importHint:importHint,importVerified:!!(p.fromStructured&&structured.length)});
  toast(parsed.flavors.length?parsed.flavors.length+' aroma bulundu — kontrol edin':'Aroma bulunamadı; metni seçip tekrar deneyin veya elle girin');
}

/* ---------- steeping ---------- */
function renderSteep(){
  const items=steep.map(s=>{const rd=new Date(pdate(s.start).getTime());rd.setDate(rd.getDate()+num(s.days));return {s:s,rd:rd,left:Math.round((rd-today())/864e5)};}).sort((a,b)=>a.rd-b.rd);
  $('#p-steep').innerHTML=screenHeader('EVYAP LİKİT • SÜREÇ TAKİBİ','Demlenme Takibi','Şişelerini ve hedef sürelerini takip et','img/bg_card_steeping.jpg')+'<div class="row"><button class="p" onclick="A.steepEdit()">＋ Yeni şişe</button></div>'
   +(items.length?items.map(x=>{const s=x.s,ready=x.left<=0,elapsed=Math.max(0,Math.min(num(s.days),num(s.days)-x.left)),progress=num(s.days)?Math.round(elapsed/num(s.days)*100):100,recipe=recipes.find(r=>r.name===s.recipe),art=window.EVYAPVisuals.matchRecipe(recipe||{flavors:[]}).image;
     return '<article class="rc record-card steep-card" style="--record-art:url(\''+art+'\')" onclick="A.steepEdit(\''+esc(s.id)+'\')"><div class="record-top"><span class="record-index">ŞİŞE #'+esc(s.no)+'</span><span class="record-status '+(ready?'ready':'aging')+'">'+(ready?'HAZIR':'KALAN '+x.left+' GÜN')+'</span></div><div class="t">'+esc(s.recipe)+'</div><div class="m">'+esc(s.vgpg||'')+' · '+fmt(s.ml,0)+' ml · '+fmt(s.days,0)+' gün</div><div class="steep-progress"><i style="width:'+progress+'%"></i></div><div class="record-foot"><span>Başlangıç '+esc(s.start)+' · Hedef '+dstr(x.rd)+'</span><b>'+progress+'%</b></div>'+(s.note?'<div class="m record-note">'+esc(s.note)+'</div>':'')+'</article>';}).join(''):'<p class="mu">Henüz şişe yok.</p>');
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
   +'<div class="row"><button onclick="A.back()">İptal</button>'+(s?'<button class="d" onclick="A.steepDel(\''+esc(id)+'\')">Sil</button>':'')+'<button class="p" onclick="A.steepSave(\''+esc(id||'')+'\')">Kaydet</button></div>');
}
function steepSave(id){
  const o={no:$('#s-no').value.trim()||'-',recipe:$('#s-rec').value.trim(),vgpg:$('#s-vgpg').value.trim(),ml:num($('#s-ml').value),start:$('#s-start').value||dstr(today()),days:Math.round(num($('#s-days').value)),note:$('#s-note').value};
  if(!o.recipe){toast('Reçete adı gerekli');return;}
  if(o.ml<=0||o.days<1){toast('Miktar ve hedef gün sıfırdan büyük olmalı');return;}
  if(id){const old=steep.find(x=>x.id===id);if(!old){toast('Şişe kaydı bulunamadı');return;}Object.assign(old,o);}else{o.id=uid();steep.push(o);}
  S.set('steep',steep);closeSheet();renderSteep();toast('Kaydedildi');
}

/* ---------- stock ---------- */
function renderStock(){
  const val=stock.reduce((a,s)=>a+(s.vol>0?s.left*unitCost(s):0),0);
  $('#p-stock').innerHTML=screenHeader('EVYAP LİKİT • ENVANTER','Maliyet & Stok','Aroma ve bazlarını tek yerden yönet','img/bg_card_stock.jpg')+'<div class="row"><button class="p" onclick="A.stockEdit()">＋ Malzeme ekle</button></div><div class="card stock-summary"><span class="mu">Kalan stok değeri</span><h3>'+fmt(val)+' TL</h3><small class="mu">'+stock.length+' kayıtlı malzeme</small></div>'
   +(stock.length?stock.map(s=>{const low=s.vol>0&&s.left/s.vol<0.2,percent=s.vol>0?Math.max(0,Math.min(100,s.left/s.vol*100)):0,art=window.EVYAPVisuals.matchRecipe({flavors:[{name:s.name,pct:1}]}).image;
     return '<article class="rc record-card stock-card '+(low?'stock-low':'')+'" style="--record-art:url(\''+art+'\')" onclick="A.stockEdit(\''+esc(s.id)+'\')"><div class="record-top"><span class="b">'+esc(s.type)+'</span><span class="record-amount '+(low?'low':'')+'">'+fmt(s.left,0)+' ml</span></div><div class="t">'+esc(s.name)+'</div><div class="stock-progress"><i style="width:'+percent+'%"></i></div><div class="record-foot"><span>'+fmt(s.price)+' TL / '+fmt(s.vol,0)+' ml · '+fmt(unitCost(s),3)+' TL/ml</span><b>'+Math.round(percent)+'%</b></div>'+(s.note?'<div class="m record-note">'+esc(s.note)+'</div>':'')+'</article>';}).join(''):'<p class="mu">Malzeme yok.</p>')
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
   +'<div class="row"><button onclick="A.back()">İptal</button>'+(s?'<button class="d" onclick="A.stockDel(\''+esc(id)+'\')">Sil</button>':'')+'<button class="p" onclick="A.stockSave(\''+esc(id||'')+'\')">Kaydet</button></div>');
}
function stockSave(id){
  const o={name:$('#t-name').value.trim(),type:$('#t-type').value,vol:num($('#t-vol').value),price:num($('#t-price').value),left:num($('#t-left').value),note:$('#t-note').value};
  if(!o.name){toast('Ad gerekli');return;}
  if(o.vol<=0||o.price<0||o.left<0){toast('Hacim sıfırdan büyük; fiyat ve kalan stok negatif olamaz.');return;}
  if(id){const old=stock.find(x=>x.id===id);if(!old){toast('Malzeme kaydı bulunamadı');return;}Object.assign(old,o);}else{o.id=uid();stock.push(o);}
  S.set('stock',stock);closeSheet();renderStock();toast('Kaydedildi');
}

/* ---------- welcome and dashboard ---------- */
function renderHome(){
  const count=recipes.length, active=steep.filter(s=>{const end=new Date(pdate(s.start).getTime());end.setDate(end.getDate()+num(s.days));return end>=today();}).length;
  const low=stock.filter(s=>s.vol>0&&s.left/s.vol<0.2).length;
  $('#p-home').innerHTML='<div class="home-hero"><div class="home-hero-caption">KARIŞIMINI KEŞFET</div></div><div class="home-brand"><div><div class="eyebrow">EVYAP LİKİT • PREMIUM</div><h2>Hoş geldin</h2><p class="mu">Karışımlarını yönet</p></div></div>'
   +'<div class="stats"><div class="stat"><b>'+count+'</b><span>Tariflerim</span></div><div class="stat"><b>'+active+'</b><span>Demleniyor</span></div><div class="stat"><b>'+stock.length+'</b><span>Stok kalemi</span></div></div>'
   +'<h3 class="section-title">Hızlı erişim</h3><div class="home-grid">'
   +'<button class="home-card home-card-calculator primary-card" onclick="A.go(\'calc\')"><span class="home-icon"><img src="icons/ic_calculator.svg" alt=""></span><b>Hesaplayıcı</b><small>Adım adım karışım oluştur</small></button>'
   +'<button class="home-card home-card-collection" onclick="A.go(\'coll\')"><span class="home-icon"><img src="icons/ic_collection.svg" alt=""></span><b>Koleksiyon</b><small>Tariflerini keşfet</small></button>'
   +'<button class="home-card home-card-steeping" onclick="A.go(\'steep\')"><span class="home-icon"><img src="icons/ic_steeping.svg" alt=""></span><b>Demlenme takibi</b><small>Süreleri ve durumları izle</small></button>'
   +'<button class="home-card home-card-stock" onclick="A.go(\'stock\')"><span class="home-icon"><img src="icons/ic_stock.svg" alt=""></span><b>Stok yönetimi</b><small>Aroma ve bazlarını yönet</small></button>'
   +'<button class="home-card home-card-collection" style="grid-column:1/-1;min-height:84px" onclick="A.sites()"><span class="home-icon"><img src="ui/icon-globe.svg" alt=""></span><b>Siteler</b><small>ELR, Reddit, DIYorDIE, ATF — tarifleri bul ve kaydet</small></button>'
   +'</div>'+(low?'<div class="warn">Dikkat: '+low+' stok kalemi azalıyor.</div>':'')
   +'<div class="card home-tip"><b>İpucu</b><p class="mu">Hesaplayıcıda Hacim ve Tartım sekmeleri arasında geçiş yapabilir, gram değerlerini adım adım takip edebilirsin.</p></div>';
}
/* ---------- pages ---------- */
function showPage(n){
  ['home','calc','coll','steep','stock'].forEach(p=>{const e=$('#p-'+p);if(e)e.classList.toggle('hidden',p!==n);});
  const nav=$('#bottom-nav');
  if(nav){nav.classList.remove('hidden');nav.querySelectorAll('button[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===n));}
  closeSheet();window.scrollTo(0,0);
  if(n==='home')renderHome();else if(n==='calc')renderCalc();else if(n==='coll')renderColl();else if(n==='steep')renderSteep();else if(n==='stock')renderStock();
}

/* ---------- public API ---------- */
window.showPage=showPage;window.openFromSite=openFromSite;
window.A={
  close:closeSheet,yes:function(){const f=askCb;askCb=null;closeSheet();if(f)f();},
  enter:function(){const w=$('#welcome');if(w)w.classList.add('hidden');showPage('home');},
  go:function(n){showPage(n);},
  sites:function(){if(window.Android&&Android.showSites){Android.showSites();}else{toast('Siteler yalnızca uygulamada açılır');}},
  step:function(d){
    readCfg();
    const next=Math.max(0,Math.min(3,calcStep+d));
    if(d>0){
      const check=calc(cfg);
      if(check.warns.length){toast('Devam etmeden önce uyarıları düzeltin: '+check.warns[0]);return;}
      if(next===2&&(!cfg.flavors.length||!cfg.flavors.some(f=>String(f.name||'').trim()&&num(f.pct)>0))){toast('Önce en az bir aroma ekleyin.');return;}
    }
    calcStep=next;renderCalc();
  },
  mode:function(m){readCfg();calcMode=m;renderCalc();},
  slide:function(k,v){const e=$('#c-'+k);if(e)e.value=v;readCfg();updateFlavorSummary();updateCalcOverview();renderRes();},
  weigh:function(v){weighActual[weighIndex]=Math.max(0,num(v));saveWeighState();renderCalc();},
  tare:function(){weighActual[weighIndex]=0;saveWeighState();renderCalc();},
  weighStep:function(d){const r=calc(cfg),rows=r.rows.filter(x=>x.g>0.0001);if(d>0){const target=rows[weighIndex];if(target&&num(weighActual[weighIndex])<target.g)toast('Hedef gram tamamlanmadan sonraki malzemeye geçiyorsunuz.');weighIndex=Math.min(rows.length,weighIndex+1);if(weighIndex>=rows.length)toast('Tartım adımları tamamlandı.');}else weighIndex=Math.max(0,weighIndex-1);saveWeighState();renderCalc();},
  back:function(){if(!$('#modal').classList.contains('hidden'))return backSheet();return false;},
  cin:function(){readCfg();updateFlavorSummary();updateCalcOverview();renderRes();},
  pick:function(id){const r=recipes.find(x=>x.id===id);if(r){loadToCfg(r);}else{cfg.rid='';S.set('cfg',cfg);}weighIndex=0;weighActual=[];saveWeighState();renderCalc();},
  addFl:function(){readCfg();cfg.flavors.push({name:'',pct:''});$('#c-fl').innerHTML=flRows();updateFlavorSummary();},
  delFl:function(i){readCfg();cfg.flavors.splice(i,1);S.set('cfg',cfg);$('#c-fl').innerHTML=flRows();updateFlavorSummary();renderRes();},
  toSteep:function(){readCfg();const r=recipes.find(x=>x.id===cfg.rid);steepSheet(null,{no:pad(steep.length+1),recipe:r?r.name:'Özel karışım',vgpg:num(cfg.vg)+'/'+(100-num(cfg.vg))+' - '+num(cfg.nic)+'mg',ml:num(cfg.ml),start:dstr(today()),days:r&&r.steep?r.steep:14,note:''});},
  deduct:function(){readCfg();const r=calc(cfg);const needed=r.rows.filter(x=>x.ml>0.0001);
    if(r.warns.length){toast('Önce hesaplama uyarılarını düzeltin');return;}
    const missing=needed.filter(x=>!x.stock||num(x.stock.left)<x.ml-0.0001);
    if(missing.length){toast('Yetersiz veya eşleşmeyen stok: '+missing.map(x=>x.name).join(', '));return;}
    if(!needed.length){toast('Düşülecek malzeme bulunamadı');return;}
    ask(needed.length+' malzemenin stoğundan hesaplanan miktarlar düşülsün mü?',function(){needed.forEach(x=>{x.stock.left=Number((num(x.stock.left)-x.ml).toFixed(3));});S.set('stock',stock);renderStock();toast('Stok güncellendi');});},
  saveAsRecipe:function(){readCfg();const r=recipes.find(x=>x.id===cfg.rid);
    showPage('coll');editRecipe(null,{name:r?r.name+' (kopya)':'',source:'Manuel',url:'',cat:r?r.cat:'',steep:r?r.steep:14,notes:'',flavors:cfg.flavors.filter(f=>f.name&&num(f.pct)>0).map(f=>({name:f.name,pct:num(f.pct)}))});},
  q:function(v){F.q=v;renderList();},
  src:function(s){F.src=s;renderChips();renderList();},
  view:viewRecipe,edit:function(id){editRecipe(id);},row:function(){return efRow('','');},esum:esum,extract:extractIntoEditor,saveRec:saveRec,
  toCalc:function(id){const r=recipes.find(x=>x.id===id);if(r){loadToCfg(r);showPage('calc');}},
  fav:function(id){const r=recipes.find(x=>x.id===id);r.fav=!r.fav;S.set('recipes',recipes);viewRecipe(id,true);renderList();},
  open:function(id){const r=recipes.find(x=>x.id===id);if(r&&r.url){if(window.Android)Android.openUrl(r.url);else window.open(r.url);}},
  delRec:function(id){ask('Bu reçete silinsin mi?',function(){recipes=recipes.filter(x=>x.id!==id);if(cfg.rid===id)cfg.rid='';saveAll();renderColl();});},
  steepEdit:function(id){steepSheet(id);},steepSave:steepSave,
  steepDel:function(id){ask('Şişe kaydı silinsin mi?',function(){steep=steep.filter(x=>x.id!==id);S.set('steep',steep);renderSteep();});},
  stockEdit:stockSheet,stockSave:stockSave,
  stockDel:function(id){ask('Malzeme silinsin mi?',function(){stock=stock.filter(x=>x.id!==id);S.set('stock',stock);renderStock();});},
  backup:function(){const t=JSON.stringify({v:2,recipes:recipes,stock:stock,steep:steep,cfg:cfg});if(window.Android){Android.copy(t);toast('Yedek panoya kopyalandı');}else if(navigator.clipboard){navigator.clipboard.writeText(t).then(()=>toast('Yedek panoya kopyalandı')).catch(()=>toast('Pano izni verilemedi; yedeği dışa aktaramadım'));}else{toast('Bu ortam panoya kopyalamayı desteklemiyor');}},
  restore:function(){openSheet('<h2>Yedekten geri yükle</h2><p class="mu">Mevcut veriler üzerine yazılır.</p><textarea id="r-txt" placeholder="Yedek metnini yapıştır…"></textarea><div class="row"><button onclick="A.back()">İptal</button><button class="p" onclick="A.doRestore()">Geri yükle</button></div>');},
  doRestore:function(){try{
    const o=JSON.parse($('#r-txt').value);
    if(!o||!Array.isArray(o.recipes)||!Array.isArray(o.stock)||!Array.isArray(o.steep))throw new Error('shape');
    const validRecipes=o.recipes.every(r=>r&&typeof r.name==='string'&&Array.isArray(r.flavors)&&r.flavors.every(f=>f&&typeof f.name==='string'&&Number.isFinite(Number(f.pct))));
    const validStock=o.stock.every(x=>x&&typeof x.name==='string'&&typeof x.type==='string'&&Number.isFinite(Number(x.left))&&Number(x.left)>=0&&Number.isFinite(Number(x.vol))&&Number(x.vol)>=0&&Number.isFinite(Number(x.price))&&Number(x.price)>=0);
    const validSteep=o.steep.every(x=>x&&typeof x.recipe==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.start)&&Number.isFinite(Number(x.days))&&Number(x.days)>=0&&Number.isFinite(Number(x.ml))&&Number(x.ml)>=0);
    const validCfg=o.cfg==null||(typeof o.cfg==='object'&&!Array.isArray(o.cfg)&&(!o.cfg.flavors||Array.isArray(o.cfg.flavors)&&o.cfg.flavors.every(f=>f&&typeof f.name==='string'&&Number.isFinite(Number(f.pct)))));
    if(!validRecipes||!validStock||!validSteep||!validCfg)throw new Error('records');
    recipes=o.recipes;stock=o.stock;steep=o.steep;if(o.cfg)cfg=Object.assign({},defCfg,o.cfg);saveAll();closeSheet();const active=$('.page:not(.hidden)');const page=active?active.id.replace('p-',''):'home';showPage(page);toast('Yedek geri yüklendi');
  }catch(e){toast('Yedek geçersiz veya eksik. Mevcut veriler korunuyor.');}}
};
renderHome();
})();

