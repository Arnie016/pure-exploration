import {projects,worldHref} from '../app/projects';
const ORIGIN='https://arnz.dev';
/** sitemap.xml and robots.txt, generated from the world catalogue so new worlds are indexed automatically. */
export function seo(url:URL):Response|null{
 if(url.pathname==='/robots.txt')return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${ORIGIN}/sitemap.xml\n`,{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=3600'}});
 if(url.pathname!=='/sitemap.xml')return null;
 const paths=new Set(['/','/worlds','/discover','/leaderboard','/privacy']);
 for(const p of projects){if(p.featured===false||!p.url)continue;const h=worldHref(p);if(h.startsWith('/'))paths.add(h.split('?')[0]);}
 const body=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...paths].map(p=>`<url><loc>${ORIGIN}${p}</loc><changefreq>${p==='/'?'daily':'weekly'}</changefreq><priority>${p==='/'?'1.0':p==='/worlds'?'0.9':'0.7'}</priority></url>`).join('\n')}\n</urlset>\n`;
 return new Response(body,{headers:{'content-type':'application/xml; charset=utf-8','cache-control':'public, max-age=3600'}});
}
