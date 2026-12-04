import {api} from './App.jsx';
import {shopCode,shopKey} from './store.js';
export const isNet=e=>!navigator.onLine||e instanceof TypeError||e instanceof SyntaxError;
const j=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
export const cacheGet=k=>j(shopKey('c:'+k),[]);export const cacheSet=(k,v)=>{try{localStorage.setItem(shopKey('c:'+k),JSON.stringify(v))}catch{}};
export const qget=(code=shopCode())=>j(shopKey('queue',code),[]);export const qadd=s=>localStorage.setItem(shopKey('queue'),JSON.stringify([...qget(),s]));
const qdel=(k,code)=>localStorage.setItem(shopKey('queue',code),JSON.stringify(qget(code).filter(x=>x.key!==k)));
let running=false;
// মেয়াদ অফলাইনেও জানা থাকে, যাতে মেয়াদ শেষে নতুন অফলাইন বিক্রি জমা না হয়
export const saveSub=s=>{try{localStorage.setItem(shopKey('sub'),JSON.stringify({expiresAt:s.expiresAt}))}catch{}};
export const subExpired=()=>{const e=j(shopKey('sub'),null)?.expiresAt;return !!e&&Date.parse(e)<=Date.now()};
export async function syncQueue(){if(running)return{done:0,failed:[]};running=true;let done=0;const failed=[],code=shopCode();let blocked=false;
 // পাঠানোর মাঝে logout বা অন্য দোকানে login হলে থেমে যায়; বাকিগুলো queue-তেই থাকে
 try{for(const s of qget(code)){if(shopCode()!==code)break;try{await api('/sales',{method:'POST',body:s});done++;qdel(s.key,code)}
  catch(e){if(isNet(e)||shopCode()!==code)break;
   // মেয়াদ শেষ: বিক্রি হারায় না, queue-তেই থাকে
   if(e.status===402){blocked=true;break}failed.push({err:e.message});localStorage.setItem(shopKey('failed',code),JSON.stringify([...j(shopKey('failed',code),[]),{...s,err:e.message}]));qdel(s.key,code)}}}
 finally{running=false}return{done,failed,blocked}}
