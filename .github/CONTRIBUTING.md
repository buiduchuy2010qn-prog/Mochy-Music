# Đóng Góp Cho Mochy Music (Contributing Guide)

Cảm ơn bạn đã quan tâm và muốn đóng góp cho **Mochy Music (Bản Việt Hóa Toàn Diện — Android, Windows & Linux)**!

> [!NOTE]
> Mochy Music là dự án mã nguồn mở độc lập theo giấy phép **[GNU GPL-3.0](../LICENSE)**, không liên kết hay được tài trợ bởi YouTube, Google, Spotify, Apple, Last.fm, Shazam hoặc bất kỳ bên thứ ba nào.

## Môi trường phát triển

- **Android (`app/`, `modules/`, `providers/`):** Android Studio ổn định mới nhất, **JDK 21**, Android NDK `27.0.12077973` (biên dịch `libmochyflac.so` & `libmochypass.so`). Hỗ trợ từ **Android 7.0+ (`minSdk 24`)** đến Android mới nhất (`targetSdk 37`).
- **Desktop Windows / Linux (`desktop/`):** Node.js 20+ & Electron 33 (`cd desktop && npm install && npm test`).
- **CI/CD ưu tiên GitHub Actions:** Mỗi PR hoặc push lên `main` sẽ tự động chạy bộ unit test cho cả Android (`:app` & 6 module) và Desktop (`node --test`).

## Quy tắc khi thay đổi mã nguồn

1. **Tạo nhánh riêng (branch)** theo tên ngắn gọn, rõ mục đích (ví dụ: `fix/audio-lab-crash`, `feat/desktop-eq`).
2. **Tách bạch Android và Desktop:** Không chỉnh sửa các tệp trong `desktop/` khi làm bản vá chỉ cho Android và ngược lại (workflow `.github/workflows/build.yml` tự phát hiện nền tảng thay đổi để đóng gói chính xác).
3. **Đồng bộ Tiếng Việt 100%:** Khi thêm hoặc sửa chuỗi giao diện Android, bắt buộc đồng bộ trùng khớp cả hai thư mục `app/src/main/res/values-vi/` và `app/src/main/res/values-vi-rVN/` (UTF-8 không BOM, không trùng khóa).
4. **Kiểm tra tương thích ngược:** Luôn bọc kiểm tra `Build.VERSION.SDK_INT` khi dùng API Android mới để máy Android 7.0–8.1 (32-bit `universal`) không bị crash.
5. **Viết unit test & kiểm tra kỹ:** Thêm test cho mọi logic DSP, định tuyến nguồn nhạc, đồng bộ Cloud hoặc sửa lỗi khởi động trước khi mở PR.
6. **Không commit khóa bí mật / token / cookie** hay mã bỏ qua DRM / tường thu phí.

## Báo lỗi (Bug Reports)

Mở một [Issue mới](https://github.com/buiduchuy2010qn-prog/Mochy-Music/issues/new/choose) và cung cấp:
- Nền tảng & phiên bản ứng dụng (ví dụ: `Android v12.4.1 arm64/universal` hoặc `Windows v12.3.6 Setup/Portable`)
- Thiết bị & phiên bản hệ điều hành (ví dụ: Samsung Android 14, Windows 11 x64)
- Các bước tái hiện lỗi, ảnh chụp màn hình hoặc log lỗi (`adb logcat -s MochyCrash` / `files/last_crash.txt`)

## Giấy phép & Ghi công

Mọi đóng góp đều được phát hành theo **[GNU General Public License v3.0](../LICENSE)**. Vui lòng giữ nguyên thông báo bản quyền của tác giả gốc (**@realidkroo / P ASHOKAN**, **@realkeichi**, **ViviMusic**, **Metrolist**) và ghi rõ nguồn mã bên thứ ba tuân thủ GPL-3.0.
