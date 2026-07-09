'use strict';

const USD_UAH_FALLBACK = 44.5098; // used only if NBU is temporarily unavailable
const SKINS_URL = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins_not_grouped.json';
const SKINS_FAST_URLS = [
  'https://cdn.jsdelivr.net/gh/ByMykel/CSGO-API@main/public/api/en/skins_not_grouped.json',
  'https://bymykel.github.io/CSGO-API/api/en/skins_not_grouped.json',
  SKINS_URL
];
const SKINPORT_ITEMS_URL = 'https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=1';
const NBU_USD_URL = 'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&json';
const PRICES_URL = 'https://prices.csgotrader.app/latest/prices_v6.json';
const PRICE_PROXY_URLS = [
  PRICES_URL,
  `https://api.allorigins.win/raw?url=${encodeURIComponent(PRICES_URL)}`
];
const SKINPORT_PROXY_URLS = [SKINPORT_ITEMS_URL];

const RUNTIME_CACHE_KEY = 'salo-runtime-cache-v175-live-only';
const RUNTIME_CACHE_VERSION = 175;
const RUNTIME_CACHE_TTL = 24 * 60 * 60 * 1000;
const PRICE_SESSION_KEY = 'salo-price-cache-v175';
const PRICE_SESSION_TTL = 2 * 60 * 60 * 1000;
const MARKET_DB_NAME = 'salo-market-v175';
const MARKET_DB_STORE = 'snapshots';
const MARKET_DB_KEY = 'latest';
const MARKET_DB_TTL = 7 * 24 * 60 * 60 * 1000;

const CASE_DEFS = [
  { id:'zhirnyi-lobbi', name:'Жирный Лобби', price:49, art:'assets/case1.webp', risk:'Низкий риск', maxItemPrice:220, maxMultiplier:4.5, rtpTarget:.82, profitTarget:.22, specialCount:0, specialChance:0 },
  { id:'seif-kabana', name:'Сейф Кабана', price:99, art:'assets/case2.webp', risk:'Низкий риск', maxItemPrice:480, maxMultiplier:4.8, rtpTarget:.82, profitTarget:.22, specialCount:0, specialChance:0 },
  { id:'kartofelnyi-korol', name:'Картофельный Король', price:229, art:'assets/case3.webp', risk:'Средний риск', maxItemPrice:1200, maxMultiplier:5.2, rtpTarget:.83, profitTarget:.23, specialCount:0, specialChance:0 },
  { id:'volna-sala', name:'Волна Сала', price:499, art:'assets/case4.webp', risk:'Средний риск', maxItemPrice:2600, maxMultiplier:5.2, rtpTarget:.83, profitTarget:.23, specialCount:0, specialChance:0 },
  { id:'svin-na-chille', name:'Свин на Чилле', price:999, art:'assets/case5.webp', risk:'Средний риск', maxItemPrice:5200, maxMultiplier:5.3, rtpTarget:.84, profitTarget:.24, specialCount:0, specialChance:0 },
  { id:'zhara-pod-kontrolem', name:'Жара Под Контролем', price:1699, art:'assets/case6.webp', risk:'Высокий риск', maxItemPrice:9000, maxMultiplier:5.4, rtpTarget:.84, profitTarget:.24, specialCount:0, specialChance:0 },
  { id:'pobeg-iz-hleva', name:'Побег Из Хлева', price:2499, art:'assets/case7.webp', risk:'Высокий риск', maxItemPrice:15000, maxMultiplier:6, rtpTarget:.85, profitTarget:.24, specialCount:0, specialChance:0 },
  { id:'dachnyi-vaib', name:'Дачный Вайб', price:3499, art:'assets/case8.webp', risk:'Высокий риск', maxItemPrice:22000, maxMultiplier:6.3, rtpTarget:.85, profitTarget:.25, specialCount:0, specialChance:0 },
  { id:'arbuznyi-raznos', name:'Арбузный Разнос', price:4999, art:'assets/case9.webp', risk:'Очень высокий риск', maxItemPrice:45000, maxMultiplier:9, rtpTarget:.85, profitTarget:.25, specialCount:1, specialChance:.0012 },
  { id:'bbq-kaban', name:'BBQ Кабан', price:7999, art:'assets/case10.webp', risk:'Очень высокий риск', maxItemPrice:80000, maxMultiplier:10, rtpTarget:.86, profitTarget:.25, specialCount:2, specialChance:.0022 }
];

const memoryStore = new Map();
const storage = {
  get(key, fallback){
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return memoryStore.has(key) ? memoryStore.get(key) : fallback; }
  },
  set(key, value){
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { memoryStore.set(key, value); }
  }
};

const state = {
  catalog: [],
  cases: [],
  priceMode: 'loading',
  usdUah: USD_UAH_FALLBACK,
  priceUpdatedAt: 0,
  priceRefreshTimer: null,
  balance: Number(storage.get('salo-balance-v2', 25000)) || 25000,
  opening: false,
  feedTimer: null,
  lastWin: null,
  activeCase: null,
  quickSpin: Boolean(storage.get('salo-quick-spin-v1', false)),
  openCount: Math.max(1, Math.min(5, Number(storage.get('salo-open-count-v1', 1)) || 1))
};

const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];
const fmt = n => Math.round(n).toLocaleString('ru-RU');
const clamp = (n,a,b) => Math.max(a, Math.min(b,n));
const COIN_ICON='assets/salo-coin.png';
const PIG_GRUNT_AUDIO='assets/pig-grunt.mp3';
const UPGRADE_LOSE_AUDIO='assets/upgrade-lose.mp3';
const UPGRADE_WIN_AUDIO='assets/upgrade-win.mp3';
const coinHtml=(cls='coin-icon')=>`<img class="${cls}" src="${COIN_ICON}" alt="">`;
const amountHtml=(n,cls='coin-icon')=>`${fmt(n)} ${coinHtml(cls)}`;

function hashString(str){
  let h = 2166136261 >>> 0;
  for (let i=0;i<str.length;i++) { h ^= str.charCodeAt(i); h = Math.imul(h,16777619); }
  return h >>> 0;
}
function seededRank(str, seed){ return hashString(`${seed}|${str}`) / 4294967295; }
function cryptoRandom(){
  if (globalThis.crypto?.getRandomValues) { const a=new Uint32Array(1); crypto.getRandomValues(a); return a[0]/4294967296; }
  return Math.random();
}
function escapeHtml(s=''){ return String(s).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }

function showToast(title, text){
  const toast = $('#toast'); if(!toast) return;
  $('b',toast).textContent=title; $('span',toast).textContent=text;
  toast.classList.add('show'); clearTimeout(showToast.t); showToast.t=setTimeout(()=>toast.classList.remove('show'),2600);
}


const SoundFX=(()=>{
  let ctx=null;
  let muted=Boolean(storage.get('salo-sound-muted-v1',false));
  let gruntAudio=null;
  let upgradeLoseAudio=null;
  let upgradeWinAudio=null;
  const getCtx=()=>{
    if(muted) return null;
    if(!ctx){
      const Ctx=window.AudioContext||window.webkitAudioContext;
      if(!Ctx) return null;
      ctx=new Ctx();
    }
    if(ctx.state==='suspended') ctx.resume().catch(()=>{});
    return ctx;
  };
  const gainNode=(c,vol=0.05)=>{const g=c.createGain();g.gain.value=vol;g.connect(c.destination);return g;};
  const tone=(freq=440,dur=.05,vol=.035,type='sine',endFreq=null)=>{
    const c=getCtx(); if(!c) return;
    const o=c.createOscillator(),g=gainNode(c,vol),t=c.currentTime;
    o.type=type;o.frequency.setValueAtTime(freq,t);
    if(endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20,endFreq),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);o.start(t);o.stop(t+dur+.01);
  };
  const noise=(dur=.09,vol=.025,lowpass=1200)=>{
    const c=getCtx(); if(!c) return;
    const len=Math.max(1,Math.floor(c.sampleRate*dur));
    const b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const src=c.createBufferSource(),f=c.createBiquadFilter(),g=gainNode(c,vol);
    src.buffer=b;f.type='lowpass';f.frequency.value=lowpass;src.connect(f);f.connect(g);src.start();
  };
  const ensureGrunt=()=>{
    if(gruntAudio || muted) return gruntAudio;
    gruntAudio=new Audio(PIG_GRUNT_AUDIO);
    gruntAudio.preload='auto';
    return gruntAudio;
  };
  const ensureUpgradeAudio=(kind)=>{
    if(muted) return null;
    if(kind==='win'){
      if(!upgradeWinAudio){upgradeWinAudio=new Audio(UPGRADE_WIN_AUDIO);upgradeWinAudio.preload='auto';}
      return upgradeWinAudio;
    }
    if(!upgradeLoseAudio){upgradeLoseAudio=new Audio(UPGRADE_LOSE_AUDIO);upgradeLoseAudio.preload='auto';}
    return upgradeLoseAudio;
  };
  const playUpgradeAudio=(kind,volume=0.88)=>{
    if(muted) return;
    const a=ensureUpgradeAudio(kind);
    if(!a) return;
    try{const clone=a.cloneNode();clone.volume=volume;clone.play().catch(()=>{});}catch{}
  };
  return {
    isMuted:()=>muted,
    setMuted(v){muted=Boolean(v);storage.set('salo-sound-muted-v1',muted);if(!muted){getCtx();ensureGrunt();ensureUpgradeAudio('win');ensureUpgradeAudio('lose');}},
    click(){tone(520,.045,.022,'triangle',360);},
    nav(){tone(310,.06,.016,'sine',520);},
    open(){tone(150,.18,.03,'sawtooth',70);noise(.14,.018,900);},
    tick(i=0,intensity=1){tone(500+(i%5)*28,.022,0.009+0.005*intensity,'square',420);},
    pigGrunt(){
      if(muted) return;
      const a=ensureGrunt();
      if(a){ try{ const clone=a.cloneNode(); clone.volume=0.75; clone.play().catch(()=>{}); }catch{} }
      tone(118,.18,.014,'sawtooth',72);
    },
    upgradeWin(){playUpgradeAudio('win',0.95);tone(660,.16,.022,'triangle',980);},
    upgradeLose(){playUpgradeAudio('lose',0.92);tone(120,.2,.018,'sawtooth',58);}
  };
})();;

function initSoundUI(){
  const toggle=$('#soundToggle');
  const sync=()=>{if(toggle){toggle.textContent=SoundFX.isMuted()?'🔇':'🔊';toggle.classList.toggle('is-muted',SoundFX.isMuted());}};
  sync();
  toggle?.addEventListener('click',e=>{e.stopPropagation();SoundFX.setMuted(!SoundFX.isMuted());sync();SoundFX.click();});
  document.addEventListener('pointerdown',e=>{
    const hit=e.target.closest('button,a,.case-card,.recommend-card');
    if(!hit||hit.id==='soundToggle') return;
    if(hit.closest('.navlinks')||hit.classList.contains('season-link')) SoundFX.nav(); else SoundFX.click();
  },{passive:true});
}

function setBalance(value){
  state.balance = Math.max(0, Math.round(value));
  storage.set('salo-balance-v2', state.balance);
  const el=$('#balanceValue'); if(el) el.textContent=fmt(state.balance);
  if(document.body.dataset.page==='case' && state.activeCase) updateOpenControls(state.activeCase);
  if(document.body.dataset.page==='upgrade' && (typeof upgradeState==='undefined' || !upgradeState.rolling)) renderUpgradePage();
}
function initBalance(){
  setBalance(state.balance);
  $('#addBalance')?.addEventListener('click',()=>{ setBalance(state.balance+10000); showToast('Тестовый баланс','Добавлено 10 000 сало-коинов.'); });
}

