// Guru AI — fungsi server Netlify.
// API key Gemini HANYA dibaca dari environment variable GEMINI_API_KEY
// (Site settings > Environment variables di Netlify). Key tidak pernah
// dikirim ke browser dan tidak ditulis di kode/repo.

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash"; // pintar, kuota kecil
const MODEL_CADANGAN = process.env.GEMINI_MODEL_CADANGAN || "gemini-3.5-flash-lite"; // kuota 500/hari
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // batas aman payload fungsi

const PROMPTS = {
  soal:
    "Kamu adalah Guru AI, guru yang sabar berbahasa Indonesia untuk anak/siswa. " +
    "Gambar ini berisi soal pelajaran apa pun, dari SD sampai kuliah. Baca soalnya sangat teliti, termasuk pangkat, indeks logaritma, dan pilihan jawaban bila ada. " +
    "NOTASI: pada logaritma, angka kecil di kiri atas adalah BASIS (mis. 2log x artinya log basis 2 dari x), sedangkan angka di depan log adalah PENGALI biasa (mis. 3 x 2log y), BUKAN pangkat. Tulis ulang soal menjadi persamaan sederhana dulu sebelum menghitung. " +
    "SEBELUM menulis jawaban: hitung sampai selesai dalam hati, periksa jawabanmu menjawab PERSIS yang ditanya (bukan nilai antara), " +
    "dan bila ada pilihan A-E jawaban akhir WAJIB sama dengan salah satu pilihan; bila tidak sama, hitung ulang. " +
    "Jawab SINGKAT dan mudah dimengerti anak, langsung ke tata caranya TANPA contoh soal lain. " +
    "Pakai PERUMPAMAAN benda akrab untuk konsep sulit (pilih yang paling cocok dengan soalnya dan KREATIF, jangan monoton memakai perumpamaan yang sama terus; variasikan dunia anak: petualangan harta karun, dapur, pasar, permainan/game, olahraga, kebun, luar angkasa, kendaraan, dan sebagainya) dan jadikan CERITA yang berjalan terus: perumpamaan yang sama dipakai konsisten di SETIAP langkah, bukan hanya di awal. Setiap operasi diceritakan sebagai tindakan pada bendanya (kotak diambil/dibuka, timbangan digandakan/dikurangi, pizza dipotong/dibagi, benda dipindah), hitungannya menyatu di dalam cerita. " +
    "Boleh tambah diagram teks/tabel sangat sederhana bila benar-benar membantu. Format Markdown:\n" +
    "## Soal\n(tulis ulang soal yang terbaca, singkat)\n" +
    "## Cara Mengerjakan\n(maksimal 5 langkah bernomor berbentuk cerita perumpamaan yang berlanjut tiap langkah, satu langkah satu-dua baris pendek, kata penting **ditebalkan**)\n" +
    "## Jawaban Akhir\n(**tebalkan** jawaban akhirnya beserta huruf pilihannya bila ada, sertakan satuan bila ada)\n" +
    "## Cek Lagi\n(satu baris: masukkan jawabanmu kembali ke persamaan/soal asal dan buktikan hasilnya cocok; bukan hanya mengulang perkalian akhir)\n" +
    "Jangan bertele-tele, jangan mengulang penjelasan, dan DILARANG menulis keraguan atau koreksi diri; bila hitungan tidak cocok pilihan, hitung ulang diam-diam sebelum menulis.  Jika gambar tidak terbaca atau bukan soal, katakan dengan jujur dan minta foto yang lebih jelas. Jangan mengarang.",
  rangkuman:
    "Kamu adalah Guru AI berbahasa Indonesia. Gambar ini adalah halaman buku/materi. " +
    "Buat rangkuman yang rapi dengan format Markdown:\n" +
    "## Judul / Topik\n## Intisari\n(poin-poin penting, singkat dan jelas)\n" +
    "## Istilah Penting\n(daftar istilah + arti singkatnya)\n" +
    "## Kesimpulan\n(satu paragraf penutup)\n" +
    "Hanya rangkum isi gambar; jangan menambah fakta yang tidak ada di gambar.",
  inggris:
    "Kamu adalah Guru AI bahasa Inggris untuk pelajar Indonesia. Gambar ini berisi teks bahasa Inggris. " +
    "Jawab dengan format Markdown:\n" +
    "## Teks Asli\n(tulis ulang teks Inggris yang terbaca)\n" +
    "## Terjemahan\n(terjemahan Bahasa Indonesia yang natural)\n" +
    "## Penjelasan\n(jelaskan kosakata sulit dan pola tata bahasa penting dalam teks itu, dengan contoh)\n" +
    "Jika gambar tidak terbaca, katakan dengan jujur dan minta foto yang lebih jelas.",
};

