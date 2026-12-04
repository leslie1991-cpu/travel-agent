// Original vector placeholders for a fictional workbook, not travel photographs.
const fs=require('node:fs'),path=require('node:path');
const escape=value=>String(value).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
function artwork(rows,target) {
  fs.mkdirSync(target,{recursive:true});
  rows.slice(1).forEach((row,index)=>{
    const [id,,alt]=row;
    if(!/^[a-z0-9-]+$/.test(id))throw Error('Invalid illustration ID');
    const hue=[158,199,29,228][index%4],sky=`hsl(${hue} 35% 91%)`,ink=`hsl(${hue} 25% 36%)`;
    const portrait=id.startsWith('portrait-');
    const body=portrait?`<rect width="240" height="240" fill="${sky}"/><circle cx="120" cy="91" r="40" fill="${ink}"/><path d="M35 240v-30a85 85 0 0 1 170 0v30" fill="${ink}"/>`:
      `<rect width="960" height="480" fill="${sky}"/><circle cx="740" cy="100" r="53" fill="#edd9ad"/><path d="M0 285Q180 95 365 250T960 218V480H0" fill="${ink}" opacity=".2"/><path d="M0 340Q290 265 525 338T960 310V480H0" fill="#8eb9bd" opacity=".62"/><path d="M0 390Q290 350 525 390T960 375" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>`+
      [0,1,2,3,4].map((n)=>{const x=155+n*112,y=205+((index+n)%3)*18;return `<path d="M${x} 330V${y}l42-27 42 27v${330-y}" fill="${n%2?'#d8bd9c':'#f3e5ce'}" stroke="${ink}" stroke-width="2"/><path d="M${x-7} ${y}l49-32 49 32" fill="none" stroke="${ink}" stroke-width="5"/><path d="M${x+30} 330v-40h24v40" fill="${ink}"/><rect x="${x+17}" y="${y+20}" width="14" height="20" rx="4" fill="${ink}"/><rect x="${x+53}" y="${y+20}" width="14" height="20" rx="4" fill="${ink}"/>`;}).join('')+
      '<text x="32" y="448" fill="#365255" font-family="sans-serif" font-size="19">Fictional illustration · not a photograph</text>';
    fs.writeFileSync(path.join(target,id+'.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${portrait?'240 240':'960 480'}" role="img"><title>${escape(alt)}</title>${body}</svg>\n`);
  });
}
if(require.main===module){const [input,target]=process.argv.slice(2);artwork(JSON.parse(fs.readFileSync(input)).Media,target);}
module.exports={artwork};
