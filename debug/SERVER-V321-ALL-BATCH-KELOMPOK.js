// SUWEGI V3.2.1 FINAL - BINANCE 7 KOIN / 700ms = 50% AMAN
// BINANCE: 7 koin / 700ms = 10 req/detik = 600 req/menit x 5 weight = 3000 weight/menit (50% dari 6000) - SAMA AMAN KAYAK 5 KOIN / 500ms
// BYBIT = 700ms / 9 koin (BATCH 7+2) = 10 req/detik (PAS limit) - BITGET = 1000ms / 10 koin = 10 req/detik (PAS limit, jangan 500ms)
// OKX = 1000ms / 10 koin = 10 req/detik (50% dari 20 req/detik)
// GATE = 1000ms / 10 koin = 10 req/detik (1% dari 900 req/detik)
// HL = 1000ms / 5 koin = 600 weight/menit (50% dari 1200)
// INDODAX = 1000ms / 2 req = 2 req/detik (AMAN dari 1015)
// JANGAN copy-paste dari chat - DOWNLOAD file ini
const express = require('express');
const app = express();
app.use((req,res,next)=>{ res.header('Access-Control-Allow-Origin','*'); res.header('Access-Control-Allow-Headers','*'); next(); });
app.use(express.static(require('path').join(__dirname,'public')));
const PORT = 3000;
const sleep = (ms)=> new Promise(r=>setTimeout(r,ms));
const normPair = (p)=> String(p||"").toLowerCase().replace(/[^a-z0-9]/g,"");
async function fetchJsonSafe(url, ua='SUWEGI-V321'){
  const r = await fetch(url, { headers:{'Accept':'application/json','User-Agent':ua} });
  const t = await r.text();
  if(t.trim().startsWith('<')) throw new Error('HTML - rate-limit/block, skip');
  return JSON.parse(t);
}
let prices = { bybit:{}, binance:{}, okx:{}, gate:{}, bitget:{}, hl:{}, indodax:{} };
let walls = { bybitWalls:{}, binanceWalls:{}, okxWalls:{}, gateWalls:{}, bitgetWalls:{}, hlWalls:{}, indodaxWalls:{} };
let ping = { bybit:0, binance:0, okx:0, gate:0, bitget:0, hl:0, indodax:0 };
let hist = {};
let usdtIdrRate = 18069;
function checkWall(ex, sym, best, thresh){
  const now = Date.now(); const key = ex+":"+sym; const prev = hist[key];
  if(prev && Math.abs(prev.price-best.price)/best.price<0.0005 && prev.side===best.side){ best.age=now-prev.firstSeen; best.firstSeen=prev.firstSeen; } else { best.age=0; best.firstSeen=now; }
  hist[key]={...best, firstSeen:best.firstSeen};
  const status = best.age>=5000?"5s CONFIRM":best.age>=3000?"3s VALID":"NEW WALL";
  const wallKey = ex+"Walls";
  if(!walls[wallKey]) walls[wallKey]={};
  walls[wallKey][sym]={ topWall:{...best, age:best.age, status}, top6:[{price:best.price, side:best.side, usd:best.usd}] };
  if(best.age>=5000) console.log(`[5s CONFIRM] ${ex.toUpperCase()} ${sym} ${best.side} ${(best.usd/1000).toFixed(0)}k | ${(best.age/1000).toFixed(1)}s`);
  return status;
}
function topFromDepth(ex, sym, bids, asks, thresh){
  let best=null;
  for(const [p,q] of bids){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty; if(usd>thresh && (!best||usd>best.usd)) best={price, qty, usd, side:"bid"}; }
  for(const [p,q] of asks){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty; if(usd>thresh && (!best||usd>best.usd)) best={price, qty, usd, side:"ask"}; }
  if(best) checkWall(ex, sym, best, thresh);
}
// BYBIT - 700ms / 9 koin (BATCH 7+2), REST, NO WS - SEMUA LINEAR, SPOT DIPEGANG INDODAX - TAMBAH KOIN: UBAH BYBIT_SYMS + total SAJA, BATCH OTOMATIS
const BYBIT_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","BNBUSDT","ADAUSDT","XAUUSDT","XAGUSDT"]; // BYBIT 9 KOIN: 7 + XAU + XAG, BATCH 7+2 OTOMATIS - TAMBAH KOIN TINGGAL TAMBAH DI SINI, BATCH OTOMATIS
// ===== KELOMPOK BATCH - 1 POLA BUAT SEMUA EXCHANGE =====
// Nambah/ngurangin koin: tinggal ubah XXX_SYMS doang, batch otomatis nambah/ngurangin
// Ganti batch size / interval: ubah di sini doang, 1 tempat
const BYBIT_BATCH_SIZE = 7; // 7 koin / 700ms = 10 req/detik = PAS limit, JANGAN 10
const BINANCE_BATCH_SIZE = 7; // 7 koin / 700ms = 10 req/detik = PAS
const GATE_BATCH_SIZE = 10; // 10 koin / 1000ms = 10 req/detik = PAS
const OKX_BATCH_SIZE = 10; // 10 koin / 1000ms = 10 req/detik = 50% dari 20
const BITGET_BATCH_SIZE = 10; // 10 koin / 1000ms = 10 req/detik = PAS
const HL_BATCH_SIZE = 7; // HL cuma 5 koin, 1 batch doang (5 < 7), kalau nambah jadi 8 koin otomatis 2 batch (7+1)
let bybitBatch = 0; let bybitBusy = false;
let binanceBatch = 0; let binanceBusy = false;
let okxBatch = 0; let okxBusy = false;
let gateBatch = 0; let gateBusy = false;
let bitgetBatch = 0; let bitgetBusy = false;
let hlBatch = 0; let hlBusy = false;
async function fetchBybit(){
  if(bybitBusy) return; bybitBusy = true;
  const t0=Date.now();
  try{
    // BATCH GENERIK: nambah koin tinggal tambah di BYBIT_SYMS, batch otomatis nambah
    // 7 koin = 1 batch, 14 koin = 2 batch, 18 koin = 3 batch, gak perlu rombak fetchBybit lagi
    const totalBatch = Math.ceil(BYBIT_SYMS.length / BYBIT_BATCH_SIZE);
    const batch = BYBIT_SYMS.slice(bybitBatch * BYBIT_BATCH_SIZE, (bybitBatch + 1) * BYBIT_BATCH_SIZE);
    bybitBatch = (bybitBatch + 1) % totalBatch;
    for(const s of batch){
      try{
        const j=await fetchJsonSafe(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${s}&limit=50`); // BYBIT SEMUA LINEAR - SPOT UDAH DIPEGANG INDODAX, BYBIT PEGANG FUTURES
        const d=j?.result||{};
        const bids=d?.b||[]; const asks=d?.a||[];
        const sym=s.replace("USDT","");
        if(bids[0]) prices.bybit[sym]=parseFloat(bids[0][0]);
        topFromDepth("bybit", sym, bids, asks, 100000);
      }catch(e){}
      await sleep(50);
    }
    ping.bybit=Date.now()-t0;
  }catch(e){}
  bybitBusy = false;
}
setInterval(fetchBybit, 700); fetchBybit(); // HANYA BYBIT 700ms, YANG LAIN TETEP 1000ms
// BINANCE - 700ms / 7 koin - 10 req/detik = 3000 weight/menit (50%) - 7 KOIN BARU: BTC ETH SOL XRP DOGE BNB ADA
const BINANCE_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","BNBUSDT","ADAUSDT"];
async function fetchBinance(){
  if(binanceBusy) return; binanceBusy = true;
  const t0=Date.now();
  try{
    const totalBatch = Math.ceil(BINANCE_SYMS.length / BINANCE_BATCH_SIZE);
    const batch = BINANCE_SYMS.slice(binanceBatch * BINANCE_BATCH_SIZE, (binanceBatch + 1) * BINANCE_BATCH_SIZE);
    binanceBatch = (binanceBatch + 1) % totalBatch;
    for(const s of batch){
      try{ const j=await fetchJsonSafe(`https://api.binance.com/api/v3/depth?symbol=${s}&limit=50`); prices.binance[s.replace("USDT","")]=parseFloat(j?.bids?.[0]?.[0]||0); topFromDepth("binance", s.replace("USDT",""), j.bids||[], j.asks||[], 100000); }catch(e){}
      await sleep(20);
    }
    ping.binance=Date.now()-t0;
  }catch(e){}
  binanceBusy = false;
}
setInterval(fetchBinance, 700); fetchBinance();
// OKX - 1000ms / 10 koin
const OKX_SYMS = ["BTC-USDT","ETH-USDT","SOL-USDT","XRP-USDT","DOGE-USDT","BNB-USDT","ADA-USDT","AVAX-USDT","LINK-USDT","DOT-USDT"];
async function fetchOKX(){
  if(okxBusy) return; okxBusy = true;
  const t0=Date.now();
  try{
    const totalBatch = Math.ceil(OKX_SYMS.length / OKX_BATCH_SIZE);
    const batch = OKX_SYMS.slice(okxBatch * OKX_BATCH_SIZE, (okxBatch + 1) * OKX_BATCH_SIZE);
    okxBatch = (okxBatch + 1) % totalBatch;
    for(const s of batch){
      try{ const j=await fetchJsonSafe(`https://www.okx.com/api/v5/market/books?instId=${s}&sz=50`); const d=j?.data?.[0]; const sym=s.replace("-USDT",""); prices.okx[sym]=parseFloat(d?.bids?.[0]?.[0]||0); topFromDepth("okx", sym, d?.bids||[], d?.asks||[], 100000); }catch(e){}
      await sleep(20);
    }
    ping.okx=Date.now()-t0;
  }catch(e){}
  okxBusy = false;
}
setInterval(fetchOKX, 1000); fetchOKX();
// GATE - 1000ms / 10 koin
const GATE_SYMS = ["BTC_USDT","ETH_USDT","SOL_USDT","XRP_USDT","DOGE_USDT","PEPE_USDT","SHIB_USDT","BNB_USDT","ADA_USDT","AVAX_USDT"];
async function fetchGate(){
  if(gateBusy) return; gateBusy = true;
  const t0=Date.now();
  try{
    const totalBatch = Math.ceil(GATE_SYMS.length / GATE_BATCH_SIZE);
    const batch = GATE_SYMS.slice(gateBatch * GATE_BATCH_SIZE, (gateBatch + 1) * GATE_BATCH_SIZE);
    gateBatch = (gateBatch + 1) % totalBatch;
    for(const s of batch){
      try{ const j=await fetchJsonSafe(`https://api.gateio.ws/api/v4/spot/order_book?currency_pair=${s}&limit=50`); const sym=s.replace("_USDT",""); const thresh=(sym==="PEPE"||sym==="SHIB")?5000:100000; prices.gate[sym]=parseFloat(j?.bids?.[0]?.[0]||0); topFromDepth("gate", sym, j.bids||[], j.asks||[], thresh); }catch(e){}
      await sleep(20);
    }
    ping.gate=Date.now()-t0;
  }catch(e){}
  gateBusy = false;
}
setInterval(fetchGate, 1000); fetchGate();
// BITGET - 1000ms / 10 koin
const BITGET_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","BNBUSDT","ADAUSDT","AVAXUSDT","LINKUSDT","DOTUSDT"];
async function fetchBitget(){
  if(bitgetBusy) return; bitgetBusy = true;
  const t0=Date.now();
  try{
    const totalBatch = Math.ceil(BITGET_SYMS.length / BITGET_BATCH_SIZE);
    const batch = BITGET_SYMS.slice(bitgetBatch * BITGET_BATCH_SIZE, (bitgetBatch + 1) * BITGET_BATCH_SIZE);
    bitgetBatch = (bitgetBatch + 1) % totalBatch;
    for(const s of batch){
      try{ const j=await fetchJsonSafe(`https://api.bitget.com/api/v2/spot/market/orderbook?symbol=${s}&limit=50`); const d=j?.data; const sym=s.replace("USDT",""); prices.bitget[sym]=parseFloat(d?.bids?.[0]?.[0]||0); topFromDepth("bitget", sym, d?.bids||[], d?.asks||[], 100000); }catch(e){}
      await sleep(50);
    }
    ping.bitget=Date.now()-t0;
  }catch(e){}
  bitgetBusy = false;
}
setInterval(fetchBitget, 1000); fetchBitget();
// HL - 1000ms / 5 koin
const HL_SYMS = ["BTC","ETH","SOL","HYPE","DOGE"];
async function fetchHL(){
  if(hlBusy) return; hlBusy = true;
  const t0=Date.now();
  try{
    const totalBatch = Math.ceil(HL_SYMS.length / HL_BATCH_SIZE);
    const batch = HL_SYMS.slice(hlBatch * HL_BATCH_SIZE, (hlBatch + 1) * HL_BATCH_SIZE);
    hlBatch = (hlBatch + 1) % totalBatch;
    for(const s of batch){
      try{ const r=await fetch("https://api.hyperliquid.xyz/info", {method:"POST", headers:{'Content-Type':'application/json'}, body: JSON.stringify({type:"l2Book", coin:s})}); const j=await r.json(); const levels=j?.levels||[]; const bids=(levels[0]||[]).map(x=>[x.px,x.sz]); const asks=(levels[1]||[]).map(x=>[x.px,x.sz]); prices.hl[s]=parseFloat(bids?.[0]?.[0]||0); topFromDepth("hl", s, bids, asks, 100000); }catch(e){}
      await sleep(20);
    }
    ping.hl=Date.now()-t0;
  }catch(e){}
  hlBusy = false;
}
setInterval(fetchHL, 1000); fetchHL();
// INDODAX - 1000ms / 2 req
const INDODAX_PAIRS = ["btcidr","ethidr","solidr","xrpidr","dogeidr","bnbidr","adaidr","avaxidr","linkidr","usdtidr"];
let depthIdx = 0; let indodaxBusy = false;
function symOfIndodax(pair){ const n=normPair(pair); if(n==="usdtidr") return "USDT"; return n.replace("idr","").toUpperCase(); }
async function fetchIndodax(){
  if(indodaxBusy) return; indodaxBusy = true;
  const t0 = Date.now();
  try{
    const j = await fetchJsonSafe("https://indodax.com/api/tickers", "SUWEGI-V321-INDODAX-V21");
    const tickers = j?.tickers || j || {};
    const entries = Array.isArray(tickers) ? tickers.map(t=>[t?.pair||t?.symbol||"", t]) : Object.entries(tickers);
    for(const [rawPair, obj] of entries){
      const n = normPair(rawPair);
      if(!INDODAX_PAIRS.includes(n)) continue;
      const sym = symOfIndodax(n);
      const last = parseFloat(obj?.last ?? obj?.ticker?.last ?? obj?.price ?? obj?.close);
      if(sym && last>0){ prices.indodax[sym]=last; if(n==="usdtidr" && last>1000) usdtIdrRate=last; }
    }
    await sleep(300);
    const pair = INDODAX_PAIRS[depthIdx % INDODAX_PAIRS.length];
    const sym = symOfIndodax(pair);
    depthIdx++;
    try{
      const dj = await fetchJsonSafe("https://indodax.com/api/depth/"+pair, "SUWEGI-V321-INDODAX-V21");
      const buys = Array.isArray(dj?.buy) ? dj.buy : [];
      const sells = Array.isArray(dj?.sell) ? dj.sell : [];
      let best=null;
      for(const [p,q] of buys){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty/usdtIdrRate; if(usd>10000 && (!best||usd>best.usd)) best={price, qty, usd, side:"bid"}; }
      for(const [p,q] of sells){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty/usdtIdrRate; if(usd>10000 && (!best||usd>best.usd)) best={price, qty, usd, side:"ask"}; }
      if(best) checkWall("indodax", sym, best, 10000);
    }catch(e){ console.log("[INDODAX DEPTH SKIP]", sym, e.message); }
    ping.indodax = Date.now()-t0;
    console.log(`[INDODAX CYCLE] ${ping.indodax}ms - 2 req - depth ${sym} - rate ${usdtIdrRate} - harga ${Object.keys(prices.indodax).length}/10`);
  }catch(e){ console.log("[INDODAX CYCLE SKIP]", e.message); ping.indodax = Date.now()-t0; }
  indodaxBusy = false;
}
setInterval(fetchIndodax, 1000); fetchIndodax();
app.get('/api/coins', (req,res)=> res.json({ bybit: BYBIT_SYMS, binance: BINANCE_SYMS, okx: OKX_SYMS, gate: GATE_SYMS, bitget: BITGET_SYMS, hl: HL_SYMS, indodax: INDODAX_PAIRS.map(p=>p.toUpperCase()) }));
app.get('/api/status', (req,res)=>{
  const total = Object.keys(prices.bybit).length + Object.keys(prices.binance).length + Object.keys(prices.okx).length + Object.keys(prices.gate).length + Object.keys(prices.bitget).length + Object.keys(prices.hl).length + Object.keys(prices.indodax).length;
  res.json({ bybit: prices.bybit, binance: prices.binance, okx: prices.okx, gate: prices.gate, bitget: prices.bitget, hl: prices.hl, indodax: prices.indodax, bybitWalls: walls.bybitWalls, binanceWalls: walls.binanceWalls, okxWalls: walls.okxWalls, gateWalls: walls.gateWalls, bitgetWalls: walls.bitgetWalls, hlWalls: walls.hlWalls, indodaxWalls: walls.indodaxWalls, ping, total: total+"/61", usdtIdrRate });
});
app.get('/api/status/binary', (req,res)=>{ const zlib=require('zlib'); const data=JSON.stringify({ bybit: prices.bybit, binance: prices.binance, okx: prices.okx, gate: prices.gate, bitget: prices.bitget, hl: prices.hl, indodax: prices.indodax, bybitWalls: walls.bybitWalls, binanceWalls: walls.binanceWalls, okxWalls: walls.okxWalls, gateWalls: walls.gateWalls, bitgetWalls: walls.bitgetWalls, hlWalls: walls.hlWalls, indodaxWalls: walls.indodaxWalls, ping }); res.set('Content-Encoding','gzip'); res.send(zlib.gzipSync(data)); });
app.get('/api/kline', async (req,res)=>{ try{ const s=(req.query.symbol||"BTCUSDT").toUpperCase(); const raw=String(req.query.interval||"15").toUpperCase(); const map={"5":"5m","15":"15m","30":"30m","60":"1h","240":"4h","D":"1d","1D":"1d"}; const tf=map[raw]||"15m"; const limit=parseInt(req.query.limit||"200")||200; const j=await fetchJsonSafe(`https://api.binance.com/api/v3/klines?symbol=${s}&interval=${tf}&limit=${limit}`); res.json(j.map(k=>({t:k[0], o:+k[1], h:+k[2], l:+k[3], c:+k[4], v:+k[5]}))); }catch(e){ res.json([]); } });
app.listen(PORT, ()=> console.log('SUWEGI V3.2.1 BYBIT 9KOIN/700ms BATCH 7+2 XAU+XAG port '+PORT+' - 61 KOIN - BYBIT 9KOIN/700ms BATCH 7+2, XAU+XAG, BINANCE 7KOIN/700ms, LAIN TETEP, BYBIT+BITGET 1000ms, SEMUA REST NO WS'));
