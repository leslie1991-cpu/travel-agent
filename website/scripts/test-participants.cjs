const assert=require('node:assert/strict'),schema=require('./website-schema.cjs');
const {projectExport}=require('./export-policy.cjs'),{compareItineraries,enforcePreservation}=require('./itinerary-diff.cjs');
const source=()=>({registry:[],trips:{example:{days:[],sections:{overview:{participants:[{id:'alex',name:['Alex','小艾'],image:'portrait'},{id:'sam',name:['Sam','小森']}]}},images:{portrait:{path:'/images/example/portrait.webp',alt:['Alex','小艾']}}}}});
const validate=value=>projectExport(value);
validate(source());
for(const edit of [
 value=>value.trips.example.sections.overview.participants.push({id:'alex',name:['Duplicate','重复']}),
 value=>value.trips.example.sections.overview.participants[0].name=['English only'],
 value=>value.trips.example.sections.overview.participants[0].image='unknown',
 value=>value.trips.example.sections.overview.participants[0].image='',
 value=>value.trips.example.sections.overview.participants[0].id='Invalid ID',
 value=>value.trips.example.sections.overview.participants[0].unreviewed=true,
 value=>value.trips.example.sections.overview.participants={}
]){const value=source();edit(value);assert.throws(()=>validate(value));}
const value=source(),before=JSON.stringify(value),exported=validate(value);assert.deepEqual(exported.trips.example.sections.overview.participants,value.trips.example.sections.overview.participants);assert.equal(JSON.stringify(value),before);
const removed=source();removed.trips.example.sections.overview.participants.pop();assert.throws(()=>enforcePreservation(compareItineraries(source(),removed)),/Unapproved itinerary/);
const photoRemoved=source();delete photoRemoved.trips.example.sections.overview.participants[0].image;assert.throws(()=>enforcePreservation(compareItineraries(source(),photoRemoved)),/Unapproved itinerary/);
console.log('Participants: strict IDs/bilingual fields/image references, optional images, public projection and preservation passed.');
