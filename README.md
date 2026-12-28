<div align="center">

<img src="assets/github-banner.png" width="100%" alt="Mochy Music — Bản Việt Hóa Toàn Diện Banner" />

# 🎵 Mochy Music — Bản Việt Hóa Toàn Diện

**Trình phát nhạc mã nguồn mở, không quảng cáo dành cho Android, Windows & Linux**  
*Studio Audio Lab DSP • Lossless FLAC `libFLAC 1.5.0` • USB DAC Audio Pass • Karaoke YouLyPlus • Mochy Cloud & Cập nhật OTA*

<p align="center">
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/latest"><img src="https://img.shields.io/github/v/release/buiduchuy2010qn-prog/Mochy-Music?style=for-the-badge&label=B%E1%BA%A2N%20M%E1%BB%9AI%20NH%E1%BA%A4T&color=2ee59d" alt="Latest Release"></a>
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/tag/v12.4.1-b1312"><img src="https://img.shields.io/badge/ANDROID-v12.4.1%20(b1312)-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android v12.4.1"></a>
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/tag/v12.4.1-b1312"><img src="https://img.shields.io/badge/WINDOWS%20%26%20LINUX-v12.3.6%20(b1306)-0078D6?style=for-the-badge&logo=windows11&logoColor=white" alt="Desktop v12.3.6"></a>
  <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases"><img src="https://img.shields.io/github/downloads/buiduchuy2010qn-prog/Mochy-Music/total?style=for-the-badge&label=L%C6%AF%E1%BB%A2T%20T%E1%BA%A2I&color=1db954" alt="Total Downloads"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/DECODER-libFLAC%201.5.0%20NDK-8b5cf6?style=flat-square" alt="libFLAC 1.5.0">
  <img src="https://img.shields.io/badge/DSP-4x%20True--Peak%20%7C%20FDN--8%20%7C%20ISO%20226-ec4899?style=flat-square" alt="Studio DSP">
  <img src="https://img.shields.io/badge/NG%C3%94N%20NG%E1%BB%AE-VI%E1%BB%86T%20H%C3%93A%20100%25-ef4444?style=flat-square" alt="Vietnamese 100%">
  <img src="https://img.shields.io/badge/ANDROID-7.0%2B%20(ARM64%20%26%2032--bit)-10b981?style=flat-square" alt="Android 7.0+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/GI%E1%BA%A4Y%20PH%C3%89P-GPL--3.0-2563eb?style=flat-square" alt="GPL-3.0"></a>
</p>

<p align="center">
  <a href="#giao-dien">📸 Giao diện</a> •
  <a href="#trang-thai">📊 Trạng thái</a> •
  <a href="#kien-truc-dsp">🎛️ Kiến trúc DSP</a> •
  <a href="#so-sanh">⚖️ So sánh Nền tảng</a> •
  <a href="#module">🧩 Module</a> •
  <a href="#tai-ve">📥 Tải về</a> •
  <a href="#phim-tat">⌨️ Phím tắt</a> •
  <a href="#tu-build">🛠️ Tự Build</a> •
  <a href="#faq">❓ FAQ</a>
</p>

</div>

> [!TIP]
> **Bản phát hành ổn định mới nhất:** Android **`v12.4.1 (build#1312)`** (đã sửa triệt để lỗi crash khởi động từ `v12.4.0`) & Windows/Linux **`v12.3.6 (build#1306)`** — tải trực tiếp tại **[Releases mới nhất](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/latest)** để cài đè giữ nguyên 100% playlist, thư viện và đăng nhập.

---

<a id="giao-dien"></a>

## 📸 Giao Diện Ứng Dụng (Ảnh Tham Khảo Từ `docs/assets/img/`)

> [!NOTE]
> Các ảnh dưới đây là ảnh minh họa bố cục giao diện gốc đang lưu sẵn trong thư mục `docs/assets/img/` của repo; **bản cài đặt thực tế trên thiết bị hiển thị 100% Tiếng Việt**.

