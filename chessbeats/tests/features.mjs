import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
const BASE = process.env.BASE || 'http://127.0.0.1:3001'
let passed = 0
const check = (condition, label) => { assert.ok(condition, label); console.log('ok',label); passed++ }
const post = async (route, body) => { const r = await fetch(`${BASE}${route}`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); return { status:r.status, data:await r.json() } }
const username = `tester_${Date.now()}`
const password = 'demo-long-password-42'
const a = await post('/api/register',{username,password,name:'Tester A'})
check(a.status===201 && a.data.user.username===username,'register account')
check(!('hash' in a.data.user) && !('salt' in a.data.user),'credentials are never returned')
check((await post('/api/register',{username,password})).status===400,'duplicate username rejected')
check((await post('/api/register',{username:'weak',password:'short'})).status===400,'weak password rejected')
check((await post('/api/login',{username,password:'wrong-password'})).status===401,'incorrect password rejected')
const again=await post('/api/login',{username:username.toUpperCase(),password})
check(again.data.user.id===a.data.user.id,'login keeps account identity, case-insensitive username')
const b=await post('/api/register',{username:username+'_b',password,name:'Tester B'})
const connect=(token)=>new Promise((resolve,reject)=>{const s=io(BASE,{auth:{token},transports:['websocket'],reconnection:false});s.once('connect',()=>resolve(s));s.once('connect_error',reject)})
const emit=(s,e,p)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('ack timeout: '+e)),4000);s.emit(e,p,(r)=>{clearTimeout(timer);resolve(r)})})
const sa=await connect(a.data.token),sb=await connect(b.data.token)
try {
 const library=await (await fetch(BASE+'/api/music-library')).json()
 check(library.length===4 && library.every(t=>!t.filePath),'four built-in tracks with public metadata')
 const audio=await fetch(BASE+library[0].url,{headers:{Range:'bytes=0-43'}})
 const bytes=Buffer.from(await audio.arrayBuffer())
 check(audio.status===206 && bytes.toString('ascii',0,4)==='RIFF','built-in music serves playable WAV with range support')
 const {roomId}=await emit(sa,'room:create',{color:'w'})
 await emit(sa,'room:join',{roomId});await emit(sb,'room:join',{roomId})
 check((await emit(sb,'music:add-library',{trackId:'evil'})).ok===false,'unknown library track rejected')
 check((await emit(sb,'music:add-library',{trackId:library[0].id})).ok,'second player can choose shared music')
 let snapshot=(await emit(sa,'room:join',{roomId})).state
 check(snapshot.music.playing && snapshot.music.tracks[0].builtin,'room receives shared library playback')
 check(!snapshot.music.tracks[0].filePath,'shared metadata hides disk paths')
 await emit(sa,'music:add-library',{trackId:library[0].id})
 snapshot=(await emit(sa,'room:join',{roomId})).state
 check(snapshot.music.tracks.length===1,'reselect does not duplicate library track')
 const before=snapshot.music.version
 await fetch(BASE+library[1].url) // private listening fetches media, no room event
 snapshot=(await emit(sa,'room:join',{roomId})).state
 check(snapshot.music.version===before,'private media request does not change room playback')
 await emit(sb,'music:remove',{trackId:snapshot.music.currentId})
 check((await fetch(BASE+library[0].url)).ok,'removing shared library entry preserves original file')
 if(process.env.EXPECT_PRODUCTION) check((await post('/api/login',{name:'Guest'})).status===403,'production requires a real account')
 console.log(`${passed} feature checks passed`)
} finally {sa.disconnect();sb.disconnect()}
