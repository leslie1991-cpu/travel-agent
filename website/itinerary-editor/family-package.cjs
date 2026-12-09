// Separate owner-executed family artifact. Authenticated packaging is unchanged.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),acorn=require('acorn');
const {check}=require('../scripts/apps-script-syntax.cjs');
const removed=['doGet','doPost','getEditor','saveEditor','setupImmediateScheduling_'];
function schedulingSource(source){
 const ast=acorn.parse(source,{ecmaVersion:2020}),functions=ast.body.filter(node=>node.type==='FunctionDeclaration'),ranges=[];
 for(const name of removed){const matches=functions.filter(node=>node.id.name===name);assert.equal(matches.length,1,'Expected exactly one '+name);ranges.push(matches[0]);}
 return ranges.sort((a,b)=>b.start-a.start).reduce((text,node)=>text.slice(0,node.start)+text.slice(node.end),source);
}
function privateSchedulingMethods(source){
 const names=['getImmediateEditor','getImmediateChoices','saveImmediateEditor','cancelImmediateEditor'],ast=acorn.parse(source,{ecmaVersion:2020}),changes=[];
 for(const name of names){const declarations=ast.body.filter(node=>node.type==='FunctionDeclaration'&&node.id.name===name);assert.equal(declarations.length,1,'Expected scheduling method '+name);changes.push(declarations[0].id);}
 return changes.sort((a,b)=>b.start-a.start).reduce((text,node)=>text.slice(0,node.end)+'_'+text.slice(node.end),source);
}
function packageFamilyEditor(generated,directory){
 const names=['Schedule.gs','TableSchedule.gs','EntityTimeSchedule.gs','EntityStructural.gs','TableSources.gs','EntitySources.gs','RegistryAuthority.gs','EntityTransitions.gs','EditorChoices.gs'];
 const core=schedulingSource(fs.readFileSync(path.join(generated,'Code.gs'),'utf8'));
 for(const required of ['editorScheduleAccess_','editorActor_'])assert.match(core,new RegExp('function '+required+'\\('),'Family scheduling access upgrade required');
 const implementation=privateSchedulingMethods(names.map(name=>fs.readFileSync(path.join(generated,name),'utf8')).join('\n\n')+'\n\n'+core);
 const source='const EDITOR_FAMILY_DEPLOYMENT=true;\n'+implementation+'\n\n'+fs.readFileSync(path.join(__dirname,'FamilyEntrypoint.gs'),'utf8');
 check(source,'Separate anonymous family scheduling package');
 const ast=acorn.parse(source,{ecmaVersion:2020}),publicFunctions=ast.body.filter(node=>node.type==='FunctionDeclaration'&&!node.id.name.endsWith('_')).map(node=>node.id.name).sort();
 assert.deepEqual(publicFunctions,['cancelImmediateEditor','doGet','doPost','getImmediateChoices','getImmediateEditor','saveImmediateEditor'].sort(),'Unexpected family public RPC surface');
 const original=JSON.parse(fs.readFileSync(path.join(generated,'appsscript.json'),'utf8'));
 assert.deepEqual(original.webapp,{access:'ANYONE',executeAs:'USER_ACCESSING'},'Expected unchanged authenticated input manifest');
 assert.ok(original.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email')&&!original.oauthScopes.some(scope=>scope.includes('/auth/drive')),'Unexpected source permissions');
 const manifest={...original,webapp:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'}};
 fs.mkdirSync(directory,{recursive:true});
 for(const name of ['Code.gs','ImmediateEditor.html','appsscript.json','package.json'])assert.ok(!fs.existsSync(path.join(directory,name)),'Refusing to overwrite existing family artifact '+name);
 fs.writeFileSync(path.join(directory,'Code.gs'),source);fs.writeFileSync(path.join(directory,'appsscript.json'),JSON.stringify(manifest,null,2)+'\n');
 for(const name of ['ImmediateEditor.html','URL-LICENSE.txt'])fs.copyFileSync(path.join(generated,name),path.join(directory,name));
 const receipt={format:'family-editor-package-v1',codeSha256:crypto.createHash('sha256').update(source).digest('hex'),compactMode:'structural-gated',publicFunctions,identity:'shared-family',ownerAdministrationIncluded:false};
 fs.writeFileSync(path.join(directory,'package.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
module.exports={packageFamilyEditor,schedulingSource,privateSchedulingMethods};
if(require.main===module){const args=process.argv.slice(2);assert.ok(args.length===2&&args[0]==='--output','Usage: node website/itinerary-editor/family-package.cjs --output <private-directory>');console.log(JSON.stringify(packageFamilyEditor(path.join(__dirname,'generated'),path.resolve(args[1]))));}
