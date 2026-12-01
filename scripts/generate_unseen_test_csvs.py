"""Generate 6 unseen multi-domain Indonesian CSV test datasets for drag-and-drop evaluation.

None of these reviews overlap with SmSA, HoASA, PRDECT-ID, IGAR, or demo presets.
"""

from __future__ import annotations

import csv
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "data/test_upload"


def _build_unique_rows(
    specs: list[tuple[str, list[str]]],
    target_count: int,
    start_date: date,
) -> list[tuple[int, str, str, str]]:
    """Expand curated aspect-specific Indonesian review templates into unique rows."""
    rows: list[tuple[int, str, str, str]] = []
    seen: set[str] = set()
    idx = 0
    for category, texts in specs:
        for t in texts:
            norm = t.strip()
            if norm.casefold() in seen:
                continue
            seen.add(norm.casefold())
            idx += 1
            dt = (start_date + timedelta(days=(idx * 3) % 75)).isoformat()
            rows.append((idx, dt, category, norm))
            if len(rows) >= target_count:
                return rows
    assert len(rows) == target_count, f"Expected {target_count} unique rows, got {len(rows)}"
    return rows


def generate_all() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Puskesmas / Layanan Kesehatan (35 rows, comma)
    puskesmas_specs = [
        (
            "Poli Umum",
            [
                "Dokternya ramah dan jelasin keluhan dengan sabar, tapi antrean pendaftaran pagi lama banget.",
                "Pelayanan dokter umum sangat teliti dan tidak buru-buru memeriksa pasien.",
                "Sudah daftar online lewat aplikasi tapi pas sampai loket tetap disuruh antre ulang dari awal.",
                "Perawat di poli umum cekatan banget, tensi dan anamnesa dilakukan dengan sopan.",
                "Jam buka loket tertulis 07.30 tapi petugas baru mulai panggil nomor hampir jam 8 lewat.",
                "Pemeriksaan berjalan lancar dan penjelasan resep obat mudah dipahami orang tua saya.",
                "Nomor antrean sering loncat-loncat tanpa pengumuman yang jelas di layar monitor.",
                "Dokter pengganti hari ini kurang komunikatif, baru masuk 2 menit sudah langsung kasih resep.",
                "Alhamdulillah berobat pakai BPJS dilayani tanpa dibeda-bedakan, petugasnya ramah semua.",
                "Waktu tunggu dari pendaftaran sampai dipanggil dokter hampir dua jam penuh.",
            ],
        ),
        (
            "Apotek & Obat",
            [
                "Penyerahan obat di apotek cukup cepat dan petugas menjelaskan aturan minumnya dengan jelas.",
                "Antrean ambil obat di farmasi selalu menumpuk, padahal cuma butuh obat demam biasa.",
                "Stok obat darah tinggi rutin ibu saya sering kosong jadi harus tebus sendiri di apotek luar.",
                "Petugas farmasi sabar banget waktu ditanya efek samping obat buat anak kecil.",
                "Kemasan obat rapi dan label dosisnya terbaca jelas, tidak bikin bingung lansia.",
                "Menunggu racikan puyer anak sampai 45 menit tanpa ada estimasi waktu selesai.",
                "Obat yang diresepkan lengkap semua dan gratis pakai kartu JKN, sangat membantu warga.",
                "Loket penyerahan obat terlalu sempit jadi pasien berdesakan di depan kaca.",
            ],
        ),
        (
            "Ruang Tunggu & Kebersihan",
            [
                "Ruang tunggu puskesmas sekarang bersih dan adem karena AC berfungsi baik.",
                "Toilet pasien di lantai satu bau pesing dan air kerannya sering mati pas siang.",
                "Kursi tunggu kurang banyak, beberapa ibu hamil dan lansia terpaksa berdiri di koridor.",
                "Area bermain anak dan pojok laktasi cukup terawat, lumayan nyaman buat bawa balita.",
                "Lantai ruang tunggu selalu dipel rutin sama petugas kebersihan, tidak ada sampah berserakan.",
                "Ruang tunggu poli gigi agak pengap karena kipas anginnya cuma satu dan berisik.",
                "Petunjuk arah ruang poli sekarang besar dan jelas jadi pasien baru gak nyasar.",
                "Tempat sampah medis dan nonmedis sudah dipisah rapi di setiap sudut ruangan.",
                "Pendingin ruangan di aula pendaftaran mati total hari ini, gerah parah.",
            ],
        ),
        (
            "Parkir & Akses",
            [
                "Parkiran motor penuh sesak sampai meluber ke bahu jalan kalau datang hari Senin pagi.",
                "Akses kursi roda di pintu masuk sudah ada jalur landainya, sangat membantu pasien lansia.",
                "Tukang parkir di depan gerbang ramah dan bantu atur keluar masuk kendaraan dengan tertib.",
                "Parkir mobil hampir tidak tersedia, cuma muat tiga mobil sisanya harus cari di gang sebelah.",
                "Lokasi puskesmas strategis dekat halte angkot, gampang dijangkau warga sekitar.",
                "Jalan masuk ke area parkir berlubang dan tergenang air kalau habis hujan deras.",
                "Tarif parkir resmi jelas tertulis dan tidak ada pungutan liar di halaman puskesmas.",
                "Kanopi parkiran motor bocor di beberapa titik jadi jok basah semua pas hujan.",
            ],
        ),
    ]

    # 2. Transportasi Umum / KRL & Bus Kota (50 rows, comma)
    transport_specs = [
        (
            "Ketepatan Waktu",
            [
                "Jadwal kereta pagi sekarang jauh lebih tepat waktu, jarang telat lebih dari 3 menit.",
                "Bus koridor utama nunggu sampai 25 menit di halte pas jam berangkat kantor, bikin telat.",
                "Waktu tempuh makin stabil semenjak jalur khusus bus steril dari kendaraan pribadi.",
                "Kereta sering tertahan sinyal masuk stasiun transit sampai 15 menit tanpa info yang pasti.",
                "Aplikasi info kedatangan bus akurat banget, estimasi menitnya sesuai dengan kondisi di halte.",
                "Jam pulang kerja headway kereta terasa makin renggang, antrean peron mengular panjang.",
                "Perjalanan akhir pekan lancar banget, kereta datang setiap 10 menit sesuai jadwal.",
                "Bus pengumpan di pinggiran kota masih sering molor jadwalnya kalau sore hari.",
                "Pengumuman keterlambatan lewat pengeras suara stasiun kurang jelas karena terlalu bergema.",
                "Kereta pertama subuh selalu berangkat tepat waktu, sangat membantu pekerja shift pagi.",
                "Keterlambatan mendadak bikin penumpang menumpuk parah di peron 3.",
                "Frekuensi keberangkatan saat jam sibuk sudah lumayan membaik dibanding bulan lalu.",
                "Bus berhenti terlalu lama ngetem di terminal bayangan padahal penumpang sudah penuh.",
            ],
        ),
        (
            "Kenyamanan & AC",
            [
                "AC di gerbong belakang dingin banget dan kabinnya bersih, nyaman buat perjalanan jauh.",
                "Gerbong tengah hari ini AC-nya cuma keluar angin panas, pengap banget pas padat penumpang.",
                "Kursi prioritas sering dipakai penumpang muda yang pura-pura tidur, kurang kesadaran.",
                "Kebersihan dalam bus sangat terjaga, tidak ada sampah plastik atau bau apek di lantai.",
                "Suspensi bus agak keras dan bunyi berdecit tiap ngerem mendadak di lampu merah.",
                "Pegangan tangan untuk penumpang berdiri cukup banyak dan posisinya pas tidak terlalu tinggi.",
                "Lantai gerbong agak licin saat musim hujan karena banyak payung basah menetes.",
                "Kaca jendela bersih dan lampu kabin terang, nyaman buat baca buku selama di perjalanan.",
                "Penyejuk udara di halte transit tidak kerasa sama sekali waktu siang terik.",
                "Suara mesin bus listrik baru super senyap, perjalanan terasa halus banget.",
                "Kepadatan saat jam pulang kantor bikin susah napas, butuh tambahan rangkaian gerbong.",
                "Interior kereta baru rapi dan ada colokan USB di beberapa sudut, mantap.",
                "Bau asap rokok masih kadang masuk dari pintu halte yang terbuka lebar.",
            ],
        ),
        (
            "E-Ticketing & Gate",
            [
                "Tap kartu elektronik di gate masuk super cepat, gak sampai sedetik langsung kebuka.",
                "Mesin top up kartu di stasiun sering error tidak bisa baca QRIS pas antrean lagi ramai.",
                "Gate keluar sering bermasalah baca kartu bank tertentu, bikin antrean belakang ketahan.",
                "Integrasi tarif antar moda pakai satu kartu bikin ongkos harian jauh lebih hemat.",
                "Pembayaran lewat aplikasi QR kadang gagal scan kalau layar HP redup atau kena matahari.",
                "Petugas loket sigap bantu reset kartu yang kena penalti saldo terpotong dobel.",
                "Jumlah gate keluar di stasiun besar masih kurang banyak buat jam pulang kerja.",
                "Saldo kartu langsung muncul jelas di layar gate, memudahkan cek sisa dana.",
                "Mesin tiket otomatis layar sentuhnya lemot dan kadang tidak merespons sentuhan.",
                "Fitur beli tiket lewat dompet digital praktis banget buat penumpang yang jarang bawa kartu.",
                "Kartu sempat terblokir saat tap out gara-gara sinyal mesin putus mendadak.",
                "Tarif datar jarak jauh sangat terjangkau buat pekerja komuter harian.",
            ],
        ),
        (
            "Petugas & Keamanan",
            [
                "Petugas keamanan di peron tegas mengatur antrean penumpang yang mau naik dan turun.",
                "Masinis dan pramugara bus ramah menyapa penumpang serta selalu ingatkan barang bawaan.",
                "Petugas bantu mengarahkan penumpang disabilitas dengan sangat sigap sampai masuk gerbong.",
                "Di jam malam beberapa halte kecil lampunya redup dan tidak ada petugas berjaga.",
                "Kamera CCTV aktif di setiap sudut stasiun bikin penumpang wanita merasa lebih aman.",
                "Petugas loket kurang ramah pas ditanya rute transit, jawabnya ketus dan buru-buru.",
                "Pengaturan arus keluar masuk penumpang di stasiun transit jauh lebih tertib sekarang.",
                "Tangga eskalator stasiun sering mati berhari-hari tanpa perbaikan cepat, kasihan lansia.",
                "Papan petunjuk jalur transit mudah dibaca bahkan buat pendatang baru.",
                "Respon petugas saat ada penumpang pingsan di gerbong sangat cepat dan profesional.",
                "Toilet di stasiun bersih dan gratis, petugas kebersihannya selalu siaga.",
                "Area drop off ojek online di depan stasiun masih semrawut dan bikin macet.",
            ],
        ),
    ]

    # 3. Kampus / SIAKAD & Fasilitas Akademik (65 rows, comma)
    kampus_specs = [
        (
            "Portal SIAKAD & KRS",
            [
                "Server SIAKAD selalu down pas hari pertama war KRS, login muter terus sampai timeout.",
                "Tampilan portal akademik baru jauh lebih rapi, cek IPK dan transkrip nilai jadi gampang.",
                "Tombol simpan KRS sering mental balik ke halaman login padahal kelas sudah dipilih semua.",
                "Fitur unduh kartu ujian dan jadwal kuliah langsung berbentuk PDF sangat praktis.",
                "Sinkronisasi pembayaran UKT ke status aktif mahasiswa kadang butuh waktu dua hari kerja.",
                "Notifikasi jadwal bimbingan skripsi di portal membantu banget biar gak lupa revisi.",
                "Halaman SIAKAD di HP berantakan dan tabel matkul kepotong ke samping, susah diklik.",
                "Pengisian kuesioner evaluasi dosen wajib sebelum lihat nilai berjalan lancar tanpa bug.",
                "Sistem presensi QR di kelas sering gagal scan kalau sinyal seluler di gedung lagi lemah.",
                "Riwayat cicilan dan tagihan semester tampil transparan di menu keuangan mahasiswa.",
                "Kuota kelas mata kuliah pilihan habis dalam 30 detik tapi server malah error 502.",
                "Reset password akun akademik sekarang otomatis lewat email kampus, gak perlu ke bagian IT.",
                "Menu unggah berkas yudisium batas ukuran filenya terlalu kecil cuma 1 MB.",
                "Integrasi kalender akademik ke Google Calendar bikin jadwal UTS UAS gampang dipantau.",
                "Akses nilai akhir semester tepat waktu dan transparan dengan bobot komponen penilaian.",
                "Kalau buka SIAKAD pakai browser Safari sering error session expired mendadak.",
                "Fitur chat dengan dosen wali di dalam portal jarang dibalas karena tidak ada notif email.",
            ],
        ),
        (
            "Wi-Fi & Lab Komputer",
            [
                "Wi-Fi kampus di gedung teknik kencang banget, upload tugas video dan pull repo lancar jaya.",
                "Koneksi Wi-Fi di lantai 3 fakultas ekonomi sering putus nyambung tiap 10 menit.",
                "Komputer di lab pemrograman spesifikasinya tinggi dan semua software IDE sudah terpasang.",
                "Login portal Wi-Fi mahasiswa sering minta ulang username tiap pindah gedung.",
                "Beberapa colokan listrik di ruang diskusi dan lab komputer sudah longgar dan gak nyala.",
                "Kecepatan internet perpustakaan stabil buat akses jurnal internasional dan Zoom rapat.",
                "AC di lab jaringan dingin pol tapi beberapa mouse dan keyboard sudah agak rusak.",
                "Jaringan Wi-Fi di area taman belajar hampir tidak dapat sinyal sama sekali.",
                "Teknisi lab responsif bantu mahasiswa yang kesulitan konfigurasi virtual machine.",
                "Bandwith internet mendadak lemot parah kalau dipakai ujian serentak satu angkatan.",
                "Proyektor di ruang kelas 204 warnanya pudar dan kabel HDMI sering kendor.",
                "Akses gratis jurnal IEEE dan ScienceDirect lewat jaringan kampus sangat membantu riset.",
                "Ruang lab robotika alat praktikumnya lengkap dan tertata rapi.",
                "Server e-learning sering lambat pas deadline pengumpulan tugas jam 23.55.",
                "Sinyal Wi-Fi di auditorium utama kuat walaupun ruangan penuh ratusan mahasiswa.",
                "Monitor di beberapa meja lab grafis masih resolusi rendah, kurang enak buat desain.",
            ],
        ),
        (
            "Dosen & Pengajaran",
            [
                "Dosen pengampu mata kuliah inti sangat komunikatif dan memberi contoh studi kasus nyata.",
                "Materi slide kuliah selalu diunggah ke LMS sebelum kelas dimulai, enak buat belajar mandiri.",
                "Ada beberapa kelas yang dosennya sering reschedule mendadak ke hari Sabtu tanpa diskusi.",
                "Bimbingan tugas akhir lancar, dosen pembimbing rutin kasih masukan detail tiap minggu.",
                "Penjelasan praktikum oleh asisten laboratorium jelas dan sabar bantu debug error.",
                "Kurikulum semester atas sudah relevan dengan kebutuhan industri teknologi saat ini.",
                "Umpan balik tugas mingguan jarang diberikan, tahu-tahu keluar nilai akhir di akhir semester.",
                "Diskusi kelas interaktif dan mahasiswa didorong berani presentasi pendapat sendiri.",
                "Jadwal kuliah pengganti sering bentrok dengan jam praktikum mata kuliah lain.",
                "Dosen tamu dari praktisi industri memberi wawasan baru yang tidak ada di buku teks.",
                "Penyampaian materi di kelas besar terlalu cepat jadi mahasiswa belakang susah mengikuti.",
                "Program magang merdeka dibantu penuh oleh koordinator prodi sampai konversi SKS beres.",
                "Rekaman kuliah hybrid kualitas audionya kurang jernih, suara dosen sering tenggelam.",
                "Penilaian proyek kelompok adil karena ada peer review antar anggota tim.",
                "Admin tata usaha prodi cepat memproses surat pengantar penelitian lapangan.",
                "Jam konsultasi dosen kadang tidak sesuai jadwal yang tertera di pintu ruangan.",
            ],
        ),
        (
            "Perpustakaan & Kantin",
            [
                "Perpustakaan pusat nyaman banget, ruang bacanya tenang dan banyak sofa buat kerja kelompok.",
                "Koleksi buku referensi terbaru di perpustakaan lumayan lengkap dan peminjaman bisa mandiri.",
                "Harga makanan di kantin kampus terjangkau buat kantong mahasiswa dan menunya variatif.",
                "Kantin pas jam istirahat siang terlalu padat dan banyak meja kotor belum sempat dibersihkan.",
                "Jam buka perpustakaan sampai jam 9 malam saat pekan ujian sangat membantu mahasiswa.",
                "Toilet di gedung kuliah bersama sering kehabisan tisu dan lantainya becek.",
                "Mushola kampus bersih, sajadah wangi, dan tempat wudhunya luas tidak antre lama.",
                "Pembayaran non-tunai pakai QRIS sudah diterima hampir di semua stan kantin.",
                "Ruang diskusi berkapasitas kecil di perpus harus booking jauh hari karena selalu penuh.",
                "Parkiran motor mahasiswa belakang gedung sering penuh kalau datang lewat jam 9 pagi.",
                "Kualitas udara di taman kampus sejuk banyak pohon rindang buat istirahat antar kelas.",
                "Air minum isi ulang gratis di koridor gedung sering kosong pas sore hari.",
                "Kebersihan ruang kelas terjaga dan papan tulis selalu dibersihkan sebelum jam pertama.",
                "Sistem peminjaman ruang rapat organisasi mahasiswa proses suratnya masih terlalu berbelit.",
                "Koperasi kampus menyediakan alat tulis dan jasa print murah dengan antrean tertib.",
                "Penerangan jalan di area parkir belakang terlalu gelap kalau pulang kegiatan malam.",
            ],
        ),
    ]

    # 4. Bank Digital & Fintech E-Wallet (80 rows, comma)
    fintech_specs = [
        (
            "Transfer & QRIS",
            [
                "Transfer antar bank gratis kuota bulanan dan masuknya real time dalam hitungan detik.",
                "Bayar pakai QRIS di minimarket super cepat, langsung muncul struk digital rapi.",
                "Kemarin transfer ke rekening bank lain statusnya pending 2 jam padahal saldo sudah kepotong.",
                "Scan QRIS di merchant yang pencahayaannya redup masih gampang terbaca kamera aplikasi.",
                "Fitur transfer terjadwal buat bayar kos dan tagihan listrik otomatis sangat praktis.",
                "Transaksi BI-Fast sempat gagal terus pas tanggal gajian, bikin panik mau bayar tagihan.",
                "Riwayat mutasi rekening bisa difilter per kategori dan diunduh PDF langsung dari HP.",
                "Top up e-wallet dari aplikasi ini bebas biaya admin dan langsung masuk tanpa delay.",
                "QRIS kadang stuck di layar loading putih setelah masukkan PIN transaksi.",
                "Split bill sama teman kantor lewat fitur tagih link gampang banget, gak ribet hitung manual.",
                "Batas limit transaksi harian bisa diatur sendiri dari menu keamanan, bikin lebih tenang.",
                "Notifikasi uang masuk muncul instan di layar kunci, membantu buat cek pembayaran pembeli.",
                "Transfer valas kursnya transparan sebelum konfirmasi, gak ada potongan tersembunyi.",
                "Sempat kejadian saldo terpotong dua kali pas bayar QRIS, untung refund balik dalam 1x24 jam.",
                "Daftar rekening favorit memudahkan transfer rutin tanpa perlu ketik nomor ulang.",
                "Fitur tarik tunai tanpa kartu di ATM sangat membantu pas lupa bawa dompet fisik.",
                "Pembayaran tagihan PDAM dan internet rumah lengkap di satu menu, praktis pol.",
                "Proses pemindaian QRIS dari galeri foto kadang gagal kalau gambar agak buram.",
                "Bukti transfer bisa langsung dibagikan ke WhatsApp dengan tampilan yang bersih.",
                "Saat jam makan siang aplikasi agak lambat buka halaman scan QRIS.",
            ],
        ),
        (
            "Login, OTP & Keamanan",
            [
                "Login pakai sidik jari dan Face ID responsif banget, gak perlu ketik password panjang.",
                "Kode OTP SMS sering telat masuk lebih dari 3 menit padahal masa berlakunya cuma 2 menit.",
                "Sistem verifikasi wajah pas ganti HP baru cukup ketat tapi prosesnya lancar dan aman.",
                "Habis update aplikasi versi terbaru malah sering force close tiap mau buka menu profil.",
                "Fitur kunci kartu debit sementara langsung dari aplikasi bikin tenang kalau kartu terselip.",
                "Notifikasi login dari perangkat asing langsung muncul ke email dan aplikasi, keamanannya oke.",
                "Verifikasi e-KTP waktu daftar akun baru gagal terus sampai empat kali padahal foto sudah jelas.",
                "PIN transaksi diminta ulang tiap ada aktivitas sensitif, terasa sangat melindungi nasabah.",
                "Aplikasi kadang log out sendiri tiba-tiba padahal sedang cek mutasi rekening.",
                "Opsi kirim OTP lewat WhatsApp jauh lebih cepat masuk dibanding SMS biasa.",
                "Tampilan halaman login bersih dan tidak kebanyakan pop up iklan promo yang mengganggu.",
                "Setelah ganti nomor HP, proses ubah data keamanan di aplikasi terasa terlalu rumit.",
                "Sensor biometrik kadang tidak terdeteksi di Android tertentu jadi harus input PIN manual.",
                "Peringatan otomatis saat mau transfer ke rekening baru yang belum pernah dikenal sangat berguna.",
                "Aplikasi terasa ringan di HP RAM 4GB dan tidak bikin baterai cepat panas.",
                "Mode sembunyikan saldo di halaman utama berguna banget pas buka aplikasi di tempat umum.",
                "Error koneksi jaringan sering muncul padahal internet Wi-Fi di rumah lancar buat app lain.",
                "Aktivasi kartu debit fisik lewat aplikasi cuma butuh kurang dari satu menit.",
                "Sesi login terlalu cepat habis kalau pindah sebentar ke aplikasi catatan buat salin rekening.",
                "Pencatatan perangkat tepercaya di menu pengaturan mudah dipantau dan dicabut sewaktu-waktu.",
            ],
        ),
        (
            "Biaya Admin & Bunga",
            [
                "Tidak ada biaya admin bulanan dan saldo minimum nol rupiah, cocok buat tabungan terpisah.",
                "Bunga tabungan dan deposito berjangka kompetitif serta cair tepat waktu setiap bulan.",
                "Sekarang kuota gratis transfer bulanan dikurangi drastis, agak kecewa dibanding tahun lalu.",
                "Fitur kantong tabungan terpisah bikin gampang pisahin dana darurat sama uang jajan.",
                "Rincian pajak bunga dan estimasi hasil deposito dihitung otomatis secara transparan.",
                "Biaya tarik tunai di ATM jaringan lain terasa agak mahal kalau sering ambil uang cash.",
                "Cashback transaksi QRIS beneran masuk sesuai syarat, bukan sekadar gimmick.",
                "Syarat minimal saldo buat dapat gratis transfer sekarang makin tinggi, memberatkan pengguna baru.",
                "Suku bunga deposito fleksibel bisa dicairkan kapan saja tanpa kena penalti denda.",
                "Perubahan tarif biaya layanan diumumkan jauh hari lewat email jadi nasabah tidak kaget.",
                "Tidak ada biaya penutupan rekening atau denda saldo pasif, sangat ramah mahasiswa.",
                "Promo diskon merchant sering cepat habis kuotanya padahal baru jam 10 pagi.",
                "Laporan ringkasan pengeluaran bulanan otomatis membantu sadar boros di kategori mana.",
                "Biaya cetak dan kirim kartu debit fisik ke rumah cukup terjangkau dan transparan.",
                "Bunga harian langsung terlihat tiap pagi di tabungan, bikin makin semangat nabung.",
                "Kenaikan biaya admin top up dari gerai minimarket terasa lumayan memberatkan.",
                "Program referral teman proses pencairan bonusnya cepat dan jelas statusnya.",
                "Fitur autodebet nabung rutin tiap tanggal gajian sangat membantu disiplin keuangan.",
                "Informasi limit bebas biaya transfer tersisa terlihat jelas di halaman transfer.",
                "Beberapa promo cashback butuh minimal belanja terlalu besar untuk transaksi harian.",
            ],
        ),
        (
            "Customer Service & Live Chat",
            [
                "Live chat CS di aplikasi responsif banget, kendala transfer gagal langsung dibuatkan tiket.",
                "Awalnya dilayani chatbot terus yang muter-muter, susah banget minta sambung ke agen manusia.",
                "Petugas call center sopan dan sabar jelasin kronologi transaksi yang sedang diinvestigasi.",
                "Penyelesaian laporan transaksi QRIS ganda memakan waktu 5 hari kerja, terlalu lama.",
                "Nomor tiket pengaduan bisa dipantau progresnya langsung di aplikasi tanpa perlu telepon ulang.",
                "Email balasan dari tim support jelas dan langsung kasih solusi, bukan jawaban template doang.",
                "Antrean live chat pas jam kerja bisa tembus 20 menit baru dibalas agen.",
                "CS bantu blokir kartu hilang dalam waktu 3 menit lewat telepon bebas pulsa, mantap.",
                "Penjelasan syarat promo di halaman bantuan kurang detail sehingga sering bikin salah paham.",
                "Agen chat malam hari tetap ramah dan tuntas membantu kendala gagal verifikasi wajah.",
                "Status pengaduan sering tiba-tiba ditutup sepihak padahal dana belum masuk rekening.",
                "Pusat bantuan di dalam aplikasi mudah dicari pakai kata kunci dan bahasanya sederhana.",
                "Respons CS di media sosial cukup cepat menindaklanjuti keluhan nasabah.",
                "Verifikasi data oleh agen terasa aman tapi agak berulang karena harus kirim ulang bukti struk.",
                "Tim support proaktif menelepon untuk konfirmasi pengembalian dana yang sempat tertahan.",
                "Chatbot tidak mengerti pertanyaan spesifik soal gagal transaksi luar negeri.",
                "Panduan video singkat di menu bantuan sangat membantu orang tua yang baru pakai bank digital.",
                "Waktu tunggu telepon call center lama dan bikin pulsa cepat habis kalau tidak pakai VoIP.",
                "Fitur panggilan internet gratis langsung dari dalam aplikasi sangat menolong saat darurat.",
                "Solusi yang diberikan agen CS akurat dan tidak melempar-lempar ke departemen lain.",
            ],
        ),
    ]

    # 5. Wisata Alam / Pantai & Gunung (45 rows, comma)
    wisata_specs = [
        (
            "Pemandangan & Alam",
            [
                "Pemandangan matahari terbit dari puncak bukit luar biasa indah, kabut tipisnya bikin betah.",
                "Air lautnya jernih banget dan pasir pantainya bersih, cocok buat liburan keluarga.",
                "Sayang di beberapa spot foto favorit masih banyak sampah botol plastik pengunjung.",
                "Udara sejuk dan hutan pinusnya asri banget, beneran bikin pikiran segar lagi.",
                "Jalur trekking menuju air terjun terawat dengan baik dan pemandangannya memanjakan mata.",
                "Pantai agak keruh pas musim hujan karena banyak ranting kayu terbawa arus dari sungai.",
                "Spot gardu pandang tertata rapi dan aman untuk anak-anak menikmati pemandangan lembah.",
                "Suasana pagi hari tenang banget, suara ombak dan burung bikin lupa penat kerja.",
                "Banyak coretan vandalisme di batu besar sekitar kawah, merusak keindahan alam.",
                "Area berkemah rumputnya rata dan pemandangan bintang di malam hari sangat jelas.",
                "Jembatan gantung di atas sungai jadi daya tarik keren dan konstruksinya terasa kokoh.",
                "Hutan mangrove terawat rapi dengan jalur kayu yang panjang buat jalan santai sore.",
            ],
        ),
        (
            "Tiket & Harga Warung",
            [
                "Harga tiket masuk ramah di kantong dan sudah termasuk asuransi pengunjung.",
                "Di dalam area wisata banyak pungutan tiket tambahan per spot foto, bikin males.",
                "Warung makan di pinggir pantai harganya wajar dan ikan bakarnya segar banget.",
                "Harga minuman dingin dan mie instan di puncak digetok tiga kali lipat tanpa daftar harga.",
                "Pembelian tiket masuk sudah bisa pakai QRIS jadi tidak ribet cari uang kembalian.",
                "Sewa tikar dan pelampung harganya transparan sesuai papan tarif dari pengelola desa.",
                "Parkir mobil ditarik biaya ganda di gerbang luar dan area dalam, kurang tertib.",
                "Paket sewa perahu keliling pulau terjangkau kalau patungan bareng rombongan.",
                "Daftar harga makanan terpampang jelas di warung jadi wisatawan tidak takut kena getok.",
                "Biaya masuk akhir pekan naik lumayan mahal tapi fasilitasnya belum banyak berubah.",
                "Oleh-oleh khas daerah di kios warga kualitasnya bagus dan pedagangnya ramah.",
            ],
        ),
        (
            "Toilet, Mushola & Fasilitas",
            [
                "Kamar bilas dan toilet di dekat pantai bersih, air tawarnya mengalir deras.",
                "Toilet umum di pos pendakian bau parah dan banyak pintu yang kuncinya rusak.",
                "Mushola kayu di area istirahat bersih, mukena wangi, dan air wudhunya segar dingin.",
                "Gazebo istirahat banyak yang atapnya bocor dan kayunya mulai lapuk.",
                "Tempat sampah tersedia di setiap 50 meter jalur wisata, memudahkan pengunjung buang sampah.",
                "Tidak ada ruang ganti khusus yang layak setelah main air di pantai.",
                "Area duduk santai dan warung kopi di pinggir tebing tertata estetik tanpa merusak alam.",
                "Papan peringatan bahaya ombak besar dan batas aman berenang terpasang jelas.",
                "Penerangan lampu di jalur pulang dari air terjun kurang memadai kalau sudah sore.",
                "Petugas pengelola desa wisata ramah menyambut tamu dan siap bantu arahkan jalur.",
                "Kamar mandi bayar 5 ribu tapi lantainya berlumpur dan gak ada gantungan baju.",
            ],
        ),
        (
            "Akses Jalan & Parkir",
            [
                "Jalan menuju lokasi sudah diaspal mulus, mobil keluarga kecil bisa naik tanpa masalah.",
                "Tanjakan terakhir sebelum gerbang wisata rusak parah berbatu dan sempit buat papasan mobil.",
                "Area parkir luas dan terteduhi pohon, petugas parkir mengarahkan kendaraan dengan rapi.",
                "Penunjuk jalan dari jalan raya utama sangat minim, bikin sempat nyasar ikut Google Maps.",
                "Shuttle mobil lokal dari parkiran bawah ke titik puncak sangat membantu wisatawan lansia.",
                "Macet panjang di pintu keluar pas Minggu sore karena loket parkir cuma satu jalur.",
                "Jalur setapak menuju pantai sudah dipaving rapi jadi tidak licin saat gerimis.",
                "Parkiran motor terlalu jauh dari bibir pantai dan tidak ada peneduhnya.",
                "Akses jalan lebar dan aman dilewati bus pariwisata ukuran sedang.",
                "Beberapa titik rawan longsor di pinggir jalan belum ada pembatas pengaman.",
                "Sinyal seluler dan internet masih dapat lumayan stabil di area pos utama.",
            ],
        ),
    ]

    # 6. Logistik & Ekspedisi Pengiriman Paket (95 rows, SEMICOLON ';' delimiter!)
    logistik_specs = [
        (
            "Kecepatan Pengiriman",
            [
                "Pengiriman antar kota cuma butuh 2 hari sudah sampai depan rumah, super ngebut.",
                "Paket reguler nyangkut di gudang sortir kota tujuan sampai 5 hari gak gerak sama sekali.",
                "Layanan same day beneran tiba sebelum sore sesuai estimasi di aplikasi.",
                "Estimasi tiba tanggal 10 tapi baru diantar tanggal 15 tanpa pemberitahuan keterlambatan.",
                "Kirim barang ke luar pulau Jawa ternyata lebih cepat dari perkiraan, 3 hari mendarat aman.",
                "Paket express bayar lebih mahal tapi tibanya sama lamanya kayak layanan reguler biasa.",
                "Pengiriman saat promo tanggal kembar tetap lancar dan cuma telat sehari, masih wajar.",
                "Sudah seminggu status paket masih manifest di kota asal, sangat mengecewakan.",
                "Pick up paket dari rumah penjual dilakukan di hari yang sama jadi proses kirim cepat.",
                "Pengantaran ke daerah kabupaten ternyata cepat banget, gak perlu ambil sendiri ke agen.",
                "Paket sempat salah kirim ke gudang provinsi lain jadi muter-muter hampir sepuluh hari.",
                "Pengiriman dokumen penting tepat waktu sebelum jam 12 siang, sangat bisa diandalkan.",
                "Jadwal pengantaran kurir ke alamat kantor selalu datang malam pas kantor sudah tutup.",
                "Kecepatan transit antar hub kota besar stabil dan jarang meleset dari estimasi.",
                "Layanan kargo berat sampai dalam 4 hari padahal jaraknya lintas pulau, mantap.",
                "Paket tertahan berhari-hari di gudang transit tanpa ada kejelasan alasan operasional.",
                "Proses sortir di hub utama sekarang jauh lebih cepat dibanding tahun sebelumnya.",
                "Pengiriman makanan beku pakai layanan kilat sampai masih dingin beku sempurna.",
                "Sudah dua hari status sedang diantar kurir tapi paket belum juga datang ke rumah.",
                "Pengiriman balik retur barang ke penjual berjalan mulus dan cepat terkonfirmasi.",
                "Durasi kirim dalam satu provinsi rata-rata cuma 24 jam sudah diterima.",
                "Layanan hemat memang lebih lama tapi masih dalam batas estimasi yang dijanjikan.",
                "Paket mendadak dikembalikan ke pengirim padahal penerima selalu ada di rumah.",
                "Performa pengiriman akhir pekan tetap jalan, hari Minggu pun kurir tetap mengantar.",
            ],
        ),
        (
            "Kondisi Paket & Packing",
            [
                "Kardus paket mulus tidak penyok sedikit pun, barang elektronik di dalamnya aman total.",
                "Paket datang dalam kondisi kardus basah kuyup kena hujan dan sobek di bagian pojok.",
                "Layanan packing kayu dari agen sangat rapi dan kuat untuk kirim barang pecah belah.",
                "Stiker fragile sudah ditempel besar tapi dus tetap penyok parah kayak tertindih barang berat.",
                "Segel lakban utuh dan paket diterima dalam keadaan kering serta bersih.",
                "Botol cairan di dalam paket pecah dan merembes karena penanganan di gudang terlalu kasar.",
                "Kirim paket kargo berisi perabotan sampai dengan kondisi utuh tanpa lecet berarti.",
                "Plastik pembungkus paket robek terbuka sedikit di pinggir, bikin khawatir isi kurang.",
                "Barang belanjaan aman sentosa dan tidak ada tanda-tanda dilempar atau dibanting.",
                "Kotak sepatu penyok habis padahal sudah dibungkus bubble wrap tebal oleh penjual.",
                "Petugas agen membantu menimbang ulang dan menyarankan packing aman untuk barang kaca.",
                "Paket buku sampai rapi dengan sudut yang masih tajam tidak tertekuk.",
                "Isi paket rusak berat saat tiba dan proses klaim asuransi pengirimannya berbelit-belit.",
                "Kualitas penanganan paket selama transit jauh lebih baik dari ekspedisi sebelah.",
                "Ada bekas tumpahan oli di bagian luar kardus paket, untung bagian dalam aman.",
                "Paket pakaian dibungkus rapi dan tidak bau apek saat diterima.",
                "Kardus penyok ringan di tepi tapi barang di dalam masih berfungsi normal.",
                "Label resi tercetak jelas dan tidak luntur meskipun sempat terkena gerimis.",
                "Penanganan barang mudah pecah masih perlu ditingkatkan di titik bongkar muat.",
                "Asuransi pengiriman langsung mengganti penuh barang yang rusak setelah bukti video dikirim.",
                "Paket makanan ringan tidak remuk sama sekali saat sampai di alamat tujuan.",
                "Kardus luar terbuka paksa seperti sempat diperiksa tanpa segel ulang yang rapi.",
                "Berat dan dimensi paket diukur jujur sesuai timbangan digital di gerai.",
                "Kondisi fisik paket selalu terjaga tiap kali kirim stok dagangan ke pelanggan.",
            ],
        ),
        (
            "Kurir & Layanan Antar",
            [
                "Kurirnya sopan banget, selalu chat WhatsApp dulu sebelum antar dan titip di tempat aman.",
                "Kurir langsung lempar paket lewat pagar tanpa ketuk pintu atau telepon penerima.",
                "Mas kurir sabar menunggu saat saya sedang di belakang rumah dan menyerahkan paket dengan ramah.",
                "Status tertulis diterima oleh pemilik padahal paket ditaruh begitu saja di depan gerbang.",
                "Kurir membantu angkat paket kargo besar sampai teras rumah, pelayanannya top.",
                "Nomor telepon kurir yang tertera di aplikasi tidak pernah bisa dihubungi.",
                "Foto bukti penerimaan paket jelas menampilkan lokasi dan orang yang menerima.",
                "Kurir marah-marah gak sabaran waktu penerima minta waktu cek kondisi paket COD.",
                "Penjemputan paket ke toko rutin tepat waktu setiap sore, sangat membantu seller online.",
                "Kurir jujur mengembalikan uang kembalian COD sampai recehan tanpa diminta.",
                "Kurir mengubah status alamat tidak ditemukan padahal rumah di pinggir jalan besar.",
                "Petugas gerai drop off ramah, cekatan scan resi, dan antreannya tidak pernah lama.",
                "Kurir tetap mengantar paket dengan jas hujan rapi meskipun cuaca lagi deras.",
                "Komunikasi kurir sangat baik, langsung konfirmasi kalau sedang menuju lokasi.",
                "Kurir menandai penerima menolak paket secara sepihak tanpa pernah datang ke rumah.",
                "Pelayanan gerai cabang dekat rumah buka sampai malam jadi gampang kirim paket habis kerja.",
                "Kurir hafal alamat pelanggan tetap di komplek jadi paket jarang salah rumah.",
                "Kurir meminta biaya parkir tambahan yang tidak resmi saat mengantar paket reguler.",
                "Foto bukti pengiriman cuma gambar gelap buram jadi bingung paket ditaruh di mana.",
                "Sikap kurir profesional dan selalu konfirmasi nama penerima sebelum serah terima.",
                "Kurir bersedia antar ulang besok paginya saat penerima sedang tidak di tempat.",
                "Agen pengiriman menolak paket pick up tanpa alasan jelas pas jam sibuk.",
                "Petugas kurir ramah dan langsung kirim foto posisi paket ditaruh di pos satpam.",
                "Layanan COD berjalan tertib dan kurir selalu membawa uang kembalian yang cukup.",
            ],
        ),
        (
            "Tracking, Resi & Ongkir",
            [
                "Pelacakan resi di web dan aplikasi update real time di setiap titik transit gudang.",
                "Status tracking tidak berubah selama 4 hari bikin penerima dan pengirim sama-sama cemas.",
                "Ongkos kirim reguler sangat bersaing dan sering ada potongan diskon untuk kirim banyak.",
                "Cek resi di aplikasi sering error loading terus saat malam hari.",
                "Kalkulator estimasi ongkir dan waktu tiba di situs web akurat sesuai tarif di gerai.",
                "Customer service lewat chat susah dihubungi dan cuma kasih jawaban bot soal paket telat.",
                "Notifikasi WhatsApp otomatis saat paket sedang dibawa kurir sangat membantu.",
                "Tarif kargo untuk paket di atas 10 kg jauh lebih hemat dibanding ekspedisi lain.",
                "Nomor resi baru bisa dilacak setelah lebih dari 12 jam paket diserahkan ke agen.",
                "Rincian nama kota transit dan jam pemindaian tampil detail di halaman lacak paket.",
                "Kenaikan tarif ongkir bulan ini terasa lumayan tinggi untuk pengiriman antar pulau.",
                "Fitur cetak label resi massal memudahkan operasional toko online setiap hari.",
                "Laporan paket hilang lewat call center lambat ditanggapi dan harus follow up berkali-kali.",
                "Estimasi berat volumetrik dijelaskan transparan sebelum transaksi pembayaran di kasir.",
                "Aplikasi mobile kadang tidak menampilkan foto bukti penerimaan yang diunggah kurir.",
                "Ongkir gratis ongkos jemput paket tanpa minimal jumlah kirim sangat membantu UMKM.",
                "Pencarian lokasi gerai terdekat di peta aplikasi akurat lengkap dengan jam buka.",
                "Riwayat pengiriman tersimpan rapi dan bisa dipakai buat klaim komplain dengan cepat.",
                "Informasi kontak gudang cabang tidak tersedia saat paket perlu diambil sendiri.",
                "Biaya asuransi pengiriman terjangkau dan cara klaimnya tertulis jelas di syarat layanan.",
                "Status resi langsung berubah terkirim begitu paket diserahkan ke tangan penerima.",
                "Sistem resi otomatis marketplace terhubung mulus tanpa perlu input manual di gerai.",
                "Tarif pengiriman ke wilayah timur Indonesia masih terlalu mahal untuk paket kecil.",
            ],
        ),
    ]

    datasets = [
        ("01_puskesmas_kesehatan_35rows.csv", 35, ",", ("id", "tanggal", "layanan", "ulasan"), puskesmas_specs, date(2026, 8, 1)),
        ("02_transportasi_umum_50rows.csv", 50, ",", ("id", "tanggal", "rute", "komentar"), transport_specs, date(2026, 8, 5)),
        ("03_kampus_akademik_65rows.csv", 65, ",", ("id", "tanggal", "fakultas", "feedback"), kampus_specs, date(2026, 8, 10)),
        ("04_bank_digital_fintech_80rows.csv", 80, ",", ("id", "tanggal", "fitur", "review"), fintech_specs, date(2026, 8, 15)),
        ("05_wisata_alam_45rows.csv", 45, ",", ("id", "tanggal", "destinasi", "ulasan"), wisata_specs, date(2026, 8, 20)),
        ("06_logistik_ekspedisi_95rows.csv", 95, ";", ("id", "tanggal", "layanan", "keluhan"), logistik_specs, date(2026, 8, 25)),
    ]

    for filename, count, delim, headers, specs, start_dt in datasets:
        rows = _build_unique_rows(specs, count, start_dt)
        out_path = OUT_DIR / filename
        with out_path.open("w", encoding="utf-8", newline="") as fh:
            writer = csv.writer(fh, delimiter=delim)
            writer.writerow(headers)
            writer.writerows(rows)
        print(f"Wrote {out_path.name}: {len(rows)} rows (delimiter={delim!r})")


if __name__ == "__main__":
    generate_all()
