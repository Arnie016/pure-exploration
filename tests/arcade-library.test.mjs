import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
function load(path,imports={}){const source=readFileSync(new URL(path,import.meta.url),'utf8');const ctx={exports:{},require:key=>{if(!(key in imports))throw Error(key);return imports[key];}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx.exports;}
const catalogue=load('../app/projects.ts');
const {games,featuredIds,lanes,findGames,validIds,gameLink}=load('../app/arcade/model.ts',{'../projects':catalogue});
test('only existing playable catalogue entries enter the library',()=>{assert.ok(games.length>=10);assert.equal(new Set(games.map(p=>p.id)).size,games.length);for(const p of games){assert.equal(p.category,'Play');assert.ok(p.url);assert.equal(gameLink(p),catalogue.worldHref(p));if(p.url.startsWith('/'))assert.ok(existsSync(new URL('../public'+p.url.split('?')[0],import.meta.url)),p.url);}});
test('featured games and shelf destinations resolve; supplied local previews exist',()=>{for(const id of [...featuredIds,...lanes.flatMap(l=>l.ids)])assert.ok(games.find(p=>p.id===id),id);for(const p of games){if(p.trailer?.startsWith('/'))assert.ok(existsSync(new URL('../public'+p.trailer,import.meta.url)),p.trailer);if(p.image?.startsWith('/'))assert.ok(existsSync(new URL('../public'+p.image,import.meta.url)),p.image);}});
test('search supports titles, descriptions and categories without creating results',()=>{assert.equal(findGames('  BLOOM ')[0].id,'hollow-bloom');assert.equal(findGames('there-is-no-such-game').length,0);assert.equal(findGames('').length,games.length);assert.ok(findGames('flying').length>0||findGames('flight').length>0);});
test('saved lists reject corrupt, retired, duplicate and excessive entries',()=>{assert.equal(validIds(null).length,0);assert.equal(validIds({saved:['hollow-bloom']}).length,0);assert.equal(JSON.stringify(validIds(['hollow-bloom','hollow-bloom','nonexistent',42])),JSON.stringify(['hollow-bloom']));assert.ok(validIds(games.map(p=>p.id)).length<=12);});
