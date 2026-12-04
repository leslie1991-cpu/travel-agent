const assert=require('node:assert/strict'),schema=require('../scripts/website-schema.cjs');
const {projectExport}=require('../scripts/export-policy.cjs'),{compareItineraries,enforcePreservation}=require('../scripts/itinerary-diff.cjs');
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

// Public passenger identities must follow source IDs or explicit portrait links,
// never guesses based on matching English or Chinese display names.
const withFlight=traveller=>{
 const value=source();value.trips.example.sections.overview.flightPortraits='required';value.trips.example.sections.bookings={flights:[{number:'ZZ101',travellers:[traveller]}]};return value;
};
for(const traveller of [{id:'alex',en:'Alex',zh:'小艾'},{id:'sam',en:'Sam',zh:'小森'},{id:'legacy-alex',en:'Alex',zh:'小艾',portrait:'portrait'}]){
 const value=withFlight(traveller),before=JSON.stringify(value),projected=validate(value);
 assert.deepEqual(projected.trips.example.sections.bookings.flights[0].travellers[0],traveller);
 assert.equal(JSON.stringify(value),before,'Identity validation does not rewrite stable IDs or names');
}
for(const traveller of [{id:'legacy-alex',en:'Alex',zh:'小艾'},{en:'Alex',zh:'小艾'},{id:'Alex',en:'Alex',zh:'小艾'},{id:'sam',portrait:'unknown'}]){
 const value=withFlight(traveller);
 assert.throws(()=>validate(value),traveller.portrait?/Unknown flight portrait image key: example\/bookings\.flights\[0\]\.travellers\[0\]\.portrait/:/Unlinked flight traveller: example\/bookings\.flights\[0\]\.travellers\[0\]/);
}
for(const participants of [undefined,[]]){
 const value=withFlight({id:'unlinked-without-roster',en:'Example',zh:'示例'});
 if(participants===undefined)delete value.trips.example.sections.overview.participants;
 else value.trips.example.sections.overview.participants=participants;
 assert.doesNotThrow(()=>validate(value),'Legacy trips without a prepared participant roster remain supported');
}
const historical=withFlight({id:'legacy-alex',en:'Alex',zh:'小艾'});
delete historical.trips.example.sections.overview.flightPortraits;
assert.doesNotThrow(()=>validate(historical),'Historical baselines without the policy remain readable');
assert.throws(()=>schema.participantImages(historical.trips.example,'example',{release:true}),/Release requires the flight portrait policy: example\/overview\.flightPortraits/,'A release cannot omit the identity policy');
const linked=withFlight({id:'alex',en:'Alex',zh:'小艾'}),downgraded=structuredClone(linked);
delete downgraded.trips.example.sections.overview.flightPortraits;
assert.throws(()=>enforcePreservation(compareItineraries(linked,downgraded)),/Unapproved itinerary/,'Removing the required policy cannot silently weaken preservation');
assert.doesNotThrow(()=>schema.participantImages(linked.trips.example,'example',{release:true}));
for(const policy of [false,true,'optional','disabled',null]){
 const candidate=structuredClone(linked);candidate.trips.example.sections.overview.flightPortraits=policy;
 assert.throws(()=>validate(candidate),/Unsupported flight portrait policy/,'The policy is a strict optional enum');
}
console.log('Participants: strict IDs/bilingual fields/image references, optional images, explicit flight identity links, public projection and preservation passed.');
