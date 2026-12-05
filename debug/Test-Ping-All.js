// TEST PING ALL 3 EXCHANGE - cek WS hidup ga
// node test-ping-all.js
const WebSocket = require('ws');

const TESTS = [
  { name: 'BYBIT SPOT', url: 'wss://stream.bybit.com/v5/public/spot', sub: {op:'subscribe',args:['orderbook.50.BTCUSDT']} },
  { name: 'BYBIT LINEAR', url: 'wss://stream.bybit.com/v5/public/linear', sub: {op:'subscribe',args:['orderbook.50.BTCUSDT']} },
  { name: 'BINANCE', url: 'wss://stream.binance.com:9443/ws', sub: null, note: 'Binance pakai combined stream, test koneksi aja' },
  { name: 'HYPERLIQUID', url: 'wss://api.hyperliquid.xyz/ws', sub: {method:'subscribe', subscription:{type:'l2Book', coin:'BTC'}} }
];

console.log('=== TEST PING 3 EXCHANGE - SUWEGI RADAR ===\n');

async function testOne(t){
  return new Promise((resolve)=>{
    const start=Date.now();
    console.log(`[${t.name}] Connecting ${t.url} ...`);
    const ws = new WebSocket(t.url);
    let done=false;
    let timeout = setTimeout(()=>{
      if(!done){
        console.log(`  ✗ TIMEOUT 8s - GAGAL / IP BLOCKED`);
        done=true;
        try{ws.close();}catch{}
        resolve({name:t.name, ok:false, ms:Date.now()-start, err:'TIMEOUT'});
      }
    }, 8000);
    
    ws.on('open', ()=>{
      console.log(`  ✓ CONNECTED ${Date.now()-start}ms`);
      if(t.sub){
        try{
          ws.send(JSON.stringify(t.sub));
          console.log(`  → Subscribe ${JSON.stringify(t.sub).slice(0,80)}...`);
        }catch(e){ console.log('  Subscribe err', e.message); }
      } else {
        // Binance - test subscribe BTC
        if(t.name.includes('BINANCE')){
          // Binance combined stream butuh URL beda, coba konek aja
          console.log(`  ✓ BINANCE WS CONNECTED (no sub needed for ping test)`);
          done=true;
          clearTimeout(timeout);
          ws.close();
          resolve({name:t.name, ok:true, ms:Date.now()-start});
          return;
        }
      }
    });
    
    ws.on('message', (data)=>{
      if(done) return;
      try{
        const str=data.toString();
        if(str.length>20){
          console.log(`  ✓ DATA OK ${Date.now()-start}ms: ${str.slice(0,120)}...`);
          done=true;
          clearTimeout(timeout);
          ws.close();
          resolve({name:t.name, ok:true, ms:Date.now()-start});
        }
      }catch{}
    });
    
    ws.on('error', (e)=>{
      if(done) return;
      console.log(`  ✗ ERROR: ${e.message}`);
      done=true;
      clearTimeout(timeout);
      resolve({name:t.name, ok:false, ms:Date.now()-start, err:e.message});
    });
    
    ws.on('close', ()=>{
      if(!done){
        console.log(`  ✗ CLOSED tanpa data`);
        done=true;
        clearTimeout(timeout);
        resolve({name:t.name, ok:false, ms:Date.now()-start, err:'CLOSED'});
      }
    });
  });
}

(async()=>{
  for(let t of TESTS){
    const res = await testOne(t);
    console.log(`  Result: ${res.ok ? 'OK' : 'FAIL'} - ${res.ms}ms ${res.err||''}\n`);
    await new Promise(r=>setTimeout(r, 1000));
  }
  console.log('=== SELESAI - Kalau FAIL semua, IP ke-block! Kalau OK tapi ping merah di web, backend multi-x.js yang error ===');
})();
