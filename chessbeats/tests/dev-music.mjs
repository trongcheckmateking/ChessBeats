// Regression: Vite must proxy /library as audio, never return index.html.
import {spawn} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const dir=await mkdtemp(join(tmpdir(),'chessbeats-dev-'))
const children=[];let browser
async function launch(args,env,url){const c=spawn(process.execPath,args,{env:{...process.env,...env},stdio:'pipe'});children.push(c);let log='';c.stderr.on('data',s=>log+=s);for(let i=0;i<100;i++){try{if((await fetch(url)).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error(log)}
try {
 await launch(['server/index.js'],{PORT:'3001',DATA_DIR:dir},'http://localhost:3001/api/stats')
 await launch(['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5179','--strictPort'],{},'http://127.0.0.1:5179')
 const base='http://127.0.0.1:5179',tracks=await(await fetch(base+'/api/music-library')).json()
 for(const t of tracks){const r=await fetch(base+t.url,{headers:{Range:'bytes=0-43'}});assert.equal(r.status,206);assert.match(r.headers.get('content-type'),/audio/);assert.equal(Buffer.from(await r.arrayBuffer()).toString('ascii',0,4),'RIFF')}
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']}: {})})
 const page=await browser.newPage();await page.goto(base)
 for(const t of tracks){await page.evaluate(async url=>{const a=document.createElement('audio');a.src=url;document.body.append(a);await a.play();await new Promise((resolve,reject)=>{const end=Date.now()+5000;const timer=setInterval(()=>{if(a.currentTime>0.1){clearInterval(timer);a.pause();a.remove();resolve()}else if(Date.now()>end){clearInterval(timer);reject(Error('audio did not advance'))}},50)})},t.url)}
 console.log(`PASS: ${tracks.length} library tracks return audio/206 and play through Vite`)
}finally{await browser?.close();for(const c of children.reverse()){if(c.exitCode===null){const done=new Promise(r=>c.once('exit',r));c.kill();await done}}await rm(dir,{recursive:true,force:true})}
