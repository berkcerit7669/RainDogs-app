# RainDogs v1.0 güvenlik ve yayın denetimi — 23 Aralık 2026

Mevcut uygulama korunarak yapılan bakım sürümüdür; sıfırdan yazım veya tasarım/hiyerarşi değişikliği yapılmadı. İnceleme başlangıcı `74b0e96`; uzak KM düzeltmeleri fast-forward ile `51b64ce` üzerinden korundu.

## Düzeltilen bulgular

- KM: Charter yöneticisi kendi Charter’ındaki talepleri yönetebilir; sıradan üye başka üyenin kaydını değiştiremez veya kendi KM’sini onaylayamaz. Dört tam National rolün ve uygulama admininin kapsamı korunur. Tam sayı/1–3000 sınırı, açık boolean karar ve eşzamanlı değişiklik denetimi uygulanır.
- KM ekranı API başarılı olmadan başarı göstermez; çift tıklama birleştirilir, başarısız istekte kayıt beklemede kalır. Kanıt notu hydration’da korunur; onay kartındaki kullanıcı metni HTML olarak çalıştırılmaz.
- `finalize_event_attendance(uuid,uuid)` istemciden başka aktör kimliğiyle çağrılamaz. Yalnızca service role erişebilir; SQL içinde aktif üyelik ve rol/kapsam tekrar denetlenir.
- Yoklama kesinleştirme aynı etkinlikte kilitlenir; ikinci çağrı ek KM üretmez, kapanmış yoklama değiştirilemez. Profil silme için `marked_by` FK temizliği engellenmez.
- İçerik güncellemesi yeni payload kadar mevcut kaydın sahibi ve kapsamını da doğrular. Charter değiştirerek başka Charter kaydını ele geçirme engellenir. Ortak etkinlik yerel yöneticiden onay akışı gerektirir.
- İçerik onayı, yayın, ortak Charter ilişkileri ve audit kaydı tek SQL transaction içindedir. Tekrarlanan onay ikinci içerik üretmez. National Secretary’nin kendi yayın talebini onaylamama kuralı korunur.
- Browser doğrudan public tablolara yazamaz; yalnızca oturum doğrulama için profiles/charters okuması kalır. Operasyonlar kimlik/yetki doğrulayan Edge gateway’den geçer; RLS açık kalır.
- Charter yöneticisine diğer Charterların acil durum bilgileri gönderilmez. Etkinlik okuma kayıtları görünür etkinliklerle sınırlanır.
- GET ile mutasyon ve null/geçersiz JSON reddedilir. Başvuru onayında President/National atamaları National onayı gerektirir.
- Kayıt uç noktası hız sınırlamasına alınır. Nick/isim aramalarında LIKE jokerleri literal olarak işlenir.
- Push URL’leri bilinen HTTPS push sağlayıcılarıyla sınırlanır; keyfi sunuculara istek gönderilmez.
- Veri çağrıları ortak, oturum yenileyen transport kullanır; eşzamanlı refresh birleştirilir.
- Service worker yabancı origin/API isteklerine HTML fallback döndürmez. Cache sürümü ve değişen script URL’leri yenilendi. `_headers` görsel/CSP politikası HTML ile uyumlandı; sürümsüz statik dosyalar için kalıcı immutable cache kaldırıldı.

## Doğrulama ve kapsam

- `npm test`: 122 başarılı test. Gerçek Edge handler’ı, taklit Supabase transport ile yürütülür; KM rol matrisi, eşzamanlı değişiklik, içerik sahipliği, özel veri kapsamı, push hedefleri ve tüm action dallarında pasif hesap engeli sınanır. Bu sayı 122 farklı gerçek cihaz senaryosu anlamına gelmez.
- `npm run check`: inline/client JavaScript ve beş Edge Function TypeScript ayrıştırması, zorunlu varlıklar ve istemci sır kontrolleri başarılı.
- `git diff --check`: başarılı.
- SQL testleri (`tests/sql/`): gerçek şemada BEGIN/ROLLBACK ile çalıştırıldı. Yetkisiz RPC, yinelenen KM, kapanmış yoklama, atomik içerik yayını ve yinelenen karar sınandı. Test kayıtları commit edilmedi.
- Modül inceleme kapsamı: auth/kayıt/kurtarma, üyelik/roller, Charter/National içerik, etkinlik/katılım/yoklama, KM, kulüp evi, finans/disiplin, kurul, arşiv/medya, yardım/bildirim/push, kültür, rozet/geçmiş ve hesap kapatma.

## Yedek ve geri dönüş