<p align="center">
  <table>
    <tr>
      <td align="center" width="20%">
        <img src="docs/assets/img/app-home.webp" alt="Trang chủ Mochy Music" width="100%" /><br/>
        <sub><b>🏠 Trang chủ</b><br/>Khám phá & Nghe gần đây</sub>
      </td>
      <td align="center" width="20%">
        <img src="docs/assets/img/app-player.webp" alt="Trình phát nhạc" width="100%" /><br/>
        <sub><b>🎵 Trình phát</b><br/>Nhãn định dạng & Bìa động</sub>
      </td>
      <td align="center" width="20%">
        <img src="docs/assets/img/app-lyrics.webp" alt="Lời bài hát Karaoke" width="100%" /><br/>
        <sub><b>🎤 Lời Karaoke</b><br/>Đồng bộ từng chữ & Dịch AI</sub>
      </td>
      <td align="center" width="20%">
        <img src="docs/assets/img/app-audiolab.webp" alt="Audio Lab Studio DSP" width="100%" /><br/>
        <sub><b>🎚️ Audio Lab</b><br/>Studio DSP & Lossless</sub>
      </td>
      <td align="center" width="20%">
        <img src="docs/assets/img/app-styles.webp" alt="Tùy biến giao diện" width="100%" /><br/>
        <sub><b>🎨 Giao diện</b><br/>Look Modules & Tùy chỉnh</sub>
      </td>
    </tr>
  </table>
</p>

---

<a id="trang-thai"></a>

## 📊 Trạng Thái Hiện Tại (28/12/2026)

| Phân hệ / Nền tảng | Phiên bản | Trạng thái | Điểm nổi bật & Kỹ thuật đang chạy |
| :--- | :--- | :---: | :--- |
| 📱 **Android (`app/`)** | **`v12.4.1 (b1312)`** | 🟢 Ổn định | Kotlin + Jetpack Compose + Media3, `minSdk 24` (Android 7.0+) → `targetSdk 37`, NDK `libmochyflac.so` & `libmochypass.so`, hai bản `arm64` & `universal` (32/64-bit), OTA cài đè |
| 🪟 **Windows (`desktop/`)** | **`v12.3.6 (b1306)`** | 🟢 Ổn định | Electron 33 x64, giao diện 3 vùng chuẩn Windows 10/11, SMTC Media Controls, khay hệ thống thông minh, YouLyPlus Karaoke + SponsorBlock, bản `Setup.exe` (OTA) & `Portable.exe` |
| 🐧 **Linux (`desktop/`)** | **`v12.3.6 (b1306)`** | 🟢 Ổn định | Electron 33 x64, đóng gói song song `.AppImage` (mọi distro) & `.deb` (Ubuntu / Debian / Linux Mint) |
| 🧩 **Modules (`modules/`)** | **5 Nguồn + 4 Look** | 🟢 Hoạt động | Monochrome v3.0 (Conductor v2 FLAC), Zing MP3, SoundCloud, JioSaavn, Apple Music + 4 Look Modules cài 1 chạm qua `modules/catalog.json` |
| ☁️ **Mochy Cloud (`supabase/`)** | **Edge + RLS** | 🟢 Hoạt động | Liên kết hai chiều Google OAuth PKCE ↔ `@username` qua Edge Function `mochy-username-login`, khóa bảo mật RLS, đồng bộ thư viện & Cloud Handoff |
| 🌐 **Việt hóa (`values-vi*`)** | **100% Đồng bộ** | 🟢 Hoàn thiện | 35 tệp XML đồng bộ byte-identical giữa `values-vi/` & `values-vi-rVN/` (Android) + toàn bộ giao diện & thông báo Windows/Linux |
| ⚙️ **CI/CD (`.github/workflows/`)** | **GitHub Actions** | 🟢 Xanh | Tự phát hiện nền tảng thay đổi, chạy trọn bộ unit test (`AudioLabDspTest`, `MonochromeModuleTest`, `PassBlockersTest`, `QualityAutoUpgradeTest`, `FlacHeaderTest`, `desktop` tests) & phát hành OTA thống nhất |

---

<a id="kien-truc-dsp"></a>

## 🎛️ Kiến Trúc Xử Lý Âm Thanh Studio DSP & Lossless FLAC

Chuỗi âm thanh trên Android `v12.4.1` được viết thuần toán học (không cấp phát bộ nhớ trên luồng âm thanh) kết hợp bộ giải mã C++/NDK gốc:

