# Kiểm tra website online — 07/12/2026

Website: https://opc-revision.vercel.app

## Kết quả thực tế

Đăng nhập quản trị qua HTTPS thành công bằng tài khoản được chủ website cung cấp. Không lưu mật khẩu hoặc cookie trong mã nguồn/báo cáo.

Lúc bắt đầu, database online có 0 học sinh và 0 lượt khám. Đã nhập danh sách riêng 215 học sinh bằng API quản trị, sau đó đăng nhập lại và đối chiếu từng mã, họ tên, lớp, giới tính với `.data/student-roster.json`. Kết quả khớp 215/215. Hai học sinh trùng tên được giữ riêng theo hai mã đã xác nhận với người dùng.

| Lớp | Học sinh online |
| --- | ---: |
| 3A | 38 |
| 3B | 37 |
| 4A | 39 |
| 4B | 41 |
| 5A | 31 |
| 5B | 29 |

`node scripts/qa-online.mjs` hoàn thành **305 xác nhận**, không có xác nhận thất bại. Bản ghi chi tiết nằm tại `.data/qa-online/report.json` và được Git bỏ qua.

- Trang chủ, dự án, tạm dừng ủng hộ, đăng nhập, dashboard, quản lý, danh sách học sinh và phiếu cũ đều phản hồi đúng.
- Khách không đọc được API riêng hoặc Excel/CSV; trang quản trị chuyển về đăng nhập.
- Cookie đăng nhập có Secure, HttpOnly và SameSite=Lax; phản hồi dữ liệu riêng có `private, no-store`.
- Danh sách online có đủ 215 mã duy nhất và khớp dữ liệu nguồn.
- API từ chối ngày sai, danh sách rỗng/trùng mã, content type sai, origin khác, mã học sinh không tồn tại, thị lực/AXIS/dấu hiệu không hợp lệ.
- Excel tải được, có 37 cột, hai trang tính và bốn ảnh biểu đồ; CSV chứa các cột mới. Hiện không có lượt khám nên tệp xuất chỉ có tiêu đề và dashboard rỗng.
- Kiểm tra được 22 tài nguyên JS/CSS/ảnh trên cùng tên miền, không gặp 404.
- Menu khách ẩn các mục quản trị và ủng hộ; chỉ hiển thị một điểm trường hiện tại.
- Đăng xuất trả cookie hết hạn.

Không tạo học sinh giả hay kết quả khám giả trên Production. Các yêu cầu ghi dùng để kiểm tra từ chối đều bị chặn trước khi lưu. Bản chụp dữ liệu khám trước/sau giống nhau: 0 lượt khám. Kiểm tra thành công việc nhập và đọc bền vững danh sách online; các trường hợp lưu kết quả khám hợp lệ, sửa đồng thời và mất mạng đã được kiểm thử riêng bằng dữ liệu tổng hợp local/libSQL, chưa ghi thử hồ sơ y tế trên Production.

## Cảnh báo hydration trong ảnh

Ảnh báo hai thuộc tính `data-be-installed="true"` và `data-liner-highlight-ready="true"` trên `<html>`. HTML nhận trực tiếp qua HTTPS từ các trang online không chứa hai thuộc tính này; mã nguồn ứng dụng cũng không tạo chúng.

Đã tái hiện đúng cảnh báo bằng kiểm thử: server render `RootLayout`, mô phỏng tiện ích chèn hai thuộc tính trước khi React hydrate, rồi hydrate tài liệu. Trước sửa, kiểm thử báo đúng phần khác biệt như ảnh. Sau sửa tại `src/app/layout.tsx`, kiểm thử đạt.

Bản sửa dùng `suppressHydrationWarning` **chỉ trên hai thẻ chứa `<html>` và `<body>`** để chấp nhận khác biệt thuộc tính do tiện ích trình duyệt. Kiểm tra DevTools trên Chrome thực tế cũng cho thấy thuộc tính LINER/Grammarly trên `<body>`; đã tái hiện và sửa cả trường hợp này. Không thêm các thuộc tính của tiện ích vào HTML server. Không tắt SSR. Kiểm thử riêng xác nhận khác biệt thật trong nội dung con vẫn được phát hiện và sự kiện bấm nút vẫn hoạt động.

