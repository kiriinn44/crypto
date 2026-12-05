// SUWEGI V66.3 GATE PARALLEL 1-DETIK LIVE - AMAN 10 req/detik - ANTI 404 - 1x TANCAP
// FIX: GATE dari 4 detik -> 1 detik LIVE, RATE 10 req/s = 1.1% dari limit Gate 900 req/s = AMAN
const express = require('express');
const WebSocket = require('ws');
const https = require('https');
const app = express();
app.use(express.static('public'));
app.use(express.json());
const PORT = 3001;

const BYBIT_ALL = [
  "BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","AVAXUSDT","ADAUSDT",
  "UNIUSDT","AAVEUSDT","HYPEUSDT","WLDUSDT","BNBUSDT","XAUUSDT","XAGUSDT"];
  
const BINANCE_COINS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","HYPEUSDT"];
const HL_COINS = ["BTC","ETH","SOL","XRP","HYPE"];
const OKX_COINS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","AVAXUSDT","ADAUSDT","LINKUSDT","LTCUSDT","UNIUSDT"];
const BITGET_COINS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","PEPEUSDT","AVAXUSDT","LINKUSDT","SHIBUSDT","LTCUSDT"];
const GATE_COINS = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","DOGEUSDT","SHIBUSDT","PEPEUSDT","FLOKIUSDT","BONKUSDT","WIFUSDT"];

class OrderBook {
  constructor(sym){ this.sym=sym; this.bids=new Map(); this.asks=new Map(); this.lastPrice=0; }
  setSnapshot(bids, asks){
    if((!bids||bids.length===0) && (!asks||asks.length===0)) return false;
    this.bids.clear(); this.asks.clear();
    bids.forEach(([p,v])=>{ const pr=parseFloat(p), vol=parseFloat(v); if(pr>0&&vol>0) this.bids.set(pr, vol); });
    asks.forEach(([p,v])=>{ const pr=parseFloat(p), vol=parseFloat(v); if(pr>0&&vol>0) this.asks.set(pr, vol); });
    const topBid=[...this.bids.keys()].sort((a,b)=>b-a)[0];
    const topAsk=[...this.asks.keys()].sort((a,b)=>a-b)[0];
    if(topBid) this.lastPrice=topBid; else if(topAsk) this.lastPrice=topAsk;
    return true;
  }
  applyDelta(bids, asks){
    if((!bids||bids.length===0) && (!asks||asks.length===0)) return false;
    bids.forEach(([p,v])=>{ const pr=parseFloat(p), vol=parseFloat(v); if(vol===0) this.bids.delete(pr); else if(pr>0) this.bids.set(pr, vol); });
    asks.forEach(([p,v])=>{ const pr=parseFloat(p), vol=parseFloat(v); if(vol===0) this.asks.delete(pr); else if(pr>0) this.asks.set(pr, vol); });
    const topBid=[...this.bids.keys()].sort((a,b)=>b-a)[0];
    const topAsk=[...this.asks.keys()].sort((a,b)=>a-b)[0];
    if(topBid) this.lastPrice=topBid; else if(topAsk) this.lastPrice=topAsk;
    return true;
  }
  getTop6(){
    const bids=[...this.bids.entries()].sort((a,b)=>b[0]-a[0]).slice(0,50);
    const asks=[...this.asks.entries()].sort((a,b)=>a[0]-b[0]).slice(0,50);
    const all=[];
    bids.forEach(([pr,vol])=>{ if(pr>0&&vol>0) all.push({price:pr, vol, usd:pr*vol, side:'bid'}); });
    asks.forEach(([pr,vol])=>{ if(pr>0&&vol>0) all.push({price:pr, vol, usd:pr*vol, side:'ask'}); });
    all.sort((a,b)=>b.usd-a.usd);
    if(all.length===0) return {topWall:null, top6:[], top10:[]};
    return {topWall: all[0], top6: all.slice(0,6), top10: all.slice(0,10)};
  }
}

const BOOK_BYBIT=new Map(), BOOK_BIN=new Map(), BOOK_HL=new Map();
const BOOK_OKX=new Map(), BOOK_BITGET=new Map(), BOOK_GATE=new Map();
BYBIT_ALL.forEach(s=>BOOK_BYBIT.set(s,new OrderBook(s)));
BINANCE_COINS.forEach(s=>BOOK_BIN.set(s,new OrderBook(s)));
HL_COINS.forEach(s=>BOOK_HL.set(s,new OrderBook(s)));
OKX_COINS.forEach(s=>BOOK_OKX.set(s,new OrderBook(s)));
BITGET_COINS.forEach(s=>BOOK_BITGET.set(s,new OrderBook(s)));
GATE_COINS.forEach(s=>BOOK_GATE.set(s,new OrderBook(s)));

