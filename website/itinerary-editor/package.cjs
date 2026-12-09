// Consolidated authenticated editor package, never the public feed/results app.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {check}=require('../scripts/apps-script-syntax.cjs');
function packageEditor(generated,directory){
 const files=['Validators.gs','Schedule.gs','TableSchedule.gs','NewTripWorkbook.gs','EntityTimeSchedule.gs','EntityStructural.gs','TableSources.gs','EntitySources.gs','RegistryAuthority.gs','BookingAuthority.gs','EntityTransitions.gs','Enrollment.gs','Activation.gs','EditorChoices.gs','DemoSnapshot.gs','NewTripAuthority.gs','NewTrip.gs','Code.gs'];
 const source=files.map(file=>fs.readFileSync(path.join(generated,file),'utf8')).join('\n\n');
 check(source,'Consolidated authenticated editor');
 if((source.match(/function doGet\(/g)||[]).length!==1||(source.match(/function doPost\(/g)||[]).length!==1)throw Error('Unexpected editor HTTP handlers');
 const manifest=JSON.parse(fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'));
 if(manifest.webapp?.executeAs!=='USER_ACCESSING'||!manifest.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email')||manifest.oauthScopes.some(scope=>scope.includes('/auth/drive')))throw Error('Unexpected editor identity/permissions');
 fs.mkdirSync(directory,{recursive:true});fs.writeFileSync(path.join(directory,'Code.gs'),source);
 for(const file of ['Editor.html','ImmediateEditor.html','appsscript.json','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,file),path.join(directory,file));
 const receipt={format:'authenticated-editor-package-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex'),compactMode:'time-and-structural-gated'};
 fs.writeFileSync(path.join(directory,'package.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
if(require.main===module){
 const args=process.argv.slice(2);if(args.length!==2||args[0]!=='--output')throw Error('Usage: node website/itinerary-editor/package.cjs --output <private-directory>');
 console.log(JSON.stringify(packageEditor(path.join(__dirname,'generated'),path.resolve(args[1]))));
}
module.exports={packageEditor};
