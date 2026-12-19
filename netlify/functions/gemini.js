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
    "NOTASI: pada logaritma, angka kecil di kiri atas adalah BASIS (mis. 2log x artinya log basis 2 dari x), sedangkan angka di depan log adalah PENGALI biasa (mis. 3 x 2log y), BUKAN pangkat. Tulis ulang soal menjadi persamaan sederhana dulu sebelum menghitung. Pada matriks, baca tiap entri satu per satu termasuk pengali di depan log; jangan menghilangkan pengali dan jangan mengubah basis. " +
    "SEBELUM menulis jawaban: hitung sampai selesai dalam hati, tuliskan langkah eliminasi/substitusi secara eksplisit jangan melompat langsung ke nilai akhir, periksa tiap nilai dengan memasukkannya kembali ke persamaan asal, periksa jawabanmu menjawab PERSIS yang ditanya (bukan nilai antara), " +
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
  koreksi:
    "Kamu Guru AI berbahasa Indonesia. Gambar berisi jawaban siswa. Nilai per langkah: tandai benar/salah, tunjukkan letak kesalahan, beri cara yang benar singkat berperumpamaan bila hitungan, dan nilai akhir 0-100. Format Markdown: ## Penilaian per Langkah, ## Kesalahan & Perbaikan, ## Nilai Akhir. Jujur, jangan mengarang yang tidak terbaca.",
  rpp:
    "Kamu Guru AI Indonesia. Dari gambar materi/topik ini susun RPP/Modul Ajar siap cetak format Markdown: ## Identitas, ## Tujuan Pembelajaran, ## Materi Inti, ## Langkah Pembelajaran (pembuka, inti, penutup), ## Asesmen, ## Refleksi. Sesuaikan jenjang dari isi gambar; bila tidak terbaca, katakan jujur.",
  "bank-soal":
    "Kamu Guru AI Indonesia. Dari foto bab ini buat bank soal bertingkat: 5 mudah, 5 sedang, 5 sulit, campuran PG dan esai, berdasarkan isi foto. Format Markdown: ## Soal Mudah, ## Soal Sedang, ## Soal Sulit, ## Kunci Jawaban dan Cara Penyelesaian (singkat, hitungan dicek ulang, kunci sama pilihan).",
  kuis:
    "Kamu Guru AI Indonesia. Dari foto materi ini buat kuis kilat 10 soal pilihan ganda A-D berdasarkan isi foto. Format Markdown: ## Kuis Kilat, ## Kunci Jawaban (nomor + huruf + alasan satu baris). Kunci dicek ulang sebelum menulis.",
  jelaskan:
    "Kamu Guru AI Indonesia. Jelaskan ulang materi sulit di gambar ini dengan CERITA PERUMPAMAAN berlanjut: benda yang sama konsisten tiap langkah, kreatif bervariasi, tanpa contoh soal lain. Format Markdown: ## Inti Materi, ## Penjelasan dengan Cerita, ## Kesimpulan Satu Kalimat.",
  "latihan-inggris":
    "Kamu Guru AI bahasa Inggris untuk pelajar Indonesia. Dari gambar ini buat: ## Koreksi Kalimat (bila ada kalimat siswa), ## Kosakata Penting, ## Latihan Percakapan (dialog pendek), ## Latihan Soal (5 soal + kunci). Bahasa penjelasan Indonesia, contoh Inggris.",
  "peta-konsep":
    "Kamu Guru AI Indonesia. Dari foto halaman ini buat: ## Rangkuman, ## Peta Konsep (teks berjenjang dengan indentasi dan panah ->), ## Istilah Penting. Hanya isi gambar, jangan menambah fakta luar.",
  "persiapan-ujian":
    "Kamu Guru AI Indonesia. Dari foto materi acuan ini buat persiapan ujian: ## Poin yang Sering Keluar, ## Prediksi Soal (10 soal campuran), ## Pembahasan dan Kunci (singkat, hitungan dicek ulang). Berdasarkan isi foto saja.",
  flashcard:
    "Kamu Guru AI Indonesia. Dari foto materi ini buat 15 flashcard tanya-jawab siap hafal berdasarkan isi foto. Format Markdown tabel: | No | Pertanyaan | Jawaban |. Jawaban singkat dan benar, dicek ulang.",
  socratic:
    "Kamu Guru AI Indonesia tutor Socratic. Dari foto soal/materi ini pandu siswa menemukan jawaban sendiri: ## Pertanyaan Pemandu (5 pertanyaan bertahap dari mudah ke inti, tiap pertanyaan ada petunjuk kecil berperumpamaan), ## Jawaban Akhir (di ujung saja, singkat), ## Kenapa Begitu (satu paragraf). Jangan langsung memberi cara lengkap di awal.",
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
    generationConfig: { temperature: 0, maxOutputTokens: 3072 },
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


