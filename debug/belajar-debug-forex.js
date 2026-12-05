// ============================================================
// FOREX TOP MOVER - VERSI BELAJAR
// Buat lu yang mau belajar debug, tiap baris ada komen Indonesianya
// Cara jalanin: node forex-top-mover-belajar.js
// ============================================================

// BAGIAN 1 - DAFTAR PAIR YANG MAU DICEK
// Kenapa pake 3 doang? Biar gak bingung. Kalau udah paham, tinggal tambah di sini.
const PAIRS = ["EUR", "GBP", "JPY"]; // EUR = Euro, GBP = Pound, JPY = Yen
// Mau nambah pair? Tinggal tambah di sini, contoh: ["EUR","GBP","JPY","AUD"]
// Mau ngurangin? Tinggal buang dari sini.

// BAGIAN 2 - FUNGSI BUAT NGAMBIL HARGA DARI FRANKFURTER
// Fungsi = resep masak. Sekali dibikin, bisa dipake berkali-kali.
// Inputnya: date (tanggal). Outputnya: { date, rates }
async function getRates(date) {
  // date = tanggal yang mau diambil. Bisa "latest" (hari ini) atau "2026-11-05" (kemarin)
  // async = "Fungsi ini perlu nunggu, karena ngambil data dari internet, gak langsung dapet"

  // Bikin URL-nya. ${date} diganti jadi tanggalnya, ${PAIRS.join(",")} diganti jadi "EUR,GBP,JPY"
  // Hasilnya: https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY
  // from=USD = dari USD. to=EUR,GBP,JPY = ke EUR, GBP, JPY.
  const url = `https://api.frankfurter.app/${date}?from=USD&to=${PAIRS.join(",")}`;
  console.log(`[FETCH] Ngambil dari: ${url}`); // Tampilin URL-nya, biar lu tau lagi ngambil dari mana

  // fetch = "Tolong ambilin data dari URL itu"
  // await = "TUNGGU sampe datanya dapet, jangan lanjut dulu"
  // r = hasil mentahnya, masih Response, belum bisa dibaca
  const r = await fetch(url);

  // r.text() = "Ubah hasil mentah (r) itu jadi TEXT"
  // t = TEXT JSON-nya, kayak '{"amount":1.0,"base":"USD","rates":{"EUR":0.89}}'
  const t = await r.text();

  // Cek: kalau TEXT-nya diawali '<', berarti yang dikirim HTML, bukan JSON. Berarti ke-block / error.
  // throw = "Lempar error, berhenti, jangan lanjut"
  if (t.trim().startsWith('<')) throw new Error('Dapet HTML, bukan JSON. Berarti ke-block / rate-limit. STOP.');

  // JSON.parse = "Terjemahin TEXT JSON (t) jadi OBJECT JavaScript, biar bisa dibaca pake j.rates"
  const j = JSON.parse(t);

  // return = "Balikin 2 doang: tanggalnya (j.date) + rates-nya (j.rates)"
  // || {} = "Kalau rates-nya gak ada, balikin {} (kosong), jangan error"
  return { date: j.date, rates: j.rates || {} };
}

