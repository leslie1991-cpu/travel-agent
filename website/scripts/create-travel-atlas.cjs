// Build an original, offline SVG artwork from a supplied completed-travel list.
// No bookings, trip datasets, geocoding service, runtime dependency or network access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const xml = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[character]));

function parseVisits(tsv, geography) {
  assert.equal(geography.type, 'FeatureCollection', 'Expected Natural Earth GeoJSON');
  const lookup = new Map();
  for (const feature of geography.features) {
    const properties = feature.properties;
    for (const field of ['ADMIN', 'NAME', 'NAME_EN', 'NAME_LONG', 'FORMAL_EN', 'ADM0_A3', 'ISO_A3_EH']) {
      const label = properties[field];
      if (label && label !== '-99') lookup.set(label.toLowerCase(), properties.ADM0_A3);
    }
  }
  const rows = tsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = rows.shift().split('\t').map(value => value.trim().toLowerCase());
  const cityIndex = header.indexOf('city'), countryIndex = header.indexOf('country');
  const latitudeIndex = header.indexOf('latitude'), longitudeIndex = header.indexOf('longitude');
  const sourceIndex = header.indexOf('coordinate source'), kindIndex = header.indexOf('place type'), displayIndex = header.indexOf('map display'), priorityIndex = header.indexOf('label priority');
  assert.ok(cityIndex >= 0 && countryIndex >= 0, 'List needs City and Country columns');
  assert.ok(latitudeIndex >= 0 && longitudeIndex >= 0 && sourceIndex >= 0 && kindIndex >= 0,
    'Place markers need Latitude, Longitude, Coordinate source and Place type columns');
  const places = new Map();
  let skippedNumeric = 0, duplicates = 0;
  for (let index = 0; index < rows.length; index++) {
    if (!rows[index].trim()) continue;
    const row = rows[index].split('\t');
    const city = row[cityIndex]?.trim(), country = row[countryIndex]?.trim();
    assert.ok(city && country, 'Missing city/country at source row ' + (index + 2));
    // Ignore a spreadsheet's stray numeric summary row; never geocode it.
    if (/^[\d.]+$/.test(city) && /^[\d.]+$/.test(country)) { skippedNumeric++; continue; }
    const code = lookup.get(country.toLowerCase());
    assert.ok(code, 'Unrecognized country at source row ' + (index + 2));
    const latitudeText = row[latitudeIndex]?.trim(), longitudeText = row[longitudeIndex]?.trim();
    const latitude = Number(latitudeText), longitude = Number(longitudeText);
    assert.ok(latitudeText && longitudeText && Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) && Math.abs(longitude) <= 180, 'Missing or invalid place coordinate at source row ' + (index + 2));
    const source = row[sourceIndex]?.trim(), kind = row[kindIndex]?.trim();
    assert.ok(/^https:\/\/(?:www\.geonames\.org\/[0-9]+\/?|www\.wikidata\.org\/wiki\/Q[0-9]+)$/.test(source),
      'Missing or invalid coordinate source at source row ' + (index + 2));
    assert.ok(['locality', 'region', 'landmark', 'country'].includes(kind), 'Invalid place type at source row ' + (index + 2));
    const display = displayIndex < 0 ? '' : row[displayIndex]?.trim() ?? '';
    assert.ok(display === '' || display === 'point' && kind === 'region', 'Invalid map display at source row ' + (index + 2));
    const priority = priorityIndex < 0 ? '' : row[priorityIndex]?.trim() ?? '';
    assert.ok(priority === '' || /^[1-9]$/.test(priority), 'Invalid label priority at source row ' + (index + 2));
    const marker = { ...(display ? { display } : {}), ...(priority ? { labelPriority: Number(priority) } : {}) };
    const identity = code + '/' + city.toLocaleLowerCase('en');
    if (places.has(identity)) {
      assert.deepEqual(places.get(identity), { city: places.get(identity).city, code, latitude, longitude, source, kind, ...marker },
        'Conflicting duplicate place coordinate at source row ' + (index + 2));
      duplicates++;
    } else places.set(identity, { city, code, latitude, longitude, source, kind, ...marker });
  }
  assert.ok(places.size, 'Completed-travel list is empty');
  const countries = new Map();
  for (const { city, code } of places.values()) {
    if (!countries.has(code)) countries.set(code, []);
    countries.get(code).push(city);
  }
  // Natural Earth draws some territories separately. Highlight an explicitly
  // listed place in one without also marking unvisited sister territories.
  const regions = new Map(countries);
  const features = new Map(geography.features.map(feature => [feature.properties.ADM0_A3, feature.properties]));
  for (const { city, code } of places.values()) {
    const regionCode = lookup.get(city.toLowerCase());
    if (regionCode && regionCode !== code && features.get(regionCode).SOV_A3 &&
      features.get(regionCode).SOV_A3 === features.get(code).SOV_A3) {
      if (!regions.has(regionCode)) regions.set(regionCode, []);
      regions.get(regionCode).push(city);
    }
  }
  return { countries, regions, places: [...places.values()], placeCount: places.size, skippedNumeric, duplicates };
}

