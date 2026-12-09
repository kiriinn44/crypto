// SUWEGI V3.2.6 FINAL - CLEAN 3 EXCHANGE - THRESHOLD RAPI
// BYBIT, BINANCE, OKX - SEMUA USDT - PEPE/SHIB DI OKX
// VERSI RENDER - PORT PAKAI .env + SAHAM DARI CRON JOB
require('dotenv').config();
const express = require('express');
const app = express();
app.use((req,res,next)=>{ res.header('Access-Control-Allow-Origin','*'); res.header('Access-Control-Allow-Headers','*'); next(); });
app.use(express.json());
app.use(express.static(require('path').join(__dirname,'public')));
const PORT = process.env.PORT || 3000;
const sleep = (ms)=> new Promise(r=>setTimeout(r,ms));
async function fetchJsonSafe(url, ua='SUWEGI-V326'){
  const r = await fetch(url, { headers:{'Accept':'application/json','User-Agent':ua} });
  const t = await r.text();
  if(t.trim().startsWith('<')) throw new Error('HTML - rate-limit/block, skip');
  return JSON.parse(t);
}
let prices = { bybit:{}, binance:{}, okx:{} };
const PRICE_STALE_AFTER_MS = 10000;
let priceUpdatedAt = { bybit:{}, binance:{}, okx:{} };
let walls = { bybitWalls:{}, binanceWalls:{}, okxWalls:{} };
let ping = { bybit:0, binance:0, okx:0 };
let hist = {};

// ================= SAHAM - DARI PYTHON CRON JOB, BUKAN DARI FILE D:\ LAGI! =================
let sahamData = { update_terakhir: 'Belum ada data, Cron Job belum jalan', ihsg: { harga: 0, change_pct: null }, saham: [] };
// ================================================================================

function updatePrice(exchange, sym, rawPrice){
  const price = parseFloat(rawPrice);
  if(!Number.isFinite(price)||price<=0) throw new Error("Invalid price in orderbook response");
  prices[exchange][sym] = price;
  priceUpdatedAt[exchange][sym] = Date.now();
}
function getStatusPayload(includeTotal=false){
  const now = Date.now();
  const stale = {};
  for(const exchange of ["bybit","binance","okx"]){
    stale[exchange] = {};
    for(const sym of Object.keys(prices[exchange])){
      const updatedAt = priceUpdatedAt[exchange][sym];
      stale[exchange][sym] = !Number.isFinite(updatedAt) || now-updatedAt>PRICE_STALE_AFTER_MS;
    }
  }
  const data = {
    bybit: prices.bybit,
    binance: prices.binance,
    okx: prices.okx,
    lastUpdate: priceUpdatedAt,
    stale,
    bybitWalls: walls.bybitWalls,
    binanceWalls: walls.binanceWalls,
    okxWalls: walls.okxWalls,
    ping
  };
  if(includeTotal){
    const total = Object.keys(prices.bybit).length + Object.keys(prices.binance).length + Object.keys(prices.okx).length;
    data.total = total+"/39";
  }
  return data;
}