let byP={}, binP={}, hlP={}, okxP={}, bitgetP={}, gateP={};
let byW={}, binW={}, hlW={}, okxW={}, bitgetW={}, gateW={};
let byWHist={}, binWHist={}, hlWHist={}, okxWHist={}, bitgetWHist={}, gateWHist={};
let ping={by:Date.now(), bin:Date.now(), hl:Date.now(), okx:Date.now(), bitget:Date.now(), gate:Date.now()};

function isSameWall(a,b){
  if(!a||!b) return false;
  return a.side===b.side && Math.abs(a.price-b.price)/b.price<0.005 && Math.abs(a.usd-b.usd)/b.usd<0.3;
}
function processWallWith3s(sym, newTop, histMap, wallMap, priceMap, lastPrice){
  const now=Date.now();
  const prevHist=histMap[sym];
  const top=newTop.topWall;
  if(!top) return;
  const shortSym=sym.replace('USDT','').replace('USDC','');
  if(lastPrice>0){
    priceMap[shortSym]=lastPrice;
    priceMap[sym]=lastPrice;
    if(sym==='XAUUSDT'){ priceMap['XAU']=lastPrice; priceMap['GOLD']=lastPrice; }
    if(sym==='XAGUSDT'){ priceMap['XAG']=lastPrice; priceMap['SILVER']=lastPrice; }
  }
  if(!prevHist || !isSameWall(top, prevHist.wall)){
    histMap[sym]={wall:top, firstSeen:now, lastSeen:now, valid:false, age:0};
    wallMap[sym]={...newTop, topWall:{...top, age:0, valid:false, firstSeen:now}};
    return;
  } else {
    prevHist.lastSeen=now;
    prevHist.age=now-prevHist.firstSeen;
    prevHist.wall=top;
    if(prevHist.age>=3000 && !prevHist.valid){
      prevHist.valid=true;
      console.log(`[3s VALID] ${sym} ${top.side.toUpperCase()} $${top.price} ${(top.usd/1000).toFixed(0)}k`);
    }
    wallMap[sym]={...newTop, topWall:{...top, age:prevHist.age, valid:prevHist.valid, firstSeen:prevHist.firstSeen}};
  }
}

function startBybitLinearAll(){
  const chunks=[BYBIT_ALL.slice(0,6), BYBIT_ALL.slice(6,12), BYBIT_ALL.slice(12)];
  chunks.forEach((ch, idx)=>{
    setTimeout(()=>{
      const ws=new WebSocket('wss://stream.bybit.com/v5/public/linear');
      ws.on('open',()=>{ console.log(`[BYBIT LINEAR CHUNK ${idx+1}] CONNECTED ${ch.length} coins`); ch.forEach(s=>ws.send(JSON.stringify({op:'subscribe', args:[`orderbook.50.${s}`]}))); });
      ws.on('message', d=>{
        try{
          const m=JSON.parse(d);
          if(!m.topic?.startsWith('orderbook.50.')) return;
          const sym=m.topic.split('.')[2];
          const book=BOOK_BYBIT.get(sym);
          const data=m.data||{};
          const bids=data.b||data.bids||[];
          const asks=data.a||data.asks||[];
          if(bids.length===0 && asks.length===0) return;
          if(m.type==='snapshot') book.setSnapshot(bids, asks);
          else book.applyDelta(bids, asks);
          const top=book.getTop6();
          if(top.topWall){ ping.by=Date.now(); processWallWith3s(sym, top, byWHist, byW, byP, book.lastPrice); }
        }catch{}
      });
      ws.on('close',()=>setTimeout(startBybitLinearAll, 3000));
    }, idx*1500);
  });
}

function startBinanceWS(){
  const streams=BINANCE_COINS.map(s=>`${s.toLowerCase()}@depth20@100ms`).join('/');
  const url=`wss://stream.binance.com:9443/stream?streams=${streams}`;
  const ws=new WebSocket(url);
  ws.on('open',()=>console.log(`[BINANCE] CONNECTED 5 coins`));
  ws.on('message', d=>{
    try{
      const msg=JSON.parse(d);
      let streamName = msg.stream||'';
      let data = msg.data||msg;
      let sym = streamName ? streamName.split('@')[0].toUpperCase() : data.s;
      if(!sym) return;
      const bids = data.bids||data.b||[];
      const asks = data.asks||data.a||[];
      if(bids.length===0 && asks.length===0) return;
      const book=BOOK_BIN.get(sym);
      if(!book) return;
      book.setSnapshot(bids, asks);
      const top=book.getTop6();
      ping.bin=Date.now();
      if(top.topWall) processWallWith3s(sym, top, binWHist, binW, binP, book.lastPrice);
    }catch{}
  });
  ws.on('close',()=>setTimeout(startBinanceWS, 2000));
}

