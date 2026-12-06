# RE:VISION – SEE CLEARER - DREAM BIGGER

Website Next.js App Router cho dự án hỗ trợ kiểm tra thị lực và trao kính cho trẻ em tại Gia Lai.

## Chạy trên máy tính

Yêu cầu Node.js 22.13 trở lên. Từ thư mục gốc repo, dùng PowerShell:

```powershell
cd revision-web
npm.cmd install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
```

Trên PowerShell, gọi `npm.cmd` để chạy npm khi chính sách thực thi chặn `npm.ps1`.

Mở [localhost:3000](http://localhost:3000). Khởi động lại máy chủ sau khi sửa `.env.local`.

## Phân biệt các tệp môi trường

`.env.example` là mẫu liệt kê các tên biến và hướng dẫn điền. Next.js đọc các giá trị thật từ `.env.local` khi chạy trên máy. `.env.local` được Git bỏ qua để giữ riêng mật khẩu và khóa. Các giá trị trên máy cần được khai báo riêng trong dự án Vercel.

Đăng nhập cần đủ `ADMIN_USERNAME`, `ADMIN_PASSWORD` và `JWT_SECRET` có ít nhất 32 byte. Thông báo “Quản trị viên chưa được cấu hình” xuất hiện khi thiếu một trong ba giá trị này hoặc khóa ký quá ngắn. Nhật ký máy chủ cho biết tên biến chưa hợp lệ và giữ riêng giá trị của chúng.

Để sửa trên Vercel, mở đúng project → **Settings → Environment Variables**, thêm ba giá trị tương ứng trong `.env.local`, chọn môi trường **Production** cho tên miền chính và **Preview** nếu cần thử nhánh. Sau khi lưu, vào **Deployments → Redeploy** để tạo deployment mới. Giữ tên biến đúng như mẫu và giữ các giá trị ở phía máy chủ. Cấu hình **Root Directory** thành `revision-web`.

## Quyền truy cập phiếu sàng lọc

Quản trị viên đăng nhập qua `/login` để nhìn thấy mục **Sàng lọc** và **Quản lý** trên cả thanh điều hướng máy tính và menu điện thoại. Trang `/screening`, màn hình xác nhận và API gửi phiếu đều kiểm tra phiên quản trị. Khi phiên hết hạn, cần đăng nhập lại trước khi tiếp tục.

Để thiết bị khác tại trường mở website, chạy `npm.cmd run dev -- --hostname 0.0.0.0` và mở `http://<IP-máy-chủ>:3000` trong cùng mạng. Chỉ dùng chế độ phát triển trên mạng tin cậy. Khi vận hành với hồ sơ học sinh, dùng HTTPS. Chế độ SQLite lưu và đọc phiếu qua mạng nội bộ ngay cả khi máy chủ mất Internet.

## Lưu và xuất dữ liệu trên máy tính

Đặt `SUBMISSION_STORAGE=sqlite` trong `.env.local` để dùng cơ sở dữ liệu SQLite trên máy chạy website. Ứng dụng tạo `.data/revision.sqlite` khi đọc hoặc lưu phiếu lần đầu. Tắt và mở lại website vẫn giữ nguyên các phiếu đã lưu. Để sao lưu, dừng máy chủ rồi sao chép tệp SQLite đến nơi dành riêng cho ban tổ chức.

Mở [trang quản trị](http://localhost:3000/login), đăng nhập rồi bấm **Tải Excel** hoặc **Tải CSV**. Cả hai nút xuất toàn bộ phiếu, kể cả khi bảng đang lọc. Excel gồm hai trang tính: **Phieu sang loc** chứa 37 cột (gồm mã học sinh, trạng thái và ngày điền riêng của hai phiếu) và **Dashboard** chứa bốn biểu đồ cùng số liệu tổng hợp. Biểu đồ Excel được nhúng dưới dạng ảnh tại thời điểm xuất. CSV có cùng các cột dữ liệu. Có thể mở Excel bằng Google Sheets trên Google Drive. Giữ các tệp xuất ở nơi riêng tư vì chúng chứa hồ sơ học sinh.

Khi chuyển sang `SUBMISSION_STORAGE=google-sheets`, ứng dụng đọc và ghi trực tiếp vào bảng tính đã cấu hình. Muốn chuyển các phiếu local, tải CSV trước khi đổi chế độ và nhập vào tab `Submissions` của bảng tính mới còn trống. Giữ ngày khám ở dạng văn bản ISO `YYYY-MM-DD`. Dữ liệu giữa hai nguồn được chuyển thủ công.

## Lưu dữ liệu online bằng Turso

Vercel dùng Turso để lưu dữ liệu bền vững. Đăng nhập tại https://app.turso.tech, tạo database mới cho RE:VISION, sao chép Database URL và tạo token có quyền đọc, ghi (Read & Write). Tên nút trên dashboard có thể thay đổi, cần lấy đúng URL database và Database Authentication Token.

Trong Vercel → project opc-revision → Environment Variables, chọn Production và điền:

| Key | Value |
| --- | --- |
| SUBMISSION_STORAGE | turso |
| TURSO_DATABASE_URL | URL của database, dạng libsql://…turso.io hoặc HTTPS |
| TURSO_AUTH_TOKEN | Token có quyền đọc và ghi |

Đặt token ở loại Secret. Giữ ba biến ADMIN_USERNAME, ADMIN_PASSWORD và JWT_SECRET cho đăng nhập. Sau khi lưu cấu hình, deploy mã mới từ GitHub rồi Redeploy nếu cần áp dụng biến mới. Ứng dụng tự tạo bảng submissions cho phiếu cũ và hai bảng roster_students, roster_visits cho luồng nhập theo danh sách. Dashboard và Excel đọc từ cùng nguồn Turso. Các biến GOOGLE_* chỉ được dùng khi chủ động chọn google-sheets.

Local có thể tiếp tục đặt SUBMISSION_STORAGE=sqlite trong .env.local. Muốn kiểm tra bằng cùng database online, đặt SUBMISSION_STORAGE=turso và hai biến TURSO_* vào .env.local rồi khởi động lại máy chủ. Chọn database riêng cho dữ liệu thử.

### Chuyển các phiếu SQLite cũ sang Turso

Thêm TURSO_DATABASE_URL và TURSO_AUTH_TOKEN vào .env.local, giữ tệp .data/revision.sqlite, rồi chạy từ thư mục revision-web:

```powershell
npm.cmd run import:turso
```

Công cụ đọc SQLite và nhập sang Turso, giữ ngày nộp và toàn bộ nội dung phiếu. Mỗi phiếu đã nhập có dấu nhận để khi chạy lại sau lỗi không bị nhập thêm lần nữa. Phiếu từng được chuyển thủ công trước đây cần được đối chiếu riêng. Database online cấp STT mới cho các phiếu nhập. Tệp SQLite gốc tiếp tục được giữ để dùng local.

Trước khi dùng tại điểm trường, đăng nhập trên tên miền Vercel, gửi một phiếu thử, kiểm tra dashboard, tải Excel, rồi tải lại trang để xác nhận phiếu đã được lưu.

## Cấu hình Google Sheets (tùy chọn)

Chọn `SUBMISSION_STORAGE=google-sheets` để dùng nguồn này. Máy chủ cần Internet để đọc và ghi bảng tính.

1. Trong [Google Cloud Console](https://console.cloud.google.com/), tạo hoặc chọn dự án, rồi bật **Google Sheets API**.
2. Vào **IAM & Admin → Service Accounts**, tạo tài khoản dịch vụ. Trong **Keys**, tạo khóa JSON. Giữ file này ở nơi riêng tư.
3. Tạo một bảng tính riêng, rồi chia sẻ bảng tính với email tài khoản dịch vụ ở quyền **Editor**. Chỉ gửi quyền xem hoặc sửa cho các tài khoản ban tổ chức cần quyền truy cập.
4. Điền biến môi trường theo bảng dưới. Với private key, có thể giữ ký tự xuống dòng của PEM trong giá trị nhiều dòng hoặc dùng chuỗi `\n` trong giá trị.
5. Gửi một phiếu thử. Ứng dụng tự tạo tab theo ngày điền phiếu (YYYY-MM-DD), kèm 32 tiêu đề cột A:AF. Mỗi hàng từ hàng 2 là một phiếu. Các tab Submissions định dạng cũ tiếp tục được đọc và dữ liệu cũ sẽ được phân ngày theo thời gian nộp ở múi giờ Việt Nam.

| Biến môi trường | Giá trị |
| --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` trong khóa JSON |
| `GOOGLE_PRIVATE_KEY` | `private_key` trong khóa JSON, gồm cả dòng BEGIN/END |
| `GOOGLE_SHEET_ID` | Đoạn giữa `/d/` và `/edit` trong URL bảng tính |
| `ADMIN_USERNAME` | Tên tài khoản ban tổ chức |
| `ADMIN_PASSWORD` | Mật khẩu dài, ngẫu nhiên, dành riêng cho website |
| `JWT_SECRET` | Bí mật ký phiên, ít nhất 32 byte và dành riêng cho website |

Tạo bí mật ngẫu nhiên bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Nếu giá trị trong `.env.local` chứa dấu đô la, viết `\$` để Next.js giữ ký tự này. Mỗi phiên quản trị hết hạn sau 8 giờ. Đổi `JWT_SECRET` để thu hồi toàn bộ phiên hiện tại.

## Triển khai Vercel

1. Import repo vào Vercel, chọn preset **Next.js** và đặt **Root Directory** thành `revision-web`.
2. Chọn phiên bản Node.js 22 hoặc mới hơn. Đặt `SUBMISSION_STORAGE=turso`, thêm `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` và ba biến đăng nhập trong **Settings → Environment Variables** cho môi trường cần dùng. Dùng bảng tính riêng cho các lần thử nếu cấu hình Preview.
3. Deploy. Các API dùng Node.js Functions. Edge Middleware kiểm tra phiên trên `/dashboard` và `/screening`. Trang và API quản trị cũng kiểm tra phiên trước khi truy xuất hoặc ghi dữ liệu. Cấu hình biến mới cần được áp dụng bằng một deployment mới.
4. Trên tên miền HTTPS, kiểm tra hai phiếu của cùng học sinh được ghép thành một hàng và xuất đủ 37 cột trong Excel. Đăng nhập, lọc phiếu và tải cả Excel lẫn CSV. Dùng database riêng cho dữ liệu thử.
5. Nếu cấu hình Vercel Firewall, đặt giới hạn yêu cầu phù hợp cho `POST /api/auth` và `POST /api/screening`.

`npm.cmd run typecheck` kiểm tra TypeScript. `npm.cmd run build` tạo bản production và `npm.cmd start` chạy bản build. Trong bảng điều khiển, KPI “Có dấu hiệu cần kiểm tra” đếm phiếu có ít nhất một dấu hiệu được chọn. Hai phần nhập theo danh sách được tổng hợp thành một lượt khám; lần khám lại ngày khác được giữ riêng. Học sinh trùng tên được phân biệt bằng mã. Ngày khám mặc định và KPI hôm nay dùng múi giờ Việt Nam. Excel và CSV xuất toàn bộ lượt đã nhập ít nhất một phần, có cột ngày để lọc.

Tài liệu tham khảo: [Google Sheets API](https://developers.google.com/workspace/sheets/api/quickstart), [Next.js Middleware](https://nextjs.org/docs/15/app/api-reference/file-conventions/middleware), [Biến môi trường Vercel](https://vercel.com/docs/environment-variables).

## Các trường mới trong phiếu

Phiếu gồm trường học và ngày điền phiếu, cùng sáu thông số riêng cho mắt trái và mắt phải gồm thị lực không kính (/10), SPH (D), CYL (D), AXIS (độ), thị lực có kính (/10) và loại kính. Để trống thông số chưa đo. Thị lực nhập phần tử số từ 0 đến 10, AXIS nhập số nguyên từ 0 đến 180. SPH và CYL có thể là số âm hoặc dương. Các giá trị bằng 0 được lưu và xuất nguyên vẹn.

Trường học mặc định là **Trường TH&THCS Chư Đang Ya** và có thể chỉnh trong phiếu. Lớp gồm 1A, 1B, 1C đến 5A, 5B, 5C. Dữ liệu đã lưu với tên lớp cũ được giữ nguyên và vẫn có thể lọc, xem hoặc xuất.

Ngày khám ghi nhận đợt khám. Ngày điền phiếu được lưu riêng trong từng phần; hàng dữ liệu tổng hợp dùng ngày điền phiếu dấu hiệu nếu đã có, sau đó đến ngày điền kết quả khám. Excel có một tab dữ liệu để lọc theo ngày và một tab dashboard. Với dữ liệu cũ thiếu trường mới, phần thông số để trống và ngày điền phiếu được lấy từ thời gian nộp.

## Dashboard trực tiếp

Sau khi đăng nhập, mở mục Sàng lọc để xem dashboard. Chọn Nhập phiếu sàng lọc để mở biểu mẫu. Dashboard tự tải dữ liệu mới mỗi 10 giây và khi quay lại tab, tạm ngừng tải khi tab bị ẩn. Khi kết nối lỗi, dữ liệu gần nhất được giữ và trạng thái cập nhật báo lỗi. Phiên hết hạn sẽ chuyển về đăng nhập.

Dashboard đếm số phiếu (bao gồm những lần khám lại), số phiếu có dấu hiệu, lượt khám hôm nay và số phiếu có ghi thị lực không kính. Bốn biểu đồ thể hiện số phiếu theo lớp, theo ngày điền, số phiếu ghi nhận từng dấu hiệu và số lượng nhóm có/chưa ghi nhận dấu hiệu. Một phiếu có thể có nhiều dấu hiệu. Dashboard tổng hợp toàn bộ dữ liệu, bộ lọc bên dưới áp dụng cho danh sách phiếu.

Tải Excel xuất bản chụp dữ liệu hiện có ở máy chủ. Biểu đồ là ảnh có bảng số liệu kèm theo, cần xuất lại để nhận dữ liệu mới. Google Sheets trực tiếp vẫn ghi phiếu vào các tab theo ngày.

## Tạm dừng và mở lại ủng hộ

DONATIONS_OPEN mặc định tắt. Khi tắt, menu máy tính/điện thoại, các nút và khối kêu gọi đóng góp cùng banner quyên góp trên trang chủ được ẩn. Link /contribute hiển thị thông báo tạm dừng và không hiển thị QR.

Để mở đợt mới, cập nhật nội dung cần thiết rồi đặt DONATIONS_OPEN=true trong Vercel Environment Variables của Production và deploy lại. Local đặt cùng biến trong .env.local và khởi động lại máy chủ. Code phần ủng hộ được giữ để dùng cho đợt sau.

## Nhập hai phiếu theo danh sách học sinh

Sau khi đăng nhập, chọn **Danh sách học sinh** trên trang Sàng lọc hoặc **Nhập theo học sinh** trong Quản lý. Đường dẫn trực tiếp: `/screening/students`. Dashboard sàng lọc, quản lý và phiếu cũ vẫn được giữ.

Danh sách gốc đã được chuyển thành tệp riêng `.data/student-roster.json`: 215 học sinh thuộc 3A (38), 3B (37), 4A (39), 4B (41), 5A (31), 5B (29). Tệp chỉ chứa mã, họ tên, lớp, giới tính và trường; không nhập các cột dân tộc, nơi ở từ tài liệu gốc. `.data/` được Git bỏ qua. Không đưa danh sách vào `public/` hoặc commit lên GitHub.

1. Chọn **Ngày khám / đợt khám**, rồi lọc lớp, tìm tên hoặc kết hợp cả hai. Tìm kiếm hỗ trợ tên không dấu; gợi ý chỉ lấy học sinh thuộc lớp đang chọn. Dùng phím mũi tên và Enter để chọn gợi ý.
2. Chọn học sinh và mở **Phiếu kết quả khám** hoặc **Phiếu dấu hiệu**. Có thể nhập một loại phiếu cho nhiều học sinh trước, rồi quay lại nhập loại còn lại.
3. Nhập dấu hiệu bằng số `1, 3, 7, 10` (hoặc phân cách bằng khoảng trắng). Số thứ tự từ trái sang phải rồi xuống dòng, giống ảnh phiếu gốc. Các ô chọn cập nhật theo số đã nhập. Phiếu không đánh dấu dấu hiệu nào cần xác nhận riêng.
4. Bấm lưu trước khi chuyển học sinh hoặc loại phiếu. Bảng bên trái hiển thị trạng thái riêng của hai phiếu theo ngày khám.

Hai phần được ghép bằng **mã học sinh + ngày khám**, không ghép bằng tên. Học sinh trùng tên có mã riêng; nhập lại cùng loại phiếu sẽ cập nhật phần đó, giữ nguyên phần kia. Khám lại ngày khác tạo lần khám mới. Nhập hai phiếu đồng thời không ghi đè lẫn nhau. Dữ liệu cũ ở bảng `submissions` vẫn được đọc và xuất nhưng không tự ghép theo tên để tránh ghép nhầm.

SQLite/Turso tự tạo thêm `roster_students` và `roster_visits`; tiếp tục dùng cùng Database URL và token đọc/ghi hiện tại. Không cần tạo database mới hoặc đổi khóa. Các phiếu chưa nhập dấu hiệu được đánh dấu **Chưa nhập**, để trống kết quả dấu hiệu trong Excel và được phân biệt trên biểu đồ. Không coi phiếu còn thiếu là học sinh không có dấu hiệu.

### Đưa danh sách lên bản Vercel

Sau khi deploy mã mới và đặt `SUBMISSION_STORAGE=turso`, đăng nhập trên website online, mở `/screening/students` → **Nhập danh sách từ tệp riêng** → chọn `.data/student-roster.json` trên máy. Nhập lại cùng mã và cùng thông tin nhận diện giữ nguyên kết quả khám. Mã đã gắn với họ tên, lớp hoặc giới tính khác sẽ bị chặn để tránh chuyển nhầm hồ sơ. Kiểm tra tổng số hiển thị là 215. Danh sách lưu trên Turso, không tự đi theo GitHub/Vercel vì tệp riêng đã được bỏ qua.

Nếu muốn chuyển cả danh sách lẫn các phiếu local, cấu hình hai biến `TURSO_*` trong `.env.local` rồi chạy `npm.cmd run import:turso`. Công cụ chuyển cả hai bảng mới; chạy lại không tạo thêm cùng học sinh/ngày khám và chỉ bổ sung phần phiếu online còn trống. Các phần đã có online được ưu tiên giữ nguyên. Luồng danh sách học sinh cần SQLite hoặc Turso; chế độ Google Sheets chỉ hỗ trợ phiếu cũ.

## Kiểm thử hồi quy

Chạy `npm.cmd run test:qa` để kiểm tra schema, lưu hai phiếu, xung đột đồng thời, nhập lại danh sách, chuyển SQLite sang Turso và thao tác nhập trong DOM giả lập. Các kiểm thử dùng database tạm và dữ liệu tổng hợp, không ghi vào database thật. Chi tiết kết quả và cách chạy kiểm tra HTTP/đối chiếu danh sách nằm trong [QA.md](QA.md).

Khi phiếu được người khác sửa sau lúc mở, hệ thống trả thông báo xung đột và giữ nội dung đang nhập. Chọn **Tải lại danh sách** sau khi đối chiếu để nhận phiên bản mới. Khi hết phiên đăng nhập, mở liên kết đăng nhập ở tab mới rồi quay lại lưu. Trong lúc đang lưu, các điều khiển đổi học sinh, ngày khám và loại phiếu được khóa.

Để kiểm tra website online hiện tại, chạy `node scripts/qa-online.mjs` với thông tin đăng nhập quản trị trong môi trường local. Script chỉ đọc dữ liệu, kiểm tra xuất tệp và các yêu cầu không hợp lệ; không tạo hồ sơ khám giả. Kết quả mới nhất và phân tích cảnh báo hydration do tiện ích trình duyệt nằm trong [QA-ONLINE.md](QA-ONLINE.md).