// ================= THRESHOLD - 1 TEMPAT DOANG, DIPAKE 3 EXCHANGE =================
// Major    : 100k - BTC ETH SOL XRP DOGE BNB ADA XAU XAG (likuid, wall gede sering muncul)
// Menengah :  50k - LINK DOT AVAX SUI APT NEAR TRX LTC GRAM HYPE (likuid, tapi wall 100k jarang)
// Meme     :   5k - PEPE SHIB (harga kecil, wall 100k hampir nggak pernah ada)
const THRESH_MID = new Set(["LINK","DOT","AVAX","SUI","APT","NEAR","TRX","LTC","GRAM","HYPE"]);
const THRESH_MEME = new Set(["PEPE","SHIB"]);
function getThresh(sym){
  if(THRESH_MEME.has(sym)) return 5000;
  if(THRESH_MID.has(sym)) return 50000;
  return 100000;
}
// ================================================================================
function checkWall(ex, sym, best, thresh){
  const now = Date.now(); 
  const key = ex+":"+sym; 
  const prev = hist[key];

  // Kalau harga masih sama (geser < 0.05%) & side sama, LANJUTIN age-nya
  // Kalau beda, RESET dari 0. Pokoknya timpa, jangan simpan yang lama.
  if(prev && Math.abs(prev.price-best.price)/best.price<0.0005 && prev.side===best.side){ 
    best.age=now-prev.firstSeen; 
    best.firstSeen=prev.firstSeen; 
  } else { 
    best.age=0; 
    best.firstSeen=now; 
  }

  // TIMPA hist-nya langsung, jangan ditumpuk
  hist[key]={...best, firstSeen:best.firstSeen, lastSeen: now};

  const status = best.age>=5000?"5s CONFIRM":best.age>=3000?"3s VALID":"NEW WALL";
  const wallKey = ex+"Walls";
  if(!walls[wallKey]) walls[wallKey]={};

  // TIMPA wall-nya langsung juga
  walls[wallKey][sym]={ 
    topWall:{...best, age:best.age, status, lastSeen: now}, 
    top6:[{price:best.price, side:best.side, usd:best.usd}] 
  };

  if(best.age>=5000) console.log(`[5s CONFIRM] ${ex.toUpperCase()} ${sym} ${best.side} ${(best.usd/1000).toFixed(0)}k | ${(best.age/1000).toFixed(1)}s`);
  return status;
}
function topFromDepth(ex, sym, bids, asks, thresh){
  let best=null;
  for(const [p,q] of bids){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty; if(usd>thresh && (!best||usd>best.usd)) best={price, qty, usd, side:"bid"}; }
  for(const [p,q] of asks){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty; if(usd>thresh && (!best||usd>best.usd)) best={price, qty, usd, side:"ask"}; }

  const wallKey = ex+"Walls";
  const key = ex+":"+sym;

  // KALAU UDAH NGGAK ADA WALL > THRESH, LANGSUNG HAPUS TOTAL, JANGAN DISIMPAN!
  if(!best){
    if(walls[wallKey]) delete walls[wallKey][sym];
    delete hist[key];
    return;
  }

  checkWall(ex, sym, best, thresh);
}

