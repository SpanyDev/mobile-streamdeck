# Mobile Streamdeck kullanım rehberi

[English](GUIDE.md) · [Proje sayfası](../README.tr.md)

## İlk bağlantı

1. Bilgisayarı ve iPhone’u güvendiğin aynı Wi-Fi ağına bağla.
2. Windows’ta **Start.cmd** dosyasına çift tıkla. İlk kurulumda bağımlılıklar eksikse npm bunları indirir. Mobile Streamdeck sonra sistem tepsisinde bir simgeyle arka planda çalışır ve Başlat menüsüne **Mobile Streamdeck** kısayolunu ekler.
3. Tarayıcıda eşleştirme sayfası açılır. Sayfadaki QR kodunu iPhone kamerasıyla tara veya adresi Safari’ye yaz. Sayfayı tekrar açmak için tepsi simgesine tıkla.
4. Ana ekrandan kullanmak için Safari’de **Paylaş → Ana Ekrana Ekle** seçeneğini kullan. Görünüyorsa **Web Uygulaması Olarak Aç** ayarını etkinleştir. Simgeyi açıp bilgisayarda görünen altı haneli kodu gir.
5. **Bilgisayar** sekmesinden ses ve medya tuşlarını, masaüstünü gösterme kısayolunu ve OBS’yi açma düğmesini kullanabilirsin.

## Kişisel panel

- **Panel → Tuşlar → Düzenle** ile profil ekle, kopyala, yeniden adlandır veya sil. Tuşa **Profil aç** işlemi atayarak başka bir tuş sayfasına geçebilirsin. 2–5 sütun seçebilir ve tuşları sürükleyebilirsin. Özel tuş görseli için en çok 250 KB boyutunda PNG, JPG, GIF veya WebP seç. Profiller ve görseller telefonun tarayıcısında bu bilgisayar adresine bağlı olarak saklanır.
- **Tuş ekle** ile ad, simge ve renk seç. İşlem listesinden her komut için **Adım ekle** seçeneğine dokun. Örneğin bir mola tuşuna önce **Tüm mikrofonları sustur**, sonra mevcut mola sahnen, ardından **Efekt** ekleyebilirsin. Bekleme adımlarıyla geri sayım yapabilirsin. En çok 12 adım desteklenir. Sahne komutları doğrudan programı değiştirir. Yayın başlatma, bitirme ve kayıt durdurma işlemleri için makro başlamadan önce onay istenir.
- **Durdur** kalan adımları iptal eder. Sekme değiştirmek, uygulamayı arka plana almak veya bir adımın başarısız olması da makroyu durdurur. Tamamlanmış komutlar geri alınmaz. Yeniden adlandırılan kaynaklar için tuşu tekrar düzenle.
- **Panel → PC mikseri** Windows ses oturumlarını çıkış aygıtına göre gösterir. Örneğin Discord’un Sonar Chat ve Gaming çıkışları ayrı ayarlanabilir. Aynı uygulamanın aynı aygıttaki oturumları birlikte ayarlanır. Sürgüyü bıraktığında işlem uygulanır. Üstte CPU ve RAM kullanımı, desteklenen NVIDIA sistemlerinde GPU yükü ve sıcaklığı görünür.
- **Panel → Efektler** üzerinden dört hazır sesi kullan. Kendi WAV veya MP3 dosyanı bilgisayardaki `effects` klasörüne koyup Panel sekmesini yeniden aç. Her efektin sesini ayrı ayarla. Yeni efekt eskisini durdurur. Ses Windows’un varsayılan çıkışına gider. Yayına ulaşması için o çıkışın OBS tarafından yakalanması gerekir.
- Discord mikrofon ve kulaklık tuşları sırasıyla F13 ve F14 gönderir. Discord tuş atamalarında bu tuşları ilgili eylemlerle eşleştir. Atama ekranında telefonundaki tuşa basarak kaydedebilirsin.
- Arayüz telefonun diline göre Türkçe veya İngilizce açılır. **Ayarlar → Dil / Language** ile değiştir. Tepsi simgesi ve eşleştirme sayfası Windows dilini kullanır. `STREAMDECK_LANG=tr` veya `STREAMDECK_LANG=en` ortam değişkeni bunu geçersiz kılar.
- Windows ses desteği için ilk başlatmada NAudio 1.10.0 paketi NuGet üzerinden indirilir ve SHA-256 özeti kontrol edilir. İnternet kesikse daha sonra **Start.cmd** dosyasını tekrar çalıştır.