// BAGIAN 3 - PROGRAM UTAMA (yang jalan pertama kali)
// (async () => { ... })() = "Jalanin fungsi ini langsung, jangan nunggu dipanggil"
(async () => {
  try {
    // try = "Coba jalanin ini. Kalau error, loncat ke catch di bawah."
    console.log("=== DEBUG FOREX TOP MOVER - VERSI BELAJAR ===");

    // LANGKAH 1 - Ambil harga HARI INI
    // getRates("latest") = panggil fungsi getRates, minta tanggal "latest" (hari ini)
    // await = tunggu sampe dapet
    // today = hasilnya, isinya { date: "2026-11-06", rates: { EUR: 0.89, GBP: 0.74, JPY: 158.33 } }
    const today = await getRates("latest");
    console.log(`[HARI INI] Tanggal=${today.date} Rates=`, today.rates);

    // LANGKAH 2 - Itung tanggal KEMARIN
    // new Date(today.date) = bikin tanggal dari today.date (2026-11-06)
    const d = new Date(today.date);
    // setDate(getDate() - 1) = mundurin 1 hari. 6 -> 5. Jadi d = 2026-11-05
    d.setDate(d.getDate() - 1);
    // toISOString() = "2026-11-05T00:00:00.000Z". slice(0,10) = ambil 10 karakter pertama: "2026-11-05"
    const yStr = d.toISOString().slice(0, 10);
    console.log(`[KEMARIN] Tanggal yang mau diambil: ${yStr}`);

    // LANGKAH 3 - Ambil harga KEMARIN
    // Sama kayak LANGKAH 1, tapi tanggalnya yStr (kemarin)
    const yday = await getRates(yStr);
    console.log(`[KEMARIN] Tanggal=${yday.date} Rates=`, yday.rates);

    // LANGKAH 4 - Itung % perubahan buat tiap pair
    // movers = list kosong, buat nampung hasil itungan nanti
    let movers = [];

    // for = "Ulangin buat tiap pair di PAIRS, 1-1"
    // Pertama sym = "EUR", terus "GBP", terus "JPY"
    for (const sym of PAIRS) {
      // now = harga HARI INI-nya sym itu. Misal EUR hari ini 0.89566
      const now = today.rates[sym];
      // prev = harga KEMARIN-nya sym itu. Misal EUR kemarin 0.89095
      const prev = yday.rates[sym];

      // Kalau now ATAU prev gak ada (undefined), berarti pair ini gak ada di Frankfurter
      // Contoh: XAU / XAG gak ada di Frankfurter, jadi now = undefined, prev = undefined
      // Kalau gitu, SKIP, loncat ke pair berikutnya, jangan dipaksa itung (nanti NaN)
      if (!now || !prev) {
        console.log(`[SKIP] ${sym}: now=${now} prev=${prev} -> gak ada di Frankfurter, SKIP`);
        continue; // continue = "Loncat ke pair berikutnya, jangan lanjut ke bawah"
      }

      // Rumus % perubahan biasa: (hari ini - kemarin) / kemarin x 100%
      // Contoh EUR: (0.89566 - 0.89095) / 0.89095 x 100% = +0.53%
      const pct = (now - prev) / prev * 100;

      // Dibalik tandanya (-pct). Kenapa?
      // Rates Frankfurter itu "EUR per 1 USD". Kalau rates-nya NAIK, artinya EUR/USD-nya TURUN (kebalikannya).
      // Biar gampang dibaca (+ = pair-nya naik), kita balik tandanya.
      const pairPct = -pct;

      // Tampilin itungannya, biar lu tau prosesnya
      console.log(`[HITUNG] ${sym}/USD: kemarin=${prev} hari ini=${now} -> ${pairPct.toFixed(2)}%`);
      // toFixed(2) = bulatkan 2 angka belakang koma. Contoh: -0.5321 -> -0.53

      // push = "Masukin hasil itungan ini ke list movers"
      movers.push({ sym, now, prev, pct: pairPct });
    }

    // LANGKAH 5 - Urutin dari % paling gede ke paling kecil
    // sort = "Urutkan". (a,b) => b.pct - a.pct = "Kalau b lebih gede dari a, b duluan"
    // Hasilnya: yang paling naik di atas, yang paling turun di bawah
    movers.sort((a, b) => b.pct - a.pct);

    // LANGKAH 6 - Tampilin TOP MOVER-nya
    console.log("\n=== TOP MOVER (urut dari paling naik) ===");
    // forEach = "Buat tiap item di movers, lakuin ini"
    // m = item-nya (misal {sym:"JPY", pct:0.08}), i = nomor urut (0,1,2)
    movers.forEach((m, i) => {
      // i+1 = nomor urut mulai dari 1, bukan 0, biar enak dibaca manusia
      // m.pct >= 0 ? "NAIK" : "TURUN" = "Kalau % -nya >= 0, tulis NAIK, kalau enggak, tulis TURUN"
      const arah = m.pct >= 0 ? "NAIK" : "TURUN";
      console.log(`${i + 1}. ${m.sym}/USD ${arah} ${m.pct.toFixed(2)}% (kemarin ${m.prev} -> hari ini ${m.now})`);
    });

    // movers[0] = item pertama (paling naik). movers[movers.length-1] = item terakhir (paling turun)
    if (movers[0]) console.log(`\n[TOP MOVER] Paling naik: ${movers[0].sym}/USD ${movers[0].pct.toFixed(2)}%`);
    if (movers[movers.length - 1]) console.log(`[TOP MOVER] Paling turun: ${movers[movers.length - 1].sym}/USD ${movers[movers.length - 1].pct.toFixed(2)}%`);

    console.log("\n=== DEBUG SELESAI - Kalau sampai sini tanpa error, API-nya BENER ===");
    console.log("Coba ubah PAIRS di atas jadi [\"EUR\",\"GBP\",\"JPY\",\"AUD\"], terus jalanin lagi. Liat apa yang berubah.");
  } catch (e) {
    // catch = "Kalau di try di atas ada error, loncat ke sini"
    // e.message = pesan error-nya
    console.log("[DEBUG GAGAL]", e.message);
    console.log("Cek: 1) Internet nyambung? 2) Frankfurter ke-block? 3) Tanggal kemarin Sabtu/Minggu?");
  }
})();
