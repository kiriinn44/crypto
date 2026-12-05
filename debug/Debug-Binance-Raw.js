
// DEBUG BINANCE RAW - COMBINED STREAM vs SINGLE - KENAPA $0
const WebSocket = require('ws');

// TEST 1: Combined stream endpoint (yang kita pakai V63.5)
const streams = ["btcusdt@depth20@100ms","ethusdt@depth20@100ms","solusdt@depth20@100ms","xrpusdt@depth20@100ms","hypeusdt@depth20@100ms"].join('/');
const urlCombined = `wss://stream.binance.com:9443/stream?streams=${streams}`;
console.log(`[TEST COMBINED] ${urlCombined}`);

const ws1 = new WebSocket(urlCombined);
ws1.on('open',()=>console.log('[COMBINED] CONNECTED'));
ws1.on('message', d=>{
  const m = d.toString();
  console.log('[COMBINED RAW]', m.slice(0,400));
  try{
    const j=JSON.parse(m);
    console.log(`[COMBINED] stream=${j.stream} s=${j.data?.s} bids=${j.data?.b?.length} asks=${j.data?.a?.length}`);
    if(j.data?.b?.length>0) console.log(`BID SAMPLE`, j.data.b[0]);
  }catch{}
});
ws1.on('close',()=>console.log('[COMBINED] CLOSE'));
ws1.on('error',e=>console.log('[COMBINED ERR]', e.message));

// TEST 2: Single stream + SUBSCRIBE (old method) - after 6 sec
setTimeout(()=>{
  console.log('\n[TEST SINGLE + SUBSCRIBE] wss://stream.binance.com:9443/ws');
  const ws2 = new WebSocket('wss://stream.binance.com:9443/ws');
  ws2.on('open',()=>{
    console.log('[SINGLE] CONNECTED - SUBSCRIBE btcusdt@depth20@100ms');
    ws2.send(JSON.stringify({method:'SUBSCRIBE', params:['btcusdt@depth20@100ms'], id:1}));
  });
  ws2.on('message', d=>{
    const m = d.toString();
    console.log('[SINGLE RAW]', m.slice(0,400));
    try{
      const j=JSON.parse(m);
      console.log(`[SINGLE] s=${j.s} bids=${j.b?.length} asks=${j.a?.length} | result=${j.result} id=${j.id}`);
      if(j.b?.length>0) console.log(`BID SAMPLE`, j.b[0]);
    }catch{}
  });
  ws2.on('close',()=>console.log('[SINGLE] CLOSE'));
  ws2.on('error',e=>console.log('[SINGLE ERR]', e.message));
  setTimeout(()=>{ ws1.close(); ws2.close(); process.exit(0); }, 8000);
}, 2000);

setTimeout(()=>{ console.log('TIMEOUT 15s'); ws1.close(); process.exit(0); }, 15000);
