const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture}=require('../tests/fixtures/schedule.cjs');
const {model}=require('./itinerary-edit.cjs');
function previewScheduleEditor(){
 const state=model(fixture(),'example',true);state.pending=[];
 const json=JSON.stringify(state).replace(/</g,'\\u003c');
 const bridge='<script>globalThis.google={script:{run:{withSuccessHandler(success){this.success=success;return this;},withFailureHandler(failure){this.failure=failure;return this;},getEditor(){this.success('+json+');},saveEditor(){this.failure({message:"Synthetic preview only. No Google Sheet was changed."});}}}};</script>';
 return fs.readFileSync(path.join(__dirname,'../itinerary-editor/Editor.html'),'utf8')
  .replace('<?!= JSON.stringify(trip) ?>','"example"')
  .replace('<h1>Adjust schedule</h1>','<h1>Adjust schedule</h1><p role="note">Synthetic preview · no Google connection or saves</p>')
  .replace('</head>','</head>'+bridge);
}
if(require.main===module){
 const output=path.resolve(process.argv[2]??path.join(__dirname,'../.private/itinerary-editor/preview/index.html'));
 const repo=path.resolve(__dirname,'../..'),privateRoot=path.resolve(__dirname,'../.private');
 assert.ok(!output.startsWith(repo+path.sep)||output.startsWith(privateRoot+path.sep),'Keep generated previews private');
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,previewScheduleEditor());
 console.log('Synthetic owner schedule preview generated; Google access and browser QA are not established.');
}
module.exports={previewScheduleEditor};
