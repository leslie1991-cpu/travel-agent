// Blank-canvas trip workbook demonstration. Synthetic data; no live registration.
const assert=require('node:assert/strict');
const prototype=require('./workbook-prototype.cjs');
const column=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
const formula=value=>({formula:value});
const layouts={
  Plan:{source:'Plan',fields:[['Day','Day ID'],['Start','Start'],['Minutes','Minutes'],['Stop / journey',null],['Type','Kind'],['Group','Party'],['State','State'],['Note','Note'],['备注','备注'],['Order','Order'],['Place ID','Place ID'],['Flight ID','Flight ID'],['Event ID','Event ID']]},
  Days:{source:'Days',fields:[['Date','Date'],['Heading','Heading'],['标题','标题'],['Summary','Summary'],['概览','概览'],['City ID','City ID'],['Banner asset','Banner asset'],['Day ID','Day ID']]},
  Places:{source:'Places',fields:[['Name','Name'],['名称','名称'],['Type','Kind'],['Address','Address'],['地址','地址'],['Map URL','Map URL'],['Map status','Map status'],['City ID','City ID'],['Place ID','Place ID']]},
  Flights:{source:'Flights',fields:[['Number','Number'],['From place','From place'],['To place','To place'],['Departure ISO','Departure ISO'],['Arrival ISO','Arrival ISO'],['Status','Status'],['Flight ID','Flight ID']]},
  'Flight Groups':{source:'Flight Groups',fields:[['Booking reference','Reference'],['Flight ID','Flight ID'],['Group ID','Group ID']]},
  Passengers:{source:'Passengers',fields:[['Traveller',null],['Seat','Seat'],['Cabin','Cabin'],['Ticket document','Ticket document'],['Group ID','Group ID'],['Participant ID','Participant ID']]},
  Stays:{source:'Stays',fields:[['Hotel',null],['Check-in date','Check-in date'],['Check-out date','Check-out date'],['From','Check-in time'],['By','Check-out time'],['Rooms','Rooms'],['Payment','Payment'],['Currency','Currency'],['Booking total','Booking total'],['Travellers','Travellers'],['Nights',null],['Per person / night',null],['Place ID','Place ID'],['Stay ID','Stay ID']]},
  Reservations:{source:'Reservations',fields:[['Type','Kind'],['Place ID','Place ID'],['Day','Day ID'],['Status','Status'],['Required','Required'],['Booking URL','Booking URL'],['Note','Note'],['备注','备注'],['Reservation ID','Reservation ID']]},
  Reading:{source:'Reading',fields:[['Title','Title'],['标题','标题'],['Body','Body'],['正文','正文'],['Topic','Topic'],['Place ID','Place ID'],['Source URL','Source URL'],['Article ID','Article ID']]},
  Media:{source:'Media',fields:[['Asset ID','Asset ID'],['URL','URL'],['Alt','Alt'],['替代文字','替代文字'],['Credit','Credit'],['Source URL','Source URL']]},
  Photos:{source:'Photos',fields:[['Article ID','Article ID'],['Asset ID','Asset ID'],['Order','Order'],['Caption','Caption'],['说明','说明']]},
  People:{source:'Participants',fields:[['Name','Name'],['姓名','姓名'],['Portrait asset','Portrait asset'],['Participant ID','Participant ID']]},
  'Dinner Choices':{source:'Dinner Choices',fields:[['Restaurant',null],['Cuisine','Cuisine'],['菜系','菜系'],['Note','Note'],['备注','备注'],['Event ID','Event ID'],['Place ID','Place ID'],['Choice ID','Choice ID']]},
  'Quiz Questions':{source:'Quiz Questions',fields:prototype.headers['Quiz Questions'].map(h=>[h,h])},
  Documents:{source:'Documents',fields:prototype.headers.Documents.map(h=>[h,h])},
};
function ref(sheet,field,range=true){const i=layouts[sheet].fields.findIndex(([name])=>name===field);assert.ok(i>=0);const c=column(i);return `'${sheet}'!${c}2:${c}${range?'':'1000'}`;}
function lookup(input,sheet,id,value){return `IFNA(VLOOKUP(${input},{${ref(sheet,id)},${ref(sheet,value)}},2,FALSE),"")`;}
const descriptions={
  Start:'Workbook guide and navigation. Fictional demonstration only.',
  'Daily view':'Read-only itinerary generated from Plan, Days, Places and Flights. No second editable itinerary.',
  Plan:'Edit a flexible event’s day, start, duration or state here. Grey cells are derived; IDs are to the right.',
  Days:'One row per day: headings, summary, city and banner reference. Do not repeat activity clocks here.',
  'Booking view':'Generated arrangement overview. Edit the matching booking source table.',
  Places:'Names, addresses and map targets live here once. Changing a name does not change its stable Place ID.',
  Flights:'Fixed booking clocks live here once, with explicit offsets. Plan flight clocks are lookup formulas.',
  'Flight Groups':'One booking reference per flight group. Each passenger links to its group.',
  Passengers:'One person per flight booking group. Blank seats, cabins and tickets remain genuinely missing.',
  Stays:'Booking totals use original currency. Nights and per-person nightly costs are derived; this is not expenditure.',
  Reservations:'Activities, trains, ferries and other arrangements, including required-but-unbooked items.',
  Reading:'Editable bilingual article text. Keep paragraphs in normal cells; do not edit JSON.',
  Media:'GitHub/site asset references, bilingual alt text and source/rights. Example URLs are illustrative only.',
  Photos:'Photo order and captions link existing media to an article; no duplicate image files.',
  People:'Names and portrait references live here. A selected name is not authentication.',
  Groups:'Explicit party membership. The all group means every person; names do not grant edit permissions.',
  'Dinner Choices':'Restaurant options for an existing dinner event. Votes are preferences, not booking decisions.',
  'Quiz Questions':'One example question only. Full trips need the approved six complete themes; scores are not source content.',
  Documents:'Restricted document references, not raw attachments. Receipt links remain excluded from public exports.',
  Availability:'Source evidence for movable activities. These synthetic rows are unverified and cannot authorize scheduling.',
  'Travel links':'Verified travel allowances belong here before constrained moves. These examples are unverified.',
  'Trip setup':'Trip-level settings only; no activity copy, credentials or private account allowlist.',
  Checks:'Generated missing-data reminders. These formulas do not certify travel feasibility or source privacy.',
  Finance:'The existing expenditure query remains authoritative. This demo creates no parallel finance system.',
  'Sync log':'Reserved service-owned history, with no invented successful sync events. Not connected.',
};
const order=['Start','Daily view','Plan','Days','Booking view','Places','Flights','Flight Groups','Passengers','Stays','Reservations','Reading','Media','Photos','People','Groups','Dinner Choices','Quiz Questions','Documents','Availability','Travel links','Trip setup','Checks','Finance','Sync log'];
function demo(input){
  const source=input?structuredClone(input):prototype.prototype(),tabs={};
  if(!source.tables.Places.some(row=>row[0]==='airport-cafe'))source.tables.Places.push(['airport-cafe','Terminal Cafe','航站楼餐厅','restaurant','example-city','','','','unknown']);
  source.tables.Plan.find(row=>row[0]==='event-4-4-all')[4]='airport-cafe';
  prototype.read(source);
  for(const [name,{source:from,fields}]of Object.entries(layouts)){
    const original=source.tables[from],indices=fields.map(([,field])=>original[0].indexOf(field));
    tabs[name]=[fields.map(([label])=>label),...original.slice(1).map(row=>indices.map(i=>i<0?'':row[i]))];
  }
  tabs.Plan.slice(1).forEach((row,i)=>{
    const r=i+2;
    if(row[11])row[1]=formula(`=MID(${lookup('L'+r,'Flights','Flight ID','Departure ISO')},12,5)`);
    row[3]=formula(`=IF(L${r}<>"",${lookup('L'+r,'Flights','Flight ID','Number')},${lookup('K'+r,'Places','Place ID','Name')})`);
  });
  tabs.Passengers.slice(1).forEach((row,i)=>row[0]=formula('='+lookup('F'+(i+2),'People','Participant ID','Name')));
  tabs.Stays.slice(1).forEach((row,i)=>{
    const r=i+2;row[0]=formula('='+lookup('M'+r,'Places','Place ID','Name'));
    row[10]=formula(`=DATEVALUE(C${r})-DATEVALUE(B${r})`);
    row[11]=formula(`=IF(OR(H${r}="",I${r}="",J${r}="",K${r}=""),"",I${r}/J${r}/K${r})`);
  });
  tabs['Dinner Choices'].slice(1).forEach((row,i)=>row[0]=formula('='+lookup('G'+(i+2),'Places','Place ID','Name')));
  const p=field=>ref('Plan',field),dayDate=lookup(p('Day'),'Days','Day ID','Date'),dayTitle=lookup(p('Day'),'Days','Day ID','Heading');
  const end=`IF(${p('Flight ID')}<>"",MID(${lookup(p('Flight ID'),'Flights','Flight ID','Arrival ISO')},12,5),IFERROR(TEXT(TIMEVALUE(${p('Start')})+${p('Minutes')}/1440,"hh:mm"),""))`;
  const view=`=ARRAYFORMULA(IFERROR(CHOOSECOLS(SORT(FILTER({${dayDate},${dayTitle},${p('Start')},${end},${p('Stop / journey')},${p('Type')},${p('Group')},${p('State')},${p('Note')},${p('备注')},${p('Order')}},${p('Event ID')}<>""),1,TRUE,11,TRUE),1,2,3,4,5,6,7,8,9,10),""))`;
  tabs['Daily view']=[['Date','Day','Start','End','Plan','Type','Group','State','Note','备注'],[formula(view)]];
  tabs['Booking view']=[['Category','Arrangement','When','Status','Next step','Source record']];
  tabs.Flights.slice(1).forEach((row,i)=>{const r=i+2;tabs['Booking view'].push(['Flight',formula(`=Flights!A${r}&" · "&${lookup('Flights!B'+r,'Places','Place ID','Name')}&" → "&${lookup('Flights!C'+r,'Places','Place ID','Name')}`),formula(`=LEFT(Flights!D${r},10)&" "&MID(Flights!D${r},12,5)`),formula(`=Flights!F${r}`),'See Passengers for seats and tickets',formula(`=Flights!G${r}`)]);});
  tabs.Stays.slice(1).forEach((row,i)=>{const r=i+2;tabs['Booking view'].push(['Stay',formula(`=Stays!A${r}`),formula(`=Stays!B${r}&" → "&Stays!C${r}`),'','See Stays for booking cost; Finance is separate',formula(`=Stays!N${r}`)]);});
  tabs.Reservations.slice(1).forEach((row,i)=>{const r=i+2;tabs['Booking view'].push([formula(`=PROPER(Reservations!A${r})`),formula('='+lookup('Reservations!B'+r,'Places','Place ID','Name')),formula('='+lookup('Reservations!C'+r,'Days','Day ID','Date')),formula(`=Reservations!D${r}`),formula(`=IF(AND(Reservations!E${r}="yes",Reservations!D${r}="not_booked"),"Booking required","Review source record")`),formula(`=Reservations!I${r}`)]);});
  tabs.Groups=[['Group','Participant ID'],['couple','person-a'],['couple','person-b'],['parents','person-c'],['parents','person-d']];
  tabs.Availability=[['Event ID','Date','Opens','Last start','Minimum minutes','Movable','Evidence status','Source URL','Checked','Note'],['event-2-2-all','2099-04-02','09:00','16:00',60,'yes','unverified','https://example.org/synthetic-not-evidence','','Fictional demonstration; not scheduling permission.']];
  tabs['Travel links']=[['From place','To place','Day','Minutes','Mode','Evidence status','Source URL'],['example-hotel','example-museum','day-2',15,'walk','unverified','https://example.org/synthetic-not-evidence']];
  tabs['Trip setup']=[['Setting','Value','Meaning'],['Trip code','DEMO','Fictional; not registered as a live trip'],['Trip name','A four-day example','Replace only after source design review'],['Home airport','origin-airport','No home-to-airport itinerary cards'],['Default timezone','Asia/Singapore','Example only; flights carry explicit UTC offsets'],['Languages','English / 中文','Text pairs are next to each other in source tables'],['Source format','demonstration-only','No production reader or source-version cutover'],['Images','GitHub/site assets','Only asset paths/URLs and metadata belong in this workbook']];
  tabs.Checks=[['Check','Result','Meaning'],
    ['Events',formula('=COUNTA(Plan!M2:M)'),'Includes retained optional/skipped events'],
    ['Required bookings outstanding',formula('=COUNTIFS(Reservations!E2:E,"yes",Reservations!D2:D,"not_booked")'),'Missing arrangements remain visible'],
    ['Missing seats',formula('=COUNTIFS(Passengers!F2:F,"<>",Passengers!B2:B,"")'),'Blank source fields; not placeholder strings'],
    ['Missing cabins',formula('=COUNTIFS(Passengers!F2:F,"<>",Passengers!C2:C,"")'),'Do not infer a cabin'],
    ['Missing ticket links',formula('=COUNTIFS(Passengers!F2:F,"<>",Passengers!D2:D,"")'),'Restricted PDFs require authorised links'],
    ['Photo references',formula('=COUNTA(Photos!A2:A)'),'Three illustrative images; not fetched photos'],
    ['Verified activity windows',formula('=COUNTIF(Availability!G2:G,"verified")'),'Zero: real constrained editing must remain disabled'],
    ['Verified travel links',formula('=COUNTIF(\'Travel links\'!F2:F,"verified")'),'Zero: do not infer feasibility'],
    ['Publication / sync','Not connected','No existing website or service reads this workbook'],
    ['Full source validation','Separate gate','Node checks cover references, chronology and meals for this synthetic model'],
  ];
  tabs.Finance=[['Actual expenditure','Design boundary'],['Authoritative source','Keep the existing trip finance query when migrating real trips.'],['This demonstration','No financial query, actual transactions or expenditure totals were copied here.'],['Hotel booking totals','Editable only in Stays; do not add them to expenditure.'],['Future migrated view','Link the existing query output after formula-preservation checks; do not reconstruct spending.']];
  tabs['Sync log']=[['Time','Service','Operation','Result','Source revision']];
  tabs.Start=[['A trip, one source','Blank-canvas workbook · fictional demonstration'],
    ['Read the trip','Daily view shows dates, start/end times, meals, optional/skipped stops and return to the hotel.'],
    ['Change the plan','Plan owns flexible times, durations and day assignment. White cells are inputs; grey cells are derived or stable references.'],
    ['See missing arrangements','Booking view collects flights, stays and required reservations. Checks counts missing seats, cabins and ticket links.'],
    ['Edit a name once','Places owns place names/addresses. People owns traveller names/portraits. Views look them up.'],
    ['Fixed times','Flights owns booked departure/arrival instants. Flight rows in Plan show formulas, not another editable clock.'],
    ['Content and photos','Reading, Media and Photos own bilingual prose, hosted-image references and ordered captions. Files stay in GitHub/site assets.'],
    ['Preserve optional plans','Skip retains the row; moving changes day/order. Lunch/dinner and fixed bookings cannot be silently removed.'],
    ['Split-party example','Day 3 has parents/couple activities and shared meals. Groups stores membership; all means every prepared person.'],
    ['Hotel cost ≠ expenditure','Stays holds original-currency booking totals; nights and per-person nightly cost derive. Finance preserves the existing query boundary.'],
    ['Missing data','Blank means missing. There are deliberate empty seats, one cabin, ticket links and a required unbooked activity.'],
    ['Privacy','Normal content and public-safe document links are selected by the validated exporter. Raw emails, receipts, payments and account allowlists never belong in public views.'],
    ['Editing from the app','Future website and Sheets controls must share one authenticated coordinator. This demo has no sync; raw grid owner edits are not atomic.'],
    ['Service-owned data','Quiz results, dinner votes and reversible change history require separate narrow services; Sync log has no invented success entries.'],
    ['What this proves','Readable table editing and formula views, not a complete migration contract or real route feasibility.'],
    ['What stays unchanged','JP3, CN4, their finance queries and the published Emilie Travel site.'],
    ['Permanent rules','https://github.com/leslie1991-cpu/travel-agent/blob/main/AGENTS.md'],
  ];
  return {version:'blank-trip-demo-1',tabs:Object.fromEntries(order.map(name=>[name,tabs[name]])),descriptions};
}
function read(tabs){
  assert.deepEqual(Object.keys(tabs).sort(),order.slice().sort(),'Unexpected demonstration tabs');
  const expected=demo().tabs;
  for(const [name,rows]of Object.entries(tabs)){
    assert.deepEqual(rows[0],expected[name][0],'Unexpected demo headers: '+name);
    assert.ok(rows.slice(1).every(row=>Array.isArray(row)&&row.length<=rows[0].length),'Unexpected demo row columns: '+name);
  }
  const original={version:'prototype-1',tables:{}};
  for(const [name,{source,fields}]of Object.entries(layouts)){
    const rows=tabs[name];assert.deepEqual(rows[0],fields.map(([label])=>label),'Unexpected demo headers: '+name);
    original.tables[source]=[prototype.headers[source],...rows.slice(1).map(row=>prototype.headers[source].map(field=>{
      const i=fields.findIndex(([,from])=>from===field);assert.ok(i>=0,'Missing source binding');
      // Fixed-flight clocks shown by formulas do not become Plan source values.
      if(source==='Plan'&&field==='Start'&&row[fields.findIndex(([,from])=>from==='Flight ID')])return '';
      return row[i]??'';
    }))];
  }
  return prototype.read(original);
}
function operations(name,rows,description=descriptions[name]){
  assert.ok(order.includes(name),'Unknown demonstration tab');const count=rows[0].length;
  const editable=Object.hasOwn(layouts,name)||['Groups','Availability','Travel links','Trip setup'].includes(name);
  const result=[
    {type:'update_cells',sheet_title:name,start_row:0,start_col:0,rows:rows.map(row=>row.map(value=>value&&typeof value==='object'?value:{value})),fields:'userEnteredValue'},
    {type:'update_cells',sheet_title:name,start_row:0,start_col:0,rows:[[{note:description}]],fields:'note'},
    {type:'format_cells',sheet_title:name,start_row:0,end_row:Math.max(120,rows.length+5),start_col:0,end_col:count,font_family:'Arial',font_size:10,wrap_strategy:'WRAP',vertical_alignment:'TOP',foreground_color:'#263B35',background_color:'#FFFFFF'},
    {type:'format_cells',sheet_title:name,start_row:0,end_row:1,start_col:0,end_col:count,bold:true,font_size:11,foreground_color:'#FFFFFF',background_color:editable?'#365D50':'#58677B'},
    {type:'freeze',sheet_title:name,frozen_row_count:1,frozen_column_count:1},
    {type:'resize_dimension',sheet_title:name,dimension:'ROWS',start_index:0,end_index:1,pixel_size:34},
    {type:'resize_dimension',sheet_title:name,dimension:'COLUMNS',start_index:0,end_index:count,pixel_size:140},
  ];
  rows[0].forEach((header,i)=>{
    let width=/Body|正文/.test(header)?440:/Note|备注|Meaning|Summary|概览|Address|地址|Next step|URL/.test(header)?280:/Stop \/ journey|Plan$|Name|名称|Heading|标题|Hotel|Traveller|Arrangement/.test(header)?220:/Start|End|Minutes|Order|Group$|State|Type|Seat|Cabin|Currency|Rooms/.test(header)?95:140;
    if(name==='Start'||name==='Finance')width=i===0?220:720;
    if(/ID$/.test(header))width=165;
    result.push({type:'resize_dimension',sheet_title:name,dimension:'COLUMNS',start_index:i,end_index:i+1,pixel_size:width});
  });
  if(editable)result.push({type:'set_basic_filter',sheet_title:name,start_row:0,end_row:Math.max(120,rows.length+5),start_col:0,end_col:count});
  for(let r=1;r<rows.length;r++)for(let c=0;c<rows[r].length;c++)if(rows[r][c]?.formula)result.push({type:'format_cells',sheet_title:name,start_row:r,end_row:r+1,start_col:c,end_col:c+1,background_color:'#F0F3F5',foreground_color:'#58677B'});
  for(const [i,h]of rows[0].entries())if(/ID$/.test(h))result.push({type:'format_cells',sheet_title:name,start_row:1,end_row:120,start_col:i,end_col:i+1,foreground_color:'#6E7B77'});
  const dropdown=(c,values,kind='ONE_OF_LIST')=>result.push({type:'set_data_validation',sheet_title:name,start_row:1,end_row:1000,start_col:c,end_col:c+1,values,condition_type:kind,strict:true,show_dropdown:true});
  if(name==='Plan'){
    dropdown(0,["='Days'!$H$2:$H"],'ONE_OF_RANGE');dropdown(4,['flight','transfer','rest','attraction','lunch','dinner','hotel_return','check_out']);dropdown(5,['all','parents','couple']);dropdown(6,['scheduled','optional','skipped','deferred']);dropdown(10,["='Places'!$I$2:$I"],'ONE_OF_RANGE');dropdown(11,["='Flights'!$G$2:$G"],'ONE_OF_RANGE');
    result.push({type:'add_conditional_format',sheet_title:name,start_row:1,end_row:1000,start_col:0,end_col:count,rule_type:'CUSTOM_FORMULA',values:['=$G2="skipped"'],format:{foreground_color:'#89928E',strikethrough:true}});
  }
  if(name==='Reservations'){dropdown(3,['not_booked','pending','confirmed','cancelled']);dropdown(4,['yes','no']);}
  if(name==='Passengers'){
    dropdown(2,['Business','Economy','First','Premium Economy']);
    result.push({type:'add_conditional_format',sheet_title:name,start_row:1,end_row:1000,start_col:1,end_col:4,rule_type:'CUSTOM_FORMULA',values:['=AND($F2<>"",B2="")'],format:{background_color:'#FAF1DB',foreground_color:'#82652F'}});
  }
  if(['Availability','Travel links'].includes(name))dropdown(rows[0].indexOf('Evidence status'),['unverified','verified','expired']);
  return result;
}
module.exports={demo,read,operations,layouts,order};
