
// TEST 3 WSS HL - SIMPLE - FILE INI YANG DI RUN
// Cara pakai: node test-hl-wss.js

const WebSocket = require('ws');

const ENDPOINTS = [
  {url: "wss://api.hyperliquid.xyz/ws", name: "HL OFFICIAL"},
  {url: "wss://hypercore.goldrushdata.com/ws", name: "HL GOLDRUSH"},
  {url: "wss://api.hyperliquid-testnet.xyz/ws", name: "HL TESTNET"}
];

console.log("=== TEST 3 WSS HL - SILVER 49.78 ===");
console.log("");

let idx = 0;

function testNext(){
  if(idx >= ENDPOINTS.length){
    console.log("\n=== SELESAI ===");
    console.log("Pakai yang OK dan ping paling kecil");
    return;
  }
  let ep = ENDPOINTS[idx];
  console.log(`[${idx+1}] Testing ${ep.name}: ${ep.url}`);
  let start = Date.now();
  let ws = new WebSocket(ep.url);
  let done = false;

  let timeout = setTimeout(()=>{
    if(!done){
      console.log("  -> TIMEOUT 8s - GAGAL / KE BLOCK");
      done = true;
      try{ ws.close(); }catch(e){}
      idx++; setTimeout(testNext, 1000);
    }
  }, 8000);

  ws.on('open', ()=>{
    console.log(`  -> CONNECTED in ${Date.now()-start}ms`);
    try{
      ws.send(JSON.stringify({method:'subscribe', subscription:{type:'l2Book', coin:'SILVER'}}));
      console.log("  -> Subscribe SILVER...");
    }catch(e){ console.log("  -> Subscribe error", e.message); }
  });

  ws.on('message', (data)=>{
    if(done) return;
    try{
      let msg = JSON.parse(data);
      if(msg.channel==='l2Book' && msg.data && msg.data.coin==='SILVER'){
        let bids = msg.data.levels?.[0]||[];
        if(bids.length>0){
          let price = bids[0].px;
          console.log(`  -> DATA OK! SILVER price ${price} | bids ${bids.length} | total ${Date.now()-start}ms`);
          console.log(`  -> REKOMENDASI: ${ep.name} PALING MANTAP!`);
          done = true;
          clearTimeout(timeout);
          ws.close();
          idx++; setTimeout(testNext, 1000);
        }
      }
    }catch(e){}
  });

  ws.on('error', (e)=>{
    if(done) return;
    console.log(`  -> ERROR: ${e.message} - KE BLOCK / GAGAL`);
    done = true;
    clearTimeout(timeout);
    idx++; setTimeout(testNext, 1000);
  });

  ws.on('close', ()=>{
    if(!done){
      console.log("  -> CLOSED tanpa data");
      done = true;
      clearTimeout(timeout);
      idx++; setTimeout(testNext, 1000);
    }
  });
}

testNext();
