// Fictional source preparation for the isolated demo and synthetic tests only.
// Readers never import these records or fall back to them for missing Sheets.
const {extensions}=require('./trip-template-contract.cjs');
function addBackups(tabs){
 const records=[
  ['lantern-workshop','Lantern Workshop','灯笼工坊','day-1','day-3',60,'indoor','Try paper-lantern making at a sheltered workbench; a quieter alternative to the museum.','在室内工作台体验纸灯笼制作，可作为博物馆之外的安静选择。'],
  ['harbour-gallery','Harbour Gallery','海港画廊','day-1','day-3',45,'indoor','Browse harbour sketches and small boat models when a short indoor visit suits the day.','欣赏海港速写和小船模型，适合安排短暂的室内参观。'],
  ['canal-walk','Canal Walk','运河漫步','day-1','day-3',45,'outdoor','Take an easy canal-side loop past the old footbridge, with benches for a rest.','沿运河轻松绕行，经过旧步行桥，可在长椅上休息。'],
  ['signal-terrace','Signal Terrace','信号台露台','day-2','day-3',30,'outdoor','A short climb to a lookout over the harbour; choose a clear, comfortable afternoon.','短程登高俯瞰海港，适合天气晴朗、体力充足的下午。'],
 ];
 tabs.Places.push(...records.map(([id,en,zh])=>[en,zh,'attraction','','','','unknown','example-city',id]));
 tabs['Backup options']=[extensions['Backup options'],...records.map(([id,_en,_zh,from,until,minutes,setting,en,zh])=>['backup-'+id,id,from,until,minutes,setting,en,zh,'synthetic','https://example.org/fictional/'+id])];
 return tabs;
}
module.exports={addBackups};
