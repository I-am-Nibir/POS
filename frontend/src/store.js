// browser-এ রাখা data (hold bill, offline বিক্রি, cache) দোকানভিত্তিক, যাতে এক দোকানের জিনিস অন্যটায় না যায়
export const shopCode=()=>{try{return JSON.parse(sessionStorage.getItem('u'))?.shop?.code||''}catch{return''}};
export const shopKey=(name,code=shopCode())=>`shop:${code}:${name}`;
// আগের version-এ রাখা data প্রথম দোকানের ("main")
export function adoptOldStorage(){
 try{if(shopCode()!=='main')return;
  for(const name of ['held','queue','failed','c:p','c:c']){const old=localStorage.getItem(name);if(old===null||localStorage.getItem(shopKey(name))!==null)continue;
   localStorage.setItem(shopKey(name),old);localStorage.removeItem(name)}}catch{}
}
