(function(){
'use strict';

const profiles={
  'tobacco-caramel':{label:'Tütün · Karamel',image:'img/flavors/tobacco-caramel.jpg'},
  'berry-mint':{label:'Orman meyvesi · Ferah',image:'img/flavors/berry-mint.jpg'},
  'strawberry-cream':{label:'Meyve · Krema',image:'img/flavors/strawberry-cream.jpg'},
  'coffee-chocolate':{label:'Kahve · Çikolata',image:'img/flavors/coffee-chocolate.jpg'},
  'bakery-custard':{label:'Pastane · Muhallebi',image:'img/flavors/bakery-custard.jpg'},
  'tropical':{label:'Tropik · Hindistan cevizi',image:'img/flavors/tropical.jpg'},
  'citrus':{label:'Narenciye',image:'img/flavors/citrus.jpg'},
  'berry':{label:'Orman meyvesi',image:'img/flavors/berry.jpg'},
  'orchard':{label:'Elma · Armut',image:'img/flavors/orchard.jpg'},
  'unknown':{label:'Aroma profili',image:'img/bg_module_header.jpg'}
};

const signals={
  tobacco:['tobacco','ry4','soho','glory','burley','kentucky blend','gold ducat','cavendish','virginia','cuban supreme','dirty neutral base','dnb','maxx blend','black fire','tobacco symphony','shade tobacco'],
  sweet:['caramel','toffee','peanut','pistachio','almond','hazelnut','brown sugar','praline','bourbon'],
  berry:['strawberry','blueberry','blackberry','raspberry','bilberry','blackcurrant','forest fruit','harvest berry','grape','cranberry','watermelon','berry','cassis'],
  citrus:['lemon','lime','orange','grapefruit','citrus','blood orange','lemon sicily','yuzu'],
  tropical:['mango','pineapple','coconut','banana','papaya','lychee','guava'],
  orchard:['apple','fuji','pear'],
  cream:['cream','custard','cheesecake','vanilla','meringue','milk','ice cream','butter','dulce de leche'],
  bakery:['graham','cookie','pie crust','danish','cake','crumble','pastry','cinnamon roll','biscuit','cereal','bread'],
  coffee:['coffee','espresso','mocha','tiramisu','chocolate','cocoa'],
  cool:['menthol','koolada','peppermint','spearmint','ice','anise']
};

function normalize(value){
  return String(value||'').toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g,'i').replace(/ç/g,'c').replace(/ğ/g,'g').replace(/ö/g,'o').replace(/ş/g,'s').replace(/ü/g,'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}

function matchRecipe(recipe){
  const flavors=recipe&&Array.isArray(recipe.flavors)?recipe.flavors:[];
  const scores={};
  Object.keys(signals).forEach(key=>scores[key]=0);
  const matched=[];
  flavors.forEach(flavor=>{
    const name=normalize(flavor&&flavor.name);
    if(!name)return;
    const weight=1+Math.min(20,Math.max(0,Number(flavor.pct)||0))/10;
    Object.keys(signals).forEach(key=>{
      if(signals[key].some(alias=>(' '+name+' ').includes(' '+normalize(alias)+' '))){
        scores[key]+=weight;
        matched.push({name:flavor.name,group:key});
      }
    });
  });

  let key='unknown';
  if(scores.tobacco&&scores.sweet)key='tobacco-caramel';
  else if(scores.coffee)key='coffee-chocolate';
  else if(scores.berry&&scores.cool)key='berry-mint';
  else if(scores.berry&&scores.cream)key='strawberry-cream';
  else if(scores.citrus)key='citrus';
  else if(scores.berry)key='berry';
  else if(scores.orchard)key='orchard';
  else if(scores.tropical)key='tropical';
  else if(scores.bakery||scores.cream)key='bakery-custard';
  else if(scores.tobacco)key='tobacco-caramel';

  const total=Object.keys(scores).reduce((sum,name)=>sum+scores[name],0);
  const confidence=key==='unknown'?0:Math.min(1,(scores.tobacco+scores.sweet+scores.berry+scores.citrus+scores.tropical+scores.cream+scores.bakery+scores.coffee+scores.cool)/Math.max(1,total));
  return Object.assign({key:key,confidence:confidence,matched:matched},profiles[key]);
}

window.EVYAPVisuals={version:1,profiles:profiles,matchRecipe:matchRecipe};
})();