```mermaid
flowchart LR
    subgraph Sources["Nguồn Nhạc & Định Tuyến"]
        S1["Monochrome v3.0 — Conductor v2 FLAC"]
        S2["YouTube · Zing MP3 · SoundCloud · JioSaavn · Apple"]
        R["SmartProviderRouter + QualityUpgradeDirector (Opus → FLAC 600ms)"]
        S1 --> R
        S2 --> R
    end

    subgraph Decoders["Giải Mã Âm Thanh"]
        D1["NativeFlacRenderer — libFLAC 1.5.0 C++/NDK (16/24-bit PCM)"]
        D2["MediaCodec / FFmpeg Fallback"]
    end

    subgraph DSP["Studio Audio Lab DSP (Cosine Soft-Bypass)"]
        E1["Parametric EQ + AutoEq + 4x True-Peak Limiter (-0.3 dBTP)"]
        E2["Dynamic Vocal Enhancer (Mid) + De-Esser 7.2 kHz"]
        E3["Spatial Crossfeed / Speakers · Surround LFE · 8D Audio"]
        E4["FDN-8 Hadamard Reverb (8 Prime Delay Lines · RT60)"]
        E5["ISO 226 Adaptive Loudness + 4x True-Peak (-0.5 dBTP)"]
        E1 --> E2 --> E3 --> E4 --> E5
    end

    subgraph Output["Tầng Xuất Âm"]
        O1["USB DAC Audio Pass (libmochypass.so · Bit-Perfect · TPDF Dither)"]
        O2["Android AudioTrack (PrecisionSink · CrossMix)"]
    end

    R --> D1
    R --> D2
    D1 --> E1
    D2 --> E1
    D1 -. "Bit-Perfect trực tiếp" .-> O1
    E5 --> O2
    E5 -. "Audio Pass" .-> O1
```

### Bảng thông số các khối Studio DSP & Native Audio

| Thành phần | Tệp mã nguồn | Kỹ thuật cốt lõi |
| :--- | :--- | :--- |
| **4× True-Peak Limiter** | `TruePeakDetector.kt`, `PeakLimiter.kt` | Bộ lọc nội suy đa pha 4× (12-tap Kaiser chuẩn ITU-R BS.1770-4), trần `-0.3 dBTP` (EQ) & `-0.5 dBTP` (Loudness), tự bỏ qua pha lẻ khi âm `< -7 dBFS` |
| **Cosine Soft-Bypass** | `SoftBypassRamp.kt` | Đường cong `0.5 × (1 - cos(π·t))` có đạo hàm bằng 0 ở hai đầu, bật/tắt hiệu ứng giữa bài hoàn toàn không tiếng "tạch" |
| **FDN-8 Hadamard Reverb** | `ReverbAudioProcessor.kt` | 2 tầng khuếch tán Schroeder stereo + 8 đường trễ nguyên tố cùng nhau + ma trận trộn trực giao 8×8 + suy hao RT60 theo công thức Jot + khử DC + LFO nhẹ, ổn định tới `192 kHz` |
| **Dynamic Vocal + De-Esser** | `DynamicVocalAudioProcessor.kt`, `VocalCard.kt` | Xử lý kênh giữa Mid (`350–3500 Hz`), tự đẩy giọng khi bị nhạc lấn, dịu lại ở điệp khúc lớn, bảo toàn âm trầm `60 Hz`, kèm bộ giảm âm gió động `7.2 kHz` |
| **ISO 226 Adaptive Loudness** | `LoudnessAudioProcessor.kt`, `MusicService.kt` | Đồng bộ thời gian thực theo `STREAM_MUSIC × playerVolume`, tự bù trầm `85 Hz` & thoáng `9.5 kHz` khi nghe nhỏ ban đêm, trong suốt (`0 dB`) từ `≥ 85%` |
| **Native `libFLAC 1.5.0`** | `app/src/main/cpp/flac/`, `NativeFlacRenderer.kt` | Biên dịch C++/NDK (`libmochyflac.so`, căn trang 16 KB Android 15+) xuất PCM nguyên 16/24-bit không bị MediaCodec hạ bit |
| **USB DAC Audio Pass** | `app/src/main/cpp/usb_pass.cpp`, `PassSink.kt` | Chế độ Bit-Perfect Android 14+ & Direct USB, chọn tần số mẫu theo họ tần số (`RateChoice` + `SincResampler`) và âm lượng số có nhiễu tuyến tính TPDF dither |
| **Cấu hình theo Thiết bị** | `DeviceAudioProfiles.kt`, `AudioLabStore.kt` | Ghi nhớ riêng bộ cài đặt EQ / AutoEq / Vocal / Spatial / 8D / Loudness / Reverb cho từng tai nghe Bluetooth, USB DAC hay loa máy |

---

<a id="so-sanh"></a>

## ⚖️ So Sánh Tính Năng: Android vs Windows & Linux

