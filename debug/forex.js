// DEBUG FOREX TOP MOVER - SUWEGI
// Cara jalanin: node forex-top-mover.js
// Metode: (harga hari ini - harga kemarin) / harga kemarin * 100% -> urutin -> TOP MOVER

const PAIRS = ["EUR","GBP","JPY","AUD","CAD","CHF","NZD","XAU","XAG"]; // 9 pair, dari USD
// Catatan: Frankfurter gak ada XAU/XAG, jadi XAU/XAG nanti bakal SKIP, itu normal. Buat XAU/XAG pake Bybit linear yang udah jalan.

async function getRates(date) {
  // date = "latest" (hari ini) atau "2026-11-06" (kemarin)
  const url = `https://api.frankfurter.app/${date}?from=USD&to=${PAIRS.join(",")}`;
  console.log(`[FETCH] ${url}`);
  const r = await fetch(url, { headers: { 'User-Agent': 'SUWEGI-DEBUG' } });
  const t = await r.text();
  if (t.trim().startsWith('<')) throw new Error('HTML - ke-block / rate-limit');
  const j = JSON.parse(t);
  return { date: j.date, rates: j.rates || {} };
}

(async () => {
  try {
    console.log("=== DEBUG FOREX TOP MOVER ===");
    const today = await getRates("latest");
    console.log(`[HARI INI] date=${today.date} rates=`, today.rates);

    // Kemarin = 1 hari sebelum date hari ini
    const d = new Date(today.date);
    d.setDate(d.getDate() - 1);
    const yStr = d.toISOString().slice(0, 10);
    // Kalau kemarin Sabtu/Minggu, Frankfurter bakal ngasih Jumat-nya (hari kerja terakhir), itu normal
    const yday = await getRates(yStr);
    console.log(`[KEMARIN] date=${yday.date} rates=`, yday.rates);

    // Hitung % perubahan
    let movers = [];
    for (const sym of PAIRS) {
      const now = today.rates[sym];
      const prev = yday.rates[sym];
      if (!now || !prev) {
        console.log(`[SKIP] ${sym}: now=${now} prev=${prev} -> gak ada di Frankfurter (XAU/XAG emang gak ada di sini, pake Bybit)`);
        continue;
      }
      // Frankfurter: rates = berapa EUR per 1 USD. Kalau EUR naik, artinya USD melemah.
      // Buat TOP MOVER, kita balik: pair USD/EUR -> EUR/USD = 1 / rates.
      // Tapi biar simpel, kita hitung % perubahan rates-nya langsung, tanda-nya dibalik biar gampang dibaca.
      // Contoh: EUR rates kemarin 0.92, hari ini 0.91 -> rates turun -1% -> artinya EUR/USD NAIK +1%
      const pct = (now - prev) / prev * 100;
      const pairPct = -pct; // dibalik, biar + = pair-nya naik (EUR/USD naik)
      movers.push({ pair: `USD/${sym} -> ${sym}/USD`, sym, now, prev, pct: pairPct });
      console.log(`[HITUNG] ${sym}/USD: kemarin=${prev} hari ini=${now} -> ${pairPct.toFixed(2)}%`);
    }

    // Urutin dari paling naik ke paling turun
    movers.sort((a, b) => b.pct - a.pct);
    console.log("\n=== TOP MOVER (urut dari paling naik) ===");
    movers.forEach((m, i) => {
      const arrow = m.pct >= 0 ? "🟢 NAIK" : "🔴 TURUN";
      console.log(`${i+1}. ${m.sym}/USD ${arrow} ${m.pct.toFixed(2)}% (kemarin ${m.prev} -> hari ini ${m.now})`);
    });
    if (movers[0]) console.log(`\n[TOP MOVER] Paling naik: ${movers[0].sym}/USD ${movers[0].pct.toFixed(2)}%`);
    if (movers[movers.length-1]) console.log(`[TOP MOVER] Paling turun: ${movers[movers.length-1].sym}/USD ${movers[movers.length-1].pct.toFixed(2)}%`);
    console.log("\n=== DEBUG SELESAI - Kalau sampai sini tanpa error, API-nya BENER ===");
  } catch (e) {
    console.log("[DEBUG GAGAL]", e.message);
    console.log("Cek: 1) Internet nyambung? 2) Frankfurter ke-block? 3) Tanggal kemarin Sabtu/Minggu?");
  }
})();
