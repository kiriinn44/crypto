// VERSI LENGKAP + ANTI CRASH - 【entity-OKX¦canonical_name=OKX】 + getTop6

function getTop6(bids, asks) {
  let all = [];

  // Cek 1: kalo bids bukan array, anggap kosong. Biar gak crash pas forEach
  // Cek 2: tiap baris dicek, kalo price / volume NaN, skip
  (Array.isArray(bids) ? bids : []).forEach(b => {
    let p = parseFloat(b?.[0]);
    let v = parseFloat(b?.[1]);
    if (!isNaN(p) && !isNaN(v) && p > 0 && v > 0) {
      all.push({ price: p, v: v, usd: p * v, side: 'bid' });
    }
  });

  (Array.isArray(asks) ? asks : []).forEach(a => {
    let p = parseFloat(a?.[0]);
    let v = parseFloat(a?.[1]);
    if (!isNaN(p) && !isNaN(v) && p > 0 && v > 0) {
      all.push({ price: p, v: v, usd: p * v, side: 'ask' });
    }
  });

  // Cek 3: kalo all kosong, return kosong, jangan maksa ambil s[0]
  if (all.length === 0) {
    return { top6: [], totalBid: 0, totalAsk: 0, topWall: null };
  }

  // [...all] biar all aslinya gak ke-sort (trik biar gak mutasi)
  let s = [...all].sort((a, b) => b.usd - a.usd);

  return {
    top6: s.slice(0, 6),
    totalBid: all.filter(x => x.side === 'bid').reduce((a, x) => a + x.usd, 0),
    totalAsk: all.filter(x => x.side === 'ask').reduce((a, x) => a + x.usd, 0),
    topWall: s[0] ?? null
  };
}

// Fungsi ambil ticker OKX - anti crash 3 lapis
async function getHargaOKX(instId) {
  try {
    let res = await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${instId}`);
    let dataTicker = await res.json();

    // CEK 1: code OKX harus '0'
    if (dataTicker?.code !== '0') {
      console.log("OKX error:", dataTicker?.msg);
      return null;
    }

    // CEK 2: data harus ada, [0] harus ada
    // ?. 3 kali: ?.data -> ?.[0] -> ?.last
    let ticker = dataTicker?.data?.[0];
    if (!ticker) {
      console.log("OKX data kosong untuk", instId);
      return null;
    }

    // CEK 3: last harus ada, kalo gak ada coba lastPrice / price
    let harga = ticker?.last ?? ticker?.lastPrice ?? ticker?.price ?? null;
    if (harga === null) {
      console.log("OKX ticker gak ada field last:", ticker);
      return null;
    }

    return {
      instId: ticker?.instId ?? instId,
      last: parseFloat(harga),
      bidPx: parseFloat(ticker?.bidPx ?? 0),
      askPx: parseFloat(ticker?.askPx ?? 0),
      bidSz: parseFloat(ticker?.bidSz ?? 0),
      askSz: parseFloat(ticker?.askSz ?? 0),
      high24h: parseFloat(ticker?.high24h ?? 0),
      low24h: parseFloat(ticker?.low24h ?? 0)
    };
  } catch (e) {
    console.log("Fetch OKX gagal:", e.message);
    return null;
  }
}

// Fungsi ambil orderbook + getTop6 - anti crash 3 lapis
async function getTop6OKX(instId) {
  try {
    let res = await fetch(`https://www.okx.com/api/v5/market/books?instId=${instId}&sz=15`);
    let dataBook = await res.json();

    // CEK 1: code harus '0'
    if (dataBook?.code !== '0') {
      console.log("OKX books error:", dataBook?.msg);
      return { top6: [], totalBid: 0, totalAsk: 0, topWall: null };
    }

    // CEK 2: data?.[0] harus ada
    // ?. 2 kali: ?.data -> ?.[0]
    let book = dataBook?.data?.[0];
    if (!book) {
      console.log("【entity-OKX¦canonical_name=OKX】 books kosong untuk", instId);
      return { top6: [], totalBid: 0, totalAsk: 0, topWall: null };
    }

    // CEK 3: bids / asks harus array, kalo gak ada kasih []
    // ?. 2 kali: book?.bids -> kalo gak ada, pake []
    let bidsOKX = book?.bids ?? [];
    let asksOKX = book?.asks ?? [];

    return getTop6(bidsOKX, asksOKX);
  } catch (e) {
    console.log("Fetch books gagal:", e.message);
    return { top6: [], totalBid: 0, totalAsk: 0, topWall: null };
  }
}

// TEST NYA
async function coba() {
  // BREAKPOINT DI SINI
  let harga = await getHargaOKX('ETH-USDT');
  console.log("HARGA BTC 【entity-OKX¦canonical_name=OKX】:", harga);

  let hasil = await getTop6OKX('ETH-USDT');
  console.log("HARGA WALL TERGEDE:", hasil.topWall);
  console.log("TOTAL BID USD:", hasil.totalBid);
  console.log("TOTAL ASK USD:", hasil.totalAsk);
  console.log("TOP6:", hasil.top6);
}

coba();