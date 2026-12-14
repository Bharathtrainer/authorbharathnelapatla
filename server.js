'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const password = process.env.READER_PASSWORD || '';
const secret = process.env.SESSION_SECRET || '';
if (password.length < 12 || secret.length < 32) {
  console.error('READER_PASSWORD (>=12 characters) and SESSION_SECRET (>=32 characters) are required.');
  process.exit(1);
}
const PORT = Number(process.env.PORT || 3000);
const SITE = path.join(__dirname, 'public');
const failures = new Map();
const ttl = 12 * 3600 * 1000;
const hmac = s => crypto.createHmac('sha256', secret).update(s).digest('hex');
const safe = (a,b) => {
  const x=Buffer.from(String(a)), y=Buffer.from(String(b));
  return x.length===y.length && crypto.timingSafeEqual(x,y);
};
const valid = req => {
  const c = (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('reader_session='));
  if (!c) return false;
  const raw = c.slice('reader_session='.length), i=raw.indexOf('.');
  if (i<1) return false;
  const time=Number(raw.slice(0,i)), sig=raw.slice(i+1);
  return Number.isFinite(time) && time <= Date.now() && Date.now()-time < ttl && safe(sig,hmac(String(time)));
};
const cookie = (value, req, maxAge) => {
  const secure = (req.headers['x-forwarded-proto']||'').split(',')[0]==='https';
  return 'reader_session='+value+'; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':'')+'; Max-Age='+maxAge;
};
function json(res,code,value,headers={}) {
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8',...headers});
  res.end(JSON.stringify(value));
}
const files={'/':'index.html','/app.js':'app.js','/styles.css':'styles.css'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const app=http.createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',[
    "default-src 'none'","script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
    "style-src 'self'","connect-src 'self' https://cdnjs.cloudflare.com",
    "worker-src blob: https://cdnjs.cloudflare.com","img-src 'self' data: blob:",
    "font-src 'self'","base-uri 'none'","form-action 'self'","frame-ancestors 'none'"
  ].join('; '));
  const url=new URL(req.url||'/', 'http://localhost');
  if (url.pathname==='/healthz') return json(res,200,{ok:true});
  if (url.pathname==='/api/session' && req.method==='GET') return json(res,200,{authenticated:valid(req)});
  if (url.pathname==='/api/logout' && req.method==='POST') return json(res,200,{ok:true},{'Set-Cookie':cookie('',req,0)});
  if (url.pathname==='/api/login' && req.method==='POST') {
    const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0];
    const previous=failures.get(ip)||{n:0,at:0};
    if (previous.n>=7 && Date.now()-previous.at<60000) return json(res,429,{error:'Too many attempts. Try again later.'});
    let body=''; req.on('data',chunk=>{ body+=chunk; if(body.length>4096) req.destroy(); });
    return req.on('end',()=>{
      let supplied=''; try { supplied=JSON.parse(body).password || ''; } catch {}
      if (!safe(supplied,password)) {
        failures.set(ip,{n:previous.n+1,at:Date.now()});
        return json(res,401,{error:'Incorrect password.'});
      }
      failures.delete(ip);
      const now=String(Date.now());
      return json(res,200,{ok:true},{'Set-Cookie':cookie(now+'.'+hmac(now),req,Math.floor(ttl/1000))});
    });
  }
  if (req.method!=='GET' || !files[url.pathname]) return json(res,404,{error:'Not found'});
  const file=path.join(SITE,files[url.pathname]);
  fs.readFile(file,(err,data)=>{
    if(err) return json(res,404,{error:'Not found'});
    res.writeHead(200,{'Content-Type':types[path.extname(file)]});
    res.end(data);
  });
});
app.listen(PORT,'0.0.0.0',()=>console.log('Reading Room listening on '+PORT));