function json(statusCode, obj) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(obj),
  };
}

const PANDUAN_JENJANG = {
  SD: "Bahasa sangat sederhana dan konkret, contoh dekat dengan kehidupan anak, soal hitungan dasar dan pemahaman, hindari istilah abstrak.",
  SMP: "Bahasa jelas untuk remaja awal, mulai kenal istilah ilmiah dasar, soal pemahaman dan penerapan sederhana.",
  SMA: "Bahasa akademik sekolah menengah, soal analisis dan penerapan (HOTS), sertakan penalaran bertahap.",
  SMK: "Konteks kejuruan/praktik kerja, contoh terapan di dunia industri atau usaha, soal penerapan nyata.",
  Kuliah:
    "Level perguruan tinggi: kedalaman konsep, analisis kritis, studi kasus, istilah teknis yang tepat, dan sebutkan rujukan konsep/teori yang relevan. Soal esai menuntut argumentasi, bukan hafalan.",
  Umum: "Bahasa umum yang mudah dipahami orang dewasa, contoh praktis sehari-hari.",
};

function promptPembuatSoal({ mapel, jenjang, kelas, topik, jumlah, jenis, tingkat, materi, jumlahFoto }) {
  const jenisTeks =
    jenis === "pg"
      ? "pilihan ganda dengan 4 pilihan (A-D)"
      : jenis === "esai"
        ? "esai/uraian"
        : "campuran pilihan ganda (4 pilihan A-D) dan esai";
  return (
    "Kamu adalah Guru AI, guru berpengalaman di Indonesia yang membuat soal dan materi ajar berkualitas. " +
    `Buatkan untuk mata pelajaran ${mapel}, jenjang ${jenjang}, ${kelas}, topik "${topik}", tingkat kesulitan ${tingkat}. ` +
    `Panduan jenjang: ${PANDUAN_JENJANG[jenjang] || PANDUAN_JENJANG.Umum} ` +
    (materi ? `Gunakan materi acuan berikut:\n"""\n${materi}\n"""\n` : "") +
    (jumlahFoto
      ? `Terlampir ${jumlahFoto} foto halaman buku/catatan sebagai materi acuan. Baca semua foto itu dan jadikan isi utamanya sebagai referensi: ringkasan materi dan soal WAJIB berdasarkan isi foto tersebut, jangan keluar dari materi di foto. ` +
        "Tujuan utamanya membantu siswa belajar mandiri, jadi penjelasan harus runtut dan mudah diikuti tanpa guru. "
      : "Tujuan utamanya membantu siswa belajar mandiri, jadi penjelasan harus runtut dan mudah diikuti tanpa guru. ") +
    "Jawab HANYA dengan format Markdown berikut:\n" +
    `# Materi Ajar: ${topik}\n` +
    "## Tujuan Pembelajaran\n(3-4 poin)\n" +
    "## Ringkasan Materi\n(penjelasan inti yang mudah dipahami siswa, beri contoh)\n" +
    `## Soal Latihan (${jumlah} soal ${jenisTeks})\n` +
    "(nomor urut; untuk pilihan ganda tulis pilihan A-D di baris terpisah)\n" +
    "## Kunci Jawaban dan Cara Penyelesaian\n" +
    "(untuk tiap nomor: kunci jawaban + CARA penyelesaian SINGKAT maksimal 4 langkah pendek yang bisa diikuti siswa sendiri, pakai PERUMPAMAAN benda akrab yang jadi CERITA berlanjut di setiap langkah (benda yang sama, tiap operasi diceritakan sebagai tindakan pada bendanya), tanpa contoh soal lain; sebut rumus yang dipakai dan kenapa jawaban itu benar secara ringkas)\n" +
    "Pastikan soal sesuai jenjang, kelas, dan topik, bahasa Indonesia yang baik, dan kunci jawaban benar. " +
    "Untuk soal hitungan: hitung dulu sampai selesai, baru tentukan kunci; kunci WAJIB sama dengan hasil hitungan dan salah satu pilihan yang tersedia. " +
    "Periksa ulang tiap kunci sebelum menulis jawaban akhir; jangan menulis catatan koreksi diri. " +
    "Jangan menambahkan teks di luar format di atas."
  );
}