// Web Mercator (EPSG:3857), the familiar Google Maps world projection.
// Normalized radians; finite at the standard +/-85.05112878 degree limit.
// Source geographic coordinates are retained separately, never overwritten.
function webMercator(longitude, latitude) {
  assert.ok(Number.isFinite(longitude) && Number.isFinite(latitude) &&
    Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90, 'Invalid map coordinate');
  const limit=Math.atan(Math.sinh(Math.PI))*180/Math.PI;
  const lat=Math.max(-limit,Math.min(limit,latitude))*Math.PI/180;
  return [longitude*Math.PI/180, Math.asinh(Math.tan(lat))];
}

const point = ([longitude, latitude]) => {
  const [x, y] = webMercator(longitude, latitude);
  return [800 + x * 205, 412 - y * 205];
};

// Douglas-Peucker in projected pixels retains small islands while keeping SVGs compact.
function simplify(points, tolerance = 0.28) {
  if (points.length <= 2) return points;
  const first = points[0], last = points.at(-1);
  const dx = last[0] - first[0], dy = last[1] - first[1], length = dx * dx + dy * dy;
  let distance = tolerance * tolerance, furthest = 0;
  for (let index = 1; index < points.length - 1; index++) {
    const t = length ? Math.max(0, Math.min(1, ((points[index][0] - first[0]) * dx + (points[index][1] - first[1]) * dy) / length)) : 0;
    const d = (points[index][0] - first[0] - t * dx) ** 2 + (points[index][1] - first[1] - t * dy) ** 2;
    if (d > distance) { distance = d; furthest = index; }
  }
  return furthest ? [...simplify(points.slice(0, furthest + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(furthest), tolerance)] : [first, last];
}

const line = (points, tolerance = 0.28) => simplify(points, tolerance).map(([x, y], index) =>
  (index ? 'L' : 'M') + x.toFixed(tolerance < .1 ? 3 : 1) + ',' + y.toFixed(tolerance < .1 ? 3 : 1)).join('');

function featurePath(feature, tolerance = 0.34) {
  const geometry = feature.geometry;
  assert.ok(['Polygon', 'MultiPolygon'].includes(geometry.type), 'Expected country polygons');
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.flatMap(polygon => polygon.map(ring => line(ring.map(point), tolerance) + 'Z')).join('');
}

function displayArea(feature, source, level) {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const points = polygons.flatMap(polygon => polygon.flatMap(ring => ring.map(point)));
  const bounds = [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))].map(value => Math.round(value * 100) / 100);
  const extent = Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
  return { path: featurePath(feature, Math.min(.12, Math.max(.003, extent / 500))), bounds, source, level };
}

