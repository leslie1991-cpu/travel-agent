// Private preview packaging; table compilation is shared with source services.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {renderPages}=require('./import-website-data.cjs');
const compiler=require('./compile-trip-workbook.cjs');
function compile(tabs,options={}){
 if(!tabs.Participants&&!tabs['Place coordinates']&&!tabs['Plan origins']&&!tabs['Backup options']&&!tabs['Lunch Choices']&&!tabs['Flight services']&&!tabs['Food shortlist']&&!tabs['Food meals'])return compiler.compile(tabs,options);
 const input=require('./trip-template-contract.cjs').inspect(tabs,options);
 const {sharedProfiles,...compileOptions}=options;
 const result=compiler.compile(input.base,{...compileOptions,coordinates:input.coordinates,origins:input.origins,backupOptions:input.backupOptions,lunchChoices:input.lunchChoices,foodShortlist:input.foodShortlist,flightServices:input.flightServices});
 result.report.profileSource=input.profileSource;
 if(input.profileSource==='registry')result.report.limitations[0]='Registry profile join active in this preview; production trips remain on their existing readers';
 return {...result,members:input.members};
}

function build(tabs, outputDirectory, options) {
  const result=compile(tabs,options), target=path.resolve(outputDirectory), repo=path.resolve(__dirname,'../..');
  assert.ok(target.startsWith(path.join(repo,'website/.private/')),'Write demonstration previews only under website/.private');
  const template=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8');
  fs.mkdirSync(path.join(target,'demo'),{recursive:true});
  let page=[...renderPages(result.data,template).values()][0];
  if(options?.schedulePreview){
   const q=JSON.stringify(options.schedulePreview).replace(/</g,'\\u003c');
   page=page.replace('</head>','<style>'+fs.readFileSync(path.join(__dirname,'../src/schedule-preview.css'),'utf8')+'</style></head>');
   page=page.replace('</body>','<script id="schedule-preview-config" type="application/json">'+q+'</script><script>'+fs.readFileSync(path.join(__dirname,'../src/schedule-preview.js'),'utf8')+'</script></body>');
  }
  page=page.replace('<main>','<main><aside style="padding:8px 12px;margin:8px 0;border:1px dashed var(--border);border-radius:8px;font-size:var(--text-label)">Fictional workbook preview · 虚构行程预览<br><span id="schedule-preview-notice">'+(options?.schedulePreview?'Try itinerary changes · preview only, not saved to Sheets.':'Read-only snapshot; no live sync.')+'</span> Illustrations and document links are examples.</aside>');
  fs.writeFileSync(path.join(target,'demo/index.html'),page);
  fs.writeFileSync(path.join(target,'index.html'),'<meta http-equiv="refresh" content="0;url=/demo/">');
  fs.writeFileSync(path.join(target,'preview-report.json'),JSON.stringify(result.report,null,2));
  // Only the shared brand asset is copied; trip content comes from the workbook.
  for(const name of ['leslie-emily.jpeg','booking-vignette.png']) {
    const asset=path.join(__dirname,'../dist',name);if(fs.existsSync(asset))fs.copyFileSync(asset,path.join(target,name));
  }
  return result;
}
if(require.main===module) {
  const [input,output,retrievedAt,shared]=process.argv.slice(2);assert.ok(input&&output&&retrievedAt,'Usage: node preview-trip-workbook.cjs evaluated-tabs.json website/.private/dummy-preview/site ORIGINAL_CAPTURE_TIME_ISO [registry-profiles.json]');
  console.log(JSON.stringify(build(JSON.parse(fs.readFileSync(input,'utf8')),output,{retrievedAt,...(shared?{sharedProfiles:JSON.parse(fs.readFileSync(shared,'utf8'))}:{})}).report,null,2));
}
module.exports={compile,build};