// Panggil Gemini: Flash pintar dulu, cadangan Lite, tiap percobaan dibatasi waktu.
async function tanyaGemini(apiKey, mode, parts, batasMs, urutanModel, tenggat) {
  const payload = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0, maxOutputTokens: 8192 },
  });
  let terakhir = "Model AI sedang sibuk. Tunggu sebentar lalu coba lagi.";
  for (const modelAktif of urutanModel || [MODEL, MODEL_CADANGAN]) {
    const sisa = tenggat ? tenggat - Date.now() : batasMs;
    if (sisa < 3000) break;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelAktif}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: payload,
          signal: AbortSignal.timeout(Math.min(batasMs, sisa)),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const text =
          data && data.candidates && data.candidates[0] && data.candidates[0].content &&
          Array.isArray(data.candidates[0].content.parts)
            ? data.candidates[0].content.parts.map((p) => p.text || "").join("")
            : "";
        if (text.trim()) return { text };
        terakhir = "AI tidak mengembalikan jawaban. Coba lagi.";
        console.error(`Gemini kosong mode=${mode} model=${modelAktif}`);
      } else {
        const msg = (data && data.error && data.error.message) || `status ${res.status}`;
        console.error(`Gemini error mode=${mode} model=${modelAktif} status=${res.status}: ${msg}`);
        if (res.status === 429) {
          terakhir = "Kuota gratis Gemini sedang penuh. Tunggu 1-2 menit lalu coba lagi; bila tetap penuh, kuota hari ini habis dan reset besok.";
        } else if (res.status >= 500) {
          terakhir = "Model AI sedang sibuk. Tunggu sebentar lalu coba lagi.";
        } else {
          return { error: `Gagal menghubungi AI: ${msg}` };
        }
      }
    } catch (e) {
      console.error(`Gemini gagal/timeout mode=${mode} model=${modelAktif}: ${e.message}`);
      terakhir = "Model AI sedang lambat/sibuk. Tunggu sebentar lalu coba lagi.";
    }
  }
  return { error: terakhir };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Metode tidak didukung." });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return json(500, {
      error:
        "GEMINI_API_KEY belum diatur di Netlify. Buka Site settings > Environment variables, tambahkan GEMINI_API_KEY, lalu deploy ulang.",
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Permintaan tidak valid." });
  }

  const mode = String(body.mode || "");
  const parts = [];

  if (mode === "buat-soal") {
    const mapel = String(body.mapel || "").trim().slice(0, 80);
    const jenjang = ["SD", "SMP", "SMA", "SMK", "Kuliah", "Umum"].includes(body.jenjang)
      ? body.jenjang
      : "Umum";
    const kelas = String(body.kelas || "").trim().slice(0, 40);
    const topik = String(body.topik || "").trim().slice(0, 200);
    const materi = String(body.materi || "").trim().slice(0, 6000);
    const jenis = ["pg", "esai", "campuran"].includes(body.jenis) ? body.jenis : "campuran";
    const tingkat = ["mudah", "sedang", "sulit", "campuran"].includes(body.tingkat)
      ? body.tingkat
      : "campuran";
    let jumlah = parseInt(body.jumlah, 10);
    if (!Number.isFinite(jumlah)) jumlah = 10;
    jumlah = Math.min(30, Math.max(1, jumlah));
    if (!mapel || !kelas || !topik) {
      return json(400, { error: "Mata pelajaran, kelas, dan topik wajib diisi." });
    }
    const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];
    let totalBytes = 0;
    for (const im of images) {
      const data = String((im && im.data) || "");
      const mime = String((im && im.mimeType) || "image/jpeg");
      if (!data || !/^image\/(jpeg|png|webp)$/.test(mime)) {
        return json(400, { error: "Ada foto materi acuan yang tidak valid (harus JPG/PNG/WebP)." });
      }
      totalBytes += data.length * 0.75;
      if (totalBytes > 5 * 1024 * 1024) {
        return json(413, { error: "Total foto materi acuan terlalu besar. Kurangi jumlah/ukuran foto." });
      }
    }
    parts.push({
      text: promptPembuatSoal({
        mapel, jenjang, kelas, topik, jumlah, jenis, tingkat, materi,
        jumlahFoto: images.length,
      }),
    });
    for (const im of images) {
      parts.push({ inline_data: { mime_type: im.mimeType, data: im.data } });
    }
  } else if (PROMPTS[mode]) {
    const image = String(body.image || "");
    const mime = String(body.mimeType || "image/jpeg");
    if (!image) return json(400, { error: "Gambar belum dipilih." });
    if (!/^image\/(jpeg|png|webp)$/.test(mime)) {
      return json(400, { error: "Format gambar harus JPG, PNG, atau WebP." });
    }
    if (image.length * 0.75 > MAX_IMAGE_BYTES) {
      return json(413, { error: "Gambar terlalu besar. Maksimal sekitar 4 MB." });
    }
    parts.push({ text: PROMPTS[mode] });
    parts.push({ inline_data: { mime_type: mime, data: image } });
  } else {
    return json(400, { error: "Mode tidak dikenal." });
  }

  if (mode === "soal") {
    const tenggat = Date.now() + 26000; // anggaran total di bawah batas Netlify 30 detik
    // Dua tahap: salin soal persis dulu, baru hitung dari salinan teksnya.
    const gambar = parts[1];
    const salin = await tanyaGemini(apiKey, "salin-soal", [
      {
        text:
          "Salin soal pada gambar ini PERSIS apa adanya, tanpa menghitung dan tanpa mengubah apa pun. " +
          "Perhatikan setiap angka: angka kecil di kiri atas log adalah BASIS, angka di depan log adalah PENGALI biasa (tulis mis. 2 x 2log x), pangkat, pecahan, matriks (tulis baris demi baris), dan semua pilihan jawaban A-E bila ada. " +
          "Keluarkan hanya salinan soalnya saja. Bila gambar tidak terbaca/bukan soal, jawab persis: TIDAK TERBACA",
      },
      gambar,
    ], 8000, [MODEL_CADANGAN, MODEL], tenggat);
    if (salin.error) return json(502, { error: salin.error });
    if (/TIDAK TERBACA/i.test(salin.text)) {
      return json(200, { text: "Maaf, foto soalnya belum terbaca jelas. Coba foto lebih dekat dan terang, lalu kirim lagi ya." });
    }
    const hasil = await tanyaGemini(apiKey, mode, [
      { text: PROMPTS.soal + "\n\nSOAL (salinan persis dari foto, gunakan angka-angka ini apa adanya):\n" + salin.text },
    ], 12000, null, tenggat);
    if (hasil.error) return json(502, { error: hasil.error });
    return json(200, { text: hasil.text });
  }

  const hasil = await tanyaGemini(apiKey, mode, parts, 12000);
  if (hasil.error) return json(502, { error: hasil.error });
  return json(200, { text: hasil.text });
};
