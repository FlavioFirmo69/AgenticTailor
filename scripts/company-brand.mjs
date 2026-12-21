import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Same square viewport and 3:1 source as app/Brand.tsx.
const png=readFileSync(new URL('../public/branding/cesare-strategy-navy.png',import.meta.url));
const etag='"'+createHash('sha256').update(png).digest('hex')+'"';
const src='/branding/cesare-strategy-navy.png';
export const emblem=`<span class="at-emblem" aria-hidden="true"><img src="${src}" width="2172" height="724" alt=""></span>`;
export const brandLink=`<a href="/" class="at-brand" aria-label="Agentic Tailor">${emblem}<span>Agentic Tailor</span></a>`;
export const brandStyles=`
.at-brand{display:inline-flex;align-items:center;gap:10px;font-size:16px;font-weight:500;letter-spacing:-.4px;white-space:nowrap;text-decoration:none;color:#17365d}
.at-emblem{display:block;position:relative;overflow:hidden;width:40px;height:40px;flex:none}
.at-emblem img{display:block;position:absolute;left:-2.5%;top:0;width:300%;height:100%;max-width:none}
body:has(.workspace[data-mode=dark]) .at-emblem img{filter:brightness(0) invert(1)}
body:has(.workspace[data-mode=dark]) .at-brand{color:white}
@media(max-width:760px){.at-brand{font-size:14px;gap:7px}.at-brand .at-emblem{width:30px;height:30px}}
`;
export function serveBrand(req,res){
 if(req.method!=='GET'||req.url!==src)return false;
 res.setHeader('Cache-Control','private, max-age=86400');
 res.setHeader('ETag',etag);
 if(req.headers['if-none-match']===etag)res.writeHead(304).end();
 else res.writeHead(200,{'Content-Type':'image/png','Content-Length':png.length}).end(png);
 return true;
}