| Tính năng | 📱 Android (`v12.4.1`) | 🪟🐧 Windows & Linux (`v12.3.6`) |
| :--- | :---: | :---: |
| Phát nhạc YouTube Music không quảng cáo, chạy nền | ✅ | ✅ |
| Việt hóa toàn diện 100% & Tone Đen Thuần + Kính Mờ | ✅ | ✅ |
| **Studio Audio Lab DSP** (True-Peak, FDN-8, Vocal, ISO 226, 8D, AutoEq) | ✅ | 🎛️ EQ 5 băng tần + Bass Boost (Offline) |
| **Lossless FLAC `libFLAC 1.5.0` & USB DAC Audio Pass** | ✅ | 🔜 Dự kiến (xem [Roadmap.md](Roadmap.md)) |
| **Tự nâng cấp mượt `Opus → FLAC`** | ✅ | — |
| **Hệ sinh thái 5 Module nguồn nhạc & 4 Look Modules** | ✅ | 🔜 Đang lên kế hoạch |
| **Lời bài hát Karaoke từng chữ (YouLyPlus, LRCLIB, SimpMusic...)** | ✅ | ✅ (+ SponsorBlock căn khớp MV) |
| **Dịch lời bài hát AI (Gemini / Mistral / DeepL + Romanized)** | ✅ | ✅ (Dịch VI trực tiếp) |
| **Mochy Cloud (Google ↔ `@username`) & Cloud Handoff** | ✅ (Đồng bộ & chuyển bài giữa các máy Android) | 🔜 Đang lên kế hoạch (hiện chia sẻ qua `mochypl1:`) |
| **Chia sẻ / Nhập Playlist hai chiều `mochypl1:` & `.mochypl`** | ✅ | ✅ |
| **Re'cap 60fps (Xuất Video MP4 1080p & Ảnh Hóa đơn)** | ✅ | 📊 Thống kê nghe nhạc |
| **Widget màn hình chính / Discord RPC / Chia sẻ Locket** | ✅ | — |
| **Tích hợp hệ thống (Khay hệ thống thông minh, SMTC, JumpList)** | 📲 Thông báo Media & Android Auto | ✅ |
| **Tối ưu máy cấu hình thấp (32-bit Android 7.0+ / GPU nền nhẹ)** | ✅ (Bản `universal`) | ✅ (Đóng băng hoạt ảnh khi ẩn khay) |
| **Tự động kiểm tra & cài đè cập nhật OTA** | ✅ | ✅ (Windows Setup) |

---

<a id="module"></a>

## 🧩 Hệ Sinh Thái Module & 16 Providers

### 1. Năm Module Nguồn Nhạc Tích Hợp (`modules/`)

| Module | Phiên bản | Chất lượng / Định dạng | Điểm nổi bật |
| :--- | :---: | :--- | :--- |
| **Monochrome** | `v3.0` | **FLAC 16-bit / 24-bit Lossless** | Conductor v2 API (`conductor.monochrome.st`), không cần tài khoản, có thẻ xác minh trực quan `WebCheckCardHost`, tương thích máy chủ HiFi / Streamer / Relay tự thêm |
| **Zing MP3** | Tích hợp | MP3 128 / 320 kbps | Kho nhạc Việt phong phú, được `SmartProviderRouter` ưu tiên thông minh cho bài hát Tiếng Việt |
| **Apple Music** | Tích hợp | AAC 256 / HE-AAC 64 | Chất lượng âm thanh ổn định kèm metadata chuẩn quốc tế |
| **SoundCloud** | Tích hợp | MP3 / HLS AAC / Opus | Phù hợp remix, indie, bản cover và nhạc cộng đồng |
| **JioSaavn** | Tích hợp | AAC 96 / 320 kbps | Bổ sung nguồn nhạc quốc tế & châu Á nhanh, nhẹ |

### 2. Bốn Giao Diện Look Modules Cài Nhanh (`modules/catalog.json`)

| Giao diện | Mô tả | Đường dẫn Manifest trong Repo |
| :--- | :--- | :--- |
| **✨ Kính Lỏng Trong Suốt** | Kính mờ bo góc mềm mại, nền chuyển sắc động theo bìa nhạc | `modules/looks/liquid-glass` |
| **🖤 Đen Tuyệt Đối OLED** | Nền đen thuần tiết kiệm pin tối đa cho màn hình OLED | `modules/looks/oled-midnight` |
| **🎛️ Máy Nghe Nhạc iPod Cổ Điển** | Biến trình phát thành iPod Classic với bánh xe Click Wheel | `modules/looks/ipod-retro` |
| **💿 Đĩa Than Phòng Thu** | Mâm đĩa than quay nhịp nhàng kèm tông màu hổ phách analog | `modules/looks/vinyl-warm` |