Depo dışı yedek: `/Users/isikayberkcerit/Documents/RainDogs_Backups/2026-12-23-v1/`.

- `repository.bundle`, `worktree.tar.gz`: başlangıç Git geçmişi ve çalışma ağacı.
- `database.dump`: pg_dump custom format, 567888 byte; pg_restore katalog okuması başarılı, 923 katalog satırı.
- `deployed/`: yayın öncesi beş canlı Edge Function kaynağı.
- Dizin 0700, dosyalar diğer kullanıcıların erişimine kapalı. Ayrı bir şifreli/off-site kopya henüz yok; geçici bağlantı planı hassas bilgi içerdiğinden paylaşılmamalıdır.
- Veritabanı arşivi Storage nesnelerinin metadata’sını içerir; Storage dosya baytlarının ayrı yedeği alınmadı.
- Tam `pg_restore` ile izole bir sunucuya geri yükleme tatbikatı yapılmadı; arşiv okunabilirliği geri yükleme tatbikatının yerine geçmez.
- Geri dönüşte kaynak bundle/canlı function yedeğini kullanın. Güvenlik migration’larının izinlerini körlemesine geri açmayın; veri kurtarmayı izole projeye yapın. 028–030 tabloları topluca silmez veya gerçek üyeleri güncellemez.

## Tamamlanmamış üretim kabulü

- Fiziksel iPhone/Safari ve Android/Chrome testi, gerçek rol hesaplarıyla tüm UI iş akışlarının uçtan uca kabulü tamamlanmadı.
- Gerçek SMTP teslimi, push teslimi ve parola kurtarma cihaz testi yapılmadı. Sentetik `@accounts.raindogs.local` hesapları e-posta ile kurtarılamaz.
- Security Advisor’daki RLS yardımcı SECURITY DEFINER fonksiyonları doğrudan çağrılabilen boolean okuyuculardır; bu uyarılar ayrıca değerlendirilmelidir. Yazma yapan attendance RPC izni kapatılmıştır.
- Leaked Password Protection üretimde kapalı bulundu. MFA/CAPTCHA ve SMTP sağlayıcı ayarları bu kod değişikliğiyle zorunlu kılınmadı.
- GitHub Pages `_headers` dosyasını uygulamaz; gerçek HTTP güvenlik başlıkları destekleyen bir hosting/CDN yapılandırması ayrıca gerekir. HTML meta CSP mevcuttur, legacy inline script’ler nedeniyle `unsafe-inline` hâlâ vardır.
- KVKK/hukuki kabul, off-site yedekleme, izleme/uyarılar ve tüm cihaz kabulü yapılmadan bu rapor tam production kabul sertifikası değildir.

Canlı dağıtım ve yayın sonrası doğrulama sonuçları aşağıda ayrıca kaydedilir.

## Canlı backend sonucu

- `028_km_proof`, `029_gateway_and_attendance_hardening`, `030_atomic_content_approval` uygulandı.
- Beş Edge Function API üzerinden başarıyla deploy edildi.
- `node scripts/smoke.mjs`: beş canlı uç noktada yetkisiz/geçersiz istek kontrolleri başarılı; gerçek üye oturumuyla uçtan uca test değildir.
- Yayın sonrası 17 profil, 7 Charter, 4 KM, 1 yoklama kaydının sıralı içerik parmak izleri yayın öncesiyle birebir aynı.
- `client_finalize=false`, `client_approval=false`, RLS kapalı public tablo sayısı `0`.

## Canlı ön yüz sonucu ve erişim engeli

- Kod commit’i: `9de7ab4` (`main` dalına gönderildi).
- GitHub [Quality](https://github.com/berkcerit7669/RainDogs-app/actions/runs/51209104777) ve [Pages deployment](https://github.com/berkcerit7669/RainDogs-app/actions/runs/51209101743) başarılı.
- [Canlı site](https://berkcerit7669.github.io/RainDogs-app/) HTTP 200; HTML `supabase-data.js?v=113` / `supabase-auth.js?v=88`, canlı data script’i `pendingKmDecisions`, service worker `raindogs-shell-v75` içeriyor.
- Görsel tarayıcı denemesi `The browser access host is unavailable` hatası verdi. Bu nedenle görsel/etkileşimli tarayıcı kabulü yapılmış sayılmaz.
- Yayın sonrası Security Advisor: 5 boolean RLS yardımcı fonksiyonu uyarısı ve 1 kapalı leaked-password-protection uyarısı; yazma yapan iki RPC istemciye kapalı.
