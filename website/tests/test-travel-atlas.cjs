const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { countryLabelFits, countryLabelLayout, webMercator, worldDivisionBorders, parseVisits, renderAtlas, atlasSummary, atlasExplore, atlasWorldFrame, withVisitAreas } = require('../scripts/create-travel-atlas.cjs');

// Invented places and simple geometry; no personal travel records in fixtures.
function country(code, name, longitude, sovereign = code) {
  return { type: 'Feature', properties: { ADM0_A3: code, ADMIN: name, NAME_ZH: '示例地区', SOV_A3: sovereign, CONTINENT: 'Example continent' },
    geometry: { type: 'Polygon', coordinates: [[[longitude, 0], [longitude + 2, 0], [longitude + 2, 2], [longitude, 2], [longitude, 0]]] } };
}
const geography = { type: 'FeatureCollection', features: [country('AAA', 'Example A', 0),
  country('BBB', 'Example B', 20), country('CCC', 'Example island', 30, 'AAA'),
  country('DDD', 'Other island', 40, 'AAA')] };
const header = 'City\tCountry\tLatitude\tLongitude\tCoordinate source\tPlace type\n';
const tsv = header + '1.69\t0.53\nRiver & Hill\tExample A\t1\t0.5\thttps://www.geonames.org/100\tlocality\nriver & hill\tExample A\t1\t0.5\thttps://www.geonames.org/100\tlocality\nExample island\tExample A\t1\t30.5\thttps://www.wikidata.org/wiki/Q100\tregion\nGarden <script>\tExample B\t1\t20.5\thttps://www.geonames.org/200\tlandmark\n';
const before = JSON.stringify(geography);
const areaFeature = structuredClone(geography.features[2]);
areaFeature.properties = { country: 'AAA', place: 'Example island', level: 'island', source: 'https://www.naturalearthdata.com/' };
const boundaries = { type: 'FeatureCollection', features: [areaFeature] };
const visits = withVisitAreas(parseVisits(tsv, geography), geography, boundaries);
assert.equal(visits.placeCount, 3);
assert.equal(visits.countries.size, 2);
assert.equal(visits.duplicates, 1);
assert.equal(visits.skippedNumeric, 1);
assert.deepEqual(atlasSummary(geography, visits), { countries: 2, places: 3, continents: 1 });
assert.ok(visits.regions.has('CCC'), 'Explicitly visited territory is visible');
assert.ok(!visits.regions.has('DDD'), 'Unvisited sister territories stay unvisited');
assert.throws(() => parseVisits(header+'Example\tUnknown country', geography), /Unrecognized country/);
assert.throws(() => parseVisits(header+'Example\t', geography), /Missing city\/country/);
assert.throws(() => parseVisits('Destination\nExample', geography), /City and Country/);
assert.throws(() => parseVisits(header+'1.2\t0.3', geography), /empty/);
assert.deepEqual(webMercator(0, 0), [0, 0]);
assert.equal(webMercator(100, 60)[0],webMercator(100, 0)[0],'Constant longitude stays on a straight vertical meridian');
assert.equal(webMercator(-100, 40)[1],webMercator(100, 40)[1],'Constant latitude stays on a straight horizontal parallel');
assert.ok(Math.abs(webMercator(0,45)[1]-Math.log(1+Math.sqrt(2)))<1e-12,'Known Web Mercator ordinate at 45 degrees');
assert.ok(webMercator(0,60)[1]>webMercator(0,30)[1]*2,'Google Maps projection expands the latitude scale toward the poles');
assert.ok(Math.abs(webMercator(0,90)[1]-Math.PI)<1e-12,'Standard polar cap remains finite');
assert.ok(Math.abs(webMercator(0,-90)[1]+Math.PI)<1e-12,'South polar cap remains finite');
const [east, north] = webMercator(90, 45), [west, south] = webMercator(-90, -45);
assert.ok(Math.abs(east + west) < 1e-12 && Math.abs(north + south) < 1e-12, 'Projection is symmetric');
assert.ok(Math.abs(webMercator(180, 0)[0] - Math.PI) < 1e-12, 'Flat rectangular equatorial extent');
assert.throws(() => webMercator(181, 0), /coordinate/);
assert.throws(() => webMercator(0, NaN), /coordinate/);
for (const language of ['en', 'zh']) for (const dark of [false, true]) {
  const svg = renderAtlas(geography, visits, { language, dark });
  assert.match(svg, /River &amp; Hill/);
  assert.match(svg, /Garden &lt;script&gt;/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)=|NaN|Infinity/);
  assert.equal((svg.match(/class="place-pin"/g) ?? []).length, 3, 'Every unique place has a marker');
  assert.doesNotMatch(svg, /class="visited"|country-pin/, 'City visits never shade a whole country or use country pins');
  assert.equal((svg.match(/class="visit-area"/g) ?? []).length, 1);
  assert.equal((svg.match(/<circle cx=/g) ?? []).length, 2, 'Only the locality and landmark use dots');
  assert.match(svg, /data-country="DDD" class="land"/);
  assert.match(svg, /aria-labelledby="atlas-title atlas-desc"/);
  assert.match(svg, language === 'en' ? /countries &amp; regions/ : /个国家及地区/);
  assert.ok(svg.includes(dark ? '#394f54' : '#d8e5e8'));
  assert.equal(svg, renderAtlas(geography, visits, { language, dark }), 'Artwork is reproducible');
}
// Country text follows the same padded-polygon rule as state labels.
const labelRectangle='M0,0L300,0L300,200L0,200Z';
assert.equal(countryLabelFits(labelRectangle,{x:50,y:40,width:150,height:50}),true);
assert.equal(countryLabelFits(labelRectangle+'M500,500L500,500Z',{x:50,y:40,width:150,height:50}),true,'Collapsed offshore fragments cannot invalidate a spacious mainland');
for(const [shape,box]of [
 [labelRectangle,{x:250,y:40,width:100,height:30}],
 ['M0,0L200,0L0,200Z',{x:120,y:120,width:20,height:20}],
 [labelRectangle+'M100,50L140,50L140,100L100,100Z',{x:50,y:40,width:150,height:80}],
 ['M0,0L200,0L200,200L120,200L120,50L80,50L80,200L0,200Z',{x:40,y:100,width:120,height:30}],
 ['M0,0L100,0L100,100L0,100ZM200,0L300,0L300,100L200,100Z',{x:120,y:30,width:60,height:20}]
])assert.equal(countryLabelFits(shape,box),false,'Do not cross borders, holes, concavities or island gaps');
const roomy=country('BIG','Broadland',0),unvisited=country('NEW','Unvisited continent',90);
roomy.geometry.coordinates=[[[0,0],[70,0],[70,55],[0,55],[0,0]]];
unvisited.geometry.coordinates=[[[80,0],[150,0],[150,55],[80,55],[80,0]]];
Object.assign(roomy.properties,{NAME:'Abbreviated',LABELRANK:1,LABEL_X:1,LABEL_Y:1});Object.assign(unvisited.properties,{LABELRANK:1,LABEL_X:115,LABEL_Y:30});
const roomyGeo={type:'FeatureCollection',features:[roomy,unvisited]},roomyVisits=withVisitAreas(parseVisits(header+'Stop\tBroadland\t5\t5\thttps://www.geonames.org/123\tlocality\n',roomyGeo),roomyGeo);
for(const language of ['en','zh'])for(const dark of [false,true])for(const overview of [false,true]){
 const artwork=renderAtlas(roomyGeo,roomyVisits,{language,dark,overview});
 assert.match(artwork,/class="country-label" data-country-label="BIG"/);assert.doesNotMatch(artwork,/data-country-label="NEW"/);assert.match(artwork,/data-country="NEW" class="land"/,'Retain unvisited context borders');
 if(language==='en'){assert.match(artwork,/>Broadland<\/text>/);assert.doesNotMatch(artwork,/>Abbreviated<\/text>/,'Use the complete source name');}
 const label=artwork.match(/data-label-box="([^"]+)"/)[1].split(' ').map(Number),shape=artwork.match(/data-country="BIG" class="land" d="([^"]+)"/)[1];
 assert.equal(countryLabelFits(shape,{x:label[0],y:label[1],width:label[2],height:label[3]}),true,'Serialized clearance stays within the displayed path');
 assert.equal((artwork.match(/class="place-pin"/g)||[]).length,1);
}
const labelFrame=[0,0,1600,940];
assert.equal(countryLabelLayout(roomy,'This complete country name is far too long to fit comfortably',labelFrame),null);
const skinny=structuredClone(roomy);skinny.geometry.coordinates=[[[0,0],[70,0],[70,3],[0,3],[0,0]]];assert.equal(countryLabelLayout(skinny,'Broadland',labelFrame),null);
const islands=structuredClone(roomy);islands.geometry={type:'MultiPolygon',coordinates:[[[[0,0],[10,0],[10,10],[0,10],[0,0]]],[[[50,0],[60,0],[60,10],[50,10],[50,0]]]]};assert.equal(countryLabelLayout(islands,'Broadland',labelFrame),null,'Distant islands cannot supply space for a label');
const candidate=countryLabelLayout(roomy,'Broadland',labelFrame);assert.ok(candidate);assert.equal(countryLabelLayout(roomy,'Broadland',labelFrame,[],[{x:0,y:0,width:1600,height:940}]),null,'Do not collide with existing labels');
console.log('Country names: visited-only, complete source labels, generous containment, long/narrow/dispersed suppression, holes, border/frame clearance and preserved context/markers passed.');
// Country label coordinates never supply or suppress place markers.
const labelled = structuredClone(geography);
Object.assign(labelled.features[0].properties, { LABEL_X: 1, LABEL_Y: 1, LABELRANK: 1 });
const labelledSvg = renderAtlas(labelled, visits);
assert.equal((labelledSvg.match(/class="place-pin"/g) ?? []).length, 3);
assert.match(labelledSvg, /Visited area at supplied regional level/);
assert.equal((labelledSvg.match(/class="visit-area"/g) ?? []).length, 1);
assert.doesNotMatch(labelledSvg, /country-pin/);
assert.match(labelledSvg, /class="compass"/);
assert.doesNotMatch(labelledSvg,/pattern id="grain"|url\(#paper\)|font-family:Georgia/,'Use the clean country-popup style instead of parchment texture');
assert.match(labelledSvg,/font-family:system-ui/);
assert.doesNotMatch(renderAtlas(geography, visits), /class="country-pin"/);
assert.equal(JSON.stringify(geography), before, 'Source geography is not modified');
const moved = withVisitAreas(parseVisits(tsv.replaceAll('\t1\t0.5\t', '\t1\t1.5\t'), geography), geography, boundaries);
assert.notEqual(renderAtlas(geography, moved), renderAtlas(geography, visits), 'Moving a place within the same country moves its marker');
for (const row of [
 'Example\tExample A\t\t1\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t91\t1\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t1\t181\thttps://www.geonames.org/1\tlocality',
 'Example\tExample A\t1\t1\t\tlocality',
 'Example\tExample A\t1\t1\thttps://example.com\tlocality',
 'Example\tExample A\t1\t1\thttps://www.geonames.org/1\tguess'
]) assert.throws(() => parseVisits(header+row, geography));
assert.throws(() => parseVisits('City\tCountry\nExample\tExample A', geography), /Place markers need/);
assert.throws(() => parseVisits(tsv+'River & Hill\tExample A\t1\t5\thttps://www.geonames.org/100\tlocality', geography), /Conflicting duplicate/);

// Only shared intranational edges become subdivisions: no duplicate coast or
// national boundary strokes, and no extra travel markers or shaded visits.
const unit=(code,ring)=>({type:'Feature',properties:{adm0_a3:code},geometry:{type:'Polygon',coordinates:[ring]}});
const leftUnit=unit('AAA',[[0,0],[1,0],[1,2],[0,2],[0,0]]);
const rightUnit=unit('AAA',[[1,0],[2,0],[2,2],[1,2],[1,0]]);
const subdivisionFixture={type:'FeatureCollection',features:[leftUnit,rightUnit,unit('BBB',leftUnit.geometry.coordinates[0])]};
const subdivisionBefore=JSON.stringify(subdivisionFixture);
const internalBorders=worldDivisionBorders(geography,subdivisionFixture);
assert.equal(internalBorders.length,1,'Single shared internal boundary; neighbouring-country coast is excluded');
assert.equal(internalBorders[0].code,'AAA');
const sharedPoints=[...internalBorders[0].path.matchAll(/(-?[0-9.]+),(-?[0-9.]+)/g)].map(m=>[Number(m[1]),Number(m[2])]);
assert.equal(sharedPoints.length,2,'One continuous border, no doubled edge');
assert.ok(sharedPoints.every(p=>Math.abs(p[0]-(800+webMercator(1,0)[0]*205))<.06),'Boundary uses the same world projection as markers');
assert.deepEqual(sharedPoints.map(p=>p[1]).sort((a,b)=>a-b),[Number((412-webMercator(0,2)[1]*205).toFixed(1)),412]);
assert.equal(JSON.stringify(subdivisionFixture),subdivisionBefore,'Boundary extraction preserves source polygons');
assert.deepEqual(worldDivisionBorders(geography,{type:'FeatureCollection',features:[{...leftUnit,geometry:{type:'MultiPolygon',coordinates:[leftUnit.geometry.coordinates,leftUnit.geometry.coordinates]}}]}),[],'Repeated rings within one unit do not invent state boundaries');
assert.deepEqual(worldDivisionBorders(geography,{type:'FeatureCollection',features:[leftUnit,{...rightUnit,properties:{adm0_a3:'BBB'}}]}),[],'A national edge never becomes a state boundary');
const malformedUnit=structuredClone(leftUnit);malformedUnit.geometry.coordinates[0][0][0]=NaN;
assert.throws(()=>worldDivisionBorders(geography,{type:'FeatureCollection',features:[malformedUnit]}),/Invalid admin-1 coordinate/);
for(const language of ['en','zh'])for(const dark of [false,true]){
 const svg=renderAtlas(geography,visits,{language,dark,overview:true,divisionBorders:internalBorders});
 assert.match(svg,/stroke-width="0.32" opacity="0.5" stroke-dasharray="3 2" pointer-events="none" aria-hidden="true"/,'Subdivision layer stays quiet and noninteractive');
 assert.ok(svg.indexOf('class="land"')<svg.indexOf('class="world-division-border"')&&svg.indexOf('class="world-division-border"')<svg.indexOf('class="place-pin"'),'Internal lines sit above land and below visit markers');
 assert.equal((svg.match(/class="place-pin"/g)??[]).length,visits.placeCount,'Borders never add or remove visits');
}

// Check the actual eight artifacts against their own displayed country geometry.
const shippedExplore=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/images/travel-history/explore.json'),'utf8')),visitedCodes=new Set(shippedExplore.places.map(place=>place.country));
for(const language of ['en','zh'])for(const dark of [false,true])for(const variant of ['overview','visited']){
 const svg=fs.readFileSync(path.join(__dirname,'../dist/images/travel-history/world-'+variant+'-'+language+(dark?'-dark':'')+'.svg'),'utf8');
 const labels=[...svg.matchAll(/data-country-label="([^"]+)" data-label-box="([^"]+)"[^>]*>([^<]+)<\/text>/g)];assert.ok(labels.length,'Do not replace the fitting rule with blanket removal');
 for(const [,code,rectangle]of labels){assert.ok(visitedCodes.has(code),'Unvisited countries have no visible context name');const [x,y,width,height]=rectangle.split(' ').map(Number),shape=shippedExplore.countries.find(country=>country.code===code);assert.ok(shape);assert.equal(countryLabelFits(shape.path,{x,y,width,height}),true,'Complete padded name must fit the shipped country polygon');}
 assert.equal((svg.match(/class="place-pin"/g)||[]).length,shippedExplore.places.length,'Keep every visit');
}

// Actual artwork must remain self-contained and shipped, but tests never embed its visits.
const summary = JSON.parse(fs.readFileSync(path.join(__dirname, '../dist/images/travel-history/summary.json'), 'utf8'));
assert.deepEqual(Object.keys(summary).sort(), ['continents', 'countries', 'places']);
assert.ok(Object.values(summary).every(value => Number.isSafeInteger(value) && value > 0));
assert.ok(summary.places >= summary.countries && summary.continents <= 7);
const shippedWorldFrame=JSON.parse(fs.readFileSync(path.join(__dirname,'../dist/images/travel-history/explore.json'),'utf8')).worldViewBox;
let markerGeometry, areaGeometry;
for (const language of ['en', 'zh']) for (const dark of [false, true]) {
  const file = 'world-visited-' + language + (dark ? '-dark' : '') + '.svg';
  const svg = fs.readFileSync(path.join(__dirname, '../dist/images/travel-history', file), 'utf8');
  assert.match(svg, /^<svg /);
  assert.match(svg, /Natural Earth 5\.1\.2/);
  assert.equal((svg.match(/class="place-pin"/g) ?? []).length, summary.places);
  assert.doesNotMatch(svg, /country-pin|class="visited"/);
  const identities = [...svg.matchAll(/class="place-pin" data-place="([^"]+)" data-region="([^"]+)"/g)].map(match => match[2]+'/'+match[1]);
  assert.equal(new Set(identities).size, summary.places);
  const markers = [...svg.matchAll(/<g class="place-pin"[^>]*data-point-x="([^"]+)" data-point-y="([^"]+)"/g)]
    .map((match, index) => [identities[index], Number(match[1]), Number(match[2])]);
  assert.equal(markers.length, summary.places);
  assert.ok(markers.every(([, x, y]) => Number.isFinite(x) && Number.isFinite(y) && x>=shippedWorldFrame[0] && x<=shippedWorldFrame[0]+shippedWorldFrame[2] && y>=shippedWorldFrame[1] && y<=shippedWorldFrame[1]+shippedWorldFrame[3]), 'Every marker is on the visible map');
  const fit=svg.match(/transform="translate\(([-0-9.e]+) ([-0-9.e]+)\) scale\(([-0-9.e]+)\) translate\(([-0-9.e]+) ([-0-9.e]+)\)"/);
  assert.ok(fit,'Legacy poster uniformly fits the same complete map into its panel');
  const [tx,ty,scale,dx,dy]=fit.slice(1).map(Number);
  assert.ok(markers.every(([,x,y])=>tx+scale*(x+dx)>=30&&tx+scale*(x+dx)<=1570&&ty+scale*(y+dy)>=45&&ty+scale*(y+dy)<=740),'Every fitted poster marker remains visible');
  if (markerGeometry) assert.deepEqual(markers, markerGeometry, 'Both languages and themes preserve identical place locations');
  else markerGeometry = markers;
  const areas = [...svg.matchAll(/<path class="visit-area" data-boundary-source="([^"]+)" d="([^"]+)"/g)].map(match => [match[1], match[2]]);
  if (areaGeometry) assert.deepEqual(areas, areaGeometry, 'Both languages and themes preserve identical regional boundaries');
  else areaGeometry = areas;
  assert.match(svg, /GeoNames, CC BY 4\.0/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)=|NaN|Infinity/);
  const divisionLayer=svg.match(/<path class="world-division-border"[^>]+\/>/g)??[];
  assert.ok(divisionLayer.length>0,'Current world artwork includes sourced state/province boundaries');
  assert.ok(Buffer.byteLength(svg.replace(/<path class="world-division-border"[^>]+\/>/g,''))<450_000,'Preserve the original base-artwork budget');
  assert.ok(Buffer.byteLength(divisionLayer.join(''))<300_000,'Bound the added global subdivision layer separately');
  assert.ok(Buffer.byteLength(svg)<750_000,'Keep combined vector artwork within the reviewed feature budget');
  assert.ok(require('node:zlib').gzipSync(svg).length<250_000,'Bound compressed transfer size too');
}
console.log('Travel atlas passed: deduplication, no invented countries, sourced place coordinates, no country shading, source-granularity boundaries, coordinate/conflict guards, projection, escaped offline SVGs and both languages/themes.');

// Exercise the actual country explorer with synthetic places and geometry.
const template = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const element = () => ({ addEventListener() {}, querySelectorAll: () => [], classList: { add() {}, toggle() {} } });
const context = vm.createContext({ document: { documentElement: { lang: 'en' }, getElementById: element, querySelectorAll: () => [], querySelector: element },
  URL, URLSearchParams, Intl, Date, AbortSignal, Map, window: { matchMedia: () => ({ matches: false }) }, localStorage: { getItem: () => null } });
vm.runInContext(template.match(/<script>\n([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);\s*$/, '\n'), context);
const explore = atlasExplore(geography, visits), frozen = JSON.stringify(explore);
assert.equal(explore.v,3);
const inside=(box,frame)=>box[0]>=frame[0]&&box[1]>=frame[1]&&box[2]<=frame[0]+frame[2]&&box[3]<=frame[1]+frame[3];
assert.ok(Math.abs(explore.worldViewBox[2]/explore.worldViewBox[3]-2)<1e-8);
assert.ok(explore.worldViewBox[2]*explore.worldViewBox[3]<1600*770*.8,'The synthetic focused frame removes the old empty world margins');
assert.ok(explore.places.every(p=>inside(p.area?.bounds??[...p.point,...p.point],explore.worldViewBox)));
// An outlying supplied place expands the frame instead of being clipped away.
const remote=structuredClone(explore.places);remote.push({point:[1550,750],area:null});
const remoteFrame=atlasWorldFrame(explore.countries,remote);
assert.ok(inside([1550,750,1550,750],remoteFrame));
assert.ok(remote.every(p=>inside(p.area?.bounds??[...p.point,...p.point],remoteFrame)));
for(const language of ['en','zh'])for(const dark of [false,true]){
 const overview=renderAtlas(geography,visits,{language,dark,overview:true}),poster=renderAtlas(geography,visits,{language,dark});
 assert.match(overview,/width="1600" height="800"/);
 assert.ok(overview.includes('viewBox="'+explore.worldViewBox.join(' ')+'"'));
 assert.doesNotMatch(overview,/class="compass"|Pacific Ocean|太平洋|countries &amp; regions|个国家及地区/);
 assert.match(poster,/width="1600" height="940" viewBox="0 0 1600 940"/);
 assert.deepEqual([...overview.matchAll(/<g class="place-pin"[^>]*>.*?<\/g>/g)].map(m=>m[0]),[...poster.matchAll(/<g class="place-pin"[^>]*>.*?<\/g>/g)].map(m=>m[0]),'Framing preserves every supplied point, area and identity exactly');
}
assert.equal(context.atlasExploreValid(explore), true);
assert.equal(context.atlasCountryView(explore, 'AAA').places.length, 2);
assert.equal(context.atlasCountryView(explore, 'BBB').places.length, 1);
assert.equal(context.atlasCountryView(explore, 'DDD'), null, 'Unvisited countries cannot invent a history');
assert.equal(context.atlasCountryView(explore, 'ZZZ'), null);
const focused = context.atlasCountryView(explore, 'AAA');
assert.ok(focused.places.every(place => place.point[0] >= focused.bounds[0] && place.point[0] <= focused.bounds[0] + focused.bounds[2]), 'Regional points beyond the main outline stay visible');
for (const language of ['en', 'zh-Hans']) {
  context.document.documentElement.lang = language;
  const markup = context.atlasCountryMarkup(explore, 'BBB');
  assert.match(markup, /Garden &lt;script&gt;/);
  assert.doesNotMatch(markup, /River &amp; Hill|<script/);
  assert.equal((markup.match(/class="atlas-place-dot"/g) ?? []).length, 1);
  assert.match(markup, /data-atlas-close/);
  assert.match(markup, /aria-pressed="false"/);
  assert.match(markup, /id="atlas-country-title"/);
}
// Geographic context is independent of completed visits and never reframes the focus.
const withContext=structuredClone(explore),[fx,fy,fw,fh]=context.atlasCountryView(explore,'AAA',0,false).bounds;
const rectangle=(code,x,y)=>({code,name:[code,code],bounds:[x,y,x+2,y+2],path:'M'+x+','+y+'L'+(x+2)+','+y+'L'+(x+2)+','+(y+2)+'L'+x+','+(y+2)+'Z'});
withContext.countries.push(rectangle('EEE',fx+1,fy+1),rectangle('FFF',fx+fw+20,fy+fh+20));
const contextBefore=JSON.stringify(withContext);
assert.equal(context.atlasExploreValid(withContext),true);
assert.equal(context.atlasCountryView(withContext,'EEE'),null,'Context land does not create a visited country');
assert.deepEqual(context.atlasCountryView(withContext,'AAA').bounds,focused.bounds,'Neighbours never zoom out the selected country');
for(const language of ['en','zh-Hans'])for(const theme of ['light','dark']){
 context.document.documentElement.lang=language;context.document.documentElement.dataset={theme};
 const markup=context.atlasCountryMarkup(withContext,'AAA',0);
 assert.match(markup,/<path class="atlas-country-context" aria-hidden="true" data-context-country="EEE"/,'Unvisited neighbours fill geographic context');
 assert.doesNotMatch(markup,/data-context-country="(?:AAA|FFF)"/,'Selected country and distant land are excluded from context');
 assert.ok(markup.indexOf('atlas-country-context')<markup.indexOf('atlas-country-land'),'Context is below the stronger selected outline');
 assert.equal((markup.match(/<button[^>]*data-atlas-place=/g)??[]).length,focused.places.length,'No neighbour place controls or visits');
 assert.equal((markup.match(/class="atlas-place-dot"/g)??[]).length,focused.places.filter(p=>!p.area).length);
 assert.ok(!markup.includes('data-atlas-country='),'Context land has no navigation/visit action');
}
assert.equal(JSON.stringify(withContext),contextBefore,'Context rendering preserves all history and geometry');
// A far-off island must not shrink the mainland to a tiny speck.
const scattered={v:3,worldViewBox:[-20,-20,1600,800],countries:[{code:'AAA',name:['Example country','示例国家'],path:'M0,0L100,0L100,80L0,80ZM800,20L820,20L820,40L800,40Z',bounds:[0,0,820,80]}],places:[
 {country:'AAA',name:'Mainland city',kind:'locality',point:[30,40],area:null},
 {country:'AAA',name:'Remote island',kind:'locality',point:[810,30],area:null}
]};
const scatteredBefore=JSON.stringify(scattered);
assert.equal(context.atlasExploreValid(scattered),true);
const full=context.atlasCountryView(scattered,'AAA'),main=context.atlasCountryView(scattered,'AAA',0,false),island=context.atlasCountryView(scattered,'AAA',1,false);
assert.ok(main.bounds[2]<full.bounds[2]/4,'Mainland uses the map instead of fitting remote islands');
assert.ok(inside([0,0,100,80],main.bounds),'Mainland remains fully visible');
assert.ok(inside([800,20,820,40],island.bounds),'Selecting a remote place focuses its actual island');
assert.ok(scattered.places.every(p=>inside([...p.point,...p.point],full.bounds)),'All areas retains every place');
for(const lang of ['en','zh-Hans']){
 context.document.documentElement.lang=lang;
 const openingMarkup=context.atlasCountryMarkup(scattered,'AAA'),focusedMarkup=context.atlasCountryMarkup(scattered,'AAA',0),allMarkup=context.atlasCountryMarkup(scattered,'AAA',0,true);
 assert.ok(openingMarkup.includes('viewBox="'+full.bounds.join(' ')+'"'),'Opening a country includes visited detached regions');
 assert.doesNotMatch(openingMarkup,/class="atlas-frame-note"|aria-pressed="true"|class="atlas-place-active"/,'Opening view includes every visit without choosing the first place');
 assert.ok(focusedMarkup.includes('viewBox="'+main.bounds.join(' ')+'"'));
 assert.ok(allMarkup.includes('viewBox="'+full.bounds.join(' ')+'"'));
 assert.doesNotMatch(focusedMarkup,/data-atlas-frame=|Focused map|All areas|聚焦地图|全部区域/,'Framing controls are absent in both languages');
 assert.doesNotMatch(allMarkup,/data-atlas-frame=/);
 assert.equal((focusedMarkup.match(/<button[^>]*data-atlas-place=/g)??[]).length,2,'Every place stays reachable');
 assert.match(focusedMarkup,/atlas-frame-note/,'Focused view discloses offscreen places');
 assert.doesNotMatch(allMarkup,/class="atlas-frame-note"/,'Complete view has no offscreen-place warning');
}
assert.equal(JSON.stringify(scattered),scatteredBefore,'Framing does not change history');
// Remote unvisited land stays out of the initial frame; visited regions stay in.
const remoteCountry=structuredClone(scattered);
remoteCountry.countries[0].path+='M1400,400L1410,400L1410,410L1400,410Z';
remoteCountry.countries[0].bounds=[0,0,1410,410];
const openingView=context.atlasCountryView(remoteCountry,'AAA',null,false);
assert.deepEqual(openingView.bounds,full.bounds,'Unvisited distant islands do not expand the opening frame');
remoteCountry.places[1]={...remoteCountry.places[1],kind:'region',display:'point',area:{path:'M800,20L820,20L820,40L800,40Z',bounds:[800,20,820,40],source:'https://example.org/region',level:'state'}};
const pointOpening=context.atlasCountryView(remoteCountry,'AAA',null,false);
assert.ok(remoteCountry.places.every(p=>inside([...p.point,...p.point],pointOpening.bounds)),'A point-displayed detached state remains visible with its country');
assert.equal(pointOpening.places[1].area,null,'Detached-state visibility does not restore its shading');


assert.match(template,/\.atlas-country-land\{[^}]*stroke:var\(--primary\);stroke-width:2;/);
assert.match(template,/\.atlas-country-context\{[^}]*stroke-width:\.75;[^}]*pointer-events:none/);
assert.match(template,/\.atlas-country-map\{[^}]*overflow:hidden;border-radius:inherit/,'Clip context at the rounded map viewport');
assert.match(context.atlasCountryMarkup(explore, 'AAA', 1), /data-atlas-place="1" aria-pressed="true"/);
assert.match(context.atlasCountryMarkup(explore, 'AAA', 1), /class="atlas-visit-area is-selected"/);
for(const lang of ['en','zh-Hans']){
 context.document.documentElement.lang=lang;
 const areaMarkup=context.atlasCountryMarkup(explore,'AAA',1);
 assert.match(areaMarkup,/>Example island<\/button>/,'Place controls use the supplied name without a type suffix');
 assert.doesNotMatch(areaMarkup,/>Example island · /);
 assert.match(areaMarkup,/class="atlas-visit-area is-selected"/,'Clean labels retain the supplied regional boundary');
}

assert.equal((context.atlasCountryMarkup(explore, 'AAA').match(/class="atlas-place-dot"/g)??[]).length, 1);
assert.doesNotMatch(context.atlasCountryMarkup(explore, 'AAA', 1), /class="atlas-place-active"/, 'Regional entries highlight their boundary, not an invented city dot');
for (const mutate of [data => data.places[0].country = 'ZZZ', data => data.places[0].point[0] = NaN,
  data => data.countries[0].path = '<script>', data => data.places.push(data.places[0]),
  data => data.countries[0].unexpected = true, data => data.places[0].point.push(0),
  data => data.places[1].area = null, data => data.places[0].area = data.places[1].area,
  data => data.places[1].area.path = '<script>', data => data.places[1].area.unexpected = true,
  data => data.places[1].area.level = 'country', data => data.v = 2,
  data => delete data.worldViewBox, data => data.worldViewBox[2]=0,
  data => data.worldViewBox[0]=NaN, data => data.worldViewBox[2]*=2,
  data => {data.worldViewBox[0]=2500;}, data => data.worldViewBox.push(0)]) {
  const invalid = structuredClone(explore); mutate(invalid); assert.equal(context.atlasExploreValid(invalid), false);
}

// Explicit owner marker preferences preserve regional provenance without shading.
const pointInput=tsv.trimEnd().split('\n').map((line,index)=>line+'\t'+(index===0?'Map display':line.startsWith('Example island\t')?'point':'')).join('\n');
const pointVisits=withVisitAreas(parseVisits(pointInput,geography),geography,boundaries),pointExplore=atlasExplore(geography,pointVisits);
assert.equal(pointExplore.places[1].display,'point');
assert.equal(pointExplore.places[1].kind,'region','A marker preference does not invent a city');
assert.ok(pointExplore.places[1].area.path,'Keep the original sourced boundary');
assert.equal(context.atlasExploreValid(pointExplore),true);
assert.equal(context.atlasPlaceArea(pointExplore.places[1]),null);
for(const language of ['en','zh'])for(const dark of [false,true]){
 const svg=renderAtlas(geography,pointVisits,{language,dark});
 assert.doesNotMatch(svg,/class="visit-area"/,'Point overrides apply to all static artwork');
 assert.equal((svg.match(/class="place-pin"/g)??[]).length,visits.placeCount);
}
const pointMarkup=context.atlasCountryMarkup(pointExplore,'AAA',1);
assert.equal((pointMarkup.match(/class="atlas-place-dot"/g)??[]).length,2,'Regional marker uses the normal dot');
assert.doesNotMatch(pointMarkup,/class="atlas-visit-area/,'Popup omits shading for point preference');
assert.match(pointMarkup,/class="atlas-place-active"/,'Selected regional marker uses the normal selection ring');
assert.throws(()=>withVisitAreas(parseVisits(pointInput,geography),geography),/Missing boundary/,'Marker preference cannot bypass provenance');
for(const mutate of [d=>d.places[1].display='area',d=>d.places[1].display=true,d=>d.places[1].area=null,d=>d.places[0].display='point',d=>d.places[1].extra='point']){
 const invalid=structuredClone(pointExplore);mutate(invalid);assert.equal(context.atlasExploreValid(invalid),false);
}
assert.throws(()=>parseVisits(pointInput.replace('\tpoint','\tunknown'),geography),/Invalid map display/);
assert.equal(JSON.stringify(explore), frozen, 'Drill-down never mutates completed history');
const events = new Map(); let shown = 0, removed = 0, restoredFocus = 0, appended = 0, controlFocus = 0;
const popup = { innerHTML: '', setAttribute(key, value) { assert.equal(key, 'aria-labelledby'); assert.equal(value, 'atlas-country-title'); },
  addEventListener(event, callback) { events.set(event, callback); }, showModal() { shown++; }, remove() { removed++; },
  close() { events.get('close')(); }, querySelector() { return { focus() { controlFocus++; } }; } };
context.document = { documentElement: { lang: 'en' }, activeElement: { isConnected: true, focus() { restoredFocus++; } },
  createElement(tag) { assert.equal(tag, 'dialog'); return popup; }, body: { append(element) { assert.equal(element, popup); appended++; } } };
context.openAtlasCountry(explore, 'AAA');
assert.equal(shown, 1); assert.equal(appended, 1); assert.equal(controlFocus, 1);
events.get('click')({ target: { closest: selector => selector === '[data-atlas-place]' ? { dataset: { atlasPlace: '1' } } : null } });
assert.match(popup.innerHTML, /data-atlas-place="1" aria-pressed="true"/);
assert.equal(controlFocus, 2, 'Place selection retains focus after updating the marker');
const selectedRegionView=context.atlasCountryView(explore,'AAA',1,false);
assert.ok(popup.innerHTML.includes('viewBox="'+selectedRegionView.bounds.join(' ')+'"'),'Selecting a remote region automatically fits its complete sourced area');
assert.ok(inside(explore.places[1].area.bounds,selectedRegionView.bounds),'Complete selected regional boundary stays reachable without an extent toggle');
assert.doesNotMatch(popup.innerHTML,/data-atlas-frame=/);
events.get('click')({target:{closest:selector=>selector==='[data-atlas-place]'?{dataset:{atlasPlace:'0'}}:null}});
const mainAgain=context.atlasCountryView(explore,'AAA',0,false);
assert.ok(popup.innerHTML.includes('viewBox="'+mainAgain.bounds.join(' ')+'"'),'Selecting a mainland place restores readable mainland framing automatically');
assert.match(popup.innerHTML,/data-atlas-place="0" aria-pressed="true"/);
assert.equal(controlFocus,3,'Automatic framing keeps focus on the selected place');

events.get('click')({ target: { closest: selector => selector === '[data-atlas-close]' ? {} : null } });
assert.equal(removed, 1); assert.equal(restoredFocus, 1, 'Closing restores focus to the map or picker');
context.openAtlasCountry(explore, 'DDD'); assert.equal(shown, 1, 'Unknown/unvisited countries do not open an empty dialog');
// Country detail geography uses one conventional north-up projection for land,
// neighbours, boundaries and pins; the world overview uses Web Mercator.
const divisionFeature=structuredClone(geography.features[0]);divisionFeature.properties={adm0_a3:'AAA',name:'West district',name_en:'West district',name_zh:'西区'};
const detailed=atlasExplore(geography,visits,{areas:boundaries,divisions:{features:[divisionFeature]}}),detailBefore=JSON.stringify(detailed);
assert.equal(context.atlasExploreValid(detailed),true);
const localMap=context.atlasCountryMapData(detailed,'AAA');
assert.equal(context.atlasCountryMapData(detailed,'AAA'),localMap,'Cache projections without rewriting source data');
assert.equal(localMap.places.length,detailed.places.length);
assert.equal(localMap.countries.find(c=>c.code==='AAA').divisions.length,1);
const rectangleGeo=structuredClone(detailed);rectangleGeo.countries[0].geography.path='M0,0L10,0L10,10L0,10Z';
rectangleGeo.countries[0].geography.bounds=[0,0,10,10];
rectangleGeo.places[0].geography.point=[2,8];rectangleGeo.places[1].geography.point=[2,2];rectangleGeo.places[2].geography.point=[8,8];
const northUp=context.atlasCountryMapData(rectangleGeo,'AAA');
assert.equal(northUp.places[0].point[0],northUp.places[1].point[0],'Same longitude stays vertically aligned');
assert.equal(northUp.places[0].point[1],northUp.places[2].point[1],'Same latitude stays horizontally aligned');
assert.ok(northUp.places[0].point[1]<northUp.places[1].point[1],'North is always up');
for(const language of ['en','zh-Hans']){
 context.document.documentElement.lang=language;
 const markup=context.atlasCountryMarkup(detailed,'AAA');
 assert.match(markup,/class="atlas-division-border"/);
 assert.match(markup,/class="atlas-division-label" hidden aria-hidden="true" data-region-width="[0-9.]+" data-region-height="[0-9.]+"/,'Both languages defer region names until measured layout');
 assert.ok(markup.includes(language==='en'?'West district':'西区'));
 assert.equal((markup.match(/<button[^>]*data-atlas-place=/g)??[]).length,2);
}
for(const mutate of [d=>delete d.countries[0].geography,d=>d.places[0].geography.point[0]=181,d=>d.places[0].geography.extra=true,d=>d.countries[0].geography.divisions[0].name=['only one'],d=>d.countries[0].geography.path='<script>',d=>d.places[1].geography.area=null]){
 const bad=structuredClone(detailed);mutate(bad);assert.equal(context.atlasExploreValid(bad),false,'Detailed geography remains strictly validated');
}
assert.equal(JSON.stringify(detailed),detailBefore,'Projection retains all source points and geometry');
const shipped = JSON.parse(fs.readFileSync(path.join(__dirname, '../dist/images/travel-history/explore.json'), 'utf8'));
assert.equal(context.atlasExploreValid(shipped), true);
assert.ok(Buffer.byteLength(JSON.stringify(shipped))<3000000,'Keep deferred country geometry within its reviewed size budget');
assert.ok(shipped.countries.every(c=>c.geography),'Current atlas prepares north-up detail for every country');
const panelScale=Math.min(1540/shipped.worldViewBox[2],695/shipped.worldViewBox[3]);
for(const place of shipped.places){
 const b=place.area?.bounds??[...place.point,...place.point];
 assert.ok(inside(b,shipped.worldViewBox),'Full sourced visit boundary stays inside focused Mercator frame');
 const left=800-shipped.worldViewBox[2]*panelScale/2+(b[0]-shipped.worldViewBox[0])*panelScale,right=800-shipped.worldViewBox[2]*panelScale/2+(b[2]-shipped.worldViewBox[0])*panelScale;
 const top=392.5-shipped.worldViewBox[3]*panelScale/2+(b[1]-shipped.worldViewBox[1])*panelScale,bottom=392.5-shipped.worldViewBox[3]*panelScale/2+(b[3]-shipped.worldViewBox[1])*panelScale;
 assert.ok(left>=30&&right<=1570&&top>=45&&bottom<=740,'Complete regional boundaries also fit the legacy poster panel');
}
assert.equal(shipped.places.length, summary.places);
assert.equal(new Set(shipped.places.map(place => place.country)).size, summary.countries);
for(const code of new Set(shipped.places.map(place=>place.country))){
 const projected=context.atlasCountryMapData(shipped,code),opening=context.atlasCountryView(projected,code,null,false);
 assert.ok(opening.places.every(place=>inside(place.area?.bounds??[...place.point,...place.point],opening.bounds)),'Opening any shipped country includes all its recorded visits, including detached point-display regions');
}

for(const language of ['en','zh'])for(const dark of [false,true]){
 const svg=fs.readFileSync(path.join(__dirname,'../dist/images/travel-history/world-overview-'+language+(dark?'-dark':'')+'.svg'),'utf8');
 assert.ok(svg.includes('viewBox="'+shipped.worldViewBox.join(' ')+'"'));
 assert.match(svg,/width="1600" height="800"/);
 assert.equal((svg.match(/class="place-pin"/g)??[]).length,summary.places);
 for(const label of svg.matchAll(/<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)">([^<]+)<\/text>/g)){
  const width=(language==='zh'?label[4].length*Number(label[3]):label[4].length*Number(label[3])*.53)+12;
  assert.ok(Number(label[1])-width/2>=shipped.worldViewBox[0]+11.8&&Number(label[1])+width/2<=shipped.worldViewBox[0]+shipped.worldViewBox[2]-11.8,'Context labels retain an inset at the focused frame edges');
 }
 assert.ok(shipped.places.every(p=>inside(p.area?.bounds??[...p.point,...p.point],shipped.worldViewBox)),'All current cities, landmarks and complete region boundaries remain inside the overview');
}
assert.match(template,/\.atlas-art\{[^}]*aspect-ratio:2\/1/);
assert.match(template,/\.atlas-art img\{[^}]*object-fit:contain/);
for (const place of shipped.places) {
  const view = context.atlasCountryView(shipped, place.country);
  assert.ok(place.point[0] >= view.bounds[0] && place.point[0] <= view.bounds[0] + view.bounds[2] &&
    place.point[1] >= view.bounds[1] && place.point[1] <= view.bounds[1] + view.bounds[3]);
}
console.log('Country explorer passed: place-only filtering, complete focus bounds, bilingual escaped markup, immutable history and strict display-data validation. Browser interaction remains separate.');

// Explicit city, state and country records must retain their supplied scope.
assert.throws(() => withVisitAreas(parseVisits(tsv, geography), geography), /Missing boundary/);
const onlyCity = withVisitAreas(parseVisits(header+'River & Hill\tExample A\t1\t0.5\thttps://www.geonames.org/100\tlocality', geography), geography);
assert.equal(onlyCity.places[0].area, null);
assert.doesNotMatch(renderAtlas(geography, onlyCity), /class="visit-area"/);
const cityInRegion = withVisitAreas(parseVisits(tsv+'Harbour Town\tExample A\t1\t30.5\thttps://www.geonames.org/300\tlocality', geography), geography, boundaries);
assert.equal(cityInRegion.places.length, visits.places.length + 1, 'An explicitly supplied city and region remain distinct records');
assert.equal(cityInRegion.places.at(-1).area, null, 'A city inside a supplied region still has only a city pin');
const wholeCountry = withVisitAreas(parseVisits(header+'Example A\tExample A\t1\t0.5\thttps://www.geonames.org/100\tcountry', geography), geography);
assert.equal(wholeCountry.places[0].area.level, 'country');
assert.equal(context.atlasExploreValid(atlasExplore(geography, wholeCountry)), true);
assert.equal((renderAtlas(geography, wholeCountry).match(/class="visit-area"/g)??[]).length, 1);
assert.equal(explore.places[1].area.level, 'island');
assert.throws(() => withVisitAreas(parseVisits(tsv, geography), geography, {type:'FeatureCollection',features:[areaFeature,areaFeature]}), /Duplicate/);
for (const place of shipped.places) {
  if (place.kind === 'region' || place.kind === 'country') assert.ok(place.area && place.area.path && place.area.source);
  else assert.equal(place.area, null, 'A locality never inherits its state or country fill');
}
console.log('Visit granularity passed: explicit regions/countries shade their sourced boundary; cities remain pins; missing/duplicate boundaries block generation.');

// Image geometry and country hit targets must use the same focused viewBox.
async function checkOverviewHits(){
 const overlays=[{innerHTML:'',addEventListener(){}}],controls={innerHTML:'',hidden:true,querySelector:()=>({addEventListener(){}})};
 const stamps={innerHTML:'',hidden:true,addEventListener(){}},classes=new Set(['travel-passport']);
 const root={isConnected:true,classList:{contains:name=>classes.has(name),add:name=>classes.add(name)},querySelector:selector=>selector==='.passport-stamps'?stamps:controls,querySelectorAll:selector=>selector==='.atlas-overlay'?overlays:[]};
 context.document.documentElement.lang='en';vm.runInContext('panel',context).querySelector=()=>root;context.fetch=async url=>{assert.equal(url,'/images/travel-history/explore.json?v=alaska-point-20261202','Overlay geometry uses the same cache revision as the north-up artwork');return {ok:true,json:async()=>explore};};
 await context.mountAtlasExplore();
 assert.ok(overlays[0].innerHTML.includes('viewBox="'+explore.worldViewBox.join(' ')+'"'),'Clicks stay aligned with the visible map after framing');
 assert.equal(controls.hidden,false);
 assert.equal(stamps.hidden,false);
 assert.equal((stamps.innerHTML.match(/data-passport-country=/g)||[]).length,new Set(explore.places.map(p=>p.country)).size,'Only recorded visited countries get passport stamps');
 assert.ok(classes.has('passport-map-ready'));
 assert.equal((overlays[0].innerHTML.match(/class="passport-land"/g)||[]).length,explore.countries.length,'Retain every source country as map context');
 assert.equal((overlays[0].innerHTML.match(/class="passport-pin"/g)||[]).length,explore.places.filter(p=>!context.atlasPlaceArea(p)).length,'Only point-level visits become pins');
 assert.equal((overlays[0].innerHTML.match(/class="passport-visit-area"/g)||[]).length,explore.places.filter(p=>context.atlasPlaceArea(p)).length,'Only supplied region boundaries are shaded');
 assert.doesNotMatch(overlays[0].innerHTML,/flight-path|passport-route|NaN|Infinity/,'No invented historical flights');
 assert.equal(JSON.stringify(explore),frozen,'Passport styling never modifies the supplied history');
 console.log('World overview: tighter proportional frame, all visit extents, complete full-size fallback, both languages/themes and aligned country hit targets passed.');
}


// Full size opens the same focused geography, never the old ocean-heavy poster.
for(const language of ['en','zh-Hans']){
 context.document.documentElement.lang=language;
 const markup=context.travelAtlas();
 assert.doesNotMatch(markup,/world-visited-/,'Do not send Full size back to the old poster margins');
 for(const dark of [false,true]){
  const code=language==='en'?'en':'zh',asset='/images/travel-history/world-overview-'+code+(dark?'-dark':'')+'.svg?v=alaska-point-20261202';
  assert.ok(markup.includes('href="'+asset+'"')&&markup.includes('src="'+asset+'"'),'Link and preview use the exact same cropped artwork');
 }
}
const visitLeft=Math.min(...shipped.places.map(p=>p.area?.bounds[0]??p.point[0]));
assert.ok(visitLeft-shipped.worldViewBox[0]<9,'Current flat world map has no broad left ocean margin beyond its westernmost complete recorded region');
for(const place of shipped.places){
 const raw=place.geography.point,[px,py]=webMercator(...raw);
 assert.ok(Math.abs(place.point[0]-(800+px*205))<.006&&Math.abs(place.point[1]-(412-py*205))<.006,'Every shipped marker uses the same rectangular world projection as its geography');
}

const tightWorld=atlasWorldFrame([{bounds:[0,0,300,100]}],[{point:[0,0],area:null},{point:[300,100],area:null}]);
assert.ok(tightWorld[0]>=-8.01&&tightWorld[0]+tightWorld[2]<=308.01,'Wide maps add only the small preservation inset');

// Readable place names are laid out in screen pixels, not projected units.
// Fixture labels have invented measured dimensions, never personal records.
const labelEntries=[
 {index:0,x:90,y:80,width:76,height:24,selected:true},
 {index:1,x:180,y:105,width:65,height:24,selected:false},
 {index:2,x:182,y:107,width:90,height:24,selected:false},
 {index:3,x:275,y:170,width:95,height:24,selected:false},
 {index:4,x:20,y:180,width:60,height:24,selected:false}
];
const intersect=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
for(const [w,h] of [[320,200],[800,500]]){
 const entries=labelEntries.map(e=>({...e,x:e.x*w/320,y:e.y*h/200}));
 const positions=context.atlasPlaceLabelLayout(entries,w,h);
 assert.ok(positions.some(p=>p.index===0),'Selected place is always named');
 assert.ok(positions.length>1,'More than the selected place is named when space allows');
 for(const p of positions){
  assert.ok(p.x>=6&&p.y>=6&&p.x+p.width<=w-6&&p.y+p.height<=h-6,'Labels stay inset inside the map');
  assert.ok(!positions.some(q=>q!==p&&intersect(p,q)),'Visible names never overlap');
  assert.ok(!entries.some(e=>intersect(p,{x:e.x-5,y:e.y-5,width:10,height:10})),'Labels leave dots visible');
 }
 assert.equal(JSON.stringify(positions),JSON.stringify(context.atlasPlaceLabelLayout(entries,w,h)),'Stable layout for unchanged geometry');
}
const dense=Array.from({length:30},(_,index)=>({index,x:150,y:90,width:100,height:26,selected:index===0}));
const denseLayout=context.atlasPlaceLabelLayout(dense,320,200);
assert.ok(denseLayout.length<dense.length&&denseLayout.some(p=>p.index===0),'Crowded labels yield to the selected place without removing any source point');
const preferred=structuredClone(explore);preferred.places[1].labelPriority=1;
assert.equal(context.atlasExploreValid(preferred),true);
for(const value of [0,10,1.5,'1',null]){const bad=structuredClone(preferred);bad.places[1].labelPriority=value;assert.equal(context.atlasExploreValid(bad),false,'Reject malformed label preference');}
const priorityInput=header.trimEnd()+'\tLabel priority\n'+tsv.split('\n')[2]+'\t1\n';
const priorityVisits=parseVisits(priorityInput,geography);
assert.equal(priorityVisits.places[0].labelPriority,1);
assert.equal(atlasExplore(geography,priorityVisits).places[0].labelPriority,1,'Prepared priority survives generation');
assert.throws(()=>parseVisits(priorityInput.replace(/\t1\n$/,'\t0\n'),geography),/Invalid label priority/);
const rankedLabels=structuredClone(explore);
rankedLabels.places.push({...rankedLabels.places[0],name:'Preferred example',labelPriority:1});
const rankedMarkup=context.atlasCountryMarkup(rankedLabels,'AAA',0,true);
assert.ok(rankedMarkup.indexOf('data-atlas-label="0"')<rankedMarkup.indexOf('data-atlas-label="2"')&&rankedMarkup.indexOf('data-atlas-label="2"')<rankedMarkup.indexOf('data-atlas-label="1"'),'Prepared major-place preference wins over unselected source order');
// Exercise measured DOM layout and a second pass after viewport resizing.
const labelNodes=labelEntries.map(e=>({dataset:{x:String(e.x/320),y:String(e.y/200),selected:String(e.selected)},offsetWidth:e.width,offsetHeight:e.height,hidden:true,style:{}}));
const fakeMap={clientWidth:320,clientHeight:200,querySelectorAll:selector=>selector==='[data-atlas-label]'?labelNodes:[],getBoundingClientRect:()=>({left:0,top:0})};
const fakeRoot={querySelector:()=>fakeMap};
context.atlasLayoutPlaceLabels(fakeRoot);
assert.ok(labelNodes.filter(n=>!n.hidden).length>1,'Shipped DOM layout reveals multiple labels');
const oldLeft=labelNodes[0].style.left;fakeMap.clientWidth=800;fakeMap.clientHeight=500;context.atlasLayoutPlaceLabels(fakeRoot);
assert.notEqual(labelNodes[0].style.left,oldLeft,'Reflow uses the current viewport dimensions');
// Background region names must not overlap each other, even with no nearby
// visited dot. Tiny territory names yield instead of spilling across states.
const divisionMap={clientWidth:320,clientHeight:200,getBoundingClientRect:()=>({left:0,top:0})};
const visitedNode={dataset:{x:'.25',y:'.4',selected:'true'},offsetWidth:65,offsetHeight:24,hidden:true,style:{}};
const regionPaths=new Map();
const regionNode=(x,y,w,h,regionWidth=.5,regionHeight=.3)=>{const id=String(regionPaths.size),left=x-regionWidth*160,right=x+regionWidth*160,top=y-regionHeight*100,bottom=y+regionHeight*100;regionPaths.set(id,'M'+left+','+top+'L'+right+','+top+'L'+right+','+bottom+'L'+left+','+bottom+'Z');return {hidden:true,style:{},dataset:{regionId:id,regionWidth:String(regionWidth),regionHeight:String(regionHeight)},getBoundingClientRect(){return {left:x/320*divisionMap.clientWidth-w/2,top:y/200*divisionMap.clientHeight-h/2,width:w,height:h};}};};
divisionMap.querySelector=selector=>selector==='.atlas-country-map'?{getAttribute:()=> '0 0 320 200',getBoundingClientRect:()=>({left:0,top:0,width:divisionMap.clientWidth,height:divisionMap.clientHeight})}:{getAttribute:()=>regionPaths.get(selector.match(/data-region-id="([^"]+)"/)?.[1])??''};
const majorRegion=regionNode(200,120,100,20,.75,.65),overlappingRegion=regionNode(205,123,100,20,.75,.65),tinyTerritory=regionNode(290,175,140,20,.02,.02),edgeRegion=regionNode(5,175,80,20),dotConflict=regionNode(80,80,90,20);
const regionNodes=[majorRegion,overlappingRegion,tinyTerritory,edgeRegion,dotConflict];
divisionMap.querySelectorAll=selector=>selector==='[data-atlas-label]'?[visitedNode]:selector==='.atlas-division-label'?regionNodes:[];
for(const [width,height] of [[320,200],[800,500]]){
 divisionMap.clientWidth=width;divisionMap.clientHeight=height;
 context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
 assert.equal(majorRegion.hidden,false,'A large region keeps its readable name');
 assert.equal(overlappingRegion.hidden,true,'Overlapping region names yield to the earlier larger region');
 assert.equal(tinyTerritory.hidden,true,'Tiny regions cannot spill a long name over neighbouring states');
 assert.equal(edgeRegion.hidden,true,'Region names remain inside the map frame');
 assert.equal(dotConflict.hidden,true,'Region names yield to visited dots and place labels');
}
// Bounding-box size alone does not establish that a name fits the state.
const regionRectangle='M0,0L100,0L100,100L0,100Z';
assert.equal(context.atlasRegionLabelFits(regionRectangle,{x:10,y:10,width:80,height:20}),true);
assert.equal(context.atlasRegionLabelFits(regionRectangle,{x:70,y:10,width:40,height:20}),false,'Text cannot cross the region boundary');
assert.equal(context.atlasRegionLabelFits('M0,0L100,0L0,100Z',{x:60,y:60,width:20,height:20}),false,'A large bounding box does not make a narrow state big enough');
assert.equal(context.atlasRegionLabelFits(regionRectangle+'M40,40L60,40L60,60L40,60Z',{x:20,y:20,width:60,height:60}),false,'An interior hole cannot sit under the label');
assert.equal(context.atlasRegionLabelFits('M0,0L100,0L100,100L60,100L60,40L40,40L40,100L0,100Z',{x:20,y:60,width:60,height:20}),false,'All four corners inside is insufficient when a concavity crosses the label');
assert.equal(context.atlasRegionLabelFits(regionRectangle+'M200,0L300,0L300,100L200,100Z',{x:110,y:20,width:60,height:20}),false,'Labels cannot occupy gaps between islands');
assert.equal(context.atlasRegionLabelFits('',{x:10,y:10,width:20,height:20}),false);
const boundaryConflict=regionNode(200,120,100,20);regionPaths.set(boundaryConflict.dataset.regionId,'M0,0L320,0L0,200Z');
divisionMap.querySelectorAll=selector=>selector==='.atlas-division-label'?[boundaryConflict]:[];
context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(boundaryConflict.hidden,true,'Actual DOM layout hides a name outside the sourced polygon despite a large bounding box');
assert.match(template,/\.atlas-division-label\{[^}]*white-space:nowrap/,'State names stay at readable type size on one line');
// A name that technically fits must still have broad interior breathing room.
const tightName=regionNode(160,100,70,20,.25,.2);
divisionMap.querySelectorAll=selector=>selector==='.atlas-division-label'?[tightName]:[];
divisionMap.clientWidth=320;divisionMap.clientHeight=200;
context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(tightName.hidden,true,'A barely-contained province name is hidden even without collisions');
// Keep the background sparse, even when several province names could fit.
const openRegions=[60,160,260].map(x=>regionNode(x,100,25,12,.28,.6));
divisionMap.querySelectorAll=selector=>selector==='.atlas-division-label'?openRegions:[];
context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.deepEqual(openRegions.map(region=>region.hidden),[false,false,true],'At most two broad, comfortable region names appear');
const offCentreRegion=regionNode(200,120,30,12,.75,.6);
regionPaths.set(offCentreRegion.dataset.regionId,'M0,0L320,0L320,50L190,50L190,200L0,200Z');
divisionMap.querySelectorAll=selector=>selector==='.atlas-division-label'?[offCentreRegion]:[];
context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(offCentreRegion.hidden,false,'A broad interior may retain its region name');
assert.ok(parseFloat(offCentreRegion.style.left)<200,'Move the anchor into the broad interior instead of leaving it at the irregular bounding-box centre');
// Small translated names cannot make a thin/dispersed province look spacious.
const dispersedName=regionNode(160,100,10,8,200/320,1);
regionPaths.set(dispersedName.dataset.regionId,'M125,65L195,65L195,135L125,135Z M60,0L61,0L61,1L60,1Z M259,199L260,199L260,200L259,200Z');
divisionMap.querySelectorAll=selector=>selector==='.atlas-division-label'?[dispersedName]:[];
context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(dispersedName.hidden,true,'A short language variant does not qualify a narrow or dispersed state for a name');
// A region label can return when a larger view provides enough geographic room.
const responsiveRegion=regionNode(240,150,70,20,.22,.2);
divisionMap.querySelectorAll=selector=>selector==='[data-atlas-label]'?[]:selector==='.atlas-division-label'?[responsiveRegion]:[];
divisionMap.clientWidth=320;divisionMap.clientHeight=200;context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(responsiveRegion.hidden,true);
divisionMap.clientWidth=800;divisionMap.clientHeight=500;context.atlasLayoutPlaceLabels({querySelector:()=>divisionMap});
assert.equal(responsiveRegion.hidden,false,'Wider views reconsider previously hidden region names');

for(const lang of ['en','zh-Hans']){
 context.document.documentElement.lang=lang;
 const markup=context.atlasCountryMarkup(preferred,'AAA',0,true);
 assert.equal((markup.match(/data-atlas-label=/g)??[]).length,2,'Every in-frame visited place remains a label candidate');
 assert.ok(markup.indexOf('data-selected="true"')<markup.indexOf('data-selected="false"'),'Selected label has first collision priority');
}
assert.match(template,/observer\?\.disconnect\(\)/,'Closing disconnects responsive layout observer');
console.log('Country labels: measured phone/desktop layout, collision and dot avoidance, selected priority, dense fallback, responsive reflow, source label preferences and strict validation passed. Browser QA remains separate.');

// Zoom the artwork and its clickable overlay as one clipped plane.
const zoomView=()=>{
 const events=new Map(),plane={style:{}},buttons=Object.fromEntries(['in','out','reset'].map(key=>[key,{dataset:{atlasZoom:key},disabled:false}]));
 return {events,plane,buttons,dataset:{},clientWidth:400,clientHeight:200,captured:null,
  querySelector:selector=>selector==='.atlas-world-plane'?plane:buttons[selector.match(/data-atlas-zoom="([^"]+)"/)?.[1]],
  addEventListener:(type,handler)=>events.set(type,handler),setPointerCapture(id){this.captured=id;},hasPointerCapture(id){return this.captured===id;},releasePointerCapture(){this.captured=null;}};
};
const worldViews=[zoomView(),zoomView()],worldRoot={querySelectorAll:()=>worldViews};
context.mountAtlasZoom(worldRoot);
const zoomState=()=>JSON.parse(vm.runInContext('JSON.stringify(atlasWorldZoom)',context));
const zoomEvent=(extra={})=>({detail:1,target:{closest:()=>null},preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...extra});
const pressZoom=action=>worldViews[0].events.get('click')(zoomEvent({target:{closest:selector=>selector==='[data-atlas-zoom]'?worldViews[0].buttons[action]:null}}));
assert.equal(worldViews[0].buttons.out.disabled,true);
pressZoom('in');assert.equal(zoomState().zoom,1.5);
assert.equal(worldViews[0].plane.style.transform,worldViews[1].plane.style.transform,'Light/dark maps share their zoom and centre');
for(let i=0;i<20;i++)pressZoom('in');assert.equal(zoomState().zoom,6);assert.equal(worldViews[0].buttons.in.disabled,true);
for(let i=0;i<20;i++)pressZoom('out');assert.deepEqual(zoomState(),{zoom:1,cx:.5,cy:.5},'Zoom-out stops at the complete world frame');
pressZoom('in');pressZoom('in');
const view=worldViews[0];
view.events.get('pointerdown')(zoomEvent({pointerId:1,button:0,clientX:100,clientY:80}));
const beforePointerFocus=zoomState().cx;
view.events.get('focusin')(zoomEvent({target:{closest:()=>({getBBox:()=>({x:80,y:10,width:10,height:10}),ownerSVGElement:{viewBox:{baseVal:{x:0,y:0,width:100,height:50}}}})}}));
assert.equal(zoomState().cx,beforePointerFocus,'Pointer focus must not jump the map before a drag');
view.events.get('pointermove')(zoomEvent({pointerId:1,clientX:145,clientY:80}));
assert.equal(view.captured,1);assert.ok(zoomState().cx<.5,'Dragging pans the zoomed world');
assert.equal(view.plane.style.transform,worldViews[1].plane.style.transform);
view.events.get('pointerup')(zoomEvent({type:'pointerup',pointerId:1}));
const afterDrag=zoomEvent();view.events.get('click')(afterDrag);assert.equal(afterDrag.stopped,true,'A drag must not open the country under the pointer');
view.events.get('pointerdown')(zoomEvent({pointerId:2,button:0,clientX:100,clientY:80}));
view.events.get('pointerup')(zoomEvent({type:'pointerup',pointerId:2}));
const normalClick=zoomEvent();view.events.get('click')(normalClick);assert.notEqual(normalClick.stopped,true,'A normal country click remains available');
const oldCentre=zoomState().cx;view.events.get('keydown')(zoomEvent({key:'ArrowRight'}));assert.ok(zoomState().cx>oldCentre);
view.events.get('keydown')(zoomEvent({key:'+'}));assert.ok(zoomState().zoom>2.25);
view.events.get('focusin')(zoomEvent({target:{closest:()=>({getBBox:()=>({x:80,y:10,width:10,height:10}),ownerSVGElement:{viewBox:{baseVal:{x:0,y:0,width:100,height:50}}}})}}));assert.ok(zoomState().cx>.5,'Keyboard focus reveals a country while zoomed');
view.events.get('pointerdown')(zoomEvent({pointerId:3,button:0,clientX:100,clientY:80}));view.events.get('pointermove')(zoomEvent({pointerId:3,clientX:20000,clientY:-20000}));
const clamped=zoomState();assert.ok(clamped.cx>=.5/clamped.zoom&&clamped.cy<=1-.5/clamped.zoom,'Panning cannot expose empty space beyond the artwork');
view.events.get('pointercancel')(zoomEvent({type:'pointercancel',pointerId:3}));const afterCancel=zoomEvent();view.events.get('click')(afterCancel);assert.notEqual(afterCancel.stopped,true);
view.events.get('keydown')(zoomEvent({key:'0'}));assert.deepEqual(zoomState(),{zoom:1,cx:.5,cy:.5});assert.equal(view.buttons.reset.disabled,true);
const untouched=worldViews[0].events;context.mountAtlasZoom(worldRoot);assert.equal(worldViews[0].events,untouched,'Repeated mounting retains the original handlers');
for(const lang of ['en','zh-Hans']){context.document.documentElement.lang=lang;const markup=context.travelAtlas();assert.equal((markup.match(/class="atlas-world-plane"/g)||[]).length,2);assert.equal((markup.match(/data-atlas-zoom=/g)||[]).length,6);assert.match(markup,lang==='en'?/aria-label="Zoom in"/:/aria-label="放大"/);}
assert.match(template,/\.atlas-zoom-controls\{position:absolute/,'Controls remain outside the transformed artwork');
console.log('World zoom: shared image/hit plane, bounded controls, reset, theme parity, pointer pan/cancel/click suppression, keyboard navigation and country-focus reveal passed. Browser QA remains separate.');

checkOverviewHits().catch(error=>{console.error(error.message);process.exitCode=1;});

assert.match(template,/\.passport-footer \.atlas-dark\{display:none\}/,'The alternate full-size link stays hidden in light mode despite generic action display rules');
assert.match(template,/\[data-theme=dark\] \.passport-footer \.atlas-dark\{display:inline-flex\}/,'Dark theme exposes only its corresponding full-size link');
