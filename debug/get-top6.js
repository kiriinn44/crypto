// Copy dari index.js kamu, buat belajar breakpoint
function getTop6(bids, asks) { 
  let all = [];
  (bids || []).forEach(b => { let p = parseFloat(b[0]), v = parseFloat(b[1]); if (p > 0 && v > 0) all.push({ price: p, vol: v, usd: p * v, side: 'bid' }); });
  (asks || []).forEach(a => { let p = parseFloat(a[0]), v = parseFloat(a[1]); if (p > 0 && v > 0) all.push({ price: p, vol: v, usd: p * v, side: 'ask' }); }); 
  let s = all.sort((a, b) => b.usd - a.usd); 
  return { 
    top6: s.slice(0, 15), 
    totalBid: s.filter(x => x.side === 'bid').reduce((a, b) => a + b.usd, 0), 
    totalAsk: s.filter(x => x.side === 'ask').reduce((a, b) => a + b.usd, 0), 
    topWall: s[0] || null 
  }; 
}

// Data palsu buat test, kayak data dari Bybit
let testBids = [["76000", "0.5"], ["75900", "2.0"], ["75800", "0.1"]];
let testAsks = [["76100", "1.0"], ["76200", "0.2"], ["76300", "5.0"]];

let hasil = getTop6(testBids, testAsks);
console.log("HASIL:", JSON.stringify(hasil, null, 2));
console.log("topWall:", hasil.topWall);
console.log("top6 length:", hasil.top6.length);