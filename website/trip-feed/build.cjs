const fs=require('node:fs'),path=require('node:path');
const directory=path.join(__dirname,'generated');
fs.mkdirSync(directory,{recursive:true});
fs.writeFileSync(path.join(directory,'Validators.gs'),require('../scripts/apps-script-bundle.cjs').bundle('trip-feed','TripFeed'));
fs.copyFileSync(require.resolve('core-js-pure/LICENSE',{paths:[path.resolve(__dirname,'../itinerary-editor')]}),path.join(directory,'URL-LICENSE.txt'));
for(const file of ['Code.gs','appsscript.json'])fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
console.log('Built read-only trip feed using shared strict validators and public projection.');