function withVisitAreas(visits, geography, boundaries = { type: 'FeatureCollection', features: [] }) {
  assert.equal(boundaries.type, 'FeatureCollection', 'Expected visit-area GeoJSON');
  const areas = new Map();
  for (const feature of boundaries.features) {
    const { country, place, source, level } = feature.properties;
    const identity = country + '/' + place.toLocaleLowerCase('en');
    assert.ok(!areas.has(identity), 'Duplicate visit-area boundary');
    assert.ok(['state', 'island', 'region'].includes(level) && /^https:\/\//.test(source), 'Invalid visit-area provenance');
    assert.ok(visits.places.some(item => item.kind === 'region' && item.code === country && item.city.toLocaleLowerCase('en') === place.toLocaleLowerCase('en')), 'Boundary has no matching regional visit');
    areas.set(identity, displayArea(feature, source, level));
  }
  return { ...visits, places: visits.places.map(place => {
    const identity = place.code + '/' + place.city.toLocaleLowerCase('en');
    const country = geography.features.find(feature => feature.properties.ADM0_A3 === place.code);
    const area = place.kind === 'country' ? displayArea(country, 'https://www.naturalearthdata.com/', 'country') : areas.get(identity) ?? null;
    assert.ok(place.kind !== 'region' || area, 'Missing boundary for regional visit: ' + place.city);
    return { ...place, area };
  }) };
}

function atlasSummary(geography, visits) {
  const continents = new Set(geography.features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature => feature.properties.CONTINENT));
  return { countries: visits.countries.size, places: visits.placeCount, continents: continents.size };
}

// Conventional north-up country views use geographic coordinates, not world-poster pixels.
function geographicArea(feature) {
 const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
 const points=polygons.flatMap(p=>p.flat());
 return {path:polygons.map(p=>p.map(r=>line(r,.035)+'Z').join('')).join(''),bounds:[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))]};
}
// Derived display geometry only; the private owner-supplied list remains the input.
function atlasExplore(geography, visits, detail=null) {
  const countries = geography.features.filter(feature => feature.properties.ADM0_A3 !== 'ATA').map(feature => {
    const p = feature.properties, polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    const points = polygons.flatMap(polygon => polygon.flatMap(ring => ring.map(point)));
    return { code: p.ADM0_A3, name: [p.ADMIN, p.NAME_ZH || p.ADMIN], path: featurePath(feature),
      bounds: [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))].map(value => Math.round(value * 100) / 100) };
  });
  if(detail)for(const country of countries){
    const feature=geography.features.find(f=>f.properties.ADM0_A3===country.code);
    const divisions=visits.countries.has(country.code)?detail.divisions.features.filter(f=>f.properties.adm0_a3===country.code&&(f.properties.name_en||f.properties.name)).map(f=>({...geographicArea(f),name:[f.properties.name_en||f.properties.name,f.properties.name_zh||f.properties.name_en||f.properties.name]})):[];
    country.geography={...geographicArea(feature),divisions};
  }
  const places = visits.places.map(place => ({ country: place.code, name: place.city, kind: place.kind, area: place.area, ...(place.display ? {display:place.display} : {}), ...(place.labelPriority ? {labelPriority:place.labelPriority} : {}),
    point: point([place.longitude, place.latitude]).map(value => Math.round(value * 100) / 100),
    ...(detail?{geography:{point:[place.longitude,place.latitude],area:place.area?geographicArea(place.kind==='country'?geography.features.find(f=>f.properties.ADM0_A3===place.code):detail.areas.features.find(f=>f.properties.country===place.code&&f.properties.place.toLocaleLowerCase('en')===place.city.toLocaleLowerCase('en'))):null}}:{}) }));
  return { v: 3, worldViewBox: atlasWorldFrame(countries, places), countries, places };
}

