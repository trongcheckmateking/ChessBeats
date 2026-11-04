import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { io } from 'socket.io-client'
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'chessbeats-durable-'))
const port=Number(process.env.TEST_PORT || 3230),smtpPort=port+1,base=`http://127.0.0.1:${port}`
let server,checks=0,mails=[],sockets=[]
const check=(value,label)=>{assert.ok(value,label);checks++;console.log('ok',label)}
const smtp=net.createServer(socket=>{
 socket.write('220 local-test ESMTP\r\n');let buffer='',message='',inData=false
 socket.on('data',chunk=>{buffer+=chunk.toString();let end;while((end=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+2)
 if(inData){if(line==='.') {mails.push(message);message='';inData=false;socket.write('250 queued\r\n')}else message+=line+'\r\n';continue}
 if(/^EHLO|^HELO/i.test(line))socket.write('250 local-test\r\n')
 else if(/^MAIL|^RCPT|^RSET/i.test(line))socket.write('250 OK\r\n')
 else if(/^DATA/i.test(line)){inData=true;socket.write('354 End with dot\r\n')}
 else if(/^QUIT/i.test(line)){socket.end('221 bye\r\n')}
 else socket.write('250 OK\r\n')
 }})
})
await new Promise(r=>smtp.listen(smtpPort,'127.0.0.1',r))
const headers=token=>({'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})})
const request=async(route,method='GET',body,token)=>{const r=await fetch(base+route,{method,headers:headers(token),...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()}}
async function start(){let log='';server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(port),NODE_ENV:'production',EMAIL_VERIFICATION_REQUIRED:'false',DATA_DIR:dataDir,LOGIN_RATE_MAX:'10000',SMTP_HOST:'127.0.0.1',SMTP_PORT:String(smtpPort),SMTP_USER:'',SMTP_PASS:'',SMTP_SECURE:'false',MAIL_FROM:'noreply@example.test',PUBLIC_URL:base},stdio:['ignore','pipe','pipe']});server.stdout.on('data',s=>log+=s);server.stderr.on('data',s=>{log+=s;console.error(s.toString().trim())});for(let i=0;i<100;i++){try{if((await fetch(base+'/api/stats')).ok)return}catch{}await new Promise(r=>setTimeout(r,50))}throw new Error('Server did not start: '+log)}
async function stop(signal='SIGTERM'){if(server && server.exitCode===null){const p=new Promise(r=>server.once('exit',r));server.kill(signal);await p}server=null}
const connect=token=>new Promise((resolve,reject)=>{const s=io(base,{auth:{token},transports:['websocket'],reconnection:false});s.once('connect',()=>{sockets.push(s);resolve(s)});s.once('connect_error',e=>{s.disconnect();reject(e)})})
const emit=(s,event,payload={})=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No ack: '+event)),4000);s.emit(event,payload,r=>{clearTimeout(timer);resolve(r)})})
try{
 await start()
 const credentials={username:'alice',password:'long-password-42',name:'Alice',email:'alice@example.test'}
 const a=(await request('/api/register','POST',credentials)).data
 const b=(await request('/api/register','POST',{username:'bob',password:'long-password-42',name:'Bob',email:'bob@example.test'})).data
 let sa=await connect(a.token),sb=await connect(b.token)
 const {roomId}=await emit(sa,'room:create',{color:'w',minutes:5})
 await emit(sa,'room:join',{roomId});await emit(sb,'room:join',{roomId})
 await emit(sa,'game:move',{from:'e2',to:'e4'})
 await emit(sa,'chat:send',{text:'Persistent chat'})
 await emit(sa,'music:add-library',{trackId:'quiet-gambit'})
 sb.disconnect();const offline=(await emit(sa,'room:join',{roomId})).state.members.find(m=>m.id===b.user.id)
 check(!offline.online && offline.reconnectDeadline>Date.now()+57000,'disconnect has authoritative 60-second deadline')
 sb=await connect(b.token);let state=(await emit(sb,'room:join',{roomId})).state
 check(state.members.find(m=>m.id===b.user.id).reconnectDeadline===null,'reconnect clears abandonment countdown')
 const originalGameId=state.gameId,originalFen=state.fen,clock=state.clock.b
 await stop('SIGKILL');sockets.forEach(s=>s.disconnect());await start()
 const resumed=(await request('/api/login','POST',{username:'alice',password:credentials.password})).data
 check(resumed.user.id===a.user.id,'account persists after abrupt restart')
 sa=await connect(a.token);state=(await emit(sa,'room:join',{roomId})).state
 check(state.gameId===originalGameId && state.fen===originalFen && state.moves[0]==='e4','room, game identity and board restored')
 check(state.chat.some(m=>m.text==='Persistent chat'),'chat restored')
 check(state.music.tracks.length===1 && !state.music.playing,'playlist restored, shared audio safely paused')
 check(state.recovering && state.clock.running===null,'restored game pauses until both players return')
 check(Math.abs(state.clock.b-clock)<1000,'clock snapshot preserved without charging server downtime')
 check(!(await emit(sa,'game:move',{from:'d2',to:'d4'})).ok,'moves blocked during restart recovery')
 sb=await connect(b.token);state=(await emit(sb,'room:join',{roomId})).state
 check(!state.recovering && state.clock.running==='b','both players returning resumes the running clock')
 await emit(sb,'game:resign')
 const ha=(await request('/api/history','GET',null,a.token)).data,hb=(await request('/api/history','GET',null,b.token)).data
 check(ha.length===1 && ha[0].id===originalGameId && ha[0].playerColor==='w','server saves winner history with original game id')
 check(hb.length===1 && hb[0].playerColor==='b' && hb[0].result==='1-0','opponent history has correct player color')
 const stranger=(await request('/api/register','POST',{username:'stranger',password:'long-password-42'})).data
 check((await request('/api/history','GET',null,stranger.token)).data.length===0,'account cannot read another player history')
 await request('/api/history/'+originalGameId,'DELETE',null,a.token)
 check((await request('/api/history','GET',null,a.token)).data.length===0 && (await request('/api/history','GET',null,b.token)).data.length===1,'history deletion is private to the account')
 const forgot=await request('/api/password/forgot','POST',{email:credentials.email})
 check(forgot.status===200 && mails.length===1,'reset email delivered to local SMTP test server '+JSON.stringify({status:forgot.status,data:forgot.data,mails:mails.length}))
 const decoded=mails[0].replace(/=\r\n/g,'').replace(/=3D/g,'=')
 const token=decoded.match(/token=([a-f0-9]{64})/)?.[1]
 check(Boolean(token),'reset email contains a usable one-time link')
 const linkCheck=await fetch(base+'/api/password/check',{method:'POST',headers:headers(),body:JSON.stringify({token})})
 check(linkCheck.status===200,'reset link can be checked before changing password')
 check(linkCheck.headers.get('cache-control')==='no-store','reset API disables caching')
 const revokedSocket=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Old socket remained connected')),4000);sa.once('disconnect',()=>{clearTimeout(timer);resolve()})})
 check((await request('/api/password/reset','POST',{token,password:'new-password-123'})).status===200,'valid email link resets the password')
 await revokedSocket;check(!sa.connected,'password reset disconnects existing WebSocket')
 check((await request('/api/password/check','POST',{token})).status===400,'consumed link check is rejected')
 check((await request('/api/password/reset','POST',{token,password:'another-password-123'})).status===400,'reset link cannot be reused')
 check((await request('/api/login','POST',{username:'alice',password:credentials.password})).status===401,'old password no longer works')
 check((await request('/api/history','GET',null,a.token)).status===401,'password reset revokes old JWT sessions')
 check((await request('/api/login','POST',{username:'alice',password:'new-password-123'})).status===200,'new password works')
 const unknown=await request('/api/password/forgot','POST',{email:'nobody@example.test'})
 check(unknown.status===200 && unknown.data.message===forgot.data.message,'forgot-password response does not reveal registered emails')
 await stop();await start()
 check((await request('/api/history','GET',null,b.token)).data.length===1,'account history persists across another restart')
 console.log(`${checks} durability and recovery checks passed`)
}finally{for(const s of sockets)s.disconnect();await stop();await new Promise(r=>smtp.close(r));await fs.rm(dataDir,{recursive:true,force:true})}
