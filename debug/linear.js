const s = "XAUUSDT";
fetch(`https://api.bybit.com/v5/market/orderbook?category=linear&symbol=${s}&limit=5`)
  .then(r => r.text())
  .then(t => console.log(t.slice(0, 500)))
  