**Sahne → Görüntü al → Canlı önizleme başlat** ile görüntüyü yaklaşık saniyede bir yenileyebilirsin. Önizlemeyi kapatınca yenileme durur. Kilidi açık bir kaynak adına dokunduğunda X/Y konumunu ve OBS’nin izin verdiği durumlarda yatay ve dikey ölçeğini değiştirebilirsin.

**PC mikseri → Ses profilleri** ile o anda görünen uygulamaların ses seviyelerini ve sessiz durumlarını kaydet. Geri yüklerken sadece aynı çıkışta çalışan eşleşen uygulamalar değişir. **Efektler** bölümündeki çıkış menüsünden örneğin Sonar Media seçebilirsin. Buradan 8 MB’a kadar MP3 veya WAV dosyası da ekleyebilirsin. Aynı adlı dosya korunur.

**Ayarlar → Mola sahnesi** ile ekran ve kamera görüntüsü içermeyen bir sahne seç. Yayın sekmesindeki mola tuşu doğrudan bu sahneye geçer ve OBS’nin mikrofon olarak tanıdığı girişleri susturur. Discord ve sistem seslerini değiştirmez. Dönüşte mikrofonları kendin aç. Mikrofon ve kaynak ayrıntılarında desteklenen kazanç, kompresör, sınırlayıcı ve gürültü kapısı filtrelerinin sayısal alanlarını ayrı ayrı uygulayabilirsin.

**Bilgisayar → Açık pencereler** ile uygun uygulamaları öne alabilir, küçültebilir veya onayla kapatma isteği gönderebilirsin. Windows odak değişimini engelleyebilir. Kaydedilmemiş dosyalar için bilgisayarda onay gerekebilir.

## Spotify ve diğer medya uygulamaları

Windows’ta Spotify’da bir parça başlat. Telefonda **Bilgisayar** sekmesinin üstündeki listeden oynatıcıyı seç. İlk açılışta Spotify önceliklidir. Şarkı adı, sanatçı ve süre otomatik güncellenir. Oynatıcı destekliyorsa parçayı duraklatabilir, sonraki veya önceki parçaya geçebilir, süre çubuğundan sarabilir, karışık çalmayı ve tekrarı değiştirebilirsin.

Temel oynatıcı Windows medya oturumlarını kullanır. Aynı uygulamada birden fazla oturum varsa yanlış oynatıcıyı kontrol etmemek için komutlar devre dışı kalır. **Genel medya tuşları** Windows’un seçtiği oynatıcıyı, **Sistem sesi** tüm bilgisayarı etkiler.

Şarkı arama, kitaplığa kaydetme, çalma listeleri ve sıra için isteğe bağlı Spotify bağlantısını kur.