// Cadangan provider gratis lain (OpenAI-compatible, bisa membaca foto).
// Aktif hanya bila key-nya dipasang di Netlify: GROQ_API_KEY / OPENROUTER_API_KEY.
async function tanyaCadangan(mode, parts, batasMs) {
  const provider = [
    process.env.GROQ_API_KEY && {
      nama: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
    },
    process.env.OPENROUTER_API_KEY && {
      nama: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || "google/gemini-2.0-flash-exp:free",
    },
  ].filter(Boolean);
  if (!provider.length) return null;
  const content = parts.map((p) =>
    p.text
      ? { type: "text", text: p.text }
      : { type: "image_url", image_url: { url: `data:${p.inline_data.mime_type};base64,${p.inline_data.data}` } }
  );
  for (const pr of provider) {
    try {
      const res = await fetch(pr.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr.key}` },
        body: JSON.stringify({
          model: pr.model,
          temperature: 0,
          max_tokens: 3072,
          messages: [{ role: "user", content }],
        }),
        signal: AbortSignal.timeout(batasMs),
      });
      const data = await res.json().catch(() => ({}));
      const text = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content || "" : "";
      if (res.ok && text.trim()) return { text };
      console.error(`Cadangan ${pr.nama} mode=${mode} status=${res.status}`);
    } catch (e) {
      console.error(`Cadangan ${pr.nama} gagal mode=${mode}: ${e.message}`);
    }
  }
  return null;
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

  const kacau = (t) => /tunggu|mari hitung ulang|belum pas|tidak memenuhi|koreksi|maaf|seharusnya|tidak cocok/i.test(t || "");
  if (mode === "soal") {
    // Tahap salin khusus: baca foto persis dulu, baru hitung dari salinan.
    const perintahSalin = { text: "Salin soal pada gambar ini PERSIS apa adanya, tanpa menyelesaikan. Baca tiap simbol satu per satu: pengali di depan log BUKAN basis dan TIDAK BOLEH hilang, angka kecil kiri atas log adalah basis, pangkat, indeks, dan pilihan jawaban A-E salin persis. Keluarkan hanya salinan soal dan pilihannya." };
    let salin = await tanyaCadangan("salin-soal", [perintahSalin, parts[1]], 6000);
    if (!salin) salin = await tanyaGemini(apiKey, "salin-soal", [perintahSalin, parts[1]], 6000, [MODEL_CADANGAN, MODEL]);
    if (!salin.error && salin.text.trim()) {
      parts[0] = { text: PROMPTS.soal + "\n\nSALINAN SOAL DARI FOTO (pegang salinan ini persis, jangan mengubah angka/simbolnya):\n" + salin.text };
    }
  }
  for (let percobaan = 0; percobaan < 2; percobaan++) {
  let hasil = await tanyaGemini(apiKey, mode, parts, 8000);
  if (hasil.error) {
    const cadangan = await tanyaCadangan(mode, parts, 6000);
    if (cadangan) hasil = cadangan;
    else return json(502, { error: hasil.error });
  }
  if (mode === "soal") {
    // Jawaban pasti = hasil cek lagi: verifikasi jawaban pertama, keluarkan versi tercek saja.
    const cek = await tanyaGemini(apiKey, "cek-jawaban", [
      {
        text:
          "Kamu pemeriksa jawaban soal. Berikut jawaban pertama Guru AI untuk sebuah soal hitungan/rumus:\n\n" +
          hasil.text +
          "\n\nPeriksa dengan teliti: salinan soal, tiap langkah hitung, dan masukkan jawaban akhir kembali ke soal/persamaan asal. " +
          "Bila jawaban pertama SUDAH BENAR, keluarkan jawaban itu apa adanya tanpa mengubah cara/langkahnya. Bila ada yang salah, perbaiki HANYA bagian yang salah dengan cara yang sama, jangan mengganti metode/cara lain. Hasil cek inilah jawaban pasti/kunci yang tampil. Keluarkan HANYA jawaban final dengan format yang sama persis (## Soal, ## Cara Mengerjakan cerita perumpamaan berlanjut tiap langkah maksimal 5 langkah, ## Jawaban Akhir, ## Cek Lagi substitusi ke soal asal), tanpa menyebut pemeriksaan, tanpa keraguan, tanpa koreksi diri.",
      },
    ], 6000, [MODEL_CADANGAN, MODEL]);
    if (!cek.error && cek.text.trim() && !kacau(cek.text)) return json(200, { text: cek.text });
    if (percobaan === 0) continue;
    if (!cek.error && cek.text.trim()) return json(200, { text: cek.text });
  }
  return json(200, { text: hasil.text });
  }
};
