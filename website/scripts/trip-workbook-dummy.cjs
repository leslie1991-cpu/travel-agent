// Fictional content for the user's isolated test workbook. Never a real trip.
const {prototype}=require('./workbook-prototype.cjs');
const base=require('./trip-workbook-demo.cjs');
const pair=(en,zh)=>[en,zh];
const topics=[
  ['customs','Culture and customs','文化与习俗','example-city',[
    ['What greets visitors at the old gate?','老城门如何迎接来客？','A brass welcome bell','黄铜迎客钟'],
    ['How are tea cups offered?','茶杯如何递出？','With both hands','用双手'],
    ['What colour marks the evening welcome?','晚间迎宾使用什么颜色？','Amber','琥珀色'],
    ['What is removed before the tatami room?','进入榻榻米室前要脱下什么？','Outdoor shoes','户外鞋'],
    ['What ends the lantern walk?','灯笼漫步以什么结束？','A quiet riverside pause','在河畔安静停留'],
    ['Where are market queues formed?','市场队伍从哪里开始？','Beside the painted blue line','蓝色地线旁'],
    ['What is the house greeting?','当地的迎宾问候是什么？','May your tide be kind','愿潮水善待你'],
    ['What is shared at the welcome table?','迎宾桌上分享什么？','Warm barley tea','温热大麦茶'],
    ['How is a performance thanked?','如何感谢表演？','A short seated bow','坐着轻轻鞠躬'],
    ['What is the fictional market quiet hour?','虚构市场的安静时段是什么时候？','The first hour after sunrise','日出后的第一个小时'],
  ]],
  ['architecture','Architecture','建筑','example-museum',[
    ['What is the museum built around?','博物馆围绕什么建造？','A rain courtyard','雨水庭院'],
    ['What covers its entrance roof?','入口屋顶铺着什么？','Sea-green tiles','海绿色屋瓦'],
    ['What material forms the old warehouse walls?','旧仓库墙壁使用什么材料？','Red brick','红砖'],
    ['Where does the reading room face?','阅览室朝向哪里？','The sheltered canal','避风运河'],
    ['What lights the upper gallery?','上层展厅由什么采光？','Sawtooth skylights','锯齿形天窗'],
    ['What marks the courtyard floor?','庭院地面有什么标记？','A compass mosaic','罗盘马赛克'],
    ['What frames the garden doorway?','花园门口由什么围成？','A carved cedar arch','雕刻雪松拱门'],
    ['What connects the two wings?','两座侧翼由什么连接？','A glass footbridge','玻璃步行桥'],
    ['What survives from the original storehouse?','原仓库保留了什么？','The timber loading doors','木质装货门'],
    ['What creates shade along the arcade?','拱廊如何遮阴？','Deep stone overhangs','深挑石檐'],
  ]],
  ['history','History','历史','example-city',[
    ['What was the first settlement called?','最初的聚落叫什么？','Reed Landing','芦苇渡口'],
    ['What did the old quay trade?','老码头经营什么？','Salt and ceramics','盐与陶器'],
    ['What was the museum originally?','博物馆原本是什么？','A lantern workshop','灯笼工坊'],
    ['Who funded the first public garden?','谁资助了第一座公共花园？','The boatbuilders guild','造船匠行会'],
    ['What survives beside the canal?','运河旁保留了什么？','A stone tide marker','石制潮位标'],
    ['What linked the market and harbour?','什么连接市场与港口？','A narrow cargo tram','窄轨货运电车'],
    ['What stood on Observatory Hill?','观测丘上曾有什么？','A weather watchtower','气象瞭望塔'],
    ['What is displayed in the north gallery?','北展厅展出什么？','Hand-drawn harbour charts','手绘港口海图'],
    ['What event inspired the annual lantern walk?','什么启发了一年一度的灯笼漫步？','The reopening of the east bridge','东桥重新开放'],
    ['Where is the oral-history collection?','口述历史收藏在哪里？','The former ferry office','旧渡轮办公室'],
  ]],
  ['geography','Geography','地理','example-city',[
    ['Which side of town faces the sea?','城市哪一侧面向大海？','The eastern waterfront','东部滨水区'],
    ['What separates the two old districts?','什么分隔两个老城区？','The Lantern Canal','灯笼运河'],
    ['Where is the sheltered walking loop?','避风步行环线在哪里？','Inside the harbour basin','港池内侧'],
    ['Which landmark is highest?','哪个地标最高？','Observatory Hill','观测丘'],
    ['What lies west of the museum?','博物馆西侧是什么？','The cedar garden','雪松花园'],
    ['Which island is visible from the pier?','从码头可看到哪座岛？','Shell Island','贝壳岛'],
    ['What is the city’s small river called?','城市的小河叫什么？','The Willow River','柳河'],
    ['Where is the ferry terminal?','渡轮码头在哪里？','At the south quay','南码头'],
    ['What protects the inner harbour?','什么保护内港？','A crescent breakwater','新月形防波堤'],
    ['Where is the evening viewpoint?','傍晚观景点在哪里？','The old signal terrace','旧信号台'],
  ]],
  ['food','Food','美食','example-cafe',[
    ['What is the noodle house’s signature bowl?','面馆的招牌面是什么？','Sesame harbour noodles','芝麻港湾面'],
    ['What fills the market dumplings?','市场饺子包着什么馅？','Mushroom and chive','蘑菇韭菜'],
    ['What is served at afternoon tea?','下午茶供应什么？','Pear blossom cake','梨花糕'],
    ['What is the grill’s speciality?','烧烤店擅长什么？','Citrus-glazed vegetables','柑橘酱烤蔬菜'],
    ['What is the local breakfast bread?','当地早餐面包是什么？','A toasted sesame bun','烤芝麻包'],
    ['Which soup is sold beside the quay?','码头边卖什么汤？','White-pepper broth','白胡椒汤'],
    ['What accompanies the tea flight?','品茶组合搭配什么？','Three tiny rice sweets','三份迷你米点'],
    ['What is the market’s cooling drink?','市场的清凉饮品是什么？','Plum and mint cooler','梅子薄荷饮'],
    ['What finishes the shared dinner?','共享晚餐以什么结束？','Warm ginger pudding','温热姜汁布丁'],
    ['Which snack is wrapped in a leaf?','哪种点心用叶子包裹？','Sticky coconut rice','椰香糯米'],
  ]],
  ['attractions','Attractions','景点','example-park',[
    ['What is the park’s central landmark?','公园的中心地标是什么？','The Moon Gate','月门'],
    ['Where are the miniature boats displayed?','微型船只在哪里展出？','The canal pavilion','运河亭'],
    ['What can be seen at Lantern Courtyard Museum?','灯庭博物馆可看到什么？','Working lantern frames','可操作的灯笼骨架'],
    ['What is the shortest garden loop?','最短的花园环线是什么？','The fern path','蕨类小径'],
    ['Where is the quiet reading nook?','安静的阅读角在哪里？','Beneath the west veranda','西侧廊檐下'],
    ['What sits at the end of the pier?','码头尽头有什么？','A blue signal lantern','蓝色信号灯'],
    ['What is the rainy-day alternative?','雨天备选是什么？','The covered craft arcade','有顶工艺拱廊'],
    ['Where is the sunset stop?','日落停留点在哪里？','The tide steps','潮汐台阶'],
    ['What does the market workshop demonstrate?','市场工坊展示什么？','Paper folding','折纸'],
    ['What marks the garden’s north exit?','花园北出口有什么标记？','A pair of stone cranes','一对石鹤'],
  ]],
];
function source(){
  const w=prototype(),t=w.tables;
  const places={
    'example-city':['Harbor City','港湾城'], 'origin-airport':['Home Airport','出发机场'], 'arrival-airport':['Harbor Airport','港湾机场'],
    'example-hotel':['Harbor House','海港居'], 'example-museum':['Lantern Courtyard Museum','灯庭博物馆'],
    'example-park':['Moon Gate Garden','月门花园'], 'example-cafe':['Pearl Noodle Kitchen','明珠面馆'], 'example-grill':['Cedar Roof Grill','杉顶烧烤'],
  };
  for(const row of t.Places.slice(1)){[row[1],row[2]]=places[row[0]];if(!['city','airport'].includes(row[3])){row[5]='Fictional address · 8 Lantern Lane';row[6]='虚构地址 · 灯笼巷8号';}}
  t.Places.push(['garden-hotel','Canal Garden Inn','运河花园旅店','hotel','example-city','Fictional address · 12 Canal Walk','虚构地址 · 运河步道12号','','unknown'],['dumpling-room','Quay Dumpling Room','码头饺子馆','restaurant','example-city','','','','unknown']);
  t.Places.push(['regional-airport','Regional Airport','地区机场','airport','','','','','unknown']);
  const headings=[pair('Arrival and the lantern quarter','抵达与灯笼街区'),pair('Museum, noodles and a slow afternoon','博物馆、面食与悠闲午后'),pair('Choose a morning, meet for lunch','分组游览，共进午餐'),pair('One last lunch, then the airport','最后一顿午餐，然后前往机场')];
  const summaries=[pair('Leave bags at Harbor House, have a seated lunch, then choose the museum or a longer rest.','在海港居寄存行李，坐下来吃午餐，再选择博物馆或多休息一会儿。'),pair('Explore the courtyard museum; the garden stays optional and the afternoon leaves room to rest.','游览庭院博物馆；花园保持可选，下午留出休息时间。'),pair('Split between museum and garden, reunite for lunch, then move to Canal Garden Inn.','分别游览博物馆与花园，午餐会合，再搬往运河花园旅店。'),pair('Check out, enjoy a relaxed lunch, then eat dinner inside the terminal before the evening flight.','退房后悠闲吃午餐，再到航站楼吃晚餐，搭乘傍晚航班。')];
  t.Days.slice(1).forEach((r,i)=>{[r[2],r[3]]=headings[i];[r[4],r[5]]=summaries[i];});
  for(const [i,row]of t.Participants.slice(1).entries()){row[1]=['Avery','Blair','Casey','Drew'][i];row[2]=['艾维','布莱尔','凯西','德鲁'][i];row[3]='portrait-'+row[0];}
  t.Stays[1][3]='2099-04-03';t.Stays[1][9]='640.00';
  t.Stays.push(['stay-garden','garden-hotel','2099-04-03','2099-04-04','14:00','11:00',2,'pay_at_property','JPY','48000',4]);
  for(const r of t.Plan.slice(1))r[2]*=10;
  const find=id=>t.Plan.find(r=>r[0]===id);
  find('event-3-1-all')[3]='check_out';
  for(const id of ['event-3-5-all','event-3-7-all','event-4-1-all'])find(id)[4]='garden-hotel';
  const note=(id,en,zh)=>{const r=find(id);r[10]=en;r[11]=zh;};
  note('event-1-3-all','Leave bags; early room access is not assumed.','寄存行李，不假设能提前进入客房。');
  note('event-1-4-all','A 90-minute sit-down lunch before deciding how much to do.','预留90分钟坐下来吃午餐，再决定下午的活动量。');
  note('event-1-5-all','Optional after arrival; keep the row if choosing rest instead.','抵达后的可选活动；改为休息时仍保留此行。');
  note('event-2-3-all','A full seated lunch; no fixed booking immediately afterwards.','完整的坐席午餐；之后没有紧接的固定预订。');
  note('event-3-1-all','Leave the bags at Harbor House for collection after lunch.','把行李寄存在海港居，午餐后取回。');
  note('event-3-5-all','Check in at Canal Garden Inn and rest before dinner.','入住运河花园旅店，晚餐前休息。');
  note('event-4-4-all','Sit-down dinner inside the airport terminal.','在机场航站楼内坐下来吃晚餐。');
  const add=(id,day,order,kind,place,start,mins,party='all',en='',zh='')=>t.Plan.push([id,'day-'+day,order,kind,place,'',start,mins,party,'scheduled',en,zh]);
  add('demo-transfer-1',1,45,'transfer','example-museum','14:00',15,'all','Fictional walking allowance; not a verified route.','虚构步行预留时间，路线未经核实。');
  // This transfer belongs to the optional museum branch, so retain it as optional.
  t.Plan.at(-1)[9]='optional';
  add('demo-transfer-2',2,15,'transfer','example-museum','10:00',15);
  add('demo-transfer-3',2,25,'transfer','example-cafe','11:45',30);
  add('demo-transfer-4',2,34,'transfer','example-hotel','13:45',15);
  add('demo-rest-2',2,35,'rest','example-hotel','14:00',120);
  add('demo-transfer-parents',3,15,'transfer','example-museum','09:30',30,'parents');
  add('demo-transfer-couple',3,16,'transfer','example-park','09:30',30,'couple');
  add('demo-break-parents',3,31,'rest','example-museum','11:00',30,'parents');
  add('demo-meet-parents',3,32,'transfer','example-cafe','11:30',30,'parents');
  add('demo-meet-couple',3,33,'transfer','example-cafe','11:30',30,'couple');
  add('demo-hotel-change',3,45,'transfer','garden-hotel','13:30',30,'all','Collect the stored bags and transfer to the second hotel; fictional allowance.','取回寄存行李，再前往第二间酒店；时间为虚构示例。');
  add('demo-airport-rest',4,35,'rest','arrival-airport','14:45',60,'all','A seated break before the terminal dinner.','航站楼晚餐前坐下来休息。');
  t.Plan=[t.Plan[0],...t.Plan.slice(1).sort((a,b)=>a[1].localeCompare(b[1])||a[2]-b[2])];
  t.Flights.push(['flight-connection','EX099','regional-airport','origin-airport','2099-03-31T14:00:00+08:00','2099-03-31T16:00:00+08:00','confirmed']);
  t['Flight Groups'].push(['group-connection','flight-connection','DEMO-CONNECTION']);
  for(const pid of ['person-c','person-d'])t.Passengers.push(['group-connection',pid,pid==='person-c'?'18A':'18B','Economy','ticket-connection-'+pid]);
  for(const r of t.Passengers.slice(1)){
    if(r[0]==='group-out')r[4]='ticket-out-'+r[1];
    if(r[0]==='group-home'&&['person-a','person-c'].includes(r[1])){r[2]=r[1]==='person-a'?'21C':'21D';r[4]='ticket-home-'+r[1];}
  }
  for(const r of t.Passengers.slice(1))if(r[4])t.Documents.push([r[4],'ticket','https://example.org/demo-documents/'+r[4]+'.pdf','synthetic_example']);
  t.Documents.push(['voucher-harbor','hotel','https://example.org/demo-documents/harbor-voucher.pdf','synthetic_example'],['policy-example','insurance','https://example.org/demo-documents/policy.pdf','synthetic_example']);
  t.Reservations.push(['reservation-ferry','ferry','example-city','day-2','confirmed','yes','https://example.org/demo-bookings/ferry','Fictional booking example, not an added itinerary event.','虚构预订示例，并非新增已排定行程。'],['reservation-dinner','restaurant','example-grill','day-3','pending','no','https://example.org/demo-bookings/grill','Enquiry only; dinner time remains flexible.','仅为询问；晚餐时间保持灵活。']);
  t['Dinner Choices'].push(['choice-dumplings','event-2-5-all','dumpling-room','Dumplings','饺子','A quieter alternative to the grill.','比烧烤店更安静的备选。'],['choice-grill-day3','event-3-6-all','example-grill','Grill','烧烤','',''],['choice-cafe-day3','event-3-6-all','example-cafe','Noodles','面食','','']);
  for(const r of t.Media.slice(1)){r[4]='Fictional image placeholder; no actual photo or rights claim';r[5]='https://example.org/demo-assets';}
  for(let i=1;i<=4;i++){const asset='demo-banner-'+i;t.Media.push([asset,'https://example.org/demo-assets/'+asset+'.jpg','Day '+i+' · fictional banner','第'+i+'天 · 虚构横幅','Fictional placeholder','https://example.org/demo-assets']);t.Days[i][7]=asset;}
  for(const r of t.Participants.slice(1))t.Media.push([r[3],'https://example.org/demo-assets/'+r[3]+'.png',r[1]+' · fictional avatar',r[2]+' · 虚构头像','Fictional placeholder','https://example.org/demo-assets']);
  for(let n=1;n<=3;n++)t.Media.push(['garden-photo-'+n,'https://example.org/demo-assets/garden-'+n+'.jpg','Garden detail '+n+' · fictional','花园细节'+n+' · 虚构','Fictional placeholder','https://example.org/demo-assets']);
  const original=t.Reading[1];original[3]='How this workbook stays editable';original[4]='如何保持这个工作簿可编辑';
  t['Quiz Questions'][1][1]='architecture';
  topics.forEach(([theme,title,zh,place,facts])=>{
    const article='reading-'+theme;
    t.Reading.push([article,place,theme,title,zh,'Fictional Harbor City guide — all names, customs and history below are invented for this test trip.\n\n'+facts.map(([q,,a])=>q+' '+a+'.').join('\n'), '虚构港湾城指南：以下名称、习俗与历史均为这个测试行程编造。\n\n'+facts.map(([,q,,a])=>q+a+'。').join('\n'),'https://example.org/demo-reading/'+theme]);
    facts.forEach(([en,qzh,answer,azh],i)=>{
      if(theme==='architecture'&&i===9)return; // Retain the original authoring question as the tenth example.
      const choices=[pair(answer,azh),...Array.from({length:3},(_,j)=>pair(facts[(i+j+1)%10][2],facts[(i+j+1)%10][3]))];
      const shift=i%4,options=choices.slice(shift).concat(choices.slice(0,shift)),correct='ABCD'[(4-shift)%4];
      t['Quiz Questions'].push(['demo-'+theme+'-'+(i+1),theme,en,qzh,...options.flat(),correct,'In this fictional guide: '+answer+'.','在这份虚构指南中：'+azh+'。',article]);
    });
  });
  for(let n=1;n<=3;n++)t.Photos.push(['reading-attractions','garden-photo-'+n,n,['Moon Gate','Fern path','Canal pavilion'][n-1],['月门','蕨类小径','运河亭'][n-1]]);
  return w;
}
function dummy(){
  const result=base.demo(source()),t=result.tabs;
  t['Trip setup'][2][1]='Harbor City · four fictional days';
  t['Trip setup'].push(['Pre-trip connection','flight-connection','Source record only; does not create Day 0'],['Quiz themes','6 × 10 questions','Culture/customs, architecture, history, geography, food and attractions'],['Trip name (中文)','港湾城 · 四天虚构行程','Bilingual preview title; fictional demonstration only']);
  t.Availability.push(['event-1-5-all','2099-04-01','14:00','16:30',60,'yes','unverified','https://example.org/demo-evidence','','Fictional window; not a verified opening time.'],['event-2-4-all','2099-04-02','09:00','17:00',60,'yes','unverified','https://example.org/demo-evidence','','Retained skipped garden; do not delete it.'],['event-3-2-parents','2099-04-03','09:30','12:00',60,'yes','unverified','https://example.org/demo-evidence','','Parents branch only.']);
  t['Travel links'].push(['example-museum','example-cafe','day-2',30,'walk','unverified','https://example.org/demo-evidence'],['example-cafe','example-hotel','day-2',15,'walk','unverified','https://example.org/demo-evidence'],['example-hotel','garden-hotel','day-3',30,'taxi','unverified','https://example.org/demo-evidence'],['garden-hotel','arrival-airport','day-4',45,'taxi','unverified','https://example.org/demo-evidence']);
  t.Checks.find(r=>r[0]==='Photo references')[2]='Six illustrative references; no verified photographs';
  t.Start[8][1]='Day 3 splits the group in the morning, reunites for lunch and changes hotel. Groups stores the sample membership.';
  t.Start[10][1]='Examples deliberately retain two missing seats, one cabin, two ticket links and one required unbooked activity.';
  t.Start.push(['Demo destination','Harbor City · fictional four-day trip'],['Quiz examples','Six themes, ten bilingual questions each. All answers refer to fictional guide text or the original workbook article.'],['Pre-trip flight','EX099 is a separate booking record on 31 March; Day 1 remains 1 April.']);
  result.descriptions['Quiz Questions']='Six fictional themes with ten bilingual questions each; answers point to prepared dummy reading.';
  base.read(t);return result;
}
module.exports={dummy,source,topics};