function startHLWS(){
  const ws=new WebSocket('wss://api.hyperliquid.xyz/ws');
  ws.on('open',()=>{
    console.log(`[HL] WS CONNECTED`);
    ws.send(JSON.stringify({method:"subscribe", subscription:{type:"allMids"}}));
    HL_COINS.forEach(c=>ws.send(JSON.stringify({method:"subscribe", subscription:{type:"l2Book", coin:c}})));
  });
  ws.on('message', d=>{
    try{
      const msg=JSON.parse(d);
      if(msg.channel==='allMids' && msg.data?.mids){
        Object.keys(msg.data.mids).forEach(coin=>{ if(HL_COINS.includes(coin)){ const price=parseFloat(msg.data.mids[coin]); if(price>0) hlP[coin]=price; } });
        ping.hl=Date.now();
      }
      if(msg.channel==='l2Book' && msg.data){
        const coin=msg.data.coin;
        const levels=msg.data.levels||[];
        const bids=levels[0]||[], asks=levels[1]||[];
        const book=BOOK_HL.get(coin);
        if(book && HL_COINS.includes(coin)){
          const normBids=bids.map(o=>[parseFloat(o.px), parseFloat(o.sz)]);
          const normAsks=asks.map(o=>[parseFloat(o.px), parseFloat(o.sz)]);
          book.setSnapshot(normBids, normAsks);
          const top=book.getTop6();
          if(top.topWall){ ping.hl=Date.now(); processWallWith3s(coin, top, hlWHist, hlW, {}, book.lastPrice); if(!hlP[coin] && book.lastPrice) hlP[coin]=book.lastPrice; }
        }
      }
    }catch{}
  });
  ws.on('close',()=>setTimeout(startHLWS, 3000));
}

function startOKXWS(){
  const ws=new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
  ws.on('open',()=>{
    console.log(`[OKX] CONNECTED 10 coins`);
    OKX_COINS.forEach(sym=>{ const instId = sym.replace('USDT','-USDT'); ws.send(JSON.stringify({op:'subscribe', args:[{channel:'books', instId}]})); });
  });
  ws.on('message', d=>{
    try{
      const msg=JSON.parse(d);
      if(msg.event) return;
      const data=msg.data;
      if(!data||!data[0]) return;
      const instId=data[0].instId||msg.arg?.instId;
      if(!instId) return;
      const sym = instId.replace('-','').toUpperCase();
      const book=BOOK_OKX.get(sym);
      if(!book) return;
      const bids=data[0].bids||[];
      const asks=data[0].asks||[];
      if(bids.length===0 && asks.length===0) return;
      book.setSnapshot(bids, asks);
      const top=book.getTop6();
      ping.okx=Date.now();
      if(top.topWall) processWallWith3s(sym, top, okxWHist, okxW, okxP, book.lastPrice);
    }catch{}
  });
  ws.on('close',()=>setTimeout(startOKXWS, 3000));
}

function startBitgetWS(){
  const ws=new WebSocket('wss://ws.bitget.com/v2/ws/public');
  ws.on('open',()=>{
    console.log(`[BITGET] CONNECTED 10 coins - SPOT`);
    BITGET_COINS.forEach(sym=>{ ws.send(JSON.stringify({op:'subscribe', args:[{instType:'SPOT', channel:'books', instId:sym}]})); });
  });
  ws.on('message', d=>{
    try{
      const msg=JSON.parse(d);
      if(msg.event) return;
      if(!msg.data) return;
      const sym=msg.arg?.instId;
      if(!sym) return;
      const book=BOOK_BITGET.get(sym);
      if(!book) return;
      const data=msg.data[0]||msg.data;
      const bids=data.bids||[];
      const asks=data.asks||[];
      if(bids.length===0 && asks.length===0) return;
      book.setSnapshot(bids, asks);
      const top=book.getTop6();
      ping.bitget=Date.now();
      if(top.topWall) processWallWith3s(sym, top, bitgetWHist, bitgetW, bitgetP, book.lastPrice);
    }catch{}
  });
  ws.on('close',()=>setTimeout(startBitgetWS, 3000));
}

