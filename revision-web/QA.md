# QA nhánh form — 07/12/2026

Kiểm tra bản làm việc của nhánh `form`, nền commit `75e11bd`, bao gồm các thay đổi chưa commit. Mã chưa được push hoặc deploy trong đợt kiểm tra này.

## Đối chiếu học sinh

Nguồn: `D:\Coding\DANH SÁCH HS 3,4,5 - ĐIỂM TRƯỜNG CHÍNH.docx`. Đã so sánh từng họ tên, lớp, giới tính và mã giữa tài liệu gốc, `.data/student-roster.json` và SQLite local. Kết quả khớp 215/215, không thiếu hoặc thừa. Trường học đúng mặc định Chư Đang Ya.

| Lớp | Học sinh |
| --- | ---: |
| 3A | 38 |
| 3B | 37 |
| 4A | 39 |
| 4B | 41 |
| 5A | 31 |
| 5B | 29 |
| Tổng | 215 |

Hai mã `cdya-2026-0005` và `cdya-2026-0006` trùng tên, lớp, giới tính trong nguồn. Người dùng đã xác nhận đây là hai học sinh khác nhau. Giữ riêng hai mã; kiểm thử học sinh trùng tên xác nhận phiếu không bị ghép nhầm. Không ghi họ tên hay kết quả y tế thật vào báo cáo hoặc mã kiểm thử.

Chạy lại đối chiếu từ `revision-web`:

```powershell
python scripts/verify-student-roster.py 'D:\Coding\DANH SÁCH HS 3,4,5 - ĐIỂM TRƯỜNG CHÍNH.docx'
```

## Lỗi đã sửa

| Vấn đề | Cách xử lý | Xác nhận |
| --- | --- | --- |
| Hai máy/tab cùng sửa một phiếu có thể âm thầm ghi đè | Mỗi phần có phiên bản riêng; cập nhật có điều kiện trong SQL, trả 409 nếu bản đã thay đổi | SQLite, libSQL, HTTP |
| Chuyển học sinh/ngày/loại phiếu trong lúc lưu có thể tạo cuộc đua với phản hồi cũ | Khóa điều khiển khi đang lưu; cập nhật đúng phần trong bộ nhớ, tránh tải lại và xóa bản nhập kế tiếp | DOM, HTTP |
| Liên kết nội bộ hoặc nút tải lại có thể bỏ dữ liệu chưa lưu | Xác nhận khi chuyển qua liên kết, đổi học sinh/ngày/loại phiếu hoặc tải lại; cảnh báo khi đóng/tải lại trang | DOM |
| Hết phiên lúc lưu tự chuyển đăng nhập và mất nội dung | Giữ biểu mẫu, cho mở đăng nhập ở tab mới rồi quay lại lưu | DOM, API từ chối phiên hết hạn |
| Xóa hết dấu hiệu trên phiếu từng có dấu hiệu được coi là xác nhận không có dấu hiệu | Bắt buộc xác nhận lại khi các lựa chọn được xóa | DOM |
| Nhập lại danh sách có thể gán mã đã có sang học sinh khác | Trigger bảo vệ họ tên/lớp/giới tính; nhập API trong một giao dịch và rollback toàn bộ khi xung đột | SQLite, libSQL, HTTP |
| Hai phiếu khác ngày điền chỉ có một ngày trong Excel | Thêm ngày điền riêng của từng phiếu, tổng cộng 37 cột | HTTP/Excel |
| Mục 5 trên web có “nhìn đôi”, khác ảnh phiếu giấy | Luồng mới dùng “Thấy hình ảnh bị nhoè / không rõ”; dữ liệu cũ giữ mô tả cũ, bảng tổng hợp ghi rõ phạm vi | Đối chiếu ảnh, DOM, tiêu đề Excel |
| Phiếu thiếu dấu hiệu dễ bị hiểu là không có dấu hiệu | Ghi “Chưa nhập phiếu dấu hiệu”, để trống các kết quả đó trong Excel và tách nhóm trên biểu đồ | HTTP, hồi quy |
| Chuyển SQLite sang Turso có thể gắn phiếu local vào mã đang thuộc người khác online | Dừng khi xung đột nhận diện, giữ phần online đã có, bổ sung phiên bản cho phần local được chuyển | Hồi quy công cụ chuyển dữ liệu |