// Frame the travel overview, rather than squeezing the full decorative poster
// into a card. Keep useful nonpolar context and every supplied pin
// or area; trim empty Pacific margins. Expand one axis to the shared 2:1
// canvas ratio. Never stretch geometry or drop an outlying visit to fit it.
function atlasWorldFrame(countries, places) {
  assert.ok(countries.length && places.length, 'World frame needs geography and visits');
  const boxes = places.map(place => place.area?.bounds ?? [...place.point, ...place.point]);
  const left = Math.min(...boxes.map(b => b[0])) - 8, right = Math.max(...boxes.map(b => b[2])) + 8;
  const top = Math.min(Math.max(Math.min(...countries.map(c => c.bounds[1])), point([0,72])[1]), ...boxes.map(b => b[1])) - 8;
  const bottom = Math.max(Math.min(Math.max(...countries.map(c => c.bounds[3])), point([0,-58])[1]), ...boxes.map(b => b[3])) + 8;
  const width = Math.max(right-left, (bottom-top)*2), height = width/2;
  return [(left+right-width)/2, (top+bottom-height)/2, width, height];
}

// Draw only edges shared by distinct admin-1 units in the same country.
// National borders/coasts stay in the stronger existing country layer.
function worldDivisionBorders(geography, divisions) {
  assert.equal(divisions.type,'FeatureCollection','Expected admin-1 GeoJSON');
  const result=[];
  for(const country of geography.features.filter(f=>f.properties.ADM0_A3!=='ATA')){
    const code=country.properties.ADM0_A3,edges=new Map();
    const units=divisions.features.filter(f=>f.properties.adm0_a3===code);
    for(const [owner,unit] of units.entries()){
      assert.ok(['Polygon','MultiPolygon'].includes(unit.geometry.type),'Expected admin-1 polygons');
      const polygons=unit.geometry.type==='Polygon'?[unit.geometry.coordinates]:unit.geometry.coordinates;
      for(const polygon of polygons)for(const ring of polygon)for(let i=1;i<ring.length;i++){
        const a=ring[i-1],b=ring[i];
        for(const p of [a,b])assert.ok(Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90,'Invalid admin-1 coordinate');
        // Six geographic decimals reconcile source floating-point seams without
        // changing the source geometry. Never draw a line across the dateline.
        const ka=a.slice(0,2).map(n=>n.toFixed(6)).join(','),kb=b.slice(0,2).map(n=>n.toFixed(6)).join(',');
        if(ka===kb||Math.abs(a[0]-b[0])>180)continue;
        const key=ka<kb?ka+'|'+kb:kb+'|'+ka,existing=edges.get(key);
        if(existing){if(existing.owner!==owner)existing.shared=true;}
        else edges.set(key,{a,b,ka,kb,owner,shared:false});
      }
    }
    const shared=[...edges.values()].filter(e=>e.shared),nodes=new Map(),used=new Set();
    for(const [index,edge] of shared.entries())for(const key of [edge.ka,edge.kb]){
      if(!nodes.has(key))nodes.set(key,[]);nodes.get(key).push(index);
    }
    const lines=[];
    function trace(index,start){
      const points=[];let key=start;
      while(!used.has(index)){
        used.add(index);const edge=shared[index],forward=edge.ka===key;
        if(!points.length)points.push(forward?edge.a:edge.b);
        points.push(forward?edge.b:edge.a);key=forward?edge.kb:edge.ka;
        const next=nodes.get(key);if(next.length!==2)break;
        index=next.find(i=>!used.has(i));if(index===undefined)break;
      }
      if(points.length>1)lines.push(line(points.map(point),.9));
    }
    for(const [key,indices] of nodes)if(indices.length!==2)for(const index of indices)if(!used.has(index))trace(index,key);
    for(let index=0;index<shared.length;index++)if(!used.has(index))trace(index,shared[index].ka);
    if(lines.length)result.push({code,path:lines.join('')});
  }
  return result;
}

