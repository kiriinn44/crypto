const BYBIT_SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","XAUUSDT","XAGUSDT","BNBUSDT","ADAUSDT","AVAXUSDT"];
let bybitBusy = false;
const BYBIT_PARALLEL = 10;
const BYBIT_SLEEP_BETWEEN = 120;
const BYBIT_INTERVAL = 1000;
async function fetchBybitOne(s){
  try{
    const j=await fetchJsonSafe(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${s}&limit=50`);
    const d=j?.result||{};
    const bids=d?.b||[]; const asks=d?.a||[];
    const sym=s.replace("USDT","");
    if(bids[0]) prices.bybit[sym]=parseFloat(bids[0][0]);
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
