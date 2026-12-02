const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..'), directory = path.join(__dirname, 'generated');
fs.mkdirSync(directory, {recursive:true});
const output=require('../scripts/apps-script-bundle.cjs').bundle('itinerary-edit','ItineraryEditor');
fs.writeFileSync(path.join(directory,'Validators.gs'),output);
fs.copyFileSync(require.resolve('core-js-pure/LICENSE'),path.join(directory,'URL-LICENSE.txt'));
for(const file of ['Code.gs','Editor.html','appsscript.json']) fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
console.log('Built owner editor with unchanged schema, importer, export and preservation modules.');
