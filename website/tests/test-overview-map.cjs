const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.resolve(__dirname,'../src/index.html'),'utf8');
const source=html.slice(html.indexOf('function overviewRouteConfig(){'),html.indexOf('function overview(){'));
const context=vm.createContext({local:(en,zh)=>context.language==='zh'?zh:en,text:v=>Array.isArray(v)?v[context.language==='zh'?1:0]:v,esc:v=>String(v??'').replaceAll('<','&lt;').replaceAll('>','&gt;'),lineIcon:name=>'<svg data-icon="'+name+'"></svg>',dayTitle:day=>day.title,Map});
vm.runInContext(source,context);
const fixture={days:[{date:'2099-04-01',title:'Harbour',lodging:'Harbour hotel',stops:[{}]},{date:'2099-04-02',title:'Harbour',lodging:'Harbour hotel',stops:[{}]},{date:'2099-04-03',title:'Mountain',lodging:'Mountain hotel',stops:[{}]},{date:'2099-04-04',title:'Home',stops:[]}],sections:{overview:{},weather:{Harbour:['Harbour','海港',35,135],Mountain:['Mountain','山城',36,136],'2099-04-02':['Garden','花园',35.1,135.2]},points:{station:[35,135.05,'Station','车站'],museum:[35.1,135.1,'Museum','博物馆'],unused:[1,103,'Unvisited airport','未参观机场']},arrival:{'2099-04-01':{map:{fit:['station'],markers:[['station','1']]}}},route:{'2099-04-02':{map:{fit:['museum'],markers:[['museum','1']]}}}}};
context.tripData=structuredClone(fixture);const before=JSON.stringify(context.tripData),config=context.overviewRouteConfig();
assert.equal(JSON.stringify(context.tripData),before,'Map derivation never changes source content');
assert.deepEqual(Array.from(config.points.filter(p=>p.kind==='city'),p=>p.nights),[2,1]);
assert.deepEqual(Array.from(config.points.find(p=>p.kind==='city').nightNumbers),[1,2]);
assert.ok(config.points.some(p=>p.name[0]==='Garden'));assert.ok(!config.points.some(p=>p.name[0]==='Unvisited airport'));
assert.ok(config.links.every(link=>link.verified===false));assert.deepEqual(Array.from(config.missingDates),['2099-04-03']);
for(const language of ['en','zh']){context.language=language;const markup=context.overviewRouteMap();assert.match(markup,/overview-route-map/);assert.match(markup,/overview-map-legend/);assert.doesNotMatch(markup,/overview-map-caption|overview-map-coverage|North-up trip map|Some stops are not mapped|北向上的行程地图|部分地点尚未标注/);assert.doesNotMatch(markup,/NaN|undefined|Infinity/);}
const adjusted=structuredClone(fixture);adjusted.sections.route['2099-04-02'].scheduleAdjusted=true;context.tripData=adjusted;const adjustedConfig=context.overviewRouteConfig();assert.ok(!adjustedConfig.points.some(p=>p.name[0]==='Museum'));assert.ok(!adjustedConfig.points.some(p=>p.name[0]==='Garden'));assert.ok(adjustedConfig.missingDates.includes('2099-04-02'),'Adjusted original map is never presented as current');
const explicit={points:[{id:'explicit',name:['<Source>','来源'],latitude:1,longitude:2,nights:1,dates:['2099-04-01'],status:'synthetic'}],links:[]};context.tripData={days:[],sections:{overview:{routeMap:explicit}}};assert.equal(context.overviewRouteConfig(),explicit);
context.language='en';assert.match(context.overviewRouteMap(),/Fictional locations/);
context.tripData={days:[],sections:{overview:{}}};assert.equal(context.overviewRouteConfig(),null);assert.match(context.overviewRouteMap(),/when trip locations are added/);
// Nearby labels have alternative placements; high-priority city labels fit first.
const occupied=[],view={x:375,y:320};
for(const point of [{x:145,y:240},{x:115,y:240},{x:160,y:205}]){const label=context.overviewLabelPlacement(point,[116,42],occupied,view);assert.equal(label.score,0);occupied.push(label);}
// Switching views cancels pending label layout before a removed map is touched.
let pending,cancelled;const labelEvents={};context.requestAnimationFrame=fn=>{pending=fn;return 7;};context.cancelAnimationFrame=id=>cancelled=id;
context.positionOverviewLabels({whenReady:fn=>fn(),latLngToContainerPoint(){},on:(event,fn)=>labelEvents[event]=fn,off:(event,fn)=>{assert.equal(labelEvents[event],fn);delete labelEvents[event];},getSize:()=>assert.fail('Removed map must not be measured')},[]);
labelEvents.unload();assert.equal(cancelled,7);pending();
// The locator canvas is attached before Leaflet measures it, tracks the viewport,
// and is removed when its owning map leaves the overview.
const events={},parent={on:(event,fn)=>events[event]=fn,off:(event,fn)=>{assert.equal(events[event],fn);delete events[event];},getBounds:()=>({current:true})};let attached=false,removed=false,updated=false,fit,position;
const L={control:options=>{position=options.position;return {addTo(){this.onAdd();attached=true;}};},DomUtil:{create:(tag,name,parent)=>({name,parent,setAttribute(){}})},DomEvent:{disableClickPropagation(){}},map:(canvas,options)=>{assert.ok(attached);assert.equal(canvas.name,'overview-locator-map');assert.equal(options.keyboard,false);return {fitBounds:(bounds,options)=>{fit=options;},remove:()=>removed=true};},tileLayer:url=>{assert.match(url,/tile.openstreetmap.org/);return {addTo(){}};},latLngBounds:points=>({pad:factor=>({points,factor})}),rectangle:()=>({addTo(){return this;},setBounds:()=>updated=true})};
context.L=L;context.mountOverviewLocator(parent,[[35,135],[36,136]]);assert.equal(position,'bottomleft');assert.equal(fit.maxZoom,5);events.moveend();assert.ok(updated);events.unload();assert.ok(removed);assert.equal(events.moveend,undefined);
console.log('Trip overview map passed: Sheet-derived cities/nights, mapped visits, missing/adjusted source coverage, bilingual states, label placement and attached locator lifecycle. Browser layout verification remains separate.');
