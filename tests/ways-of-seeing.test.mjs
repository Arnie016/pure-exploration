import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {rooms} from '../public/games/ways-of-seeing/collection.mjs';
import {artists,findArtists} from '../public/games/ways-of-seeing/atlas.mjs';
test('100 distinct artist candidates, only curated rooms appear in the open filter',()=>{
 assert.equal(artists.length,100);assert.equal(new Set(artists).size,100);
 assert.deepEqual(new Set(findArtists('',true)),new Set(rooms.map(r=>r.artist)));
 assert.deepEqual(findArtists('Monet',true),[]);
});
test('artist search handles accents, case, empty and unmatched input',()=>{
 assert.deepEqual(findArtists('CEZANNE'),['Paul Cézanne']);assert.deepEqual(findArtists('hokusai'),['Katsushika Hokusai']);
 assert.equal(findArtists('').length,100);assert.deepEqual(findArtists('nonexistent-artist'),[]);
});
test('each open room has a historical image and a direct museum attribution',()=>{
 for(const r of rooms){assert.ok(existsSync(new URL(`../public/games/ways-of-seeing/assets/${r.id}.jpg`,import.meta.url)));assert.match(r.source,/^https:\/\/www\.metmuseum\.org\/art\/collection\/search\/\d+$/);assert.ok(r.credit&&r.date&&r.medium);}
 assert.ok(existsSync(new URL('../public/games/ways-of-seeing/assets/dreamscape.jpg',import.meta.url)));
});
