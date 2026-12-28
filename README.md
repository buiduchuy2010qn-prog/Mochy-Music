<div align="center">

<img src="assets/github-banner.png" width="100%" alt="Mochy Music Banner" />

# Mochy Music — Bản Việt Hóa Toàn Diện (Android • Windows • Linux)

**Ứng dụng nghe nhạc mã nguồn mở hiện đại, không quảng cáo dành cho Android (`.apk`), Windows (`.exe`) và Linux (`.AppImage` / `.deb`) — tích hợp Studio Audio Lab DSP, Lossless FLAC `libFLAC 1.5.0`, USB DAC Audio Pass, hệ sinh thái Module mở rộng, Mochy Cloud và cập nhật tự động (OTA) bởi [Đức Huy (@buiduchuy2010qn-prog)](https://github.com/buiduchuy2010qn-prog).**

<p align="center">
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/latest"><img src="https://img.shields.io/github/v/release/buiduchuy2010qn-prog/Mochy-Music?style=for-the-badge&label=PHI%C3%8AN%20B%E1%BA%A2N%20M%E1%BB%9AI%20NH%E1%BA%A4T&color=2ee59d" alt="Latest Release"></a>
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases"><img src="https://img.shields.io/github/downloads/buiduchuy2010qn-prog/Mochy-Music/total?style=for-the-badge&label=L%C6%AF%E1%BB%A2T%20T%E1%BA%A2I&color=1db954" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/N%E1%BB%80N%20T%E1%BA%A2NG-ANDROID%20%7C%20WINDOWS%20%7C%20LINUX-00b894?style=for-the-badge" alt="Platforms">
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/blob/main/LICENSE"><img src="https://img.shields.io/badge/GI%E1%BA%A4Y%20PH%C3%89P-GPL--3.0-blue?style=for-the-badge" alt="License GPL-3.0"></a>
</p>

</div>

---

## 📊 Trạng Thái Hiện Tại Của Kho Mã Nguồn (Cập nhật: 28/12/2026)

| Hạng mục / Nền tảng | Phiên bản mới nhất | Trạng thái | Chi tiết kỹ thuật & Đóng gói |
| :--- | :--- | :--- | :--- |
| 📱 **Android (`app/`)** | **`v12.4.1 (build#1312)`** | 🟢 Ổn định | Android 7.0+ (`minSdk 24`, `targetSdk 37`), Jetpack Compose + Media3, NDK `libmochyflac.so` (`libFLAC 1.5.0`) & `libmochypass.so`, hai bản `arm64` & `universal` (32/64-bit), hỗ trợ cài đè OTA |
| 🪟 **Windows (`desktop/`)** | **`v12.3.6 (build#1306)`** | 🟢 Ổn định | Electron 33 (x64), giao diện 3 vùng chuẩn Windows 10/11, SMTC Media Controls, khay hệ thống thông minh, YouLyPlus Karaoke, bản `Setup.exe` (OTA) & `Portable.exe` |
| 🐧 **Linux (`desktop/`)** | **`v12.3.6 (build#1306)`** | 🟢 Ổn định | Electron 33 (x64), đóng gói đồng bộ `.AppImage` (mọi bản phân phối) & `.deb` (Ubuntu / Debian / Linux Mint) |
| 🧩 **Hệ sinh thái Module (`modules/`)** | **5 Nguồn + 4 Giao diện** | 🟢 Hoạt động | Monochrome v3.0 (Conductor v2 Lossless FLAC), Zing MP3, SoundCloud, JioSaavn, Apple Music + 4 Look Modules trong `modules/catalog.json` |
| ☁️ **Mochy Cloud (`supabase/`)** | **Edge + RLS Hardened** | 🟢 Hoạt động | Liên kết hai chiều Google OAuth PKCE ↔ `@username` qua Edge Function `mochy-username-login`, đồng bộ Yêu thích / Playlist / Lịch sử / Audio Profile & Cloud Handoff |
| 🌐 **Việt hóa (`values-vi*`)** | **100% Toàn diện** | 🟢 Đồng bộ | 35 tệp ngôn ngữ XML đồng bộ tuyệt đối giữa `values-vi/` & `values-vi-rVN/` (Android) cùng 100% giao diện & thông báo trên Windows/Linux |
| ⚙️ **CI/CD & Phát hành OTA (`.github/workflows/`)** | **Tự động hoàn toàn** | 🟢 Xanh | Chạy toàn bộ unit test module + `:app` (`AudioLabDspTest`, `MonochromeModuleTest`, `PassBlockersTest`, `QualityAutoUpgradeTest`, `FlacHeaderTest`...), build ABI splits & ký keystore OTA bền vững |

---

## 🗂️ Cấu Trúc Kho Mã Nguồn (`Mochy-Music`)

| Thư mục / Tệp | Vai trò trong dự án |
| :--- | :--- |
| `app/` | Ứng dụng Android (Kotlin, Jetpack Compose, Media3/ExoPlayer, Room, Hilt, C++/NDK `libmochyflac.so` & `libmochypass.so`, Audio Lab Studio DSP, Re'cap 60fps, Widget) |
| `desktop/` | Ứng dụng Máy tính Windows & Linux (Electron 33, giao diện Đen Thuần & Kính Mờ 3 vùng, Karaoke YouLyPlus, Equalizer 5 băng tần + nhạc Offline, chia sẻ `mochypl1:` / `.mochypl`) |
| `modules/` | API module (`api`, `bridge`), 5 module nguồn nhạc (`monochrome`, `zingmp3`, `soundcloud`, `jiosaavn`, `applemusic`), 4 Look Modules (`modules/looks/`) và danh mục cài nhanh (`catalog.json`) |
| `providers/` | 16 bộ cung cấp nội dung & lời bài hát: `innertube`, `youlyplus`, `lrclib`, `simpmusic`, `betterlyrics`, `directlyrics`, `paxsenixlyrics`, `musixmatch`, `genius`, `kugou`, `lastfm`, `shazamkit`, `wikipedia`, `canvas`, `applecanvas`, `artistvideo` |
| `supabase/` | Edge Function `mochy-username-login` hỗ trợ đăng nhập `@username` an toàn không lộ Gmail (kèm các tệp SQL bảo mật RLS trong `docs/supabase_mochy_cloud_*.sql`) |
| `docs/` | Trang giới thiệu & Wiki tài liệu Mochy Music (`docs/index.html`, `docs/wiki/`) |
| `fastlane/` | Mô tả ứng dụng & ảnh chụp màn hình metadata cho Android (`en-US`, `vi`) |
| `.github/` | Quy trình CI/CD build đa nền tảng & phát hành OTA (`workflows/build.yml`, `build_pr.yml`), mẫu báo lỗi & hướng dẫn đóng góp |

---

## ✨ Tính Năng Nổi Bật Theo Từng Phân Hệ

### 🎧 Studio Audio Lab DSP, Lossless FLAC & USB DAC (Android `v12.4.1`)
- **Bộ xử lý DSP chuẩn phòng thu (thuần toán học, không giật cục):**
  - **4× True-Peak Limiter (`TruePeakDetector`):** Nội suy đa pha 4× cửa sổ Kaiser chuẩn ITU-R BS.1770-4 chặn méo đỉnh liên mẫu (inter-sample peak) trên cả Equalizer (`-0.3 dBTP`) và Loudness (`-0.5 dBTP`).
  - **Soft-Bypass đường cong cosine (`SoftBypassRamp`):** Bật/tắt EQ, Reverb, Dynamic Vocal, Loudness và Adaptive Loudness êm mượt, không phát ra tiếng "tạch" giữa bài.
  - **Vang phòng thu 8 kênh Hadamard FDN-8 (`ReverbAudioProcessor`):** 2 tầng khuếch tán đầu vào stereo, 8 đường trễ nguyên tố cùng nhau, ma trận trộn trực giao 8×8, suy hao RT60 từng kênh và khử DC, ổn định tới `192 kHz`.
  - **Nâng giọng hát động & De-Esser 7.2 kHz (`DynamicVocalAudioProcessor`):** Xử lý kênh giữa Mid giúp giọng ca sĩ rõ nét mà không làm chói nhạc cụ hai bên, kèm 3 preset (*Tự nhiên, Ballad, Sắc nét*).
  - **Bù âm lượng thích ứng ISO 226 (`Adaptive Loudness`):** Tự động cân bằng dải trầm (`85 Hz`) & dải thoáng (`9.5 kHz`) theo âm lượng thực của máy khi nghe nhỏ ban đêm.
  - **Đầy đủ công cụ Audio Lab:** Parametric EQ + AutoEq, Âm thanh vòm 8D, Spatial Crossfeed / Virtual Speakers / Surround LFE 120Hz, ReplayGain, CrossMix + Joint Limiter, lưu cấu hình tự động theo từng thiết bị phát (`DeviceAudioProfiles`).
- **Lossless FLAC nguyên bản & USB DAC Audio Pass:**
  - Nhúng bộ giải mã **`libFLAC 1.5.0` C++/NDK (`libmochyflac.so`)** giải mã trực tiếp PCM số nguyên 16-bit & 24-bit (không bị Android MediaCodec cắt bit), hỗ trợ căn trang 16 KB Android 15+.
  - **Monochrome v3.0 (Conductor v2 API `conductor.monochrome.st`)** kèm thẻ xác minh phiên trực quan ngay trong app (`WebCheckCardHost`), giữ tương thích máy chủ tự thêm (`HiFi`, `Streamer`, `Relay`).
  - **USB DAC Audio Pass (`libmochypass.so`):** Chọn tần số mẫu thông minh (`RateChoice` + `SincResampler`), điều chỉnh âm lượng có TPDF dither trong chế độ Bit-Perfect Android 14+.
  - **Tự nâng cấp mượt `Opus → FLAC` (`QualityUpgradeDirector`):** Tự tìm bản FLAC khi nghe trên Wi-Fi, căn nhịp khởi âm & độ lớn qua `AudioSpectrum` rồi crossfade mượt `600ms`.

### 🧩 Hệ Sinh Thái Module, Lời Bài Hát & Cá Nhân Hóa
- **5 nguồn nhạc tích hợp & Định tuyến thông minh (`SmartProviderRouter`):** YouTube Music, Monochrome (FLAC), Zing MP3, SoundCloud, JioSaavn, Apple Music — tự ưu tiên nhạc Việt trên 4G/5G và tôn trọng thứ tự Lossless khi dùng Wi-Fi.
- **4 Giao diện Look Modules cài nhanh (`modules/catalog.json`):** *Kính Lỏng Trong Suốt*, *Đen Tuyệt Đối OLED*, *Máy Nghe Nhạc iPod Cổ Điển*, *Đĩa Than Phòng Thu*.
- **Lời bài hát Karaoke & AI Dịch lời:** Hỗ trợ đồng bộ từng chữ/dòng (`YouLyPlus`, `LRCLIB`, `SimpMusic`, `BetterLyrics`, `KuGou`, `Musixmatch`...), lời bài hát nổi, dịch lời AI qua Gemini (`gemini-3.5-flash-lite`) / Mistral / DeepL kèm chế độ phiên âm `Romanized`.
- **Re'cap 60fps & Chia sẻ:** 8 danh hiệu "Hệ người nghe" Tiếng Việt, chuỗi ngày nghe liên tiếp (Streak), xuất **Video MP4 1080p @ 60fps** có nhạc nền, xuất **Ảnh PNG Hóa đơn từng phần**, chia sẻ bài hát & đăng Locket nhanh từ menu `⋮`, Widget màn hình chính (`2x2 / 4x1 / 4x2`) & Discord RPC hỗ trợ Canvas/GIF.

### 🪟 Ứng Dụng Máy Tính Windows 10/11 & Linux (`v12.3.6`)
- **Giao diện 3 vùng chuẩn Windows 10/11:** Giữ nguyên tone Đen Thuần & Kính Mờ của Mochy Music, hỗ trợ tìm kiếm nhanh `Ctrl+K`, thanh bên thu gọn, bảng Lời bài hát & Hàng đợi gắn cạnh phải, điều khiển Media Windows SMTC, JumpList Taskbar & phím tắt đầy đủ.
- **Lời bài hát Karaoke YouLyPlus & Căn khớp MV:** Kiểm duyệt nghiêm ngặt theo thời lượng (`±10s`), hỗ trợ Karaoke sáng từng chữ, tự bỏ qua đoạn diễn xuất mở đầu Official MV bằng SponsorBlock `music_offtopic` + Phụ đề YouTube, chống cắt lề trái chữ/quầng sáng.
- **Nhẹ, mượt & Thoát hẳn dứt điểm:** Chỉ thu xuống khay hệ thống khi đang phát nhạc (dừng nhạc hoặc giữ `Shift + ✕` / `Ctrl+Shift+Q` sẽ thoát hẳn ngay), hạ tải GPU/CPU nền, hỗ trợ Equalizer 5 băng tần cho nhạc Offline (`.flac`, `.mp3`, `.wav`, `.m4a`) và đồng bộ playlist mã `mochypl1:` / tệp `.mochypl` hai chiều với Android.

### ☁️ Mochy Cloud, Tối Ưu Máy Yếu & Cập Nhật Tự Động (OTA)
- **Mochy Cloud:** Đăng nhập Google OAuth PKCE hoặc `@username` (liên kết hai chiều trên cùng một tài khoản, bảo mật Edge Function + RLS), đồng bộ Yêu thích / Playlist / Lịch sử / Thẻ ID và chuyển tiếp bài đang phát tức thời (**Cloud Handoff**).
- **Hỗ trợ máy cấu hình thấp (Android 7.0+ / 32-bit):** Bản `universal` chạy tốt trên máy 32-bit `armeabi-v7a` (Galaxy J6/J7 Android 8.1) kèm công tắc **Tối ưu cho máy yếu** trong *Cài đặt › Tùy chỉnh › Làm mờ*.
- **Cập nhật OTA đồng bộ:** Cả Android và Windows đều tự kiểm tra bản mới trên GitHub Releases, hiển thị pop-up *Có gì mới* và cài đè trực tiếp không mất dữ liệu.

---

## 🕒 Nhật Ký Phiên Bản Gần Đây

- **`v12.4.1 (build#1312)` — 28/12/2026 (Android):** Vá khẩn cấp lỗi crash ngay lúc mở app trên `v12.4.0` (`UninitializedPropertyAccessException` với `lateinit var playerVolume` trong `MusicService.onCreate()`), bọc kiểm tra `isInitialized` an toàn, tối ưu `qualityUpgraderLazy` và bổ sung bài test hồi quy.
- **`v12.4.0 (build#1311)` — 28/12/2026 (Android):** Nâng cấp toàn bộ Audio Lab lên chuẩn Studio DSP (`4× True-Peak Limiter`, `Soft-Bypass` cosine, `FDN-8 Hadamard Reverb`, `Dynamic Vocal Enhancer + De-Esser 7.2 kHz`, `ISO 226 Adaptive Loudness`). *(Lưu ý: dùng bản `v12.4.1` đã sửa lỗi khởi động).*
- **`v12.3.7 (build#1309)` — 28/12/2026 (Android):** Nâng cấp toàn diện Lossless FLAC — Monochrome v3.0 Conductor v2 + `WebCheckCardHost`, bộ giải mã native `libFLAC 1.5.0` (`libmochyflac.so`), USB DAC `RateChoice` + `SincResampler` + TPDF dither, sửa `PassBlockers` 8D Audio và chuyển mượt `Opus → FLAC`.
- **`v12.3.6 (build#1306)` — 29/11/2026 (Desktop):** Sửa triệt để lỗi cắt lề trái chữ & quầng sáng lời bài hát khi phóng nhẹ dòng đang hát (`transform-origin: left center` + mở rộng hành lang đệm scrollport).

<details>
<summary>Xem các bản phát hành trước đó (v12.3.5 → v12.0.0)</summary>

- **`v12.3.5 (Desktop)`:** Sửa lỗi không tắt được app khi chạy nền (`will-prevent-unload` + `quitApplicationCleanly()`), chỉ ẩn xuống khay khi đang phát nhạc và tối ưu triệt để GPU/CPU chống lag.
- **`v12.3.4 (Desktop)`:** Sửa dứt điểm lỗi sai lời bài hát (`±10s`), tích hợp YouLyPlus Karaoke từng chữ, SponsorBlock căn khớp MV và sửa lỗi cắt 8px mép trên khi phóng to trên Windows 10/11.
- **`v12.3.3 (Desktop)`:** Nâng cấp toàn diện bản Máy tính Windows 10/11 chuẩn 3 vùng, SMTC, JumpList, Equalizer Offline và đồng bộ `mochypl1:` / `.mochypl`.
- **`v12.3.2 (Android)`:** Kiểm tra sâu toàn app, gộp 15+ HTTP client vào `AppProxy.sharedClient`, vá rò rỉ socket/memory/coroutine và giảm tiêu hao pin/CPU/GPU khi nền.
- **`v12.3.1 (Android)`:** Tinh chỉnh Re'cap, chuẩn hóa Gemini OpenAI-compatible (`/chat/completions`) mặc định `gemini-3.5-flash-lite` hỗ trợ `Romanized` và hoàn thiện 100% tiếng Việt.
- **`v12.3.0 (Android)`:** Xuất Video Re'cap 1080p 60fps kèm nhạc nền, xuất Ảnh Hóa đơn từng phần và bộ 4 nâng cấp Re'cap (*8 danh hiệu Hệ người nghe, Streak, So sánh kỳ trước, Lưu Top 25 thành Playlist*).
- **`v12.0.0 (Android & Desktop)`:** Nền tảng Mochy Music 8.4.2 + 8D Audio, Cover Zoom, Widget màn hình chính, Discord RPC Canvas/GIF, Mochy Cloud liên kết Google ↔ `@username` và hệ sinh thái 5 Module nguồn nhạc + 4 Look Modules.

</details>

---

## 📥 Tải Về & Hướng Dẫn Cài Đặt

👉 Mở trang **[Bản phát hành mới nhất — v12.4.1 (build#1312)](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/latest)** và chọn tệp phù hợp với thiết bị của bạn:

| Thiết bị / Hệ điều hành | Tệp cài đặt mới nhất | Ghi chú |
| :--- | :--- | :--- |
| 📱 **Android 64-bit (Khuyên dùng)** | `Mochy-Music-v12.4.1-vi-arm64.apk` | Tối ưu cho điện thoại Android 7.0+ đời mới, cài đè OTA giữ nguyên toàn bộ dữ liệu |
| 📱 **Android Universal (32-bit / 64-bit)** | `Mochy-Music-v12.4.1-vi-universal.apk` | Dùng cho máy 32-bit `armeabi-v7a` (Galaxy J6 / J7 Android 8.1+); tự bật tối ưu RAM/GPU cho máy yếu |
| 🪟 **Windows Bộ cài đặt (Khuyên dùng)** | `Mochy-Music-v12.3.6-Windows-x64-Setup.exe` | Bộ cài chuẩn Windows 10/11 (64-bit), hỗ trợ tự động cập nhật OTA |
| 🪟 **Windows Bản chạy ngay (Portable)** | `Mochy-Music-v12.3.6-Windows-x64-Portable.exe` | Mở chạy trực tiếp không cần cài đặt |
| 🐧 **Linux (Mọi bản phân phối)** | `Mochy-Music-v12.3.6-Linux-x86_64.AppImage` | Cấp quyền thực thi (`chmod +x`) và chạy trực tiếp |
| 🐧 **Ubuntu / Debian / Linux Mint** | `Mochy-Music-v12.3.6-Linux-amd64.deb` | Cài đặt qua `sudo apt install ./Mochy-Music-v12.3.6-Linux-amd64.deb` |

---

## 🗺️ Lộ Trình Phát Triển

Xem chi tiết trạng thái từng hạng mục đã hoàn thành và kế hoạch sắp tới tại **[Roadmap.md](Roadmap.md)**.

---

## 📜 Bản Quyền & Ghi Công Tác Giả (License & Credits)

Dự án được phát hành theo giấy phép mã nguồn mở **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** (xem thêm [NOTICE.md](NOTICE.md) và thông báo mã nguồn native bên thứ ba tại [app/src/main/cpp/third_party/NOTICE.md](app/src/main/cpp/third_party/NOTICE.md)):

| Vai trò | Tác giả / Nhà phát triển | Liên kết |
| :--- | :--- | :--- |
| 🌟 **Người chỉnh sửa, Việt hóa 100% & Phát triển Đa nền tảng / OTA** | **Đức Huy (`@buiduchuy2010qn-prog`)** | [Kho mã nguồn chính thức (`buiduchuy2010qn-prog/Mochy-Music`)](https://github.com/buiduchuy2010qn-prog/Mochy-Music) |
| 👑 **Tác giả gốc dự án (Original Authors)** | **Roo (`@realidkroo` / P ASHOKAN)** & **key (`@realkeichi`)** | [Kho gốc `realidkroo/Mochy-Music`](https://github.com/realidkroo/Mochy-Music) · [Ko-fi](https://ko-fi.com/idkroo) |
| 🤝 **Dự án nền tảng (Upstream Base)** | **ViviMusic (`@vivizzz007`)** & **Metrolist (`@mostafaalagamy`)** | [ViviMusic](https://github.com/vivizzz007/vivi-music) · [Metrolist](https://github.com/mostafaalagamy/Metrolist) |
