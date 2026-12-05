
// DEBUG DINAMIS - TINGGAL UBAH TARGET AJA - HL / BINANCE / BYBIT / OWN
const https = require('https');
const http = require('http');

// GANTI TARGET DI SINI AJA BRO!
// HL = Hyperliquid, BINANCE = Binance, BYBIT = Bybit, OWN = server sendiri 127.0.0.1:3001
const TARGET = "HL"; // <-- GANTI: "HL" atau "BINANCE" atau "BYBIT" atau "OWN"

// GANTI KOIN YANG MAU DI-CARI DI SINI!
const SEARCH = ["AVAX", "TRX", "BTC"]; // <-- GANTI: ["PEPE"] atau ["PAXG", "GOLD"]

function postHL(payload, cb){
  const pd=JSON.stringify(payload);
  const opt={hostname:'api.hyperliquid.xyz', port:443, path:'/info', method:'POST', headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(pd)}};
  const req=https.request(opt, res=>{ let d=''; res.on('data',c=>d+=c); res.on('end',()=>{ try{ cb(JSON.parse(d)); }catch{ cb(null); }}); });
  req.on('error',()=>cb(null)); req.write(pd); req.end();
}

function getBinance(symbol, cb){
  https.get(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`, res=>{
    let d=''; res.on('data',c=>d+=c); res.on('end',()=>{ try{ cb(JSON.parse(d)); }catch{ cb(null); }});
  }).on('error',()=>cb(null));
}

function getBybit(symbol, cb){
  https.get(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${symbol}`, res=>{
    let d=''; res.on('data',c=>d+=c); res.on('end',()=>{ try{ cb(JSON.parse(d)); }catch{ cb(null); }});
  }).on('error',()=>cb(null));
}

function getOwn(cb){
  http.get(`http://127.0.0.1:3001/api/status`, res=>{
    let d=''; res.on('data',c=>d+=c); res.on('end',()=>{ try{ cb(JSON.parse(d)); }catch{ cb(null); }});
  }).on('error',()=>cb(null));
}

console.log(`=== DEBUG TARGET: ${TARGET} - CARI: ${SEARCH.join(', ')} ===\n`);

if(TARGET==="HL"){
  postHL({type:"metaAndAssetCtxs"}, data=>{
    if(Array.isArray(data) && data.length>=2){
      const meta=data[0]; const ctxs=data[1];
      console.log(`--- HL PERP ${meta.universe.length} assets ---`);
      meta.universe.forEach((asset, idx)=>{
        if(SEARCH.some(s=>asset.name.includes(s))){
          const ctx=ctxs[idx];
          console.log(`HL PERP FOUND: ${asset.name} idx=${idx} price=$${ctx?.markPx}`);
        }
      });
    }
  });
  postHL({type:"spotMetaAndAssetCtxs"}, data=>{
    if(Array.isArray(data) && data.length>=2){
      const meta=data[0]; const ctxs=data[1];
      console.log(`\n--- HL SPOT ${meta.universe.length} assets ---`);
      meta.universe.forEach((asset, idx)=>{
        if(SEARCH.some(s=>asset.name.includes(s))){
          const ctx=ctxs[idx];
          console.log(`HL SPOT FOUND: ${asset.name} index=${asset.index} price=$${ctx?.markPx||ctx?.midPx}`);
        }
      });
    }
  });
}

if(TARGET==="BINANCE"){
  SEARCH.forEach(coin=>{
    const sym = coin.includes('USDT') ? coin : coin+'USDT';
    getBinance(sym, data=>{
      if(data && data.price) console.log(`BINANCE: ${data.symbol} price=$${data.price}`);
      else console.log(`BINANCE: ${sym} NOT FOUND`);
    });
  });
}

if(TARGET==="BYBIT"){
  SEARCH.forEach(coin=>{
    const sym = coin.includes('USDT') ? coin : coin+'USDT';
    getBybit(sym, data=>{
      try{
        const price = data?.result?.list?.[0]?.lastPrice;
        if(price) console.log(`BYBIT: ${sym} price=$${price}`);
        else console.log(`BYBIT: ${sym} NOT FOUND`);
      }catch{ console.log(`BYBIT: ${sym} ERROR`); }
    });
  });
}

if(TARGET==="OWN"){
  getOwn(data=>{
    if(data){
      console.log(`OWN SERVER 127.0.0.1:3001:`);
      console.log(`BYBIT:`, data.bybit ? Object.keys(data.bybit).slice(0,5) : data);
      console.log(`BINANCE:`, data.binance ? Object.keys(data.binance).slice(0,5) : data);
      console.log(`HL:`, data.hl ? Object.keys(data.hl).slice(0,5) : data);
      SEARCH.forEach(coin=>{
        const short = coin.replace('USDT','').replace('USDC','');
        const b = data.bybit?.[short] || data.btc ? data.bybit : null;
        // simple check
        if(data.hl && data.hl[short]) console.log(`OWN HL ${short}: $${data.hl[short]}`);
        if(data.bybit && data.bybit[short]) console.log(`OWN BYBIT ${short}: $${data.bybit[short]}`);
        if(data.binance && data.binance[short]) console.log(`OWN BINANCE ${short}: $${data.binance[short]}`);
      });
    } else {
      console.log(`OWN SERVER NOT RUNNING AT 127.0.0.1:3001`);
    }
  });
}
