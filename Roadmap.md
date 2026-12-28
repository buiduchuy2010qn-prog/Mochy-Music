# 🗺️ Lộ Trình Phát Triển — Mochy Music (Bản Việt Hóa Đa Nền Tảng)

> **Cập nhật lần cuối:** `28/12/2026`  
> **Phiên bản mới nhất:** 📱 Android **`v12.4.1 (build#1312)`** · 🪟🐧 Desktop Windows & Linux **`v12.3.6 (build#1306)`**

---

## ✅ Đã Hoàn Thành

### 🎧 Audio Lab Studio DSP & Lossless FLAC (Android `v12.3.7` – `v12.4.1`)
- [x] **Bộ giải mã gốc `libFLAC 1.5.0` C++/NDK (`libmochyflac.so`)** giải mã chuẩn 16/24-bit integer PCM, căn trang 16 KB Android 15+.
- [x] **Monochrome v3.0 (Conductor v2 API)** + thẻ xác minh phiên trực quan (`WebCheckCardHost`), giữ tương thích máy chủ tự thêm (`HiFi`, `Streamer`, `Relay`).
- [x] **USB DAC Audio Pass (`libmochypass.so`)** với chọn tần số mẫu thông minh (`RateChoice` + `SincResampler`), âm lượng phần mềm có TPDF dither cho Android 14+ Bit-Perfect và chặn `8D Audio` / `Vocal` / `Adaptive Loudness` đúng chuẩn qua `PassBlockers`.
- [x] **Tự nâng cấp mượt `Opus → FLAC`** (`QualityUpgradeDirector`) tự căn nhịp khởi âm, cân bằng độ lớn qua `AudioSpectrum` và crossfade `600ms`.
- [x] **4× True-Peak Limiter (`TruePeakDetector` chuẩn ITU-R BS.1770-4)** trên cả Equalizer (`-0.3 dBTP`) và Loudness (`-0.5 dBTP`).
- [x] **Soft-Bypass đường cong cosine (`SoftBypassRamp`)** bật/tắt êm mượt không tiếng "tạch" trên toàn bộ hiệu ứng Audio Lab.
- [x] **Vang phòng thu 8 kênh Hadamard FDN-8 (`ReverbAudioProcessor`)** thay thế Freeverb cũ, ổn định tới `192 kHz`.
- [x] **Nâng giọng hát động & Giảm âm gió De-Esser 7.2 kHz (`DynamicVocalAudioProcessor` + `VocalCard`)**.
- [x] **Bù âm lượng thích ứng ISO 226 (`Adaptive Loudness`)** tự đồng bộ theo mức âm lượng hệ thống × trình phát.
- [x] **Cấu hình âm thanh riêng theo từng thiết bị phát (`DeviceAudioProfiles`)** chống tràn cài đặt tai nghe ra loa ngoài.
- [x] **Vá lỗi khởi động `v12.4.1`:** sửa thứ tự khởi tạo `playerVolume` trước `updateAdaptivePlaybackVolume()` trong `MusicService.onCreate()` kèm unit test hồi quy.

### 🧩 Hệ Sinh Thái Module, Giao Diện & Re'cap (Android `v12.0.0` – `v12.3.2`)
- [x] **5 module nguồn nhạc** (`Monochrome`, `Zing MP3`, `SoundCloud`, `JioSaavn`, `Apple Music`) + định tuyến thông minh `SmartProviderRouter` (nhận diện nhạc Việt & mạng Wi-Fi / 4G).
- [x] **4 giao diện Look Modules** cài 1 chạm qua `modules/catalog.json` (*Kính Lỏng Trong Suốt, Đen Tuyệt Đối OLED, iPod Cổ Điển, Đĩa Than Phòng Thu*).
- [x] **Re'cap 60fps:** xuất Video MP4 1080p @ 60fps kèm nhạc nền, xuất Ảnh Hóa đơn từng phần, 8 danh hiệu Hệ người nghe Tiếng Việt, Streak & lưu Top 25 thành Playlist.
- [x] **Tối ưu tài nguyên & máy yếu (`v12.3.2`):** gộp 15+ HTTP client vào `AppProxy.sharedClient`, vá rò rỉ socket/memory/coroutine, hỗ trợ đầy đủ Android 7.0+ (`minSdk 24`) & bản `universal` 32-bit kèm công tắc *Tối ưu cho máy yếu*.
- [x] **Dịch lời bài hát AI & Tiện ích:** Gemini (`gemini-3.5-flash-lite` + `Romanized`), Mistral, DeepL, Widget màn hình chính (`2x2 / 4x1 / 4x2`), Discord RPC Canvas/GIF, chia sẻ Locket & Wikipedia Tiếng Việt.
- [x] **Việt hóa 100%** toàn bộ 35 tệp ngôn ngữ XML đồng bộ tuyệt đối giữa `values-vi/` và `values-vi-rVN/`.