1. [Spotify geliştirici panelinde](https://developer.spotify.com/dashboard) Web API uygulaması oluştur. Redirect URI olarak tam olarak `http://127.0.0.1:8790/callback` ekle.
2. Tepsi simgesine sağ tıklayıp **Hesap bağla → Spotify** seçeneğini seç. [Spotify bağlantı ekranı](http://127.0.0.1:8790) tarayıcıda açılır. Client ID değerini gir ve Spotify’da yetkilendir. Client Secret gerekmez. Belirteçler Windows DPAPI ile korunarak `%LOCALAPPDATA%\MobileStreamdeck\spotify.dat` konumuna yazılır.
3. Spotify’da bilgisayarı oynatma aygıtı olarak seç. **Bilgisayar → Şarkı ara, listeler ve sıra** ekranında gösterilen çıkışı kontrol et. Oynatma ve sıraya ekleme o Spotify Connect aygıtını hedefler. Premium ve uygulama erişimi gerekebilir. Spotify erişimini iptal etmek için bağlı uygulamalarından yetkiyi kaldır.

## OBS Studio

1. OBS Studio’da **Araçlar → WebSocket Sunucusu Ayarları** menüsünü aç. Bazı Türkçe sürümlerde “WebSocket Suncusu Ayarları” olarak görünebilir.
2. **WebSocket sunucuyu etkinleştir** ve **Kimlik Doğrulamasını Etkinleştir** kutularını işaretle. Ayarları uygula. OBS’nin ürettiği parolayı telefona yazmana gerek yok.
3. Telefonda **Yayın** sekmesine geç. OBS arka planda veya sistem tepsisinde çalışabilir. Mobile Streamdeck sahneleri ve ses kaynaklarını otomatik alır.

## Yayın sırasında

- **Yayın** sekmesi yayın ve kayıt sürelerini, FPS, işlemci kullanımı, boş disk alanı ve atlanan kare sayısını gösterir. Yayını başlatmak, yayını bitirmek ve kaydı durdurmak onay gerektirir. Kayıt başlayınca duraklatma, devam etme ve dosyayı bölme düğmeleri açılır. OBS’nin kayıt biçimi ve kodlayıcısı bazı işlemleri desteklemeyebilir.
- **Hızlı ses** düğmeleri tek dokunuşla kanalı susturur veya açar. Kırmızı simge sessiz, yeşil simge açık demektir. **Yayın** sekmesindeki sahne tuşları stüdyo modu kapalıyken doğrudan yayını değiştirir. Stüdyo modunda önce önizlemeye geçer, ardından **Programa al** ile geçişi uygularsın.
- **Sahne** sekmesindeki listeden seçim yapmak sadece düzenlenecek sahneyi belirler. **Görüntü al** o sahnenin tek karesini telefonda gösterir. Görüntü diske kaydedilmez. Göz simgesi görünürlüğü, kilit simgesi kilidi değiştirir. Kaynak adına dokunarak sıralamayı ve filtreleri yönetebilirsin. Tarayıcı kaynaklarını yenileyebilir, desteklenen medya kaynaklarını oynatabilir veya durdurabilirsin. Programdaki bir kaynağa yaptığın değişiklik anında yayına yansıyabilir. Aynı kaynak başka sahnelerde de kullanılıyorsa filtre ve ses değişiklikleri oralarda da geçerlidir.
- **Mikser** sekmesinde ses düzeyi sürgüsünü bıraktığında değişiklik uygulanır. En sol konum sesi sıfırlar. Ses göstergeleri sinyal seviyesini gösterir. Kaynağın sağındaki ayar düğmesinden aygıtı, ses izlemeyi, 1–6 numaralı izleri, sağ-sol dengesini, gecikmeyi ve filtreleri düzenleyebilirsin. OBS sadece desteklenen seçenekleri sunar. **Sadece izle** seçimi kaynağın program çıkışını kapatır.
- **Yayın araçları** bölümündeki klip kaydetme seçeneği için önce OBS ayarlarında tekrar tamponunu etkinleştir. Ardından telefonda tamponu başlat. Sanal kamera düğmesi de OBS desteklediğinde görünür.

Yayın platformunu ve kayıt hedefini OBS’de ayarla. Canlı yayından önce kısa bir yerel kayıtla deneme yap. OBS’deki ses düğmeleri yayın miksini, Bilgisayar sekmesindekiler Windows’un sistem sesini kontrol eder.

## Kick

Sohbeti okumak için **Kick → Kanal adı gir** yolunu kullan. Sadece kanal adını yaz. Mobile Streamdeck [Kick’in sohbet penceresini](https://help.kick.com/en/articles/7978574-how-to-create-a-kick-chat-dock-in-obs) yükler. Tarayıcı gömülü içeriği engellerse **Sohbeti Kick’te aç** bağlantısını kullan. Kick özellikleri internet gerektirir.

Kendi kanalına mesaj göndermek, başlık değiştirmek ve moderasyon yapmak için bir defa bilgisayardan yetkilendir.

1. [Kick geliştirici ayarlarında](https://kick.com/settings/developer) bir uygulama oluştur. Yönlendirme adresine tam olarak `http://localhost:8789/callback` yaz. Webhook veya modem portu açman gerekmez.
2. Tepsi simgesine sağ tıklayıp **Hesap bağla → Kick** seçeneğini seç. [Yerel bağlantı ekranı](http://localhost:8789) tarayıcıda açılır ve 10 dakika boyunca kullanılabilir.
3. Client ID ve Client Secret değerlerini bu yerel forma gir. Kick hesabınla erişimi onayla. İstenen izinler `channel:read`, `channel:write`, `chat:write`, `moderation:ban` ve `moderation:chat_message:manage`. Uygulama bilgileri ve belirteçler Windows DPAPI ile korunarak `%LOCALAPPDATA%\MobileStreamdeck\kick.dat` içinde tutulur. Telefona aktarılmaz.
4. Tepsi menüsünden **Yeniden başlat** seçeneğini seç. **Kick** sekmesi yetkilendirdiğin kanalı kullanır. Mesaj, başlık ve moderasyon işlemlerini göndermeden önce kontrol edip onayla.

Moderasyon için hedefin Kick kanal adını yaz. 1, 5, 10 veya 60 dakikalık susturma, kalıcı yasaklama ve yasak kaldırma seçenekleri var. Tek bir mesajı silmek için Kick mesaj kimliğini (UUID) girmen gerekir. Gömülü sohbetten bir mesaja dokunarak kimlik alınamaz. Erişimi kaldırmak için Kick’te uygulama yetkisini iptal et ve Mobile Streamdeck kapalıyken yerel oturum dosyasını sil.

Bağlı hesapta izleyici sayısı, başlık ve kategori yaklaşık 30 saniyede bir yenilenir. **Kategori değiştir** ile en az üç karakter girip arama sonucunu onayla. **Hazır mesajlar** seçilen metni taslağa koyar. Gönderim için ayrıca onay gerekir.

## Bağlantı ve gizlilik

- Yerel sunucu seçilen ağ kartının özel IPv4 adresinde TCP 8787 portunu dinler. Aynı alt ağdan gelen isteklere izin verir. HTTP bağlantısı şifrelenmez. Yalnızca güvendiğin ağlarda kullan, modemde port yönlendirme açma. Eşleştirme sayfasını yayın görüntüsünün dışında tut. Bu sayfa yalnızca Mobile Streamdeck’i çalıştıran bilgisayarda açılır.
- Kod tek kullanımlıktır ve 10 dakikada bir yenilenir. Yeni eşleştirme önceki cihazın erişimini keser. Normal oturum 24 saat veya sunucu kapanana kadar sürer. **Bu cihazı 30 gün hatırla** seçilirse bilgisayara oturum anahtarının özeti yazılır. Aynı tarayıcı aynı adreste sunucu yeniden açıldığında tekrar bağlanabilir. Ortak ağlarda kullanma. Ayarlardaki ekranı açık tutma seçeneği yalnızca tarayıcı desteklediğinde çalışır.
- Windows ile birlikte başlatmak için tepsi menüsünden **Windows açılınca başlat** seçeneğini aç. Bu, kullanıcı oturumu açıldığında sunucuyu da açar. Seçenek kapalıyken başlangıç ayarlarına dokunulmaz.
- Oturumu bitirmek için telefonda **Ayarlar → Eşleştirmeyi kaldır** düğmesini kullan. Sunucuyu durdurmak için tepsi simgesine sağ tıklayıp **Çıkış** seç. Eşleştirme sayfasındaki **Eşleşmeyi kaldır** düğmesi de telefonun bağlantısını kapatır.
- OBS parolası oturum açmış Windows kullanıcısının yerel OBS ayarlarından okunur ve yalnızca bilgisayardaki OBS bağlantısı için kullanılır. Mobile Streamdeck OBS ayarlarını değiştirmez.
- Sayfa açılmazsa eşleştirme sayfasındaki güncel adresi, misafir ağı izolasyonunu ve Windows Güvenlik Duvarı’nda Node.js için yerel ağ erişimini kontrol et. Bilgisayarın IP adresi değiştiyse mevcut ana ekran kısayolunu güncelle.
- OBS bağlanmazsa aynı Windows hesabında çalıştığını, WebSocket sunucusunu ve parolayı kontrol et. Gerekirse OBS’yi kapatıp tekrar aç.