Tham khảo: [nguyên nhân hydration của Next.js](https://nextjs.org/docs/messages/react-hydration-error) và [phạm vi một cấp của suppressHydrationWarning trong React](https://react.dev/reference/react-dom/client/hydrateRoot#suppressing-unavoidable-hydration-mismatch-errors).

Bản sửa hydration ban đầu được chuẩn bị trong mã local. Sau khi người dùng commit/push, đợt hậu kiểm bên dưới đã xác nhận bản sửa có trên Vercel. Việc nhập 215 học sinh đã thực hiện trực tiếp online và dữ liệu vẫn được giữ sau deploy.

## Chạy lại

```powershell
npm.cmd run test:qa
npm.cmd run build
node scripts/qa-online.mjs
```

`test:qa` gồm 23 kiểm thử, trong đó bốn ca mới kiểm tra hydration. Script online cố định tên miền ở trên, đọc `QA_ONLINE_USERNAME`/`QA_ONLINE_PASSWORD` từ môi trường; nếu không có thì dùng `ADMIN_USERNAME`/`ADMIN_PASSWORD` local. Không ghi các giá trị này vào repo. Script chỉ kiểm tra đọc và các yêu cầu ghi không hợp lệ; không nhập lại danh sách hoặc tạo phiếu.

## Kiểm tra trực tiếp bằng Chrome

Dịch vụ trình duyệt nhúng ban đầu không khả dụng. Đã khôi phục kiểm tra bằng cửa sổ Chrome đang mở RE:VISION, tạo tab online riêng, sau đó đăng xuất, đóng tab kiểm tra và trả lại tab local cùng kích thước cửa sổ ban đầu.

Đã thực hiện trực tiếp:

- Đăng nhập và chuyển tới dashboard; KPI/lượt khám đều bằng 0, không có lỗi đọc dữ liệu.
- Mở danh sách 215 học sinh. Lọc 3A ra 38 em; tìm không dấu `dang` trong lớp này ra đúng hai mã `0005` và `0006`; chọn gợi ý bằng phím mũi tên/Enter mở đúng mã.
- Mở hai loại phiếu; kiểm tra bố cục mắt trái/phải ở chiều rộng desktop 1536px.
- Nhập `1, 3, 10`: các dấu hiệu cập nhật; quan sát trực tiếp ô 1 và 3 được chọn, các ô bên cạnh không được chọn. Số 10 được xác nhận trong kiểm thử DOM; chưa lưu nội dung này lên Production.
- Chuyển học sinh khi chưa lưu xuất hiện xác nhận; hủy giữ nguyên `1, 3, 10`; chấp nhận bỏ bản nhập chuyển đúng sang mã còn lại và phần nhập mới trống.
- Nhập `11` rồi Enter bị chặn; để trống rồi Enter yêu cầu xác nhận phiếu không đánh dấu. Không gửi phiếu hợp lệ lên database.
- Tải lại khi còn bản nhập thử xuất hiện cảnh báo của trình duyệt. Sau khi bỏ bản thử, danh sách trở lại 215/215, không còn học sinh đang chọn. Dashboard vẫn 0 lượt khám.
- Giả lập rộng 400px: menu quản trị mở đúng các mục, tiêu đề và bộ lọc xếp trong một cột, danh sách nằm trong vùng cuộn. Đây là giả lập Chrome, chưa kiểm tra thiết bị Android/iOS thật.
- Trong Elements quan sát được hai thuộc tính trên `<html>` cùng các thuộc tính LINER/Grammarly trên `<body>`. Console có một cảnh báo phát ra từ `chrome-extension://…/liner-core.be.js` về SDK của LINER; không quan sát thấy lỗi ứng dụng trong phiên kiểm tra này. Không thay đổi bảo mật cookie của website theo nội dung cảnh báo từ tiện ích.

## Giới hạn còn lại

Chưa lưu kết quả khám giả hợp lệ hoặc thử ghi đè đồng thời trên hồ sơ y tế Production để giữ dữ liệu học sinh nguyên vẹn. Các tình huống đó được kiểm thử bằng database tổng hợp local/libSQL. Chưa kiểm tra mọi thiết bị/trình duyệt hoặc mọi tình huống mạng thực tế.

## Hậu kiểm sau commit/push

Ngày 07/12/2026, sau khi người dùng báo đã commit/push, kiểm tra lại bản Production. Commit local hiện tại: `a61f7dd` (`testing and update workflow`).

- Dữ liệu server của trang đăng nhập đã chứa `suppressHydrationWarning: true` trên đúng cả `<html>` và `<body>`. Đây là xác nhận bản sửa đã đến deployment online; các cờ không xuất thành thuộc tính HTML thông thường nên được đọc từ dữ liệu server của React, không thực thi script tải từ website.
- Đã bổ sung hai xác nhận này vào `scripts/qa-online.mjs`. Chạy lại đạt **307/307**, không có xác nhận thất bại.
- Danh sách vẫn có 215 học sinh, khớp nguồn từng mã/tên/lớp/giới tính. Các lớp giữ nguyên 38, 37, 39, 41, 31, 29 em.
- Đăng nhập, phân quyền, xuất Excel/CSV, 37 cột, hai trang tính, bốn biểu đồ và 22 tài nguyên vẫn đạt.
- Dữ liệu khám trước/sau đều 0 lượt; bản chụp dữ liệu không đổi, không tạo hồ sơ y tế thử trên Production.

Ở lần hậu kiểm này không còn cửa sổ trình duyệt đang mở. Dịch vụ trình duyệt tách biệt báo `The browser access host is unavailable`. Bộ duyệt tự động từ chối mở hồ sơ Chrome vì có thể khôi phục tab riêng tư ngoài phạm vi RE:VISION; đã hỏi người dùng cho phép trước khi mở hồ sơ đó. Chưa xác nhận lại console bằng trình duyệt thật sau lần deploy này; việc kiểm tra trực tiếp ở mục trên thuộc lần kiểm tra trước deploy.
