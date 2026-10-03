import {spawnSync} from 'node:child_process';
import {rmSync} from 'node:fs';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {transform} from 'esbuild';
import {init,parse} from 'es-module-lexer';
const built=spawnSync(process.execPath,['node_modules/vinext/dist/cli.js','build'],{stdio:'inherit',env:process.env});
if(built.error)throw built.error;
if(built.status!==0)process.exit(built.status||1);
// Glorp has no catalogue portal. Keep its source, exclude its unused hosted media.
rmSync('dist/client/games/glorp',{recursive:true,force:true});
// Tides loads runtime-materials; this unreferenced texture source pack is not runtime content.
// Preserve public source assets, excluding only their deployment copy to fit hosting limits.
rmSync('dist/client/games/tides/assets/generated/corsair-tides/textures-v3',{recursive:true,force:true});
// These source-art sheets are also unreferenced by the bundled Tides runtime.
for(const name of ['stylized-ocean-texture-tile','ship-damage-vfx-sheet','floating-shipyard-shop-kiosk','rogue-wave-vfx-sheet','weather-wind-vfx-sheet']){
 rmSync(`dist/client/games/tides/assets/generated/corsair-tides/${name}.png`,{force:true});
}
// Runtime uses hero-web.png and adventure-chart.jpg; preserve those optimized versions.
rmSync('dist/client/games/tides/landing/tides-of-infamy-hero.png',{force:true});
rmSync('dist/client/games/tides/assets/map/adventure-chart.png',{force:true});

// Same dimensions, lighter runtime encoding; original retained in source.
rmSync('dist/client/games/spacetime-lab/assets/textures/mars-like-albedo-gpt-image-2.png',{force:true});

// Museum runtime uses the optimized JPEG; retain the original generated PNG in source only.
rmSync('dist/client/games/ways-of-seeing/assets/dreamscape.png',{force:true});

// Compact deployment copies only. Preserve source, licenses, names, imports and exports.
await init;
let vendorBytesSaved=0;
async function compactVendorModules(directory){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const path=`${directory}/${entry.name}`;
  if(entry.isDirectory()){await compactVendorModules(path);continue;}
  if(!path.includes('/vendor/')||!path.endsWith('.js'))continue;
  const original=await readFile(path,'utf8');
  if(Buffer.byteLength(original)<100000)continue;
  const result=await transform(original,{minify:true,keepNames:true,legalComments:'inline',target:'esnext'});
  const signature=code=>{
   const [imports,exports]=parse(code);
   return JSON.stringify({imports:imports.map(item=>item.n??code.slice(item.s,item.e)),exports:exports.map(item=>item.n).sort()});
  };
  if(signature(original)!==signature(result.code))throw new Error(`Module interface changed: ${path}`);
  const saved=Buffer.byteLength(original)-Buffer.byteLength(result.code);
  if(saved>0){await writeFile(path,result.code);vendorBytesSaved+=saved;}
 }
}
await compactVendorModules('dist/client/games');
console.log(`Vendor deployment copies compacted: ${vendorBytesSaved} bytes saved; module interfaces preserved.`);
