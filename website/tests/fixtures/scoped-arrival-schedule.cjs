// An immutable fictional arrival day precedes two editable prepared days.
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(base=require('../test-schedule-flex.cjs').fixture){
 const rows=base(),cr=rows.find(row=>row[11]==='itineraryRules'),config=JSON.parse(cr[12]),rules=config.scheduling,date='2098-12-31',original=rules.days[0].date,ids=new Map(rows.filter(row=>row[0]===original).map(row=>[row[10],'protected-'+row[10]]));
 const originals=rows.filter(row=>row[0]===original).map(clone),route=JSON.parse(rows.find(row=>row[11]==='route '+original)[12]);
 for(const group of route.journey)for(const meal of group.meals??[])ids.set(meal.id,'protected-'+meal.id);
 for(const row of rows)if(/^\d{4}-/.test(String(row[0])))row[1]=Number(row[1])+1;
 const protectedRows=[];for(const row of originals){row[0]=date;row[1]=1;row[10]=ids.get(row[10]);for(const col of [11,12,14,15,16,17,24,25,26,27,30,31])row[col]='';protectedRows.push(row);}rows.splice(1,0,...protectedRows);
 for(const stop of route.stops)stop.sourceId=ids.get(stop.sourceId);for(const group of route.journey){group.id='protected-'+group.id;for(const meal of group.meals??[])meal.id=ids.get(meal.id);}
 rows.push([...Array(11).fill(''),'route '+date,JSON.stringify(route)],[...Array(11).fill(''),'arrival '+date,JSON.stringify({note:['Immutable arrival presentation','不可变的抵达显示']})]);
 const sourceRules=clone(rules.stops);for(const rule of sourceRules.filter(rule=>ids.has(rule.id)))rules.stops.push({...rule,id:ids.get(rule.id),windows:[{date,start:'08:00',end:'21:00'}]});
 rules.days.unshift({...clone(rules.days[0]),date});rules.links.push(...clone(rules.links.filter(link=>link.date===original&&(link.from==='hotel'||ids.has(link.from))&&(link.to==='hotel'||ids.has(link.to)))).map(link=>({...link,date,from:ids.get(link.from)??link.from,to:ids.get(link.to)??link.to})));
 config.schedulingScope={v:1,supportedDates:rules.days.filter(day=>day.date!==date).map(day=>day.date)};cr[12]=JSON.stringify(config);return rows;
}
module.exports={fixture};