### 🪟 Ứng Dụng Máy Tính Windows & Linux (`v12.3.3` – `v12.3.6`)
- [x] **Kiến trúc 3 vùng chuẩn Windows 10/11** giữ nguyên tone Đen Thuần & Kính Mờ của Mochy Music, phím tắt đầy đủ, SMTC Media Controls & JumpList Taskbar.
- [x] **YouLyPlus Karaoke từng chữ + SponsorBlock căn khớp Official MV** và kiểm duyệt thời lượng `±10s` loại bỏ lời sai.
- [x] **Sửa lỗi cắt lề trái chữ & quầng sáng lời bài hát (`v12.3.6`)** và sửa lỗi cắt 8px mép trên khi phóng to toàn màn hình.
- [x] **Thoát app dứt điểm & tối ưu GPU/CPU nền (`v12.3.5`):** chỉ thu xuống khay hệ thống khi đang phát nhạc, đóng băng hoạt ảnh khi ẩn cửa sổ.
- [x] **Equalizer 5 băng tần cho nhạc Offline** (`.flac`, `.mp3`, `.wav`, `.m4a`) & chia sẻ/nhập playlist hai chiều `mochypl1:` / `.mochypl` với Android.

### ☁️ Mochy Cloud & Phát Hành Tự Động OTA
- [x] **Mochy Cloud (Supabase):** liên kết hai chiều Google OAuth PKCE ↔ `@username` qua Edge Function `mochy-username-login`, khóa bảo mật RLS chống spam, đồng bộ thư viện & Cloud Handoff.
- [x] **GitHub Actions CI/CD:** tự động chạy toàn bộ unit test, build ABI splits Android + bộ cài Windows/Linux và phát hành bản cập nhật OTA thống nhất.

---

## 🚧 Đang Theo Dõi & Tinh Chỉnh

- [ ] **Kiểm thử thực tế trên nhiều mẫu USB DAC & Android 15/16:** tinh chỉnh thêm phản hồi trạng thái `Audio Pass` và tỷ lệ chuyển đổi mẫu `SincResampler`.
- [ ] **Báo cáo sự cố trực tiếp trong app (Developer Space):** cho phép người dùng xem/sao chép nhanh tệp `files/last_crash.txt` khi cần gửi báo lỗi mà không cần cắm máy tính ADB.
- [ ] **Giám sát độ ổn định Monochrome Conductor v2 & YouTube streams:** theo dõi thay đổi API từ máy chủ nguồn để giữ tốc độ phân giải ổn định.

---

## 🗺️ Kế Hoạch Tiếp Theo

- [ ] **Tích hợp Mochy Cloud & Cloud Handoff trên Desktop Windows/Linux:** mở rộng đồng bộ tài khoản Google / `@username` trực tiếp sang bản máy tính (bên cạnh chia sẻ `mochypl1:` / `.mochypl` hiện có).
- [ ] **Nâng cấp Audio Lab trên Desktop Windows/Linux:** đưa bộ lọc Parametric EQ, Dynamic Vocal và True-Peak Limiter lên bản Electron (WebAudio AudioWorklet).
- [ ] **Đồng bộ chế độ Lossless / Monochrome trên Desktop:** bổ sung tùy chọn chọn nguồn phát FLAC trực tiếp trên Windows/Linux tương đương Android.
- [ ] **Cập nhật bộ ảnh chụp màn hình Tiếng Việt (`fastlane/` & `docs/`):** thay bộ ảnh giao diện gốc bằng ảnh chụp phiên bản Việt hóa mới nhất.

> *Lộ trình có thể thay đổi linh hoạt trong quá trình phát triển và theo phản hồi thực tế của người dùng.*