// Sparse context labels: full names must have a broad interior in their own
// displayed polygon. Keep unvisited countries and their borders as quiet context.
function countryLabelFits(path,box){
 const rings=[...path.matchAll(/M([^M]+)Z/g)].map(match=>{const n=match[1].match(/-?\d+(?:\.\d+)?/g)?.map(Number)??[];return Array.from({length:n.length/2},(_,i)=>[n[i*2],n[i*2+1]]);}).filter(ring=>ring.length>=3);
 if(!rings.length||![box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<=0||box.height<=0)return false;
 const inside=(x,y)=>{let hit=false;for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [a,b]=ring[i],[c,d]=ring[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;}return hit;};
 const left=box.x,right=box.x+box.width,top=box.y,bottom=box.y+box.height;
 if(![[left,top],[right,top],[left,bottom],[right,bottom]].every(([x,y])=>inside(x,y)))return false;
 for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [x,y]=ring[j],[endX,endY]=ring[i],dx=endX-x,dy=endY-y;let low=0,high=1,crosses=true;
  for(const [p,q]of [[-dx,x-left],[dx,right-x],[-dy,y-top],[dy,bottom-y]]){if(p===0){if(q<0){crosses=false;break;}}else{const t=q/p;if(p<0)low=Math.max(low,t);else high=Math.min(high,t);if(low>high){crosses=false;break;}}}
  if(crosses)return false;
 }
 return true;
}
function countryLabelLayout(feature,name,frame,markers=[],occupied=[]){
 const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
 const area=ring=>Math.abs(ring.reduce((sum,[x,y],i)=>{const next=ring[(i+1)%ring.length];return sum+x*next[1]-next[0]*y;},0)/2);
 const groups=polygons.map(polygon=>{
  const rings=polygon.map(ring=>ring.map(point)),outer=rings[0],xs=outer.map(p=>p[0]),ys=outer.map(p=>p[1]);
  return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys),area:area(outer)-rings.slice(1).reduce((sum,ring)=>sum+area(ring),0)};
 }).sort((a,b)=>b.area-a.area),land=groups[0];
 if(!land||land.width<=0||land.height<=0||land.area/(land.width*land.height)<.35)return null;
 const size=15,height=size*1.35;
 // Conservative sans-serif glyph allowances plus generous clearance: never
 // squeeze, abbreviate, wrap or shrink a country name just to retain it.
 const width=[...name].reduce((sum,char)=>sum+size*(/\s/.test(char)?.35:/[ilI.,'’]/.test(char)?.33:/[MW@]/.test(char)?1:/[A-Z]/.test(char)?.8:/[\u0000-\u007f]/.test(char)?.65:1.05),0);
 const padX=Math.max(width*.4,height,12),padY=Math.max(height,12),path=featurePath(feature);
 const centre=[land.x+land.width/2,land.y+land.height/2],p=feature.properties;
 const offsets=[0,-.1,.1,-.2,.2].flatMap(dx=>[0,-.1,.1,-.2,.2].map(dy=>[dx,dy])).sort((a,b)=>a[0]**2+a[1]**2-b[0]**2-b[1]**2);
 const anchors=offsets.map(([dx,dy])=>[centre[0]+dx*land.width,centre[1]+dy*land.height]);
 if(Number.isFinite(p.LABEL_X)&&Number.isFinite(p.LABEL_Y))anchors.unshift(point([p.LABEL_X,p.LABEL_Y]));
 const intersects=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 for(const [x,y]of anchors){
  const box={x:x-width/2,y:y-height/2,width,height},padded={x:box.x-padX,y:box.y-padY,width:width+2*padX,height:height+2*padY};
  if(padded.x<frame[0]+6||padded.y<frame[1]+6||padded.x+padded.width>frame[0]+frame[2]-6||padded.y+padded.height>frame[1]+frame[3]-6)continue;
  if(!countryLabelFits(path,padded)||occupied.some(other=>intersects(padded,other))||markers.some(([mx,my])=>intersects(box,{x:mx-5,y:my-5,width:10,height:10})))continue;
  return {x,y,size,box:padded};
 }
 return null;
}

function renderAtlas(geography, visits, { language = 'en', dark = false, overview = false, divisionBorders = [] } = {}) {
  const zh = language === 'zh', local = (english, chinese) => zh ? chinese : english;
  // Match the north-up country popup: blue water, quiet green land and sans type.
  const palette = dark
    ? { paper:'#16221c', ocean:'#394f54', land:'#192821', ink:'#f4eee3', muted:'#c0cbbf', grid:'#708c90', border:'#718b7c', accent:'#9fc8ad' }
    : { paper:'#faf8f0', ocean:'#d8e5e8', land:'#e6e8df', ink:'#222b24', muted:'#52645a', grid:'#93b3be', border:'#a9b9ad', accent:'#204236' };
  const features = geography.features.filter(feature => feature.properties.ADM0_A3 !== 'ATA');
  const mapFrame = atlasExplore(geography, visits).worldViewBox;
  const frame = overview ? mapFrame : [0, 0, 1600, 940];
  const codes = new Set(features.map(feature => feature.properties.ADM0_A3));
  for (const code of visits.regions.keys()) assert.ok(codes.has(code), 'Visited region missing from map geometry');
  const continents = new Set(features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature => feature.properties.CONTINENT));
  const countryName = feature => zh ? (feature.properties.ADM0_A3 === 'TWN' ? '台湾' : feature.properties.NAME_ZH || feature.properties.ADMIN) : feature.properties.ADMIN;
  const inventory = features.filter(feature => visits.countries.has(feature.properties.ADM0_A3)).map(feature =>
    countryName(feature) + ': ' + visits.countries.get(feature.properties.ADM0_A3).join(', ')).join('; ');
  let graticule = '';
  for (let latitude = -60; latitude <= 80; latitude += 20) graticule += '<path d="' + line(Array.from({ length: 181 }, (_, i) => point([-180 + i * 2, latitude]))) + '"/>';
  for (let longitude = -180; longitude <= 180; longitude += 30) graticule += '<path d="' + line(Array.from({ length: 146 }, (_, i) => point([longitude, -60 + i]))) + '"/>';
  const shapes = features.map(feature => {
    const visited = visits.regions.get(feature.properties.ADM0_A3);
    const title = countryName(feature) + (visited ? ' · ' + visited.join(', ') : '');
    return '<path data-country="' + xml(feature.properties.ADM0_A3) + '" class="land" d="' + featurePath(feature) + '"><title>' + xml(title) + '</title></path>';
  }).join('');
  const subdivisions = divisionBorders.filter(border=>codes.has(border.code)).map(border=>'<path class="world-division-border" data-division-country="'+xml(border.code)+'" d="'+border.path+'"/>').join('');
  const occupied = [],markers=visits.places.filter(place=>!place.area||place.display==='point').map(place=>point([place.longitude,place.latitude]));
  let labels = '', pins = '';
  const candidates = features.filter(feature=>visits.regions.has(feature.properties.ADM0_A3)).sort((a,b)=>(a.properties.LABELRANK??9)-(b.properties.LABELRANK??9));
  for (const feature of candidates) {
    const name=countryName(feature),layout=countryLabelLayout(feature,name,mapFrame,markers,occupied);
    if(!layout)continue;
    occupied.push(layout.box);
    labels += '<text class="country-label" data-country-label="'+xml(feature.properties.ADM0_A3)+'" data-label-box="'+[layout.box.x,layout.box.y,layout.box.width,layout.box.height].map(n=>n.toFixed(3)).join(' ')+'" x="'+layout.x.toFixed(2)+'" y="'+layout.y.toFixed(2)+'" dominant-baseline="central" font-size="'+layout.size+'">'+xml(name)+'</text>';
  }
  assert.equal(visits.places.length, visits.placeCount, 'Every completed place needs a marker');
  for (const place of visits.places) {
    const [x, y] = point([place.longitude, place.latitude]);
    assert.ok(Object.hasOwn(place, 'area') && (place.kind !== 'region' || place.area), 'Prepare visit-area boundaries before rendering');
    const area = place.display === 'point' ? null : place.area;
    const description = place.city + ' · ' + (place.display === 'point' ? local('Regional reference point, as requested by owner', '按用户要求显示的区域参考点') : place.kind === 'region' ? local('Visited area at supplied regional level', '按提供的区域范围标记') : place.kind === 'country' ? local('Country-level entry', '国家级条目') :
      place.kind === 'landmark' ? local('Landmark location', '地标位置') : local('Locality reference point', '城市或城镇参考点'));
    pins += '<g class="place-pin" data-place="' + xml(place.city) + '" data-region="' + xml(place.code) +
      '" data-coordinate-source="' + xml(place.source) + '" data-place-type="' + place.kind + '" data-point-x="' + x.toFixed(2) + '" data-point-y="' + y.toFixed(2) + '"><title>' + xml(description) +
      '</title>' + (area ? '<path class="visit-area" data-boundary-source="' + xml(area.source) + '" d="' + area.path + '" fill="' + palette.accent + '" fill-opacity="0.35" stroke="' + palette.accent + '" stroke-width="0.55"/>' :
        '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="2.6" fill="' + palette.accent + '" stroke="' + palette.paper + '" stroke-width="0.75"/>') + '</g>';
  }
  const compass = '<g class="compass" transform="translate(210 625)" stroke="' + palette.muted + '" stroke-width="0.8"><circle r="36" fill="none" opacity="0.5"/><circle r="28" fill="none" opacity="0.4"/><path d="M0 -46L8 0L0 46L-8 0Z" fill="' + palette.paper + '"/><path d="M-46 0L0 -8L46 0L0 8Z" fill="' + palette.paper + '"/><path d="M0 -46L0 0L8 0Z M46 0L0 0L0 8Z M0 46L0 0L-8 0Z M-46 0L0 0L0 -8Z" fill="' + palette.muted + '"/><circle r="3" fill="' + palette.accent + '"/><text y="-55" text-anchor="middle" stroke="none" fill="' + palette.muted + '" font-size="14">' + local('N', '北') + '</text></g>';
  const stats = [[visits.countries.size, local('countries & regions', '个国家及地区')],
    [visits.placeCount, local('places visited', '处足迹')], [continents.size, local('continents', '大洲')]];
  const surface = overview ? 'x="'+frame[0]+'" y="'+frame[1]+'" width="'+frame[2]+'" height="'+frame[3]+'"' : 'x="30" y="45" width="1540" height="695" rx="18"';
  const background = (overview?'':'<rect width="1600" height="940" fill="'+palette.paper+'"/>')+'<rect '+surface+' fill="'+palette.ocean+'"/>';
  const clip = '<rect x="'+mapFrame[0]+'" y="'+mapFrame[1]+'" width="'+mapFrame[2]+'" height="'+mapFrame[3]+'"/>';
  const fit = Math.min(1540/mapFrame[2],695/mapFrame[3]);
  const mapTransform = overview ? '' : ' transform="translate('+(800-mapFrame[2]*fit/2)+' '+(392.5-mapFrame[3]*fit/2)+') scale('+fit+') translate('+(-mapFrame[0])+' '+(-mapFrame[1])+')"';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+1600+'" height="'+(overview?800:940)+'" viewBox="'+frame.join(' ')+'" role="img" aria-labelledby="atlas-title atlas-desc" lang="' + (zh ? 'zh-Hans' : 'en') + '">' +
    '<title id="atlas-title">' + local('Places I have been', '去过的地方') + '</title><desc id="atlas-desc">' + xml(inventory) + '</desc>' +
    '<metadata>Original Emilie Travel artwork. Natural Earth 5.1.2, 1:50m Admin 0 countries and 1:10m area boundaries, public domain. Place coordinates: GeoNames, CC BY 4.0, and Wikidata, CC0. Web Mercator (EPSG:3857) projection, with standard polar limits. Completed visits supplied by the owner; no planned trips included. Granularity follows the supplied entry: localities and landmarks use points; explicit regional/country entries use their sourced boundaries. No city visit implies its entire state or country was visited.</metadata>' +
    '<style>text{font-family:system-ui,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}.land{fill:' + palette.land + '}</style>' +
    '<defs><clipPath id="world-clip">'+clip+'</clipPath></defs>' +
    background +
    '<g'+mapTransform+'><g clip-path="url(#world-clip)"><g fill="none" stroke="' + palette.grid + '" stroke-width="0.6" opacity="0.35">' + graticule + '</g>' +
    '<g stroke="' + palette.border + '" stroke-width="0.55" stroke-linejoin="round" fill-rule="evenodd">' + shapes + '</g><g fill="none" stroke="'+palette.border+'" stroke-width="0.32" opacity="0.5" stroke-dasharray="3 2" pointer-events="none" aria-hidden="true">'+subdivisions+'</g>' + '<g fill="' + palette.ink + '" text-anchor="middle">' + labels + '</g>' + pins + '</g></g>' +
    (overview ? '' : compass + '<g fill="' + palette.muted + '" font-size="19" font-style="italic" text-anchor="middle"><text x="295" y="478">' + local('Pacific Ocean', '太平洋') + '</text><text x="708" y="412">' + local('Atlantic Ocean', '大西洋') + '</text><text x="1054" y="593">' + local('Indian Ocean', '印度洋') + '</text></g>' +
    '<path d="M96 773H1504" stroke="' + palette.grid + '"/>' +
    stats.map(([count, label], index) => '<g transform="translate(' + (290 + index * 510) + ' 846)" text-anchor="middle"><text fill="' + palette.ink + '" font-size="57" font-weight="500" style="font-variant-numeric:tabular-nums">' + count + '</text><text y="36" fill="' + palette.muted + '" font-size="23">' + xml(label) + '</text></g>').join('')) + '</svg>\n';
}

if (require.main === module) {
  const [listFile, geographyFile, output, boundariesFile, divisionsFile] = process.argv.slice(2);
  assert.ok(listFile && geographyFile && output, 'Usage: node create-travel-atlas.cjs /private/visits.tsv /private/countries.geojson output-directory');
  const geography = JSON.parse(fs.readFileSync(geographyFile, 'utf8'));
  const visits = withVisitAreas(parseVisits(fs.readFileSync(listFile, 'utf8'), geography), geography,
    boundariesFile ? JSON.parse(fs.readFileSync(boundariesFile, 'utf8')) : undefined);
  const divisions = divisionsFile ? JSON.parse(fs.readFileSync(divisionsFile,'utf8')) : null;
  const divisionBorders = divisions ? worldDivisionBorders(geography,divisions) : [];
  const assets = [];
  for (const language of ['en', 'zh']) for (const dark of [false, true]) {
    assets.push(['world-visited-' + language + (dark ? '-dark' : '') + '.svg', renderAtlas(geography, visits, { language, dark, divisionBorders })]);
    assets.push(['world-overview-' + language + (dark ? '-dark' : '') + '.svg', renderAtlas(geography, visits, { language, dark, overview: true, divisionBorders })]);
  }
  fs.mkdirSync(output, { recursive: true });
  for (const [file, svg] of assets) fs.writeFileSync(path.join(output, file), svg);
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(atlasSummary(geography, visits)) + '\n');
  fs.writeFileSync(path.join(output, 'explore.json'), JSON.stringify(atlasExplore(geography, visits, divisionsFile?{divisions,areas:JSON.parse(fs.readFileSync(boundariesFile,'utf8'))}:null)) + '\n');
  console.log('Created four atlas posters and four focused overviews: ' + visits.countries.size + ' countries/regions, ' + visits.placeCount + ' places; ' + visits.duplicates + ' duplicates and ' + visits.skippedNumeric + ' numeric rows excluded.');
}

module.exports = { countryLabelFits, countryLabelLayout, parseVisits, webMercator, worldDivisionBorders, renderAtlas, atlasSummary, atlasExplore, atlasWorldFrame, withVisitAreas };
