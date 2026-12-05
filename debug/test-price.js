// Tembak langsung ke 【entity-OKX¦canonical_name=OKX】, biar tau field aslinya

async function cobaOKX() {
  // 1. TICKER - harga terakhir BTC
  let res1 = await fetch('https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT');
  let dataTicker = await res1.json();

  // BREAKPOINT DI SINI - baris bawah ini
  let ticker = dataTicker.data[0];
  let hargaOKX = ticker.last; // <- ini field beneran OKX, bukan .price
  let bidOKX = ticker.bidPx;
  let askOKX = ticker.askPx;

  console.log("hargaOKX:", hargaOKX);
  console.log("bid:", bidOKX, "ask:", askOKX);
  console.log("isi ticker mentah:", ticker);

  // 2. ORDERBOOK - buat getTop6 lu
  let res2 = await fetch('https://www.okx.com/api/v5/market/books?instId=BTC-USDT&sz=15');
  let dataBook = await res2.json();

  let bidsOKX = dataBook.data[0].bids; // format: [["76000","0.5","0","1"], ...]
  let asksOKX = dataBook.data[0].asks;

  console.log("bidsOKX contoh:", bidsOKX[0]);
  console.log("asksOKX contoh:", asksOKX[0]);
}

cobaOKX();