### 3. Mười Sáu Bộ Cung Cấp Nội Dung (`providers/`)

| Nhóm | Danh sách Providers trong Repo |
| :--- | :--- |
| **🎵 Phát nhạc & Dữ liệu chính** | `innertube` (YouTube Music API) |
| **🎤 Lời bài hát & Karaoke (9 nguồn)** | `youlyplus`, `lrclib`, `simpmusic`, `betterlyrics`, `directlyrics`, `paxsenixlyrics`, `musixmatch`, `genius`, `kugou` |
| **🎬 Bìa động & Video nền (3 nguồn)** | `canvas`, `applecanvas`, `artistvideo` |
| **🔍 Nhận diện, Tiểu sử & Scrobble (3 nguồn)** | `shazamkit`, `wikipedia` (Tiếng Việt), `lastfm` |

---

<a id="tai-ve"></a>

## 📥 Tải Về & Cài Đặt Nhanh

Mở trang **[GitHub Releases mới nhất (`v12.4.1-b1312`)](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/latest)** hoặc bấm trực tiếp vào tệp đúng thiết bị của bạn:

| Thiết bị / Hệ điều hành | Tệp cài đặt mới nhất (Tải trực tiếp) | Phù hợp với |
| :--- | :--- | :--- |
| 📱 **Android 64-bit (Khuyên dùng)** | **[Mochy-Music-v12.4.1-vi-arm64.apk](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.4.1-vi-arm64.apk)** | Hầu hết điện thoại Android 7.0+ đời mới (64-bit `arm64-v8a`), nhẹ hơn và hỗ trợ OTA |
| 📱 **Android Universal (32/64-bit)** | **[Mochy-Music-v12.4.1-vi-universal.apk](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.4.1-vi-universal.apk)** | Máy 32-bit `armeabi-v7a` (Galaxy J6/J7 Android 8.1+...) hoặc giả lập x86/x86_64 |
| 🪟 **Windows Bộ cài (Khuyên dùng)** | **[Mochy-Music-v12.3.6-Windows-x64-Setup.exe](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.3.6-Windows-x64-Setup.exe)** | Windows 10/11 64-bit, tạo lối tắt + liên kết tệp `.mochypl` + tự cập nhật OTA |
| 🪟 **Windows Chạy ngay (Portable)** | **[Mochy-Music-v12.3.6-Windows-x64-Portable.exe](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.3.6-Windows-x64-Portable.exe)** | Mở dùng ngay không cần cài đặt, tiện chép USB |
| 🐧 **Linux (Mọi bản phân phối)** | **[Mochy-Music-v12.3.6-Linux-x86_64.AppImage](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.3.6-Linux-x86_64.AppImage)** | Chạy lệnh `chmod +x Mochy-Music-*.AppImage && ./Mochy-Music-*.AppImage` |
| 🐧 **Ubuntu / Debian / Linux Mint** | **[Mochy-Music-v12.3.6-Linux-amd64.deb](https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases/download/v12.4.1-b1312/Mochy-Music-v12.3.6-Linux-amd64.deb)** | Cài đặt qua `sudo apt install ./Mochy-Music-v12.3.6-Linux-amd64.deb` |

> [!IMPORTANT]
> Tất cả bản Android phát hành từ kho này đều ký chung một **Persistent Release Keystore**, vì vậy bạn luôn có thể **cài đè trực tiếp** bản mới lên bản cũ (hoặc cập nhật qua pop-up OTA trong app) mà **không cần gỡ app, không mất bài đã tải hay playlist**.

---

<a id="phim-tat"></a>

## ⌨️ Phím Tắt Desktop & Mẹo Sử Dụng

### Phím tắt trên Windows & Linux (`desktop/`)