// BYBIT - 10 KOIN, PARALLEL 10-10, LINEAR (BUAT XAU/XAG + KLINE)
const BYBIT_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","XAUUSDT","XAGUSDT","BNBUSDT","ADAUSDT","AVAXUSDT"];
let bybitBusy = false;
const BYBIT_PARALLEL = 10;
const BYBIT_SLEEP_BETWEEN = 120;
const BYBIT_INTERVAL = 1000;
async function fetchBybitOne(s){
  try{
    const j=await fetchJsonSafe(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${s}&limit=50`);
    if(String(j?.retCode)!=="0") throw new Error(`Bybit API error ${j?.retCode}: ${j?.retMsg||"unknown error"}`);
    const d=j?.result;
    if(!Array.isArray(d?.b)||!Array.isArray(d?.a)) throw new Error("Invalid Bybit orderbook response");
    const bids=d.b; const asks=d.a;
    const sym=s.replace("USDT","");
    if(bids[0]) updatePrice("bybit", sym, bids[0][0]);
    topFromDepth("bybit", sym, bids, asks, getThresh(sym));
  }catch(e){ console.log("BYBIT DEPTH ERROR", s, e.message); }
}
async function fetchBybit(){
  if(bybitBusy) return; bybitBusy = true;
  const t0=Date.now();
  try{
    for(let i=0; i<BYBIT_SYMS.length; i+=BYBIT_PARALLEL){
      const chunk = BYBIT_SYMS.slice(i, i+BYBIT_PARALLEL);
      await Promise.all(chunk.map(s=>fetchBybitOne(s)));
      if(i+BYBIT_PARALLEL < BYBIT_SYMS.length) await sleep(BYBIT_SLEEP_BETWEEN);
    }
    ping.bybit=Date.now()-t0;
  }catch(e){}
  bybitBusy = false;
}
async function loopBybit(){
  const t0 = Date.now();
  await fetchBybit();
  const sisa = Math.max(0, BYBIT_INTERVAL - (Date.now() - t0));
  setTimeout(loopBybit, sisa);
}
loopBybit();
// BINANCE - 17 KOIN, PARALLEL 17-17, INTERVAL 1200MS (BIAR AMAN, 70% LIMIT)
const BINANCE_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","BNBUSDT","ADAUSDT","HYPEUSDT","AVAXUSDT","LINKUSDT","SUIUSDT","DOTUSDT","TRXUSDT","LTCUSDT","GRAMUSDT","NEARUSDT","APTUSDT"];
const BINANCE_PARALLEL = 17;
const BINANCE_INTERVAL = 1200;
let binanceBusy = false;
async function fetchBinanceOne(s){
  try{
    const j = await fetchJsonSafe(`https://api.binance.com/api/v3/depth?symbol=${s}&limit=50`);
    if(j?.code!==undefined) throw new Error(`Binance API error ${j.code}: ${j.msg||"unknown error"}`);
    if(!Array.isArray(j?.bids)||!Array.isArray(j?.asks)) throw new Error("Invalid Binance orderbook response");
    const bids = j.bids;
    const asks = j.asks;
    const sym = s.replace("USDT","");
    if(bids[0]) updatePrice("binance", sym, bids[0][0]);
    topFromDepth("binance", sym, bids, asks, getThresh(sym));
  } catch(e){ console.log("BINANCE DEPTH ERROR", s, e.message); }
}
async function fetchBinance(){
  if(binanceBusy) return;
  binanceBusy = true;
  const t0 = Date.now();
  try{
    for(let i = 0; i < BINANCE_SYMS.length; i += BINANCE_PARALLEL){
      const chunk = BINANCE_SYMS.slice(i, i + BINANCE_PARALLEL);
      await Promise.all(chunk.map(s => fetchBinanceOne(s)));
    }
    ping.binance = Date.now() - t0;
  }catch(e){}
  binanceBusy = false;
}
async function loopBinance(){
  const t0 = Date.now();
  await fetchBinance();
  const sisa = Math.max(0, BINANCE_INTERVAL - (Date.now() - t0));
  setTimeout(loopBinance, sisa);
}
loopBinance();
// OKX - 12 KOIN (10 MAJOR + PEPE + SHIB), PARALLEL 12-12, INTERVAL 1000MS
const OKX_SYMS = ["BTC-USDT","ETH-USDT","SOL-USDT","XRP-USDT","DOGE-USDT","BNB-USDT","ADA-USDT","AVAX-USDT","LINK-USDT","DOT-USDT","PEPE-USDT","SHIB-USDT"];
const OKX_PARALLEL = 12;
const OKX_INTERVAL = 1000;
let okxBusy = false;
async function fetchOKXOne(s){
  try{
    const j = await fetchJsonSafe(`https://www.okx.com/api/v5/market/books?instId=${s}&sz=50`);
    if(String(j?.code)!=="0") throw new Error(`OKX API error ${j?.code}: ${j?.msg||"unknown error"}`);
    const d = j?.data?.[0];
    if(!Array.isArray(d?.bids)||!Array.isArray(d?.asks)) throw new Error("Invalid OKX orderbook response");
    const bids = d.bids;
    const asks = d.asks;
    const sym = s.replace("-USDT","");
    if(bids[0]) updatePrice("okx", sym, bids[0][0]);
    topFromDepth("okx", sym, bids, asks, getThresh(sym));
  } catch(e){ console.log("OKX DEPTH ERROR", s, e.message); }
}
async function fetchOKX(){
  if(okxBusy) return;
  okxBusy = true;
  const t0 = Date.now();
  try{
    for(let i = 0; i < OKX_SYMS.length; i += OKX_PARALLEL){
      const chunk = OKX_SYMS.slice(i, i + OKX_PARALLEL);
      await Promise.all(chunk.map(s => fetchOKXOne(s)));
    }
    ping["okx"] = Date.now() - t0;
  } catch(e){}
  okxBusy = false;
}
async function loopOKX(){
  const t0 = Date.now();
  await fetchOKX();
  const sisa = Math.max(0, OKX_INTERVAL - (Date.now() - t0));
  setTimeout(loopOKX, sisa);
}
loopOKX();
app.get('/api/coins', (req,res)=> res.json({ bybit: BYBIT_SYMS, binance: BINANCE_SYMS, okx: OKX_SYMS }));
app.get('/api/status', (req,res)=> res.json(getStatusPayload(true)));
app.get('/api/status/binary', (req,res)=>{ const zlib=require('zlib'); const data=JSON.stringify(getStatusPayload()); res.set('Content-Type','application/octet-stream'); res.send(zlib.gzipSync(data)); });
app.get('/api/kline', async (req,res)=>{ try{
  let s = String(req.query.symbol||"BTCUSDT").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const raw=String(req.query.interval||"15").toUpperCase();
  const map={"5":"5","15":"15","30":"30","60":"60","240":"240","D":"D","1D":"D"};
  const tf=map[raw]||"15";
  const limit=parseInt(req.query.limit||"200")||200;
  const j=await fetchJsonSafe(`https://api.bybit.com/v5/market/kline?category=linear&symbol=${s}&interval=${tf}&limit=${limit}`);
  if(String(j?.retCode)!=="0") throw new Error(`Bybit API error ${j?.retCode}: ${j?.retMsg||"unknown error"}`);
  const list=j?.result?.list;
  if(!Array.isArray(list)) throw new Error("Invalid Bybit kline response");
  const out=list.slice().reverse().map(k=>{
    if(!Array.isArray(k)||k.length<6) throw new Error("Invalid Bybit kline candle");
    const candle={t:+k[0], o:+k[1], h:+k[2], l:+k[3], c:+k[4], v:+k[5]};
    if(Object.values(candle).some(value=>!Number.isFinite(value))) throw new Error("Invalid numeric value in Bybit kline candle");
    return candle;
  });
  res.json(out);
}catch(e){ res.status(502).json({error:'kline gagal', detail:e.message}); } });
// 3. KUNCI RAHASIA, ambil dari Env Render, JANGAN di-hardcode!
// Kalo di Render lu belum set Env, ini bakal undefined, jadi request ditolak semua (aman!)
const SECRET = process.env.SCRAPER_SECRET;
// 4. Tempat nyimpen data terakhir (di RAM)
let dataTerakhir = { update_terakhir: "Belum ada data", ihsg: { harga: 0, change_pct: 0 }, saham: [] };
// === ENDPOINT POST: BUAT NGIRIM DATA, HARUS DIKUNCI! ===
app.post("/api/saham", (req, res) => {
  // SATPAM: Cek kunci
  if (!SECRET || req.headers["x-scraper-secret"] !== SECRET) {
    console.log("DITOLAK! Ada yang nyoba kirim data palsu tanpa kunci!");
    return res.status(401).json({ error: "Unauthorized, mana kuncinya?" });
  }

  // Kalo kunci bener, baru simpen
  const data = req.body;
  // Pengaman tambahan: kalo data kosong, jangan timpa!
  if (!data || !data.saham || data.saham.length < 10) {
    console.log("DITOLAK! Data kosong / zonk, data lama dipertahankan");
    return res.status(400).json({ error: "Data kosong" });
  }

  dataTerakhir = data;
  console.log(`Data asli diterima, ${data.saham.length} saham, update: ${data.update_terakhir}`);
  res.json({ ok: true });
});

// === ENDPOINT GET: BUAT BACA DATA, BOLEH DIBUKA! ===
// Ini yang dipanggil index.html lu buat nampilin ke pengunjung
app.get("/api/saham", (req, res) => {
  res.json(dataTerakhir);
});

app.listen(PORT, ()=> console.log('SUWEGI V3.2.6 CLEAN 3EX port '+PORT+' - BYBIT 10 KOIN'));+