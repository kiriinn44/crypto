
// DEBUG BYBIT SPOT WS - RAW MESSAGE - KENAPA SNAPSHOT KOSONG
const WebSocket = require('ws');
const ws = new WebSocket('wss://stream.bybit.com/v5/public/linear');
ws.on('open',()=>{
  console.log('[DEBUG] BYBIT SPOT WS CONNECTED - SUBSCRIBE BTCUSDT');
  ws.send(JSON.stringify({op:'subscribe', args:['orderbook.50.XAUUSDT']}));
});
ws.on('message', d=>{
  const m = d.toString();
  console.log('[RAW]', m.slice(0,500));
  try{
    const j=JSON.parse(m);
    if(j.topic){
      console.log(`[TOPIC] ${j.topic} type=${j.type} bids=${j.data?.bids?.length} asks=${j.data?.asks?.length}`);
      if(j.data?.bids?.length>0) console.log(`BID SAMPLE`, j.data.bids[0]);
    }
  }catch{}
});
ws.on('close',()=>console.log('[CLOSE]'));
ws.on('error',e=>console.log('[ERR]', e.message));
setTimeout(()=>{ ws.close(); process.exit(0); }, 10000);
