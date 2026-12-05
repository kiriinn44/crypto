// SUWEGI V3.2.1 INDODAX V2.1 - FIX harga 450/10 -> 10/10 + rate 16000 stuck
// Penyebab: key tickers Indodax = "btc_idr" / "BTC_IDR", bukan "btcidr"
// Fix: normalisasi pair = lower + buang "_" , filter HANYA 10 pair kita
// Test di 3002 dulu, jangan timpa 3000. 2 req/detik: 1x tickers + 1x depth round-robin
const express = require('express');
const app = express();
app.use((req,res,next)=>{ res.header('Access-Control-Allow-Origin','*'); res.header('Access-Control-Allow-Headers','*'); next(); });
app.use(express.static(require('path').join(__dirname,'public')));
const PORT = 3002;
const INDODAX_PAIRS = ["btcidr","ethidr","solidr","xrpidr","dogeidr","bnbidr","adaidr","avaxidr","linkidr","usdtidr"];
const INDODAX_SYM = ["BTC","ETH","SOL","XRP","DOGE","BNB","ADA","AVAX","LINK","USDT"];
let prices = { indodax:{} };
let walls = { indodaxWalls:{} };
let ping = { indodax:0 };
let hist = {};
let usdtIdrRate = 16000;
let depthIdx = 0;
const sleep = (ms)=> new Promise(r=>setTimeout(r,ms));
// "BTC_IDR" / "btc_idr" / "btcidr" -> "btcidr"
function normPair(p){ return String(p||"").toLowerCase().replace(/[^a-z0-9]/g,""); }
function symOf(pair){ const n=normPair(pair); if(n==="usdtidr") return "USDT"; return n.replace("idr","").toUpperCase(); }
async function fetchJsonSafe(url){
  const r = await fetch(url, { headers:{'Accept':'application/json','User-Agent':'SUWEGI-V321-INDODAX-V21'} });
  const t = await r.text();
  if(t.trim().startsWith('<')) throw new Error('HTML - rate-limit/block, skip');
  return JSON.parse(t);
}
async function fetchIndodax(){
  const t0 = Date.now();
  try{
    const j = await fetchJsonSafe("https://indodax.com/api/tickers");
    const tickers = j?.tickers || j || {};
    const entries = Array.isArray(tickers) ? tickers.map(t=>[t?.pair||t?.symbol||"", t]) : Object.entries(tickers);
    for(const [rawPair, obj] of entries){
      const n = normPair(rawPair);
      if(!INDODAX_PAIRS.includes(n)) continue; // FIX: cuma 10 pair, buang 440 lainnya
      const sym = symOf(n);
      // last bisa di obj.last / obj.ticker.last / obj.price
      const last = parseFloat(obj?.last ?? obj?.ticker?.last ?? obj?.price ?? obj?.close);
      if(sym && last>0){ prices.indodax[sym]=last; if(n==="usdtidr" && last>1000) usdtIdrRate=last; }
    }
    await sleep(300);
    const pair = INDODAX_PAIRS[depthIdx % INDODAX_PAIRS.length];
    const sym = symOf(pair);
    depthIdx++;
    try{
      const dj = await fetchJsonSafe("https://indodax.com/api/depth/"+pair);
      const buys = Array.isArray(dj?.buy) ? dj.buy : [];
      const sells = Array.isArray(dj?.sell) ? dj.sell : [];
      let best=null;
      for(const [p,q] of buys){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty/usdtIdrRate; if(usd>10000 && (!best||usd>best.usd)) best={price, qty, usd, side:"bid"}; }
      for(const [p,q] of sells){ const price=parseFloat(p), qty=parseFloat(q); const usd=price*qty/usdtIdrRate; if(usd>10000 && (!best||usd>best.usd)) best={price, qty, usd, side:"ask"}; }
      if(best){
        const now=Date.now(); const prev=hist[sym];
        if(prev && Math.abs(prev.price-best.price)/best.price<0.0005 && prev.side===best.side){ best.age=now-prev.firstSeen; best.firstSeen=prev.firstSeen; } else { best.age=0; best.firstSeen=now; }
        hist[sym]={...best, firstSeen:best.firstSeen};
        const status=best.age>=5000?"5s CONFIRM":best.age>=3000?"3s VALID":"NEW WALL";
        walls.indodaxWalls[sym]={ topWall:{...best, age:best.age, status}, top6:[{price:best.price, side:best.side, usd:best.usd}] };
        if(best.age>=5000) console.log(`[5s CONFIRM] INDODAX ${sym}/IDR ${best.side} Rp${best.price} ${(best.usd/1000).toFixed(0)}k | ${(best.age/1000).toFixed(1)}s`);
      }
    }catch(e){ console.log("[INDODAX DEPTH SKIP]", sym, e.message); }
    ping.indodax = Date.now()-t0;
    console.log(`[INDODAX CYCLE] ${ping.indodax}ms - 2 req - depth ${sym} - rate ${usdtIdrRate} - harga ${Object.keys(prices.indodax).length}/10`);
  }catch(e){ console.log("[INDODAX CYCLE SKIP]", e.message); ping.indodax = Date.now()-t0; }
}
setInterval(fetchIndodax, 1000);
fetchIndodax();
app.get('/api/coins', (req,res)=> res.json({ indodax: INDODAX_PAIRS.map(p=>p.toUpperCase()) }));
app.get('/api/status', (req,res)=> res.json({ indodax: prices.indodax, indodaxWalls: walls.indodaxWalls, ping, total:"10/10 INDODAX V2.1 TEST", usdtIdrRate }));
app.get('/api/status/binary', (req,res)=>{ const zlib=require('zlib'); const data=JSON.stringify({ indodax: prices.indodax, indodaxWalls: walls.indodaxWalls, ping }); res.set('Content-Encoding','gzip'); res.send(zlib.gzipSync(data)); });
app.listen(PORT, ()=> console.log('SUWEGI V3.2.1 INDODAX V2.1 TEST port '+PORT+' - 2 req/detik - tickers + depth round-robin - FIX 450/10'));