| Phím tắt | Chức năng | Phím tắt | Chức năng |
| :--- | :--- | :--- | :--- |
| `Space` | Phát / Tạm dừng | `Ctrl + K` hoặc `/` | Tìm kiếm nhanh |
| `←` / `→` | Tua lùi / Tua tới `5 giây` | `Ctrl + ←` / `Ctrl + →` | Bài trước / Bài tiếp theo |
| `Ctrl + ↑` / `Ctrl + ↓` | Tăng / Giảm âm lượng `5%` | `M` | Tắt / Bật tiếng |
| `Ctrl + L` hoặc `L` | Bật / Tắt bảng Lời bài hát | `Ctrl + Q` hoặc `Q` | Bật / Tắt Hàng đợi |
| `F11` hoặc `F` | Trình phát toàn màn hình | `Ctrl + B` | Thu gọn / Mở rộng thanh bên |
| `Ctrl + 1`..`4` | Chuyển nhanh Trang chủ / Tìm kiếm / Thư viện / Hồ sơ | `Alt + ←` / `Alt + →` | Quay lại / Tiến tới trang trước |
| `Shift + Đóng (✕)` hoặc `Ctrl + Shift + Q` | **Thoát hẳn ứng dụng ngay lập tức** (kể cả khi đang phát nhạc) | `Esc` | Đóng menu / hộp thoại / bảng cạnh phải |

### Mẹo dùng hay trên Android
- **🎧 Nghe Lossless FLAC thật:** Vào **Cài đặt › Audio Lab › Chất lượng âm thanh**, bật module **Monochrome** và kéo lên trên cùng danh sách ưu tiên nguồn nhạc (kết hợp bật **Định tuyến thông minh** để dùng FLAC khi có Wi-Fi và tự về nguồn nhẹ khi ra 4G/5G).
- **🎚️ Nghe đêm không chói tai:** Bật **Bù âm lượng thích ứng (ISO 226)** trong **Audio Lab › Audio FX › Loudness** và **Nâng giọng hát động (Ballad)** để giữ âm trầm đầy đặn và giọng hát rõ ở mức âm lượng nhỏ.
- **📱 Máy cấu hình yếu (RAM ≤ 3 GB / Android 7–8.1):** Tải bản `universal`, công tắc **Tối ưu cho máy yếu** (*Cài đặt › Tùy chỉnh › Làm mờ*) sẽ tự bật để giảm hiệu ứng mờ nặng và tiết kiệm RAM.
- **☁️ Đồng bộ Cloud & Chia sẻ Playlist hai chiều:** Đăng nhập Mochy Cloud trên Android bằng Google hoặc `@username` để đồng bộ thư viện và chuyển bài nhanh bằng **Cloud Handoff** giữa các máy Android; khi chuyển playlist giữa Android và Windows/Linux, dùng mã **`mochypl1:`** hoặc tệp **`.mochypl`**.

---

<a id="tu-build"></a>

## 🛠️ Cấu Trúc Kho Mã Nguồn & Hướng Dẫn Tự Build

### Cấu trúc dự án
```text
Mochy-Music/
├── app/                 # Ứng dụng Android (Kotlin, Jetpack Compose, Media3, Room, Hilt)
│   └── src/main/cpp/    # C++/NDK: libmochyflac.so (libFLAC 1.5.0) & libmochypass.so (USB DAC)
├── desktop/             # Ứng dụng Windows & Linux (Electron 33, SMTC, Karaoke, Offline EQ)
├── modules/             # API + 5 module nguồn nhạc + 4 Look Modules + catalog.json
├── providers/           # 16 bộ cung cấp streaming, lời bài hát, canvas, shazam, wikipedia...
├── supabase/            # Edge Function mochy-username-login (đăng nhập @username không lộ Gmail)
├── docs/                # Trang giới thiệu, Wiki tài liệu & script SQL bảo mật Mochy Cloud
├── fastlane/            # Metadata ứng dụng Android (en-US & vi)
└── .github/workflows/   # CI/CD tự động chạy test, build ABI Splits & phát hành OTA
```

### Tự build & chạy kiểm thử
- **Desktop Windows / Linux (Node.js 20+):**
  ```bash
  cd desktop
  npm install
  npm test         # Chạy bộ unit test desktop
  npm start        # Chạy ứng dụng trực tiếp
  npm run dist:win # Đóng gói Setup.exe & Portable.exe (Windows)
  ```
