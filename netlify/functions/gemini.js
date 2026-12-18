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
    "## Cek Lagi\n(satu baris pendek membuktikan jawaban masuk akal dan menjawab yang ditanya)\n" +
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
async function tanyaGemini(apiKey, mode, parts, batasMs) {
  if (mode === "soal") {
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
    ], 7000);
    if (salin.error) return json(502, { error: salin.error });
    if (/TIDAK TERBACA/i.test(salin.text)) {
      return json(200, { text: "Maaf, foto soalnya belum terbaca jelas. Coba foto lebih dekat dan terang, lalu kirim lagi ya." });
    }
    const hasil = await tanyaGemini(apiKey, mode, [
      { text: PROMPTS.soal + "\n\nSOAL (salinan persis dari foto, gunakan angka-angka ini apa adanya):\n" + salin.text },
    ], 10000);
    if (hasil.error) return json(502, { error: hasil.error });
    return json(200, { text: hasil.text });
  }

  const hasil = await tanyaGemini(apiKey, mode, parts, 12000);
  if (hasil.error) return json(502, { error: hasil.error });
  return json(200, { text: hasil.text });
};