## Kết quả kiểm tra

- `npm.cmd run test:qa`: **19 kiểm thử đạt**, gồm 5 kiểm thử thao tác trong DOM giả lập. Không dùng danh sách thật trong các ca thao tác.
- `node scripts/qa-http.mjs`: **301 xác nhận đạt** trên máy chủ Next.js riêng tại `127.0.0.1:3100`.
- `npm.cmd run build`: đạt biên dịch, kiểm tra kiểu và tạo bản production.
- Đối chiếu dữ liệu nguồn: đạt 215/215.

Phạm vi gồm đăng nhập sai mật khẩu; phiên hết hạn/sai vai trò/sai chủ thể; chặn khách; chống ghi khác origin; JSON sai/quá lớn; danh sách trùng mã; giữ riêng người trùng tên; nhập hai phiếu bất kỳ thứ tự; cùng nhập và xung đột; khám lại; giới hạn thị lực/AXIS; số âm, số 0 và ô trống; tìm kiếm không dấu kết hợp lớp; gợi ý bằng bàn phím; nhập số dấu hiệu; giữ nội dung khi lỗi; Excel/CSV và bảo vệ chuỗi giống công thức; hai trang tính cùng bốn biểu đồ; render trang công khai/quản trị và trạng thái tạm dừng ủng hộ.

Các ca SQL của nhánh Turso chạy qua client libSQL với database bộ nhớ. Kiểm tra này xác nhận SQL và kết quả client; chưa xác nhận mạng, token hay cấu hình của database Turso online.

## Chạy lại kiểm thử

Trong `revision-web`:

```powershell
npm.cmd install
npm.cmd run test:qa
npm.cmd run build
```

HTTP chỉ chạy trên môi trường tách riêng. Đợt này dùng `D:\Coding\OPC\.qa-revision` với bản sao mã nguồn, database SQLite riêng và thông tin đăng nhập tổng hợp `qa-local` / `qa-local-test-only`. Thư mục này được Git bỏ qua và máy chủ chỉ lắng nghe loopback. Không cấu hình tài khoản QA này trên website thật.

Để chạy lại HTTP sau khi cập nhật bản sao `src`, mở terminal riêng tại thư mục QA:

```powershell
cd D:\Coding\OPC\.qa-revision
node node_modules/next/dist/bin/next dev --port 3100 --hostname 127.0.0.1
```

Sau đó, tại `revision-web`, chạy `node scripts/qa-http.mjs`. Ca HTTP để lại hồ sơ tổng hợp trong database QA để có thể xem lại; không ghi vào `.data/revision.sqlite` của ứng dụng thật. Dừng máy chủ QA sau khi dùng. Không chạy script HTTP với tài khoản hoặc database thật.

## Giới hạn xác nhận

Chưa nghiệm thu trực quan trên trình duyệt thật hoặc các kích thước màn hình: dịch vụ trình duyệt nhúng không khả dụng; điều khiển cửa sổ website bị lỗi phiên. Truy cập cửa sổ Chrome đang mở Google Drive riêng tư bị bộ duyệt tự động từ chối vì nằm ngoài phạm vi. Đã hoàn tất kiểm tra DOM giả lập, HTTP và build, nhưng các kiểm tra đó không thay thế nghiệm thu bố cục/hiệu ứng trong trình duyệt thật.

Bản Vercel và kết nối Turso online chưa được triển khai/kiểm tra trực tiếp. URL/token hiện tại được giữ; mã tự thêm bảng/trigger và phiên bản phiếu. Cần đưa mã mới lên Vercel để các sửa lỗi áp dụng online. Danh sách riêng vẫn nhập qua khu vực quản trị hoặc công cụ `import:turso`.

## Đợt kiểm tra online tiếp theo

Đã thực hiện kiểm tra HTTPS/API trên Production và nhập danh sách 215 học sinh lên database online ở lượt tiếp theo. Xem [QA-ONLINE.md](QA-ONLINE.md) để biết kết quả mới, phạm vi xác nhận và bản sửa hydration. Các giới hạn ở trên mô tả đợt kiểm tra local ban đầu.