- **Android (JDK 21 + Android SDK 37 + NDK `27.0.12077973`):**
  - Dự án ưu tiên chạy build & unit test trên **GitHub Actions** (`.github/workflows/build.yml` tự kiểm tra nền tảng thay đổi, chạy toàn bộ test `:modules:*` + `:app` và đóng gói đồng thời `arm64` + `universal`).
  - Xem thêm hướng dẫn chi tiết tại [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

---

## 🕒 Nhật Ký Cập Nhật & 🗺️ Lộ Trình

- **`v12.4.1 (b1312)` — 28/12/2026 (Android):** Vá khẩn cấp lỗi crash ngay lúc mở app trên `v12.4.0` (`lateinit var playerVolume` trong `MusicService.onCreate()`), bọc kiểm tra `isInitialized` an toàn, tối ưu `qualityUpgraderLazy` và bổ sung test hồi quy.
- **`v12.4.0 (b1311)` — 28/12/2026 (Android):** Nâng cấp toàn diện Audio Lab lên **Studio DSP** (`4× True-Peak Limiter`, `Soft-Bypass` cosine, `FDN-8 Hadamard Reverb`, `Dynamic Vocal Enhancer + De-Esser 7.2 kHz`, `ISO 226 Adaptive Loudness`).
- **`v12.3.7 (b1309)` — 28/12/2026 (Android):** Nâng cấp toàn diện **Lossless FLAC** — Monochrome v3.0 Conductor v2 + `WebCheckCardHost`, nhúng `libFLAC 1.5.0` C++/NDK (`libmochyflac.so`), nâng cấp USB DAC (`RateChoice`, `SincResampler`, TPDF dither), sửa `PassBlockers` 8D Audio & tự chuyển mượt `Opus → FLAC`.
- **`v12.3.6 (b1306)` — 29/11/2026 (Desktop):** Sửa triệt để lỗi cắt lề trái chữ & quầng sáng lời bài hát khi phóng nhẹ dòng đang hát.

<details>
<summary>📜 Xem các phiên bản trước đó (v12.3.5 → v12.0.0)</summary>

- **`v12.3.5 (Desktop)`:** Thoát app dứt điểm khi chạy nền (`will-prevent-unload` + `quitApplicationCleanly()`), chỉ ẩn xuống khay khi đang phát nhạc, hạ tải GPU/CPU nền.
- **`v12.3.4 (Desktop)`:** Kiểm duyệt lời bài hát theo thời lượng `±10s`, tích hợp YouLyPlus Karaoke từng chữ, SponsorBlock căn khớp MV và sửa cắt 8px mép trên khi phóng to trên Windows 10/11.
- **`v12.3.3 (Desktop)`:** Kiến trúc 3 vùng chuẩn Windows 10/11, SMTC Media Controls, JumpList Taskbar, EQ 5 băng tần Offline & đồng bộ playlist `mochypl1:` / `.mochypl`.
- **`v12.3.2 (Android)`:** Gộp 15+ HTTP client vào `AppProxy.sharedClient`, vá rò rỉ socket/memory/coroutine và giảm tiêu hao pin/CPU/GPU khi nền.
- **`v12.3.1 (Android)`:** Tinh chỉnh Re'cap, chuẩn hóa Gemini OpenAI-compatible (`/chat/completions`) mặc định `gemini-3.5-flash-lite` + chế độ `Romanized` và hoàn thiện 100% tiếng Việt.
- **`v12.3.0 (Android)`:** Xuất Video Re'cap 1080p @ 60fps có nhạc nền, xuất Ảnh Hóa đơn từng phần, 8 danh hiệu Hệ người nghe Tiếng Việt, Streak & Lưu Top 25 thành Playlist.
- **`v12.0.0 (Android & Desktop)`:** Nền tảng Mochy Music 8.4.2 + 8D Audio, Cover Zoom, Widget màn hình chính, Discord RPC Canvas/GIF, Mochy Cloud liên kết Google ↔ `@username` và hệ sinh thái 5 Module nguồn nhạc + 4 Look Modules.

</details>

👉 Xem toàn bộ hạng mục đã hoàn thành và kế hoạch phát triển tiếp theo tại **[Roadmap.md](Roadmap.md)**.

---

<a id="faq"></a>

## ❓ Câu Hỏi Thường Gặp (FAQ)

<details>
<summary><b>1. Điện thoại mình nên cài bản <code>arm64</code> hay <code>universal</code>?</b></summary>
<br/>
Hầu hết điện thoại Android ra mắt từ 2019 trở về sau đều dùng chip 64-bit → chọn <code>Mochy-Music-v12.4.1-vi-arm64.apk</code> cho nhẹ máy. Nếu bạn dùng máy 32-bit (ví dụ Samsung Galaxy J6 / J7 Android 8.1) hoặc cài bản <code>arm64</code> báo <i>"Ứng dụng không tương thích"</i> → chọn <code>Mochy-Music-v12.4.1-vi-universal.apk</code>.
</details>

<details>
<summary><b>2. Cài đè bản mới (hoặc cập nhật OTA) có bị mất playlist, nhạc đã tải hay tài khoản không?</b></summary>
<br/>
<b>Không.</b> Mọi bản phát hành chính thức trên repo đều ký cùng một chứng chỉ phát hành cố định, bạn chỉ cần mở tệp APK / Setup mới và nhấn <b>Cập nhật</b> để cài đè giữ nguyên toàn bộ dữ liệu.
</details>

<details>
<summary><b>3. Làm sao biết bài hát đang phát thật sự là Lossless FLAC?</b></summary>
<br/>
Khi bật module <b>Monochrome</b> và đặt trên YouTube Music trong <i>Audio Lab › Chất lượng âm thanh</i>, trình phát sẽ tự ưu tiên lấy luồng FLAC 16-bit/24-bit từ Monochrome (hoặc tự nâng cấp mượt từ Opus sang FLAC sau vài giây khi nghe trên Wi-Fi). Nhãn định dạng ngay cạnh tên bài sẽ đổi sang <code>FLAC · 44,1 KHz</code> (hoặc <code>96,0 KHz</code>); chạm vào nhãn đó để xem chi tiết nguồn phát và độ sâu bit thực tế.
</details>

<details>
<summary><b>4. Khi Monochrome hiện thẻ xác minh ở đầu màn hình thì cần làm gì?</b></summary>
<br/>
Máy chủ Monochrome Conductor v2 đôi khi yêu cầu xác minh người dùng một lần để cấp phiên nghe FLAC. Khi thẻ xác minh hiển thị ngay trên màn hình ứng dụng, bạn chỉ cần chạm xác nhận một lần (hoặc bấm <i>Đóng</i> nếu muốn chuyển sang nguồn khác như YouTube Music / Zing MP3).
</details>

<details>
<summary><b>5. Trên Windows bấm nút Đóng (✕) sao app vẫn chạy ở khay hệ thống?</b></summary>
<br/>
Mochy Music chỉ thu xuống khay hệ thống khi <b>đang phát nhạc</b> để nhạc không bị ngắt đột ngột. Nếu bạn đã tạm dừng nhạc rồi bấm <code>✕</code>, app sẽ thoát hẳn ngay. Muốn thoát hẳn kể cả lúc đang phát nhạc, hãy giữ <code>Shift + bấm ✕</code>, nhấn <code>Ctrl + Shift + Q</code>, hoặc chọn <i>Thoát hẳn</i> ở khay hệ thống / Cài đặt.
</details>

<details>
<summary><b>6. Gặp lỗi crash hoặc cần báo lỗi thì gửi ở đâu?</b></summary>
<br/>
Hãy mở một <a href="https://github.com/buiduchuy2010qn-prog/Mochy-Music/issues/new/choose">Issue mới trên GitHub</a> và ghi rõ phiên bản app, đời máy / hệ điều hành và bước tái hiện lỗi để mình kiểm tra và vá nhanh nhất.
</details>

---

## 📜 Bản Quyền & Ghi Công Tác Giả

Dự án được phát hành theo giấy phép mã nguồn mở **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** — xem thêm thông báo pháp lý tại **[NOTICE.md](NOTICE.md)** và thư viện native bên thứ ba (`libFLAC 1.5.0` BSD-3-Clause) tại **[app/src/main/cpp/third_party/NOTICE.md](app/src/main/cpp/third_party/NOTICE.md)**.

| Vai trò | Tác giả / Nhà phát triển | Liên kết |
| :--- | :--- | :--- |
| 🌟 **Phát triển Bản Việt Hóa 100%, Studio DSP, Lossless, Desktop & OTA** | **Bùi Đức Huy (`@buiduchuy2010qn-prog`)** | [buiduchuy2010qn-prog/Mochy-Music](https://github.com/buiduchuy2010qn-prog/Mochy-Music) |
| 👑 **Tác giả gốc dự án (Original Authors)** | **Roo (`@realidkroo` / P ASHOKAN)** & **key (`@realkeichi`)** | [realidkroo/Mochy-Music](https://github.com/realidkroo/Mochy-Music) · [Ko-fi](https://ko-fi.com/idkroo) |
| 🤝 **Dự án nền tảng (Upstream Base)** | **ViviMusic (`@vivizzz007`)** & **Metrolist (`@mostafaalagamy`)** | [ViviMusic](https://github.com/vivizzz007/vivi-music) · [Metrolist](https://github.com/mostafaalagamy/Metrolist) |
