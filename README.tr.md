<div align="center">

<img src="docs/icon.svg" width="88" alt="">

# Mobile Streamdeck

**iPhone’unu OBS Studio ve Windows için bir stream deck’e dönüştür.**

App Store yok, bulut yok, abonelik yok. Kendi Wi-Fi ağında çalışır.

[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-c1f875?labelColor=101113)](LICENSE)
![Node.js 22+](https://img.shields.io/badge/node-22%2B-c1f875?labelColor=101113)
![Windows](https://img.shields.io/badge/bilgisayar-Windows-c1f875?labelColor=101113)

[English](README.md) · **Türkçe**

<img src="docs/screens-tr.png" alt="Mobile Streamdeck’in telefondaki Yayın, Panel, Sahne ve Mikser sekmeleri">

</div>

## Özellikler

| | |
|---|---|
| **Yayın** | Yayını ve kaydı başlat, bitir, duraklat, dosyayı böl, klip kaydet. FPS, CPU ve kare kaybını gör |
| **Sahneler** | Geçiş, önizleme, stüdyo modu, geçiş efektleri. Kaynakları gizle, kilitle, sırala, konumlandır, filtrele |
| **Mikser** | Her OBS girişi için canlı gösterge, ses düzeyi, susturma, aygıt, izleme, ses izi, denge ve gecikme |
| **Panel** | Renkli, simgeli veya GIF’li özel tuşlar, birden fazla profil ve 12 adıma kadar makrolar |
| **PC sesi** | Her Windows uygulaması için ayrı ses, kayıtlı ses profilleri, MP3 ve WAV dosyaların için efekt paneli |
| **Müzik** | Spotify ve diğer oynatıcıları yönet. Spotify hesabını bağlayınca arama, listeler ve sıra |
| **Discord** | Mikrofonu ve kulaklığı aç veya kapat |
| **Kick** | Sohbeti oku ve yaz, moderasyon yap, başlık ve kategori değiştir, izleyici sayısını gör |
| **Windows** | Açık pencereler, uygulama kısayolları, CPU, RAM ve GPU kullanımı |

Arayüzün tamamı **Türkçe ve İngilizce** kullanılabilir.

## Hızlı başlangıç

Windows, [Node.js 22 veya üzeri](https://nodejs.org), OBS Studio 28 veya üzeri ve aynı Wi-Fi ağında bir iPhone gerekir.

```powershell
git clone https://github.com/SpanyDev/mobile-streamdeck.git
cd mobile-streamdeck
.\Start.cmd
```

1. OBS’de **Araçlar → WebSocket Sunucusu Ayarları** bölümünü aç. Sunucuyu ve kimlik doğrulamayı etkinleştir.
2. Mobile Streamdeck sistem tepsisinde bir simgeyle arka planda başlar ve tarayıcıda eşleştirme sayfası açılır. Sayfadaki QR kodunu iPhone’unla tara.
3. Sayfada görünen altı haneli kodu gir.
4. Uygulama gibi kullanmak için Safari’de **Paylaş → Ana Ekrana Ekle** seçeneğine dokun.

Sonraki açılışlarda Başlat menüsündeki **Mobile Streamdeck** kısayolunu kullan veya tepsi menüsünden **Windows açılınca başlat** seçeneğini aç. Eski konsol penceresini istersen `Start.cmd console` komutunu çalıştır.

Spotify kitaplığı ve Kick sohbetine yazmak için hesabını bir kez bağla: tepsi simgesine sağ tıklayıp **Hesap bağla** seçeneğini kullan. Ayrıntılar **[kullanım rehberinde](docs/REHBER.md)**.

## Güvenlik

- Sunucu yalnızca yerel ağından ve eşleştirilmiş cihazdan gelen istekleri kabul eder. Eşleştirme kodu tek kullanımlıktır ve 10 dakikada yenilenir.
- Spotify ve Kick bilgileri Windows DPAPI ile korunarak bilgisayarda kalır. OBS parolası telefona gönderilmez.
- Bağlantı şifrelenmemiş HTTP kullanır. Yalnızca güvendiğin ağlarda kullan ve modemde **8787 portunu yönlendirme**.

## Geliştirme

Node.js sunucusu, telefonda sade HTML, CSS ve JavaScript, Windows sesi ve medyası için PowerShell yardımcıları. Derleme adımı yok.

```powershell
npm ci
npm start
npm test
npx playwright install webkit
npm run test:ui
```

Testler sahte OBS ve Kick sunucuları kullanır, gerçek yayın başlatmaz.

Arayüz metinleri [`public/lang.js`](public/lang.js) dosyasında. Koda eklediğin Türkçe metni `tr('…')` içine al ve İngilizce karşılığını bu dosyaya yaz. Eksik çeviri varsa `npm test` başarısız olur.

Türkçe veya İngilizce issue ve pull request açabilirsin.

## Lisans

[MIT](LICENSE). Simgeler [Lucide](https://lucide.dev), ses desteği [NAudio](https://github.com/naudio/NAudio).

Mobile Streamdeck bağımsız bir projedir. Elgato, OBS, Spotify, Discord veya Kick ile bağlantısı yoktur. Stream Deck, Corsair’in (Elgato) ticari markasıdır.