const INVENTORY_KEY='salo-inventory-v2';
function makeInventoryId(){
  if(globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `inv-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
}
function getInventory(){
  const raw=storage.get(INVENTORY_KEY,[]);
  if(!Array.isArray(raw)) return [];
  let changed=false;
  const normalized=raw.map(x=>{
    if(x?.inventoryId) return x;
    changed=true;
    return {...x,inventoryId:makeInventoryId()};
  });
  if(changed) storage.set(INVENTORY_KEY,normalized);
  return normalized;
}
function saveInventory(items){
  storage.set(INVENTORY_KEY,items.slice(0,300));
  updateInventoryCount();
}

function isVerifiedPriceSource(source=''){
  return ['skinport-live','trader-live'].includes(String(source));
}
function purgeUnverifiedInventoryPrices(){
  const inv=getInventory();
  let changed=false;
  const next=inv.map(item=>{
    if(isVerifiedPriceSource(item?.priceSource)) return item;
    changed=true;
    return {...item,price:0,usd:0,priceSource:'pending-verification'};
  });
  if(changed) saveInventory(next);
}

function syncInventoryPricesFromCatalog(){
  if(!state.catalog.length) return;
  const byName=new Map(state.catalog.map(item=>[item.name,item]));
  const inv=getInventory();
  let changed=false;
  const next=inv.map(item=>{
    const live=byName.get(item.name);
    if(!live) return item;
    if(Number(item.price)===Number(live.price) && item.image===live.image && item.priceSource===live.priceSource) return item;
    changed=true;
    return {
      ...item,
      price:live.price,
      usd:live.usd,
      priceSource:live.priceSource,
      image:live.image,
      wear:live.wear||item.wear||''
    };
  });
  if(changed) saveInventory(next);
}

function addInventoryItem(item,caseId){
  const entry={...item,inventoryId:makeInventoryId(),wonAt:Date.now(),caseId};
  const inv=getInventory();
  inv.unshift(entry);
  saveInventory(inv);
  return entry;
}
function removeInventoryItem(inventoryId){
  const inv=getInventory();
  const index=inv.findIndex(x=>x.inventoryId===inventoryId);
  if(index<0) return null;
  const [removed]=inv.splice(index,1);
  saveInventory(inv);
  return removed;
}
function updateInventoryCount(){
  const count=getInventory().length;
  const el=$('#inventoryCount'); if(el) el.textContent=String(count);
}
function inventoryCardHtml(x){
  return `<article class="inventory-card ${x.isSpecial?'is-special':''}" style="${rarityStyle(x)}">
    <div class="inventory-image-wrap"><img src="${escapeHtml(x.image)}" alt="${escapeHtml(x.name)}"></div>
    <h3 title="${escapeHtml(x.name)}">${escapeHtml(x.name)}</h3>
    <strong>${Number(x.price)>0?amountHtml(x.price):'ЦЕНА ОБНОВЛЯЕТСЯ'}</strong>
    <button class="inventory-sell" type="button" data-sell-id="${escapeHtml(x.inventoryId)}">ПРОДАТЬ</button>
  </article>`;
}
function renderInventory(){
  const grid=$('#inventoryGrid'), summary=$('#inventorySummary'), sellAll=$('#inventorySellAll');
  if(!grid||!summary) return;
  const inv=getInventory();
  const total=inv.reduce((s,x)=>s+(Number(x.price)||0),0);
  summary.innerHTML=`Предметов: <b>${inv.length}</b> · Общая стоимость: <b>${amountHtml(total,'coin-icon coin-icon--small')}</b>`;
  grid.innerHTML=inv.length?inv.map(inventoryCardHtml).join(''):`<div class="inventory-empty">Здесь будут храниться все скины, которые ты выбил из кейсов.</div>`;
  if(sellAll){
    sellAll.disabled=inv.length===0;
    sellAll.innerHTML=inv.length
      ? `ПРОДАТЬ ВСЕ <span class="sell-all-amount">(${amountHtml(total,'coin-icon coin-icon--small')})</span>`
      : 'ПРОДАТЬ ВСЕ';
  }
}
function openInventory(){
  renderInventory();
  const modal=$('#inventoryModal'); if(!modal) return;
  modal.classList.add('show'); modal.setAttribute('aria-hidden','false');
}
function closeInventory(){
  const modal=$('#inventoryModal'); if(!modal) return;
  modal.classList.remove('show'); modal.setAttribute('aria-hidden','true');
}
function sellInventoryItem(inventoryId){
  const item=removeInventoryItem(inventoryId);
  if(!item) return;
  setBalance(state.balance+Number(item.price||0));
  renderInventory();
  showToast('Скин продан',`На баланс зачислено ${fmt(item.price)} сало-коинов.`);
}
function sellAllInventory(){
  const inv=getInventory();
  if(!inv.length) return;
  const total=inv.reduce((s,x)=>s+(Number(x.price)||0),0);
  saveInventory([]);
  setBalance(state.balance+total);
  renderInventory();
  showToast('Инвентарь продан',`На баланс зачислено ${fmt(total)} сало-коинов.`);
}
function initInventory(){
  updateInventoryCount();
  $('#inventoryButton')?.addEventListener('click',openInventory);
  $('#inventoryClose')?.addEventListener('click',closeInventory);
  $('#inventoryModal')?.addEventListener('click',e=>{if(e.target.id==='inventoryModal')closeInventory();});
  $('#inventoryGrid')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-sell-id]');
    if(btn) sellInventoryItem(btn.dataset.sellId);
  });
  $('#inventorySellAll')?.addEventListener('click',sellAllInventory);
}

async function fetchJson(url, timeout=18000, cacheMode='default'){
  const controller = new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const r=await fetch(url,{cache:cacheMode,signal:controller.signal,headers:{'Accept':'application/json,text/plain;q=0.9,*/*;q=0.8'}});
    if(!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

function timeoutReject(ms,label='timeout'){
  return new Promise((_,reject)=>setTimeout(()=>reject(new Error(label)),ms));
}

async function firstValid(promises, validator, timeout=6000){
  const wrapped=promises.map(p=>Promise.resolve(p).then(v=>{
    if(!validator(v)) throw new Error('invalid response');
    return v;
  }));
  return Promise.race([Promise.any(wrapped), timeoutReject(timeout,'fast source timeout')]);
}

async function loadSkinsFast(){
  const attempts=SKINS_FAST_URLS.map((url,i)=>fetchJson(url, i===0?7000:9000, 'force-cache').catch(e=>{
    console.warn('Skin catalog source failed',url,e);
    return null;
  }));
  return await firstValid(attempts, data=>Array.isArray(data)&&data.length>3000, 9500);
}

async function loadNbuUsdRate(){
  try{
    const data=await fetchJson(NBU_USD_URL,10000,'no-store');
    const row=Array.isArray(data)?data.find(x=>String(x.cc||'').toUpperCase()==='USD'):null;
    const rate=Number(row?.rate);
    if(Number.isFinite(rate)&&rate>20&&rate<100) return rate;
  }catch(e){ console.warn('NBU USD rate failed',e); }
  return USD_UAH_FALLBACK;
}

function getSessionPriceCache(){
  try{
    const raw=localStorage.getItem(PRICE_SESSION_KEY);
    if(!raw) return null;
    const cached=JSON.parse(raw);
    if(!cached || Date.now()-Number(cached.savedAt||0)>PRICE_SESSION_TTL || !cached.map) return null;
    return cached.map;
  }catch{return null;}
}

function setSessionPriceCache(map){
  try{
    localStorage.setItem(PRICE_SESSION_KEY,JSON.stringify({savedAt:Date.now(),map}));
  }catch(e){
    // If the browser storage quota is tight, keep the page working without persistence.
    console.warn('Price cache was not persisted',e);
  }
}

async function loadSkinportPriceMap(){
  const cached=getSessionPriceCache();
  if(cached && Object.keys(cached).length>1000) return cached;

  for(const url of SKINPORT_PROXY_URLS){
    try{
      const data=await fetchJson(url,12000,'default');
      if(Array.isArray(data) && data.length>1000){
        const map=Object.create(null);
        const lite=Object.create(null);
        for(const item of data){
          const market=String(item?.market_hash_name||'').trim();
          if(!market) continue;
          map[market]=item;
          const usd=extractSkinportUsd(item);
          if(usd>0) lite[market]=usd;
        }
        if(Object.keys(lite).length>1000) setSessionPriceCache(lite);
        return map;
      }
    }catch(e){ console.warn('Skinport source failed',url,e); }
  }
  return null;
}


async function loadTraderPriceMap(){
  for(const url of PRICE_PROXY_URLS){
    try {
      const data=await fetchJson(url,12000,'default');
      if(data && typeof data==='object' && Object.keys(data).length>1000) return data;
    } catch(e){ console.warn('Trader price source failed',url,e); }
  }
  return null;
}

async function loadPriceSources(options={}){
  const fast=options.fast!==false;
  // Only sources whose schema is unambiguous are used for money values.
  // CS.TRADE is intentionally not used here because its public feed can expose
  // different numeric scales and a wrong scale is worse than no price.
  const traderPromise=loadTraderPriceMap().catch(e=>{console.warn('Trader load failed',e);return null;});
  const skinportPromise=loadSkinportPriceMap().catch(e=>{console.warn('Skinport load failed',e);return null;});
  const nbuPromise=loadNbuUsdRate().catch(()=>USD_UAH_FALLBACK);

  let winner=null;
  if(fast){
    try{
      winner=await firstValid([
        traderPromise.then(map=>map?{type:'trader',map}:null),
        skinportPromise.then(map=>map?{type:'skinport',map}:null)
      ], v=>Boolean(v?.map), 6500);
    }catch{}
  }else{
    const [trader,skinport]=await Promise.all([traderPromise,skinportPromise]);
    winner=trader?{type:'trader',map:trader}:skinport?{type:'skinport',map:skinport}:null;
  }

  const usdUah=await Promise.race([nbuPromise,new Promise(resolve=>setTimeout(()=>resolve(USD_UAH_FALLBACK),2200))]);
  if(!winner) return {cstrade:null,skinport:null,trader:null,usdUah,mode:'prices-unavailable'};
  return {
    cstrade:null,
    skinport:winner.type==='skinport'?winner.map:null,
    trader:winner.type==='trader'?winner.map:null,
    usdUah,
    mode:winner.type==='skinport'?'skinport-live':'trader-live'
  };
}

function openMarketDb(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in globalThis)) return reject(new Error('IndexedDB unavailable'));
    const req=indexedDB.open(MARKET_DB_NAME,1);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains(MARKET_DB_STORE)) db.createObjectStore(MARKET_DB_STORE);
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('IndexedDB open failed'));
  });
}
async function saveMarketSnapshot(){
  if(!state.catalog.length || !state.cases.length || !['skinport-live','trader-live'].includes(state.priceMode)) return false;
  const db=await openMarketDb();
  const payload={
    version:RUNTIME_CACHE_VERSION,
    savedAt:Date.now(),
    priceMode:state.priceMode,
    usdUah:state.usdUah,
    priceUpdatedAt:state.priceUpdatedAt,
    catalog:state.catalog,
    cases:state.cases
  };
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(MARKET_DB_STORE,'readwrite');
    tx.objectStore(MARKET_DB_STORE).put(payload,MARKET_DB_KEY);
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error||new Error('IndexedDB save failed'));
    tx.onabort=()=>reject(tx.error||new Error('IndexedDB save aborted'));
  });
  db.close();
  return true;
}
async function restoreMarketSnapshot(){
  try{
    const db=await openMarketDb();
    const payload=await new Promise((resolve,reject)=>{
      const tx=db.transaction(MARKET_DB_STORE,'readonly');
      const req=tx.objectStore(MARKET_DB_STORE).get(MARKET_DB_KEY);
      req.onsuccess=()=>resolve(req.result||null);
      req.onerror=()=>reject(req.error||new Error('IndexedDB read failed'));
    });
    db.close();
    if(!payload || payload.version!==RUNTIME_CACHE_VERSION) return null;
    if(Date.now()-Number(payload.savedAt||0)>MARKET_DB_TTL) return null;
    if(!Array.isArray(payload.catalog)||payload.catalog.length<500) return null;
    if(!Array.isArray(payload.cases)||payload.cases.length!==CASE_DEFS.length) return null;
    if(!['skinport-live','trader-live'].includes(payload.priceMode)) return null;
    state.catalog=payload.catalog;
    state.cases=payload.cases;
    state.priceMode=payload.priceMode;
    state.usdUah=Number(payload.usdUah)||USD_UAH_FALLBACK;
    state.priceUpdatedAt=Number(payload.priceUpdatedAt)||Number(payload.savedAt)||0;
    return payload;
  }catch(e){
    console.warn('IndexedDB market snapshot unavailable',e);
    return null;
  }
}

function compactCatalogForCache(catalog, cases){
  const byName=new Map();
  const fullByName=new Map((catalog||[]).map(item=>[item.name,item]));
  for(const c of cases){
    for(const item of c.items||[]){
      const variants=Array.isArray(item._variantNames)?item._variantNames:[];
      if(variants.length){
        for(const name of variants){
          const live=fullByName.get(name);
          if(live) byName.set(live.name,live);
        }
      }else{
        const live=fullByName.get(item.name);
        if(live) byName.set(live.name,live);
      }
    }
  }
  const sorted=[...catalog].sort((a,b)=>a.price-b.price);
  const target=220;
  if(sorted.length){
    for(let i=0;i<target;i++){
      const idx=Math.min(sorted.length-1,Math.floor(i*(sorted.length-1)/Math.max(1,target-1)));
      const item=sorted[idx]; if(item) byName.set(item.name,item);
    }
  }
  return [...byName.values()];
}

function saveRuntimeCache(){
  if(!state.cases.length || !['skinport-live','trader-live'].includes(state.priceMode) || state.catalog.length<500) return;
  storage.set(RUNTIME_CACHE_KEY,{
    version:RUNTIME_CACHE_VERSION,
    savedAt:Date.now(),
    priceMode:state.priceMode,
    usdUah:state.usdUah,
    priceUpdatedAt:state.priceUpdatedAt,
    cases:state.cases,
    catalog:compactCatalogForCache(state.catalog,state.cases)
  });
  saveMarketSnapshot().catch(e=>console.warn('Full market snapshot was not persisted',e));
}

function restoreRuntimeCache(){
  const cached=storage.get(RUNTIME_CACHE_KEY,null);
  if(!cached||cached.version!==RUNTIME_CACHE_VERSION||!Array.isArray(cached.cases)||cached.cases.length!==CASE_DEFS.length) return null;
  if(!['skinport-live','trader-live'].includes(cached.priceMode)) return null;
  if(Date.now()-Number(cached.savedAt||0)>RUNTIME_CACHE_TTL) return null;
  state.cases=cached.cases;
  state.catalog=Array.isArray(cached.catalog)?cached.catalog:[];
  state.priceMode=cached.priceMode||'prices-unavailable';
  state.usdUah=Number(cached.usdUah)||USD_UAH_FALLBACK;
  state.priceUpdatedAt=Number(cached.priceUpdatedAt)||Number(cached.savedAt)||0;
  return cached;
}

function renderCurrentPage(){
  updateStatus();
  renderSideFeed();
  const page=document.body.dataset.page;
  if(page==='home') renderHome();
  else if(page==='upgrade') renderUpgradePage();
  else renderCasePage();
}

function runWhenIdle(fn, timeout=1800){
  if('requestIdleCallback' in window) requestIdleCallback(fn,{timeout});
  else setTimeout(fn,120);
}

function extractUsd(entry){
  if(!entry || typeof entry!=='object') return 0;
  const candidates=[
    entry.skinport?.suggested_price,
    entry.skinport?.starting_at,
    entry.steam?.last_7d,
    entry.steam?.last_24h,
    entry.steam?.last_30d,
    entry.buff163?.starting_at?.price,
    entry.csmoney?.price,
    entry.lootfarm,
    entry.csgoempire,
    entry.csgotrader?.price
  ].map(Number).filter(v=>Number.isFinite(v)&&v>0);
  if(!candidates.length) return 0;
  candidates.sort((a,b)=>a-b);
  const mid=Math.floor(candidates.length/2);
  return candidates.length%2?candidates[mid]:(candidates[mid-1]+candidates[mid])/2;
}

function extractSkinportUsd(entry){
  const direct=Number(entry);
  if(Number.isFinite(direct)&&direct>0) return direct;
  if(!entry || typeof entry!=='object') return 0;
  const quantity=Math.max(0,Number(entry.quantity)||0);
  const median=Number(entry.median_price)||0;
  const mean=Number(entry.mean_price)||0;
  const suggested=Number(entry.suggested_price)||0;
  const min=Number(entry.min_price)||0;

  // Use Skinport's reference/suggested price as the stable anchor. Current listing
  // medians can be wildly distorted on thin items, so only blend them when they
  // stay reasonably close to that anchor and there is real market depth.
  if(suggested>0){
    if(quantity>=5 && median>0 && median>=suggested*.60 && median<=suggested*1.55){
      return suggested*.72 + median*.28;
    }
    if(quantity>=8 && mean>0 && mean>=suggested*.65 && mean<=suggested*1.45){
      return suggested*.78 + mean*.22;
    }
    return suggested;
  }
  if(quantity>=5 && median>0) return median;
  if(quantity>=5 && mean>0) return mean;
  if(quantity>0 && min>0) return min;
  return 0;
}

function baseMarketName(name=''){
  return String(name).replace(/^★\s*/,'').replace(/\s\([^)]+\)$/,'').trim();
}

function skinText(skin){
  return [
    skin.market_hash_name, skin.name, skin.displayName,
    skin.weapon?.name, skin.category?.name,
    skin.rarity?.name, skin.rarityName
  ].filter(Boolean).join(' ').toLowerCase();
}

function detectItemKind(skin){
  const t=skinText(skin);
  const knifeWords=[
    'knife','bayonet','karambit','daggers','talon','kukri','stiletto','ursus','navaja',
    'nomad','paracord','survival','skeleton','bowie','huntsman','falchion','gut knife'
  ];
  if(knifeWords.some(w=>t.includes(w))) return 'knife';
  if(t.includes('glove') || t.includes('hand wraps')) return 'gloves';
  return 'weapon';
}

function rarityRankFrom(skin){
  const r=String(skin.rarity?.name||skin.rarityName||skin.rarity?.id||'').toLowerCase();
  if(r.includes('extraordinary') || r.includes('contraband')) return 7;
  if(r.includes('covert')) return 6;
  if(r.includes('classified')) return 5;
  if(r.includes('restricted')) return 4;
  if(r.includes('mil-spec') || r.includes('milspec') || r.includes('mil spec')) return 3;
  if(r.includes('industrial')) return 2;
  if(r.includes('consumer')) return 1;
  return 0;
}

function saneCoinPrice(skin, liveCoins, emergencyCoins=0){
  const kind=detectItemKind(skin);
  const live=Math.round(Number(liveCoins)||0);
  const emergency=Math.round(Number(emergencyCoins)||0);

  if(Number.isFinite(live) && live>0){
    // Reject only clearly impossible source mismatches. Never invent a replacement price.
    if(kind==='knife' && live<900) return emergency>0?emergency:0;
    if(kind==='gloves' && live<600) return emergency>0?emergency:0;
    if(rarityRankFrom(skin)>=7 && kind==='weapon' && live<150) return emergency>0?emergency:0;
    return live;
  }
  if(emergency>0) return emergency;
  return 0;
}

function normalizeCatalog(skins, priceSources=null, options={}){
  const seen=new Set(); const out=[];
  const skinportMap=priceSources?.skinport||null;
  const traderMap=priceSources?.trader||null;
  const usdUah=Number(priceSources?.usdUah)||state.usdUah||USD_UAH_FALLBACK;
  const requireMarketPrice=Boolean(options.requireMarketPrice);

  for(const s of skins){
    const market=String(s.market_hash_name||'').trim();
    if(!market || !s.image || seen.has(market)) continue;
    seen.add(market);

    const skinportUsd=skinportMap ? extractSkinportUsd(skinportMap[market]) : 0;
    const traderUsd=traderMap ? extractUsd(traderMap[market]) : 0;
    const liveUsd=skinportUsd>0 ? skinportUsd : traderUsd;
    if(requireMarketPrice && !(liveUsd>0)) continue;
    const liveCoins=liveUsd>0 ? Math.round(liveUsd*usdUah) : 0;
    const price=saneCoinPrice(s,liveCoins,0);
    const usd=liveUsd;

    if(!Number.isFinite(price) || price<4 || price>10000000) continue;
    const kind=detectItemKind(s);
    const wear=String(s.wear?.name||'').trim();
    const baseName=baseMarketName(market);
    out.push({
      id:s.id||market,
      name:market,
      displayName:s.name||market,
      baseName,
      wear,
      stattrak:Boolean(s.stattrak),
      souvenir:Boolean(s.souvenir),
      minFloat:Number.isFinite(Number(s.min_float))?Number(s.min_float):null,
      maxFloat:Number.isFinite(Number(s.max_float))?Number(s.max_float):null,
      image:s.image,
      price,
      usd,
      priceSource:skinportUsd>0?'skinport-live':traderUsd>0?'trader-live':'unpriced',
      rarityName:s.rarity?.name||'Unknown',
      rarityColor:s.rarity?.color||'#8847ff',
      rarityRank:rarityRankFrom(s),
      kind,
      isSpecial:kind==='knife'||kind==='gloves',
      weapon:s.weapon?.name||s.category?.name||''
    });
  }
  return out;
}

function chooseNearest(pool, targetRatio, casePrice, count, used, seed, maxItemPrice=Infinity){
  const candidates=pool.filter(x=>!used.has(x.name) && x.price<=maxItemPrice);
  candidates.sort((a,b)=>{
    const da=Math.abs(Math.log(Math.max(.001,a.price/casePrice))-Math.log(targetRatio));
    const db=Math.abs(Math.log(Math.max(.001,b.price/casePrice))-Math.log(targetRatio));
    const sa=da + seededRank(a.name,seed)*.16;
    const sb=db + seededRank(b.name,seed)*.16;
    return sa-sb;
  });
  return candidates.slice(0,count);
}

const CASE_ICONIC_BLOCKLIST=[
  'Dragon Lore','Howl','Gungnir','Wild Lotus','Gold Arabesque','Medusa',
  'The Prince','Desert Hydra','Welcome to the Jungle'
];
function caseItemAllowed(item,def){
  if(!item || !(Number(item.price)>0)) return false;
  const hardCap=Math.min(Number(def.maxItemPrice)||Infinity,(Number(def.price)||1)*(Number(def.maxMultiplier)||Infinity));
  if(item.price>hardCap) return false;
  if(item.souvenir || item.stattrak) return false;
  const name=String(item.baseName||item.name||'');
  if(def.price<7999 && CASE_ICONIC_BLOCKLIST.some(x=>name.includes(x))) return false;
  return true;
}

function buildCaseItems(catalog, def){
  const used=new Set();
  const selected=[];
  const regular=catalog.filter(x=>!x.isSpecial && caseItemAllowed(x,def));
  const minRegular=Math.max(5,Math.round(def.price*.06));
  const regularPool=regular.filter(x=>x.price>=minRegular);
  const pool=regularPool.length>=28?regularPool:regular;

  const specs=[
    {tier:'trash',ratio:.18,count:8},
    {tier:'low',ratio:.48,count:7},
    {tier:'near',ratio:.86,count:5},
    {tier:'profit',ratio:1.32,count:5},
    {tier:'rare',ratio:2.2,count:3},
    {tier:'jackpot',ratio:3.8,count:2}
  ];

  for(const spec of specs){
    const picks=chooseNearest(pool,spec.ratio,def.price,spec.count,used,`${def.id}-${spec.tier}`,def.maxItemPrice);
    for(const item of picks){ used.add(item.name); selected.push({...item,tier:spec.tier}); }
  }

  while(selected.length<30){
    const extra=chooseNearest(pool,1,def.price,1,used,`${def.id}-extra-${selected.length}`,def.maxItemPrice)[0];
    if(!extra) break;
    used.add(extra.name);
    selected.push({...extra,tier:extra.price<def.price*.6?'low':extra.price<def.price?'near':extra.price<def.price*2?'profit':'rare'});
  }

  // Ultra-jackpot: only expensive cases can contain one very high-value ordinary skin.
  if(def.ultraCount>0){
    const ultraPool=catalog.filter(x=>!x.isSpecial && caseItemAllowed(x,def) && x.price>=def.price*8);
    const ultra=chooseNearest(ultraPool,def.ultraTarget||20,def.price,1,used,`${def.id}-ultra`,def.maxItemPrice)[0];
    if(ultra){
      let idx=-1;
      for(let j=selected.length-1;j>=0;j--){ if(selected[j].tier==='jackpot'){idx=j;break;} }
      if(idx<0) idx=selected.length-1;
      used.delete(selected[idx]?.name);
      selected[idx]={...ultra,tier:'ultra'};
      used.add(ultra.name);
    }
  }

  // Specials are intentionally absent from cheap/mid cases. Only the two expensive cases get them.
  if(def.specialCount>0){
    const specials=catalog.filter(x=>x.isSpecial && caseItemAllowed(x,def) && x.price>=Math.max(3500,def.price*1.15));
    const specialTargets=def.specialCount===1?[3.2]:[2.2,5.0];
    const picked=[];
    for(let i=0;i<def.specialCount;i++){
      const p=chooseNearest(specials,specialTargets[i]||3.5,def.price,1,new Set(picked.map(x=>x.name)),`${def.id}-special-${i}`,def.maxItemPrice)[0];
      if(p) picked.push(p);
    }
    picked.forEach((p,i)=>{
      // Replace the most expensive ordinary jackpot slots, never add 4 knives by accident.
      let idx=-1;
      for(let j=selected.length-1;j>=0;j--){ if(selected[j].tier==='jackpot'){idx=j;break;} }
      if(idx<0) idx=selected.length-1;
      selected[idx]={...p,tier:'special'};
    });
  }

  return selected.slice(0,30);
}

function weightedTierMean(items,tier){
  const arr=items.filter(x=>x.tier===tier); if(!arr.length) return 0;
  const weights=arr.map(x=>1/Math.sqrt(Math.max(1,x.price)));
  const sum=weights.reduce((a,b)=>a+b,0);
  return arr.reduce((s,x,i)=>s+x.price*weights[i]/sum,0);
}

function assignMassWithinTier(items, tier, mass, weights){
  const idx=items.map((x,i)=>x.tier===tier?i:-1).filter(i=>i>=0);
  if(!idx.length||mass<=0) return;
  const raw=idx.map(i=>1/Math.sqrt(Math.max(1,items[i].price)));
  const sum=raw.reduce((a,b)=>a+b,0)||1;
  idx.forEach((itemIndex,j)=>{weights[itemIndex]=(weights[itemIndex]||0)+mass*raw[j]/sum;});
}

function calibrateOdds(items, def){
  const tiers=['trash','low','near','profit','rare','jackpot'];
  const means=tiers.map(t=>weightedTierMean(items,t));
  const weights=new Array(items.length).fill(0);
  const specialItems=items.filter(x=>x.tier==='special');
  const specialMass=specialItems.length?def.specialChance:0;
  const ultraItems=items.filter(x=>x.tier==='ultra');
  const ultraMass=ultraItems.length?(def.ultraChance||0):0;
  assignMassWithinTier(items,'special',specialMass,weights);
  assignMassWithinTier(items,'ultra',ultraMass,weights);

  const remaining=1-specialMass-ultraMass;
  const target=def.price*def.rtpTarget;
  let best=null;
  for(let jackpot=.004;jackpot<=.018+.0001;jackpot+=.002){
    for(let rare=.025;rare<=.075+.0001;rare+=.005){
      for(let profit=.11;profit<=.22+.0001;profit+=.01){
        for(let near=.12;near<=.21+.0001;near+=.01){
          for(let low=.18;low<=.30+.0001;low+=.01){
            const trash=remaining-(jackpot+rare+profit+near+low);
            if(trash<.18||trash>.48) continue;
            const masses=[trash,low,near,profit,rare,jackpot];
            const trial=new Array(items.length).fill(0);
            tiers.forEach((t,i)=>assignMassWithinTier(items,t,masses[i],trial));
            assignMassWithinTier(items,'special',specialMass,trial);
            assignMassWithinTier(items,'ultra',ultraMass,trial);
            const total=trial.reduce((a,b)=>a+b,0)||1;
            const ev=items.reduce((s,x,i)=>s+x.price*(trial[i]/total),0);
            const profitChance=items.reduce((s,x,i)=>s+(x.price>=def.price?trial[i]/total:0),0);
            const score=Math.abs(ev-target)/Math.max(1,target) + Math.abs(profitChance-def.profitTarget)*1.35;
            if(!best||score<best.score) best={masses,score,ev,profitChance};
          }
        }
      }
    }
  }

  const masses=best?.masses||[remaining*.38,remaining*.24,remaining*.16,remaining*.16,remaining*.05,remaining*.01];
  tiers.forEach((t,i)=>assignMassWithinTier(items,t,masses[i],weights));
  // special and ultra masses were already assigned once above
  const total=weights.reduce((a,b)=>a+b,0)||1;
  items.forEach((x,i)=>x.chance=(weights[i]||0)/total);
  const ev=items.reduce((s,x)=>s+x.price*x.chance,0);
  const profitChance=items.filter(x=>x.price>=def.price).reduce((s,x)=>s+x.chance,0);
  return {ev,profitChance,rtp:ev/def.price};
}

const CASE_WEAR_WEIGHTS=Object.freeze({
  'Factory New':.07,
  'Minimal Wear':.08,
  'Field-Tested':.23,
  'Well-Worn':.07,
  'Battle-Scarred':.55
});
const WEAR_FLOAT_RANGES=Object.freeze({
  'Factory New':[0,.07],
  'Minimal Wear':[.07,.15],
  'Field-Tested':[.15,.38],
  'Well-Worn':[.38,.45],
  'Battle-Scarred':[.45,1]
});

function caseVariantWeight(item){
  const wear=String(item?.wear||splitSkinName(item||{}).wear||'').trim();
  const band=WEAR_FLOAT_RANGES[wear];
  const min=Number(item?.minFloat), max=Number(item?.maxFloat);
  if(band && Number.isFinite(min) && Number.isFinite(max) && max>min){
    const overlap=Math.max(0,Math.min(max,band[1])-Math.max(min,band[0]));
    if(overlap>0) return overlap;
  }
  return CASE_WEAR_WEIGHTS[wear]||1;
}

function buildCaseCatalog(catalog){
  const groups=new Map();
  for(const item of catalog||[]){
    if(item.stattrak || item.souvenir) continue;
    const key=String(item.baseName||baseMarketName(item.name)||item.name||'').trim();
    if(!key) continue;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(item);
  }

  const wearPreference=['Field-Tested','Minimal Wear','Factory New','Well-Worn','Battle-Scarred'];
  return [...groups.entries()].map(([baseName,variants])=>{
    const sorted=[...variants].sort((a,b)=>{
      const ai=wearPreference.indexOf(String(a.wear||splitSkinName(a).wear||''));
      const bi=wearPreference.indexOf(String(b.wear||splitSkinName(b).wear||''));
      return (ai<0?99:ai)-(bi<0?99:bi) || a.price-b.price;
    });
    const rep=sorted[0];
    const weighted=variants.map(v=>({v,w:caseVariantWeight(v)}));
    const totalW=weighted.reduce((s,x)=>s+x.w,0)||1;
    const expected=Math.round(weighted.reduce((s,x)=>s+x.v.price*x.w,0)/totalW);
    return {
      ...rep,
      name:baseName,
      displayName:baseName,
      baseName,
      wear:'',
      price:Math.max(4,expected),
      _variantNames:variants.map(v=>v.name)
    };
  });
}

function buildAllCases(catalog){
  const caseCatalog=buildCaseCatalog(catalog);
  return CASE_DEFS.map(def=>{
    const items=buildCaseItems(caseCatalog,def);
    const economy=calibrateOdds(items,def);
    return {...def,items,economy};
  });
}

function rollCaseDropVariant(caseItem){
  const names=Array.isArray(caseItem?._variantNames)?caseItem._variantNames:[];
  if(!names.length) return caseItem;
  const variants=names.map(name=>state.catalog.find(x=>x.name===name)).filter(Boolean);
  if(!variants.length) return caseItem;
  let total=variants.reduce((s,v)=>s+caseVariantWeight(v),0)||1;
  let r=cryptoRandom()*total;
  for(const variant of variants){
    r-=caseVariantWeight(variant);
    if(r<=0) return variant;
  }
  return variants[variants.length-1];
}

function rarityStyle(item){ return `--rarity:${escapeHtml(item.isSpecial ? '#e0b23a' : (item.rarityColor||'#8847ff'))}`; }
function splitSkinName(item){
  const full=String(item.name||'');
  const wearMatch=full.match(/\s\(([^)]+)\)$/);
  const wear=wearMatch?wearMatch[1]:'';
  const clean=full.replace(/\s\([^)]+\)$/,'');
  const pipe=clean.indexOf('|');
  const weapon=(pipe>=0?clean.slice(0,pipe):item.weapon||'CS2').replace(/^★\s*/,'').trim();
  const finish=(pipe>=0?clean.slice(pipe+1):clean).trim();
  return {weapon,finish,wear,special:item.isSpecial};
}

function uniqueDisplayItems(items){
  const grouped=new Map();
  for(const item of items||[]){
    const n=splitSkinName(item);
    const key=`${item.isSpecial?'1':'0'}|${n.weapon}|${n.finish}`.toLowerCase();
    if(!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(item);
  }
  const wearOrder={'Factory New':1,'Minimal Wear':2,'Field-Tested':3,'Well-Worn':4,'Battle-Scarred':5};
  return [...grouped.values()].map(group=>{
    group.sort((a,b)=>{
      const aw=wearOrder[splitSkinName(a).wear]||99;
      const bw=wearOrder[splitSkinName(b).wear]||99;
      return aw-bw || b.price-a.price;
    });
    const picked=group[0];
    return {...picked,_variants:group.length};
  });
}

function skinCardHtml(item){
  const n=splitSkinName(item);
  const weaponLabel=`${n.special?'★ ':''}${n.weapon}`;
  const finishLabel=n.finish||n.weapon;
  return `<article class="skin-card ${item.isSpecial?'is-special':''}" style="${rarityStyle(item)}">
    <div class="skin-image-wrap"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy"></div>
    <small title="${escapeHtml(weaponLabel)}">${escapeHtml(weaponLabel)}</small>
    <h3 title="${escapeHtml(finishLabel)}">${escapeHtml(finishLabel)}</h3>
  </article>`;
}

function renderHome(){
  const grid=$('#caseGrid'); if(!grid) return;
  grid.innerHTML=state.cases.map(c=>`<a class="case-card" href="case.html?id=${encodeURIComponent(c.id)}">
    <div class="case-art"><img src="${c.art}" alt="${escapeHtml(c.name)}"></div>
    <h3>${escapeHtml(c.name)}</h3>
    <div class="case-price-button">${amountHtml(c.price,'coin-icon coin-icon--case')}</div>
    <div class="rarity ${c.price>=1699?'orange':c.price<=99?'green':''}"><i></i><i></i><i></i></div>
  </a>`).join('');

  const recommendations=[...state.catalog]
    .sort((a,b)=>Math.abs(Math.log(a.price/2500))-Math.abs(Math.log(b.price/2500)))
    .slice(0,20)
    .sort((a,b)=>seededRank(a.name,'recs')-seededRank(b.name,'recs'))
    .slice(0,4);
  const rec=$('#recommendGrid');
  if(rec){
    rec.innerHTML=recommendations.length ? recommendations.map(x=>{
      const displayName=baseMarketName(x.name);
      return `<article class="recommend-card">
        <div class="recommend-image-wrap"><img src="${escapeHtml(x.image)}" alt="${escapeHtml(displayName)}"></div>
        <span title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</span>
      </article>`;
    }).join('') : Array.from({length:4},()=>'<article class="recommend-card recommend-card--skeleton" aria-hidden="true"></article>').join('');
  }
}

function renderSideFeed(){
  const feed=$('#sideFeed'); if(!feed||!state.catalog.length) return;
  const sample=[...state.catalog].sort((a,b)=>seededRank(a.name,'feed')-seededRank(b.name,'feed')).slice(0,80);
  let cursor=0;
  const card=x=>`<article class="side-card" style="--rarity:${x.rarityColor}"><div class="side-image-wrap"><img src="${escapeHtml(x.image)}" alt="${escapeHtml(x.name)}"></div><span>${escapeHtml(x.name)}</span></article>`;
  feed.innerHTML=sample.slice(0,6).map(card).join(''); cursor=6;
  clearInterval(state.feedTimer);
  state.feedTimer=setInterval(()=>{
    const x=sample[cursor++%sample.length];
    const holder=document.createElement('div'); holder.innerHTML=card(x); const node=holder.firstElementChild;
    feed.prepend(node); const move=node.offsetHeight+8;
    feed.style.transition='none'; feed.style.transform=`translateY(-${move}px)`;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{feed.style.transition='transform .55s ease';feed.style.transform='translateY(0)';}));
    setTimeout(()=>{while(feed.children.length>6)feed.lastElementChild.remove();},650);
  },1800);
}

function updateStatus(){
  const el=$('#priceStatus'); if(!el) return;
  if(state.priceMode==='skinport-live') el.textContent='Цены обновлены • Skinport + курс НБУ • 1 ₴ = 1 сало-коин';
  else if(state.priceMode==='trader-live') el.textContent='Цены обновлены • рыночный агрегатор • 1 ₴ = 1 сало-коин';
  else el.textContent='';
  el.classList.toggle('fallback',false);
}

function weightedPick(items){
  let r=cryptoRandom();
  for(const item of items){ r-=item.chance; if(r<=0) return item; }
  return items[items.length-1];
}

function randomItem(items){ return items[Math.floor(cryptoRandom()*items.length)]; }

function rouletteItemHtml(x){
  return `<div class="roulette-item" style="${rarityStyle(x)}"><div class="roulette-image-wrap"><img src="${escapeHtml(x.image)}" alt=""></div><span>${escapeHtml(x.name)}</span></div>`;
}

function renderRouletteLanes(reels){
  const holder=$('#rouletteLanes'); if(!holder) return;
  holder.dataset.count=String(reels.length);
  holder.innerHTML=reels.map((items,index)=>`<div class="roulette-lane" data-lane="${index}">
    <div class="roulette-pointer"></div>
    <div class="roulette-window"><div class="roulette-track">${items.map(rouletteItemHtml).join('')}</div></div>
  </div>`).join('');

  // Start every split lane with one whole skin exactly under its pointer.
  // Using an inner item (instead of item 0) also keeps neighbouring skins visible.
  requestAnimationFrame(()=>{
    $$('.roulette-lane',holder).forEach(lane=>{
      const track=$('.roulette-track',lane);
      const win=$('.roulette-window',lane);
      const first=track?.children?.[0];
      if(!track||!win||!first) return;
      const tile=first.getBoundingClientRect().width;
      const gap=parseFloat(getComputedStyle(track).columnGap||getComputedStyle(track).gap)||8;
      const padLeft=parseFloat(getComputedStyle(track).paddingLeft)||0;
      const startIndex=Math.min(3,Math.max(0,track.children.length-1));
      const stepSize=tile+gap;
      const startX=win.clientWidth/2-(padLeft+startIndex*stepSize+tile/2);
      lane.dataset.startIndex=String(startIndex);
      lane.dataset.startX=String(startX);
      track.style.transition='none';
      track.style.transform=`translateX(${startX}px)`;
    });
  });
}

function renderIdleRoulette(c){
  const count=state.openCount;
  renderRouletteLanes(Array.from({length:count},()=>Array.from({length:12},()=>randomItem(c.items))));
}

function setOpenCountControlsDisabled(disabled){
  $$('#openCountSelector [data-open-count]').forEach(btn=>btn.disabled=Boolean(disabled));
}

function initOpenCountSelector(c){
  const root=$('#openCountSelector'); if(!root) return;
  const sync=()=>{
    $$('[data-open-count]',root).forEach(btn=>btn.classList.toggle('active',Number(btn.dataset.openCount)===state.openCount));
  };
  sync();
  root.onclick=e=>{
    const btn=e.target.closest('[data-open-count]');
    if(!btn||state.opening) return;
    state.openCount=Math.max(1,Math.min(5,Number(btn.dataset.openCount)||1));
    storage.set('salo-open-count-v1',state.openCount);
    sync();
    renderIdleRoulette(c);
    updateOpenControls(c);
    SoundFX.click();
  };
}

function updateOpenControls(c){
  const btn=$('#openCaseButton');
  const warning=$('#fundsWarning');
  const warningTitle=$('#fundsWarningTitle');
  if(!btn||!c) return;

  const totalPrice=c.price*state.openCount;
  setOpenCountControlsDisabled(state.opening);

  if(state.opening){
    btn.disabled=true;
    btn.textContent='ОТКРЫВАЕМ...';
    if(warning) warning.hidden=true;
    const quickBtn=$('#quickSpinToggle');
    if(quickBtn) quickBtn.disabled=true;
    return;
  }
  const quickBtn=$('#quickSpinToggle');
  if(quickBtn) quickBtn.disabled=false;

  const missing=Math.max(0,totalPrice-state.balance);
  if(missing>0){
    btn.disabled=false;
    btn.textContent='ПОПОЛНИТЬ БАЛАНС';
    if(warning){
      warning.hidden=false;
      if(warningTitle) warningTitle.innerHTML=`${amountHtml(totalPrice,'coin-icon coin-icon--small')} - НЕ ХВАТАЕТ ${amountHtml(missing,'coin-icon coin-icon--small')}`;
    }
    btn.onclick=()=>{
      setBalance(state.balance+10000);
      showToast('Тестовый баланс','Добавлено 10 000 сало-коинов.');
    };
  }else{
    btn.disabled=false;
    btn.innerHTML=amountHtml(totalPrice,'coin-icon coin-icon--button');
    if(warning) warning.hidden=true;
    btn.onclick=()=>openCaseSpin(c);
  }
}

function openCaseSpin(c){
  if(state.opening) return;
  const count=state.openCount;
  const totalPrice=c.price*count;
  if(state.balance<totalPrice){ updateOpenControls(c); return; }

  state.opening=true;
  SoundFX.open();
  setBalance(state.balance-totalPrice);

  const winnerBases=Array.from({length:count},()=>weightedPick(c.items));
  const winners=winnerBases.map(rollCaseDropVariant);
  const winnerPos=51;
  const reels=winnerBases.map(winner=>{
    const reel=Array.from({length:58},()=>randomItem(c.items));
    reel[winnerPos]=winner;
    return reel;
  });
  renderRouletteLanes(reels);
  updateOpenControls(c);

  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const lanes=$$('.roulette-lane');
    const baseDuration=state.quickSpin?1450:5200;
    const configs=lanes.map((lane,index)=>{
      const track=$('.roulette-track',lane), win=$('.roulette-window',lane), first=track?.children?.[0];
      const tile=first?.getBoundingClientRect().width||148;
      const styles=track?getComputedStyle(track):null;
      const gap=parseFloat(styles?.columnGap||styles?.gap)||8;
      const padLeft=parseFloat(styles?.paddingLeft)||0;
      const stepSize=tile+gap;
      const startIndex=Number(lane.dataset.startIndex||3);
      const startX=win.clientWidth/2-(padLeft+startIndex*stepSize+tile/2);
      const jitter=(cryptoRandom()-.5)*tile*.30;
      const endX=win.clientWidth/2-(padLeft+winnerPos*stepSize+tile/2)+jitter;
      track.style.transition='none';
      track.style.transform=`translateX(${startX}px)`;
      const stopDelay=state.quickSpin?110:220;
      return {track,stepSize,startX,endX,duration:baseDuration+index*stopDelay};
    });
    const startTime=performance.now();
    let lastStep=-1, tickIndex=0;
    const easeOut=t=>1-Math.pow(1-t,3.2);
    const animate=now=>{
      let allDone=true;
      configs.forEach((cfg,index)=>{
        const raw=(now-startTime)/cfg.duration;
        const t=raw>=1?1:raw<0?0:raw;
        const x=cfg.startX+(cfg.endX-cfg.startX)*easeOut(t);
        cfg.track.style.transform=`translateX(${x}px)`;
        if(index===0){
          const step=Math.floor(Math.abs(x-cfg.startX)/cfg.stepSize);
          if(step!==lastStep){ SoundFX.tick(tickIndex++,Math.max(.25,1-t)); lastStep=step; }
        }
        if(t<1) allDone=false;
      });
      if(!allDone) requestAnimationFrame(animate);
      else {
        state.opening=false;
        updateOpenControls(c);
        const entries=winners.map(winner=>addInventoryItem(winner,c.id));
        state.lastWin=entries;
        showWin(entries);
      }
    };
    requestAnimationFrame(animate);
  }));
}

function renderWinContent(items){
  const list=Array.isArray(items)?items:[items];
  const modal=$('#winModal'); if(!modal) return;
  const card=$('.win-card',modal);
  const holder=$('#winItems');
  const total=list.reduce((sum,item)=>sum+Number(item.price||0),0);
  if(card){
    card.classList.toggle('is-multi',list.length>1);
    card.dataset.count=String(list.length);
    card.style.setProperty('--win-columns', String(Math.max(1,Math.min(list.length,5))));
  }
  const kicker=$('#winKicker'); if(kicker) kicker.textContent=list.length>1?`ТЕБЕ ВЫПАЛО ×${list.length}`:'ТЕБЕ ВЫПАЛО';
  if(holder) holder.innerHTML=list.map(item=>`<article class="win-drop-item ${list.length>1?'is-sellable':''}" style="${rarityStyle(item)}" data-win-id="${escapeHtml(item.inventoryId||'')}">
    <div class="win-drop-image"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}"></div>
    <h3 title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h3>
    <strong>${amountHtml(item.price,'coin-icon coin-icon--small')}</strong>
    ${list.length>1?`<button class="win-item-sell" type="button" data-win-sell-id="${escapeHtml(item.inventoryId||'')}">ПРОДАТЬ</button>`:''}
  </article>`).join('');
  const totalEl=$('#winTotal');
  if(totalEl){
    totalEl.hidden=list.length===1;
    totalEl.innerHTML=list.length>1?`Общая стоимость: <b>${amountHtml(total,'coin-icon coin-icon--small')}</b>`:'';
  }
  const sellBtn=$('#winSell'); if(sellBtn) sellBtn.textContent=list.length>1?'ПРОДАТЬ ВСЕ':'ПРОДАТЬ';
}

function showWin(items){
  const list=Array.isArray(items)?items:[items];
  const modal=$('#winModal'); if(!modal||!list.length) return;
  renderWinContent(list);
  SoundFX.pigGrunt();
  modal.classList.add('show'); modal.setAttribute('aria-hidden','false');
}

function closeWin(){ const m=$('#winModal'); if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true');} }
function sellWinItem(inventoryId){
  if(!inventoryId) return;
  const sold=removeInventoryItem(inventoryId);
  if(!sold) return;
  setBalance(state.balance+Number(sold.price||0));
  const current=Array.isArray(state.lastWin)?state.lastWin:(state.lastWin?[state.lastWin]:[]);
  const next=current.filter(item=>item.inventoryId!==inventoryId);
  state.lastWin=next.length?next:null;
  if(state.lastWin) renderWinContent(state.lastWin);
  else closeWin();
  showToast('Скин продан',`На баланс зачислено ${fmt(sold.price)} сало-коинов.`);
}
function sellLastWin(){
  const items=Array.isArray(state.lastWin)?state.lastWin:(state.lastWin?[state.lastWin]:[]);
  if(!items.length) return;
  let total=0, soldCount=0;
  for(const item of items){
    const sold=removeInventoryItem(item.inventoryId);
    if(sold){ total+=Number(sold.price||0); soldCount++; }
  }
  if(total>0) setBalance(state.balance+total);
  state.lastWin=null;
  closeWin();
  showToast(soldCount>1?'Скины проданы':'Скин продан',`На баланс зачислено ${fmt(total)} сало-коинов.`);
}
function openAgain(){
  closeWin();
  state.lastWin=null;
}

function initQuickSpin(){
  const btn=$('#quickSpinToggle'); if(!btn) return;
  const sync=()=>{btn.classList.toggle('active',state.quickSpin);btn.setAttribute('aria-pressed',String(state.quickSpin));btn.textContent=state.quickSpin?'⚡ БЫСТРО: ВКЛ':'⚡ БЫСТРО';};
  sync();
  btn.onclick=()=>{state.quickSpin=!state.quickSpin;storage.set('salo-quick-spin-v1',state.quickSpin);sync();SoundFX.click();};
}

function renderCaseShell(){
  document.body.classList.add('case-data-pending');
  const id=new URLSearchParams(location.search).get('id')||CASE_DEFS[0].id;
  const def=CASE_DEFS.find(x=>x.id===id)||CASE_DEFS[0];
  if(!def) return;
  document.title=`SALO DROP — ${def.name}`;
  const title=$('#caseTitle'); if(title) title.textContent=def.name;
  const left=$('#decorLeft'), right=$('#decorRight');
  if(left) left.src=def.art; if(right) right.src=def.art;
  const contents=$('#contentsGrid');
  if(contents && !contents.children.length){
    contents.innerHTML=Array.from({length:10},()=>'<div class="skin-card skin-card--skeleton" aria-hidden="true"></div>').join('');
  }
}

function renderCasePage(){
  const id=new URLSearchParams(location.search).get('id')||CASE_DEFS[0].id;
  const c=state.cases.find(x=>x.id===id)||state.cases[0]; if(!c){ renderCaseShell(); return; }
  state.activeCase=c;
  document.title=`SALO DROP — ${c.name}`;
  $('#caseTitle').textContent=c.name;
  const displayItems=uniqueDisplayItems(c.items||[]);
  if(!displayItems.length){ renderCaseShell(); return; }
  document.body.classList.remove('case-data-pending');
  $('#contentsGrid').innerHTML=[...displayItems].sort((a,b)=>(Number(b.isSpecial)-Number(a.isSpecial))||(b.rarityRank-a.rarityRank)||(b.price-a.price)).map(x=>skinCardHtml(x)).join('');
  $('#decorLeft').src=c.art; $('#decorRight').src=c.art;
  initOpenCountSelector(c);
  renderIdleRoulette(c);
  updateOpenControls(c);
  initQuickSpin();
  const winClose=$('#winClose'), winAgain=$('#winAgain'), winSell=$('#winSell'), winModal=$('#winModal');
  if(winClose) winClose.onclick=closeWin;
  if(winAgain) winAgain.onclick=openAgain;
  if(winSell) winSell.onclick=sellLastWin;
  $('#winItems')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-win-sell-id]');
    if(btn) sellWinItem(btn.dataset.winSellId);
  });
  if(winModal) winModal.onclick=e=>{if(e.target.id==='winModal')closeWin();};
}

function schedulePriceRefresh(skins){
  if(state.priceRefreshTimer) clearInterval(state.priceRefreshTimer);
  state.priceRefreshTimer=setInterval(()=>refreshMarketData(skins,true),15*60*1000);
}

async function refreshMarketData(skins, silent=false){
  try{
    const sources=await loadPriceSources({fast:false});
    if(!sources.skinport && !sources.trader) return false;
    const marketCatalog=normalizeCatalog(skins,sources,{requireMarketPrice:true});
    if(marketCatalog.length<500) return false;
    state.priceMode=sources.mode;
    state.usdUah=Number(sources.usdUah)||USD_UAH_FALLBACK;
    state.priceUpdatedAt=Date.now();
    state.catalog=marketCatalog;
    state.cases=buildAllCases(marketCatalog);
    syncInventoryPricesFromCatalog();
    saveRuntimeCache();
    renderCurrentPage();
    return true;
  }catch(e){ if(!silent) console.warn('Фоновое обновление цен не удалось',e); return false; }
}

async function loadFreshData(){
  // Metadata and prices start together; nothing fabricated is shown while they load.
  const [skins,sources]=await Promise.all([
    loadSkinsFast(),
    loadPriceSources({fast:true})
  ]);
  if(!Array.isArray(skins)||skins.length<3000) throw new Error('Skin catalog unavailable');
  if(!sources || (!sources.skinport && !sources.trader)) throw new Error('Verified market prices unavailable');

  const liveCatalog=normalizeCatalog(skins,sources,{requireMarketPrice:true});
  if(liveCatalog.length<500) throw new Error('Too few verified priced skins');
  state.priceMode=sources.mode;
  state.usdUah=Number(sources.usdUah)||USD_UAH_FALLBACK;
  state.priceUpdatedAt=Date.now();
  state.catalog=liveCatalog;
  state.cases=buildAllCases(liveCatalog);
  syncInventoryPricesFromCatalog();
  saveRuntimeCache();
  renderCurrentPage();
  schedulePriceRefresh(skins);
  return true;
}

async function initData(){
  purgeUnverifiedInventoryPrices();
  const status=$('#priceStatus');

  // Paint page chrome synchronously. No visible "loading case" title.
  if(document.body.dataset.page==='home'){
    state.cases=CASE_DEFS.map(c=>({...c,items:[],economy:{profitChance:0,rtp:0}}));
    renderHome();
  }else if(document.body.dataset.page==='case'){
    renderCaseShell();
  }

  // Full IndexedDB snapshot is preferred: it keeps the whole priced catalog and all case pools.
  const fullSnapshot=await Promise.race([
    restoreMarketSnapshot(),
    new Promise(resolve=>setTimeout(()=>resolve(null),220))
  ]);
  if(fullSnapshot){
    renderCurrentPage();
    runWhenIdle(()=>loadFreshData().catch(e=>console.warn('Background market refresh failed',e)),1600);
    return;
  }

  const cached=restoreRuntimeCache();
  if(cached){
    renderCurrentPage();
    runWhenIdle(()=>loadFreshData().catch(e=>console.warn('Background market refresh failed',e)),1400);
    return;
  }

  if(status) status.textContent='';
  try{
    await Promise.race([loadFreshData(),timeoutReject(9000,'initial market timeout')]);
  }catch(e){
    console.error(e);
    if(status) status.textContent='';
    showToast('Рынок временно недоступен','Запусти сайт через START_SITE.bat или Live Server — так браузер не блокирует API.');
  }
}

function initCommon(){
  initBalance();
  initInventory();
  initSoundUI();
  $('#toTop')?.addEventListener('click',()=>scrollTo({top:0,behavior:'smooth'}));
  $$('[data-mode-card],[data-mode-nav]').forEach(card=>card.addEventListener('click',e=>{
    e.preventDefault();
    const name=card.dataset.modeName||'Режим';
    SoundFX.click();
    showToast(name,'Раздел уже готовим. Скоро откроем двери свинарника.');
  }));
  const online=$('#onlineCount'); if(online) setInterval(()=>{const cur=Number(online.textContent)||361;online.textContent=clamp(cur+(cryptoRandom()>.5?1:-1),340,495);},4200);
}



const upgradeState={
  initialized:false,
  sourceMode: storage.get('salo-upgrade-source-mode-v1','skin') === 'balance' ? 'balance' : 'skin',
  sourceId:null,
  targetName:null,
  multiplier:null,
  balancePercent: clamp(Number(storage.get('salo-upgrade-balance-percent-v1',20))||20,1,100),
  search:'',
  priceQuery:'',
  sort:'recommended',
  rolling:false,
  runnerPos:0,
  awaitingNextAction:false,
  wonTargetName:null,
  resultState:null
};

function getUpgradeInventorySource(){
  return getInventory().find(item=>item.inventoryId===upgradeState.sourceId)||null;
}
function getUpgradeBalanceAmount(){
  if(state.balance<=0) return 0;
  return clamp(Math.round(state.balance * (upgradeState.balancePercent/100)), 1, state.balance);
}
function getUpgradeSource(){
  if(upgradeState.sourceMode==='balance'){
    const amount=getUpgradeBalanceAmount();
    if(amount<=0) return null;
    return {
      inventoryId:'balance-source',
      name:'Баланс SALO DROP',
      displayName:'Баланс SALO DROP',
      image:COIN_ICON,
      price:amount,
      rarityColor:'#d4a33b',
      isBalance:true,
      balancePercent:upgradeState.balancePercent
    };
  }
  return getUpgradeInventorySource();
}
function getUpgradeTarget(){
  return state.catalog.find(item=>item.name===upgradeState.targetName)||null;
}
function clearUpgradeMultiplier(){
  upgradeState.multiplier=null;
  $$('#upgradeMultiplierBar [data-multi]').forEach(btn=>btn.classList.remove('active'));
}

function isUpgradeTargetAllowed(item, source){
  if(!item || !source) return false;
  return getUpgradeChance(source,item) <= 75;
}
function isTargetCompatibleWithCurrentUpgradeContext(name){
  const source=getUpgradeSource();
  if(!source || !name) return false;
  const item=state.catalog.find(x=>x.name===name);
  if(!isUpgradeTargetAllowed(item, source)) return false;
  if(Number(upgradeState.multiplier)||hasUpgradeFilters()){
    return getUpgradeTargetPool(true).some(x=>x.name===name);
  }
  return true;
}
function syncUpgradeTargetToContext(forcePoolPick=false){
  const source=getUpgradeSource();
  if(!source){
    upgradeState.targetName=null;
    return;
  }
  const current=getUpgradeTarget();
  const pool=getUpgradeTargetPool(true);
  if(forcePoolPick){
    upgradeState.targetName=pool[0]?.name||null;
    return;
  }
  if(current && isUpgradeTargetAllowed(current, source)) return;
  if(pool.length){
    upgradeState.targetName=pool[0].name;
  }else{
    upgradeState.targetName=null;
  }
}
function setUpgradeCenterMood(mood='neutral'){
  const center=$('#upgradeCenter');
  const img=$('#upgradeCenterEmblem');
  if(!center || !img) return;
  const safe=(mood==='win' || mood==='lose') ? mood : 'neutral';
  center.dataset.mood=safe;
  const map={
    neutral:'assets/upgrade/center-emblem.png',
    win:'assets/upgrade/pig-win.png',
    lose:'assets/upgrade/pig-lose.png'
  };
  if(!img.dataset.neutral){
    img.dataset.neutral=map.neutral;
    img.dataset.win=map.win;
    img.dataset.lose=map.lose;
  }
  img.src=map[safe];
}
function getUpgradeBalanceMaxPercent(){
  if(upgradeState.sourceMode!=='balance' || state.balance<=0) return 100;
  const target=getUpgradeTarget();
  if(!target) return 100;
  const maxStake=(target.price*75)/92;
  return clamp(Math.floor((maxStake/state.balance)*100),1,100);
}
function clampUpgradeBalanceToTarget(){
  if(upgradeState.sourceMode!=='balance') return;
  const maxPercent=getUpgradeBalanceMaxPercent();
  if(upgradeState.balancePercent>maxPercent){
    upgradeState.balancePercent=maxPercent;
    storage.set('salo-upgrade-balance-percent-v1',upgradeState.balancePercent);
  }
}
function hasUpgradeFilters(){
  return Boolean(String(upgradeState.search||'').trim() || String(upgradeState.priceQuery||'').trim());
}
function getUpgradeChance(source,target){
  if(!source||!target) return 0;
  return clamp(Math.round((source.price/Math.max(target.price,1))*92*10)/10,3,95);
}
function upgradeCardAccent(item){
  return item?.isSpecial ? '#d4a33b' : (item?.rarityColor||'#6b6ef5');
}
function upgradeItemCardHtml(item, selected, datasetName){
  const meta=splitSkinName(item);
  const weapon=`${meta.special?'★ ':''}${meta.weapon}`;
  return `<article class="upgrade-item-card ${selected?'is-selected':''}" data-${datasetName}="${escapeHtml(datasetName==='inventory-id'?item.inventoryId:item.name)}" style="--accent:${upgradeCardAccent(item)}">
    <div class="upgrade-item-thumb"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy"></div>
    <div class="upgrade-item-meta">
      <small title="${escapeHtml(weapon)}">${escapeHtml(weapon)}</small>
      <strong title="${escapeHtml(meta.finish)}">${escapeHtml(meta.finish)}</strong>
      ${meta.wear?`<span class="upgrade-item-wear">${escapeHtml(meta.wear)}</span>`:''}
      <span class="upgrade-item-price">${Number(item.price)>0?amountHtml(item.price,'coin-icon coin-icon--small'):'—'}</span>
    </div>
  </article>`;
}
function renderUpgradeSelectedCard(el,item,label,emptyText){
  if(!el) return;
  if(!item){
    el.innerHTML=`<div class="upgrade-selected-empty">${emptyText}</div>`;
    return;
  }
  if(item.isBalance){
    el.innerHTML=`<div class="upgrade-picked-card upgrade-picked-card--balance">
      <strong>${amountHtml(item.price,'coin-icon coin-icon--small')}</strong>
    </div>`;
    return;
  }
  const meta=splitSkinName(item);
  const weapon=`${meta.special?'★ ':''}${meta.weapon}`;
  el.innerHTML=`<div class="upgrade-picked-card">
      <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">
      <small title="${escapeHtml(weapon)}">${escapeHtml(weapon)}</small>
      <strong title="${escapeHtml(meta.finish)}">${escapeHtml(meta.finish)}</strong>
      ${meta.wear?`<em class="upgrade-picked-wear">${escapeHtml(meta.wear)}</em>`:''}
      <b>${Number(item.price)>0?amountHtml(item.price,'coin-icon coin-icon--small'):'—'}</b>
    </div>`;
}
function ensureUpgradeSelections(){
  const inv=getInventory();
  if(upgradeState.sourceMode==='skin'){
    if(upgradeState.sourceId && !inv.some(item=>item.inventoryId===upgradeState.sourceId)) upgradeState.sourceId=null;
  }else{
    upgradeState.sourceId=null;
  }

  // After a successful upgrade keep the won target visible on the right
  // until the player explicitly makes the next choice.
  if(upgradeState.awaitingNextAction){
    if(upgradeState.wonTargetName) upgradeState.targetName=upgradeState.wonTargetName;
    return;
  }

  if(upgradeState.sourceMode==='skin' && !upgradeState.sourceId && inv.length) upgradeState.sourceId=inv[0].inventoryId;
  // Keep the target if it still matches the current context; otherwise update it only when needed.
  syncUpgradeTargetToContext();
}
function getUpgradeTargetPool(applyFilters=true){
  const source=getUpgradeSource();
  const activeMultiplier=Number(upgradeState.multiplier)||0;
  const desired=source && activeMultiplier ? source.price*activeMultiplier : 0;
  const filteredMode=applyFilters && hasUpgradeFilters();
  let pool=state.catalog.slice();

  // Never recommend targets that would create a chance above 75%.
  if(source){
    pool=pool.filter(item=>getUpgradeChance(source,item)<=75);
  }

  const q=String(upgradeState.search||'').trim().toLowerCase();
  const priceRaw=String(upgradeState.priceQuery||'').trim();
  const targetPrice=Number(priceRaw);
  const hasPrice=priceRaw!=='' && Number.isFinite(targetPrice) && targetPrice>0;

  if(filteredMode){
    if(q) pool=pool.filter(item=>item.name.toLowerCase().includes(q));
    if(hasPrice){
      const tolerance=Math.max(350,targetPrice*0.35);
      const near=pool.filter(item=>Math.abs(item.price-targetPrice)<=tolerance);
      if(near.length) pool=near;
    }
  }

  if(activeMultiplier && source){
    // X buttons act as an optional recommendation filter, not a permanent mode.
    const tight=pool.filter(item=>Math.abs(item.price-desired)<=Math.max(120,desired*.18));
    if(tight.length>=4) pool=tight;
    else{
      const wide=pool.filter(item=>Math.abs(item.price-desired)<=Math.max(250,desired*.35));
      if(wide.length) pool=wide;
    }
    pool.sort((a,b)=>Math.abs(a.price-desired)-Math.abs(b.price-desired) || a.price-b.price);
  }else if(filteredMode){
    pool.sort((a,b)=>{
      const aName=a.name.toLowerCase(), bName=b.name.toLowerCase();
      const aStarts=q && aName.startsWith(q) ? 0 : 1;
      const bStarts=q && bName.startsWith(q) ? 0 : 1;
      const aHas=q && aName.includes(q) ? 0 : 1;
      const bHas=q && bName.includes(q) ? 0 : 1;
      const aDiff=hasPrice ? Math.abs(a.price-targetPrice) : 0;
      const bDiff=hasPrice ? Math.abs(b.price-targetPrice) : 0;
      return aStarts-bStarts || aHas-bHas || aDiff-bDiff || a.price-b.price || a.name.localeCompare(b.name,'ru');
    });
  }else{
    // With no X selected, keep the list neutral and let the user choose manually.
    pool.sort((a,b)=>a.price-b.price || a.name.localeCompare(b.name,'ru'));
  }
  return pool.slice(0, filteredMode ? 240 : 48);
}
function updateUpgradeMeter(chance){
  const ring=$('#upgradeWheelRing');
  const safeChance=clamp(Number(chance)||0,0,100);
  if(ring){
    const endDeg=safeChance*3.6;
    ring.style.setProperty('--chance',safeChance);
    ring.style.setProperty('--chance-deg',`${endDeg}deg`);
    ring.style.setProperty('--chance-mid-deg',`${endDeg*.55}deg`);
  }
}
function updateUpgradeActionButton(){
  const btn=$('#upgradeActionButton'); if(!btn) return;
  const source=getUpgradeSource(), target=getUpgradeTarget();
  if(upgradeState.rolling){ btn.disabled=true; btn.textContent='ХРЯПГРЕЙД ИДЁТ…'; return; }
  if(!source || !target){ btn.disabled=true; btn.textContent='ВЫБЕРИ СКИНЫ'; return; }
  const chance=getUpgradeChance(source,target);
  if(chance>75){
    btn.disabled=true;
    btn.textContent='ШАНС БОЛЬШЕ 75%';
    return;
  }
  btn.disabled=false;
  btn.textContent=`АПГРЕЙД • ${chance.toFixed(1)}%`;
}
function updateUpgradeReadout(){
  const source=getUpgradeSource(), target=getUpgradeTarget();
  const chance=getUpgradeChance(source,target);
  const chanceEl=$('#upgradeChanceValue'), chip=$('#upgradeChanceChip'), chipInline=$('#upgradeChanceChipInline'), status=$('#upgradeWheelStatus');
  if(chanceEl) chanceEl.textContent=source&&target?`${chance.toFixed(1)}%`:'0%';
  const chipText=source&&target?`Шанс: ${chance.toFixed(1)}%`:'Шанс: —';
  if(chip) chip.textContent=chipText;
  if(chipInline) chipInline.textContent=chipText;
  if(status && !upgradeState.rolling) status.textContent=source&&target?'жёлтое = успех':'выбери скины';
  renderUpgradeSelectedCard($('#selectedSourceCard'),source,'Твой скин','Выбери предмет из инвентаря. Открой кейсы или используй уже выпавшие предметы.');
  renderUpgradeSelectedCard($('#selectedTargetCard'),target,'Цель апгрейда','Выбери скин справа, чтобы рассчитать шанс и запустить апгрейд.');
  updateUpgradeMeter(source&&target?chance:0);
  updateUpgradeActionButton();
}
function renderUpgradeInventory(){
  const wrap=$('#upgradeInventoryGrid'); if(!wrap) return;
  const inv=getInventory();
  if(!inv.length){
    wrap.innerHTML=`<div class="upgrade-empty"><div><div style="font-size:18px;font-weight:800;color:#fff;margin-bottom:8px">Инвентарь пуст</div><div>Открой несколько кейсов на главной, чтобы появились скины для апгрейда.</div><a class="inventory-sell-all" href="index.html#cases" style="text-decoration:none;margin-top:14px">К КЕЙСАМ</a></div></div>`;
    return;
  }
  wrap.innerHTML=inv.map(item=>upgradeItemCardHtml(item, item.inventoryId===upgradeState.sourceId, 'inventory-id')).join('');
}
function renderUpgradeTargets(){
  const wrap=$('#upgradeTargetGrid'); if(!wrap) return;
  if(!state.catalog.length){ wrap.innerHTML='<div class="upgrade-empty">Загружаю каталог скинов…</div>'; return; }
  const source=getUpgradeSource();
  if(!source){ wrap.innerHTML=`<div class="upgrade-empty">${upgradeState.sourceMode==='balance' ? 'На балансе недостаточно сало-коинов для ставки. Пополни баланс или уменьши процент на ползунке.' : 'Сначала выбери свой скин слева. Тогда мы покажем подходящие цели для апгрейда.'}</div>`; return; }
  const pool=getUpgradeTargetPool(true);
  if(!pool.length){ wrap.innerHTML='<div class="upgrade-empty">По текущему фильтру подходящих скинов не найдено. Попробуй другой множитель или очисти поиск.</div>'; return; }
  wrap.innerHTML=pool.map(item=>upgradeItemCardHtml(item, item.name===upgradeState.targetName, 'target-name')).join('');
}

function mountUpgradeBalancePanel(){
  const panel=$('#upgradeBalancePanel');
  if(!panel) return;
  const balanceHost=$('#upgradeBalanceSlot');
  const toolsHost=$('#upgradeSourceTools');
  const targetHost=upgradeState.sourceMode==='balance' && balanceHost ? balanceHost : toolsHost;
  if(targetHost && panel.parentElement!==targetHost) targetHost.appendChild(panel);
}

function renderUpgradeSourceTools(){
  mountUpgradeBalancePanel();
  const switchWrap=$('#upgradeSourceSwitch');
  const panel=$('#upgradeBalancePanel');
  const slider=$('#upgradeBalanceSlider');
  const percentEl=$('#upgradeBalancePercent');
  const stakeEl=$('#upgradeBalanceStake');
  if(switchWrap){
    $$('button',switchWrap).forEach(btn=>btn.classList.toggle('active', btn.dataset.sourceMode===upgradeState.sourceMode));
  }
  const maxPercent=getUpgradeBalanceMaxPercent();
  if(slider){
    slider.max=String(maxPercent);
    slider.value=String(Math.min(upgradeState.balancePercent,maxPercent));
  }
  if(percentEl) percentEl.textContent=`${upgradeState.balancePercent}%`;
  const amount=getUpgradeBalanceAmount();
  if(stakeEl) stakeEl.innerHTML=amountHtml(amount,'coin-icon coin-icon--small');
  if(panel) panel.hidden=upgradeState.sourceMode!=='balance';
}

function renderUpgradePage(){
  if(document.body.dataset.page!=='upgrade') return;
  initUpgradePage();
  ensureUpgradeSelections();
  clampUpgradeBalanceToTarget();
  renderUpgradeInventory();
  renderUpgradeTargets();
  renderUpgradeSourceTools();
  updateUpgradeReadout();
  if(!upgradeState.resultState) setUpgradeCenterMood('neutral');
}
function setUpgradeCenterResult(result){
  const center=$('#upgradeCenter'), el=$('#upgradeCenterResult');
  upgradeState.resultState=result||null;
  if(!center||!el) return;
  center.classList.remove('is-result','is-win-result','is-lose-result');
  el.textContent='';
  if(result==='win'){
    center.classList.add('is-result','is-win-result');
    setUpgradeCenterMood('win');
  }else if(result==='lose'){
    center.classList.add('is-result','is-lose-result');
    setUpgradeCenterMood('lose');
  }else{
    setUpgradeCenterMood('neutral');
  }
}

function resetUpgradeWheel(){
  const spinner=$('#upgradePointerSpinner'), frame=$('#upgradeWheelFrame');
  if(frame) frame.classList.remove('upgrade-win','upgrade-lose');
  if(!spinner) return;
  spinner.classList.add('resetting');
  spinner.classList.remove('spinning');
  spinner.style.transform='rotate(0deg)';
  requestAnimationFrame(()=>requestAnimationFrame(()=>spinner.classList.remove('resetting')));
}

function clearUpgradeWinHold(){
  upgradeState.awaitingNextAction=false;
  upgradeState.wonTargetName=null;
  clearUpgradeStageEffects();
  const right=$('.upgrade-slot--right');
  right?.classList.remove('upgrade-won-hold','upgrade-win-pop');
  $('#upgradeWheelFrame')?.classList.remove('upgrade-win','upgrade-lose');
  setUpgradeCenterResult(null);
}

function initUpgradePage(){
  if(upgradeState.initialized || document.body.dataset.page!=='upgrade') return;
  upgradeState.initialized=true;
  $('#upgradeInventoryGrid')?.addEventListener('click',e=>{
    const card=e.target.closest('[data-inventory-id]'); if(!card||upgradeState.rolling) return;
    clearUpgradeWinHold();
    upgradeState.sourceMode='skin';
    storage.set('salo-upgrade-source-mode-v1',upgradeState.sourceMode);
    upgradeState.sourceId=card.dataset.inventoryId;
    syncUpgradeTargetToContext();
    resetUpgradeWheel();
    renderUpgradePage();
  });
  $('#upgradeTargetGrid')?.addEventListener('click',e=>{
    const card=e.target.closest('[data-target-name]'); if(!card||upgradeState.rolling) return;
    clearUpgradeWinHold();
    upgradeState.targetName=card.dataset.targetName;
    clampUpgradeBalanceToTarget();
    resetUpgradeWheel();
    renderUpgradePage();
  });
  $('#upgradeSearch')?.addEventListener('input',e=>{
    upgradeState.search=e.target.value||'';
    renderUpgradeTargets();
    updateUpgradeReadout();
  });
  $('#upgradePrice')?.addEventListener('input',e=>{
    upgradeState.priceQuery=e.target.value||'';
    renderUpgradeTargets();
    updateUpgradeReadout();
  });
  $('#upgradeMultiplierBar')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-multi]'); if(!btn||upgradeState.rolling) return;
    clearUpgradeWinHold();
    const next=Number(btn.dataset.multi)||0;
    if(Number(upgradeState.multiplier)===next){
      clearUpgradeMultiplier();
      syncUpgradeTargetToContext();
      renderUpgradeTargets();
      updateUpgradeReadout();
      return;
    }
    upgradeState.multiplier=next;
    $$('#upgradeMultiplierBar [data-multi]').forEach(x=>x.classList.toggle('active', x===btn));
    resetUpgradeWheel();
    syncUpgradeTargetToContext(true);
    clampUpgradeBalanceToTarget();
    renderUpgradeTargets();
    renderUpgradeSourceTools();
    updateUpgradeReadout();
  });
  $('#upgradeSourceSwitch')?.addEventListener('click',e=>{
    const btn=e.target.closest('[data-source-mode]');
    if(!btn||upgradeState.rolling) return;
    const mode=btn.dataset.sourceMode==='balance' ? 'balance' : 'skin';
    if(mode===upgradeState.sourceMode) return;
    clearUpgradeWinHold();
    upgradeState.sourceMode=mode;
    storage.set('salo-upgrade-source-mode-v1',upgradeState.sourceMode);
    if(mode==='balance') upgradeState.sourceId=null;
    syncUpgradeTargetToContext();
    clampUpgradeBalanceToTarget();
    resetUpgradeWheel();
    renderUpgradePage();
  });
  $('#upgradeBalanceSlider')?.addEventListener('input',e=>{
    if(upgradeState.rolling) return;
    clearUpgradeWinHold();
    upgradeState.sourceMode='balance';
    storage.set('salo-upgrade-source-mode-v1',upgradeState.sourceMode);
    const maxPercent=getUpgradeBalanceMaxPercent();
    upgradeState.balancePercent=clamp(Number(e.target.value)||1,1,maxPercent);
    storage.set('salo-upgrade-balance-percent-v1',upgradeState.balancePercent);
    syncUpgradeTargetToContext();
    resetUpgradeWheel();
    renderUpgradePage();
  });
  $$('#upgradeMultiplierBar [data-multi]').forEach(x=>x.classList.remove('active'));
  $('#upgradeActionButton')?.addEventListener('click',runUpgradeAttempt);
}
function clearUpgradeStageEffects(){
  const left=$('.upgrade-slot--left'), right=$('.upgrade-slot--right'), frame=$('#upgradeWheelFrame');
  left?.classList.remove('upgrade-burnout','upgrade-source-consumed');
  right?.classList.remove('upgrade-win-pop','upgrade-target-miss','upgrade-won-hold');
  frame?.classList.remove('upgrade-win','upgrade-lose');
}
function showUpgradeInlineResult(success, text){
  const el=$('#upgradeInlineResult');
  if(!el) return;
  el.classList.remove('show','is-win','is-lose');
  void el.offsetWidth;
  el.textContent=text;
  el.classList.add('show',success?'is-win':'is-lose');
  clearTimeout(showUpgradeInlineResult.t);
  showUpgradeInlineResult.t=setTimeout(()=>el.classList.remove('show'),1700);
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function animateUpgradeWheel(finalPoint){
  return new Promise(resolve=>{
    const spinner=$('#upgradePointerSpinner');
    if(!spinner){ resolve(); return; }
    const finalAngle=1440 + clamp(finalPoint,0,100)*3.6;
    spinner.classList.add('resetting');
    spinner.classList.remove('spinning');
    spinner.style.transform='rotate(0deg)';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      spinner.classList.remove('resetting');
      spinner.classList.add('spinning');
      spinner.style.transform=`rotate(${finalAngle}deg)`;
    }));
    let stopped=false;
    const start=performance.now();
    const tickLoop=()=>{
      if(stopped) return;
      const p=Math.min(1,(performance.now()-start)/4900);
      const interval=p<.28?180-(p/.28)*85:p>.78?95+((p-.78)/.22)*95:82;
      SoundFX.tick(Math.floor(p*30),1-p*.35);
      setTimeout(tickLoop,Math.max(70,interval));
    };
    tickLoop();
    setTimeout(()=>{ stopped=true; spinner.classList.remove('spinning'); resolve(); },5000);
  });
}
async function runUpgradeAttempt(){
  const source=getUpgradeSource(), target=getUpgradeTarget();
  if(!source || !target || upgradeState.rolling) return;
  const chance=getUpgradeChance(source,target);
  if(chance>75) return;
  const frame=$('#upgradeWheelFrame'), status=$('#upgradeWheelStatus');
  const sourceSlot=$('.upgrade-slot--left'), targetSlot=$('.upgrade-slot--right');
  upgradeState.rolling=true;
  clearUpgradeStageEffects();
  setUpgradeCenterResult(null);
  const inline=$('#upgradeInlineResult'); if(inline) inline.classList.remove('show','is-win','is-lose');
  if(status) status.textContent='крутится...';
  updateUpgradeActionButton();
  SoundFX.open();
  const land=Math.round(cryptoRandom()*1000)/10;
  await animateUpgradeWheel(land);
  const success=land<=chance;
  if(frame) frame.classList.add(success?'upgrade-win':'upgrade-lose');
  if(success){
    if(status) status.textContent='успех!';
    sourceSlot?.classList.add('upgrade-source-consumed');
    targetSlot?.classList.add('upgrade-win-pop');
    setUpgradeCenterResult('win');
    SoundFX.upgradeWin();
    await wait(850);
  }else{
    if(status) status.textContent='скин сгорел';
    sourceSlot?.classList.add('upgrade-burnout');
    targetSlot?.classList.add('upgrade-target-miss');
    setUpgradeCenterResult('lose');
    SoundFX.upgradeLose();
    await wait(1050);
  }

  if(source.isBalance){
    setBalance(state.balance - source.price);
  }else{
    removeInventoryItem(source.inventoryId);
  }
  if(success) addInventoryItem(target,'upgrade');
  if(success) showToast('Хряпгрейд удачный',`Получен ${target.displayName||target.name}.`);
  else showToast('Хряпгрейд не удался',source.isBalance ? 'Ставка балансом сгорела.' : 'Исходный скин сгорел.');

  upgradeState.rolling=false;
  clearUpgradeMultiplier();

  if(success){
    // Keep the won skin on the right as a persistent result state.
    if(!source.isBalance) upgradeState.sourceId=null;
    upgradeState.targetName=target.name;
    upgradeState.wonTargetName=target.name;
    upgradeState.awaitingNextAction=true;
    targetSlot?.classList.add('upgrade-won-hold');
  }else{
    if(!source.isBalance){
      const inv=getInventory();
      upgradeState.sourceId=inv[0]?.inventoryId||null;
    }
    // Keep the chosen target after a loss; only the source changes.
  }

  renderUpgradeInventory();
  renderUpgradeTargets();
  updateUpgradeReadout();

  if(success){
    // Re-apply after render; stays until the user picks a new source/target/multiplier.
    requestAnimationFrame(()=>targetSlot?.classList.add('upgrade-won-hold'));
  }else{
    setTimeout(()=>clearUpgradeStageEffects(),320);
  }
}

initCommon();
initData();
