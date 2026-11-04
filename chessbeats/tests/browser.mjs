import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'chessbeats-browser-data-'))
const port=Number(process.env.TEST_PORT || 3240),base=`http://127.0.0.1:${port}`
const shotDir=path.resolve(process.env.SCREENSHOT_DIR || 'QA/screenshots');await fs.mkdir(shotDir,{recursive:true})
let server,browser,checks=0;const errors=[]
const check=(condition,label)=>{assert.ok(condition,label);console.log('ok',label);checks++}
async function start(){let logs='';server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),DATA_DIR:dataDir,LOGIN_RATE_MAX:'10000'},stdio:['ignore','pipe','pipe']});server.stdout.on('data',s=>logs+=s);server.stderr.on('data',s=>logs+=s);for(let i=0;i<100;i++){try{if((await fetch(base+'/api/stats')).ok)return}catch{}await new Promise(r=>setTimeout(r,50))}throw new Error(logs)}
async function stop(){if(server && server.exitCode===null){const wait=new Promise(r=>server.once('exit',r));server.kill('SIGTERM');await wait}server=null}
async function signup(page,name,url='/online'){
 await page.goto(base+url);await page.getByRole('button',{name:'Đăng ký',exact:true}).click()
 await page.getByLabel(/^Tên đăng nhập/).fill(name.toLowerCase())
 await page.getByLabel('Biệt danh hiển thị',{exact:true}).fill(name)
 await page.getByLabel(/^Email khôi phục/).fill(name.toLowerCase()+'@example.test')
 await page.getByLabel(/^Mật khẩu/).fill('browser-password-42')
 await page.getByLabel(/^Nhập lại mật khẩu/).fill('browser-password-42')
 await page.getByRole('button',{name:'Tạo tài khoản',exact:true}).click()
 await page.getByText(/WebSocket ·/).first().waitFor()
}
async function sharedPlaying(page){await page.waitForFunction(()=>{const a=document.querySelector('audio:not([controls])');return a && !a.paused && a.currentTime>0.1 && a.readyState>=2},{},{timeout:10000})}
try{
 await start()
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})})
 const ca=await browser.newContext({viewport:{width:1440,height:1000}}),cb=await browser.newContext({viewport:{width:1440,height:1000}})
 const a=await ca.newPage(),b=await cb.newPage();for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text())})}
 await signup(a,'AliceUI');check(await a.getByText('Sảnh trực tuyến',{exact:true}).isVisible(),'register in real UI')
 check(await a.locator('.desktop-sidebar .sidebar-language-row').isVisible(),'language switch is in bottom-left sidebar utility area')
 check(await a.locator('.app-main-with-sidebar > div[style*=\"position: fixed\"]').count()===0,'language switch is no longer floating at top-right')
 await a.getByRole('button',{name:'English',exact:true}).click();await a.getByText('Online lobby',{exact:true}).waitFor();check(true,'English switch updates lobby');await a.reload();await a.getByText('Online lobby',{exact:true}).waitFor();check(await a.evaluate(()=>document.documentElement.lang)==='en','language preference persists on reload');await a.getByRole('button',{name:'Tiếng Việt',exact:true}).click();await a.getByText('Sảnh trực tuyến',{exact:true}).waitFor();await a.screenshot({path:path.join(shotDir,'lobby.png'),fullPage:true})
 await a.getByRole('button',{name:'Trắng',exact:true}).click();await a.getByRole('button',{name:'Tạo phòng',exact:true}).click();await a.waitForURL(/\/room\//)
 const roomPath=new URL(a.url()).pathname
 await signup(b,'BobUI',roomPath)
 await a.locator('.board-overlay').waitFor({state:'hidden'})
 await a.locator('[data-square="e2"]').click();await a.locator('[data-square="e4"]').click()
 await b.locator('[data-square="e4"] [data-piece="wP"]').waitFor()
 check(true,'click-to-move updates opponent board')
 const hoverPiece=a.locator('.board-shell [data-piece="wP"]').first();await hoverPiece.hover();await a.waitForFunction(()=>getComputedStyle(document.querySelector('.board-shell [data-piece="wP"] svg')).transform!=='none');check(true,'board piece responds to smooth mouse hover')
 await b.getByRole('tab',{name:/^Chat/}).click();await b.getByLabel('Tin nhắn chat').fill('Xin chào Alice');await b.getByRole('button',{name:'Gửi',exact:true}).click()
 await a.getByRole('tab',{name:/Chat/}).filter({hasText:'1'}).waitFor()
 check(true,'unread chat badge appears outside Chat')
 await a.screenshot({path:path.join(shotDir,'unread.png'),fullPage:true})
 await a.getByRole('tab',{name:/Chat/}).click();await a.getByText('Xin chào Alice',{exact:true}).waitFor()
 check((await a.getByRole('tab',{name:/Chat/}).getAttribute('aria-label'))==='Chat','reading chat clears badge')
 await a.getByLabel('Tin nhắn chat').fill('Chào Bob, tin nhắn cùng cột trái');await a.getByRole('button',{name:'Gửi',exact:true}).click();await a.getByText('Chào Bob, tin nhắn cùng cột trái',{exact:true}).waitFor()
 check(await a.locator('.chat-msg:not(.system)').evaluateAll(rows=>{const xs=rows.map(r=>r.getBoundingClientRect().left);return rows.length>=2 && Math.max(...xs)-Math.min(...xs)<2 && rows.every(r=>Number(getComputedStyle(r.querySelector('.chat-author')).fontWeight)>=700)}),'both chat senders share left column and bold names')
 await a.screenshot({path:path.join(shotDir,'chat-column.png'),fullPage:true})

 await cb.setOffline(true)
 await a.getByText(/BobUI mất kết nối\. Còn/).waitFor({timeout:25000})
 check(true,'opponent disconnect shows countdown')
 await a.screenshot({path:path.join(shotDir,'disconnect.png'),fullPage:true})
 await cb.setOffline(false);await a.getByText(/BobUI mất kết nối\. Còn/).waitFor({state:'hidden',timeout:15000})
 check(true,'network return clears countdown without losing seat')
 await a.getByRole('tab',{name:'Nhạc',exact:true}).click();await b.getByRole('tab',{name:'Nhạc',exact:true}).click()
 await a.getByRole('button',{name:/Quiet Gambit ·/}).click()
 for(const p of [a,b]){const enable=p.getByRole('button',{name:'Bật âm thanh',exact:true});if(await enable.isVisible())await enable.click();await sharedPlaying(p)}
 const times=await Promise.all([a,b].map(p=>p.locator('audio:not([controls])').evaluate(el=>el.currentTime)))
 check(Math.abs(times[0]-times[1])<0.7,'both browsers decode and play shared WAV within 0.7s')
 console.log('Measured shared playhead difference:',Math.abs(times[0]-times[1]).toFixed(3),'seconds')
 await a.screenshot({path:path.join(shotDir,'shared-music.png'),fullPage:true})
 await a.getByRole('button',{name:'Nghe riêng',exact:true}).click();await a.getByRole('button',{name:'Night Knight',exact:true}).click()
 await a.waitForFunction(()=>{const p=document.querySelector('audio[controls]');return p && !p.paused && p.currentTime>0.1})
 check(await a.locator('audio:not([controls])').evaluate(el=>el.paused),'private mode pauses local shared audio')
 await a.locator('audio[controls]').evaluate(el=>el.pause());check(await b.locator('audio:not([controls])').evaluate(el=>!el.paused),'private pause does not pause other listener')
 await a.locator('audio[controls]').evaluate(el=>el.play())
 await b.getByRole('button',{name:/Morning Pawn ·/}).click();await sharedPlaying(b)
 check((await a.locator('audio[controls]').getAttribute('src')).includes('night-knight'),'room track changes do not change private selection')
 await a.getByRole('tab',{name:/Chat/}).click();check(await a.locator('audio[controls]').evaluate(el=>!el.paused),'private listening continues on Chat tab')
 await b.getByRole('tab',{name:/Chat/}).click();await b.getByLabel('Tin nhắn chat').fill('Chat khi nghe riêng');await b.getByRole('button',{name:'Gửi',exact:true}).click();await a.getByText('Chat khi nghe riêng',{exact:true}).waitFor();check(true,'chat works while listening privately')
 await a.getByRole('tab',{name:'Nhạc',exact:true}).click();await a.screenshot({path:path.join(shotDir,'private-music.png'),fullPage:true})
 await a.getByRole('button',{name:'Nghe chung',exact:true}).click();await sharedPlaying(a)
 check(await a.locator('audio[controls]').count()===0,'switching back stops private player and resumes shared mode')
 await a.reload();await a.locator('[data-square="e4"] [data-piece="wP"]').waitFor();check(true,'reload restores board and account session')
 await cb.setOffline(true);await stop();await start();await a.getByText(/Máy chủ vừa khởi động lại/).waitFor({timeout:15000});check(true,'restart recovery banner visible with one player absent')
 await cb.setOffline(false);await a.getByText(/Máy chủ vừa khởi động lại/).waitFor({state:'hidden',timeout:15000});check(true,'both browsers return and resume persisted game')
 const mobile=await browser.newContext({viewport:{width:420,height:900}});const session=await a.evaluate(()=>localStorage.getItem('chessbeats_session'));await mobile.addInitScript(value=>localStorage.setItem('chessbeats_session',value),session);const m=await mobile.newPage();m.on('pageerror',e=>errors.push(e.message));await m.goto(base+roomPath);await m.locator('[data-square="e4"] [data-piece="wP"]').waitFor();check(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'mobile layout has no horizontal overflow');await m.screenshot({path:path.join(shotDir,'mobile.png'),fullPage:true});await mobile.close()
 await a.getByRole('button',{name:'Xin thua',exact:true}).click();await a.getByText('Bạn thua',{exact:true}).waitFor();await b.getByText('Bạn thắng!',{exact:true}).waitFor();check(true,'host resignation opens result dialogs for the host and invited player')
 await a.goto(base+'/history');await a.getByText('AliceUI',{exact:false}).first().waitFor();await a.screenshot({path:path.join(shotDir,'history.png'),fullPage:true})
 const fresh=await browser.newContext({viewport:{width:1440,height:1000}});const f=await fresh.newPage();await f.goto(base+'/online');await f.getByLabel(/^Tên đăng nhập/).fill('aliceui');await f.getByLabel(/^Mật khẩu/).fill('browser-password-42');await f.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();await f.getByText('Sảnh trực tuyến',{exact:true}).waitFor();await f.goto(base+'/history');await f.getByText(/AliceUI/).first().waitFor();check(true,'fresh browser sees account history without local storage')
 check(errors.length===0,'no JavaScript page errors: '+JSON.stringify(errors))
 console.log(`${checks} browser checks passed`)
}catch(e){console.error('PAGE ERRORS',errors);if(browser){for(const [i,p] of browser.contexts().flatMap(c=>c.pages()).entries()){console.error('PAGE',i,p.url(),(await p.locator('body').innerText()).slice(-3000));await p.screenshot({path:path.join(shotDir,'failure-'+i+'.png'),fullPage:true})}}throw e}finally{if(browser)await browser.close();await stop();await fs.rm(dataDir,{recursive:true,force:true})}