// GATE.IO PARALLEL 1-DETIK LIVE - AMAN 10 req/s = 1.1% LIMIT
function fetchGateOne(sym){
  return new Promise((resolve)=>{
    const gateSym = sym.replace('USDT','_USDT');
    const url = `https://api.gateio.ws/api/v4/spot/order_book?currency_pair=${gateSym}&limit=20`;
    https.get(url, r=>{
      let d=''; r.on('data',c=>d+=c); r.on('end',()=>{
        try{
          const j=JSON.parse(d);
          const bids=j.bids||[];
          const asks=j.asks||[];
          if(bids.length===0 && asks.length===0) { resolve(null); return; }
          const book=BOOK_GATE.get(sym);
          if(!book) { resolve(null); return; }
          const normBids=bids.map(o=> [o.p||o[0], o.s||o[1]]);
          const normAsks=asks.map(o=> [o.p||o[0], o.s||o[1]]);
          book.setSnapshot(normBids, normAsks);
          const top=book.getTop6();
          if(top.topWall){
            processWallWith3s(sym, top, gateWHist, gateW, gateP, book.lastPrice);
          }
          resolve(sym);
        }catch{ resolve(null); }
      });
    }).on('error',()=>resolve(null));
  });
}

function startGateParallel(){
  console.log(`[GATE.IO] PARALLEL LIVE 10 coins - 1 detik interval - 10 req/s AMAN (1.1% limit)`);
  let cycle=0;
  setInterval(async ()=>{
    cycle++;
    // Parallel 10 coin sekaligus - Promise.allSettled biar 1 gagal ga ngaruh lain
    const promises = GATE_COINS.map(sym=>fetchGateOne(sym));
    const results = await Promise.allSettled(promises);
    ping.gate=Date.now();
    const success = results.filter(r=>r.status==='fulfilled' && r.value).length;
    if(cycle % 5 === 0){ // log tiap 5 detik
      console.log(`[GATE CYCLE ${cycle}] ${success}/10 LIVE - BTC $${BOOK_GATE.get('BTCUSDT')?.lastPrice || 0} TOP ${(gateW['BTCUSDT']?.topWall?.usd/1000||0).toFixed(0)}k`);
    }
  }, 1000); // 1 detik = LIVE
}

app.get('/api/kline', (req,res)=>{
  let symbol = (req.query.symbol||'BTCUSDT').toUpperCase().trim();
  if(!symbol.includes('USDT') && !symbol.includes('USDC')){
    if(symbol==='XAU') symbol='XAUUSDT';
    if(symbol==='XAG') symbol='XAGUSDT';
    else symbol=symbol+'USDT';
  }
  if(['BTC','ETH','SOL','XRP','HYPE'].includes(symbol)) symbol=symbol+'USDT';
  const interval = req.query.interval||'60';
  const limit = req.query.limit||200;
  const category = 'linear';
  const url = `https://api.bybit.com/v5/market/kline?category=${category}&symbol=${symbol}&interval=${interval}&limit=${limit}`;
  https.get(url, r=>{
    let d=''; r.on('data',c=>d+=c); r.on('end',()=>{
      try{
        const j=JSON.parse(d);
        const list=j.result?.list||[];
        const klines = list.reverse().map(k=>({ time: Math.floor(parseInt(k[0])/1000), open: parseFloat(k[1]), high: parseFloat(k[2]), low: parseFloat(k[3]), close: parseFloat(k[4]), volume: parseFloat(k[5]) }));
        res.json(klines);
      }catch(e){ res.json([]); }
    });
  }).on('error',()=>res.json([]));
});

app.get('/api/status',(req,res)=>{
  res.json({
    bybit: byP, binance: binP, hl: hlP, okx: okxP, bitget: bitgetP, gate: gateP,
    bybitWalls: byW, binanceWalls: binW, hlWalls: hlW, okxWalls: okxW, bitgetWalls: bitgetW, gateWalls: gateW,
    ping:{bybit: Date.now()-ping.by, binance: Date.now()-ping.bin, hl: Date.now()-ping.hl, okx: Date.now()-ping.okx, bitget: Date.now()-ping.bitget, gate: Date.now()-ping.gate}
  });
});
app.get('/api/coins',(req,res)=>{ res.json({bybit:BYBIT_ALL, binance:BINANCE_COINS, hl:HL_COINS, okx:OKX_COINS, bitget:BITGET_COINS, gate:GATE_COINS}); });
app.get('/', (req,res)=>{ res.sendFile(require('path').join(__dirname, 'public', 'index.html')); });

app.listen(PORT, ()=>{
  console.log(`[SUWEGI V66.3 PARALLEL 1-DETIK] Port ${PORT} - 48 COINS - GATE 1s LIVE AMAN 10 req/s`);
  startBybitLinearAll(); startBinanceWS(); startHLWS(); startOKXWS(); startBitgetWS(); startGateParallel();
});
