# Quyết định giao diện quản trị: cuộn vô hạn

- **Ngày chốt:** 2026-11-24; cập nhật theo yêu cầu chủ dự án ngày 2026-12-11.
- **Phạm vi:** Mọi danh sách động và bộ chọn trong các khu ADMIN, CONTENT_AUTHOR, EXAMINER, STAFF_MANAGER, SALES_STAFF; gồm người dùng, nhật ký tài khoản và hàng đợi lỗi.
- **Nguồn quy ước:** [admin-ui.md](../constraints/admin-ui.md), mục 3.

Danh sách dùng `useCursorList` và `InfiniteSentinel` để lấy tiếp `nextCursor` từ máy chủ. Bộ lọc, tìm kiếm và sắp xếp phải gửi tới API; đổi điều kiện bắt đầu lại không có cursor. Hook hủy request cũ, không trộn dữ liệu giữa tài khoản/vai trò/phạm vi quyền. STT nối tiếp giữa các lô, bộ đếm dùng tổng API khi có; lô sau trả null thì giữ tổng trước đó, null không phải 0. Tiêu đề bảng dính ở đầu vùng cuộn. Sau thao tác ghi, gọi `refresh()` để tải lại từ đầu. Lỗi khi tải thêm giữ các dòng hiện tại và hiển thị nút thử lại tại cuối danh sách. Sentinel nằm trong vùng cuộn thực tế, theo đúng hướng (gồm tab khóa học cuộn ngang); nút Tải thêm vẫn dùng được bằng bàn phím. Không tải toàn bộ danh mục rồi mới lọc ở client.

Enum/cấu hình cố định và chi tiết một bản ghi không ép thành danh sách cuộn. Cây/đồ thị tìm qua API, giữ ngữ cảnh cha/con hoặc quan hệ tiên quyết và tải nhánh có giới hạn. Dashboard không có nguồn tìm thích hợp thì ẩn ô search; bộ chọn dữ liệu bên trong vẫn dùng API. `useInfiniteList` và API page cũ được giữ trong lúc chuyển giao; không đổi hợp đồng học viên.

Hợp đồng chung: [admin-search-v1.md](../../../backend/docs/contracts/admin-search-v1.md). Phạm vi và tiến độ chuyển giao: [plan](../../../backend/plans/261211-0109-admin-api-search-and-scroll/plan.md).

Khi cursor không hợp lệ, hết hạn hoặc lặp lại, hook giữ các dòng đã tải và hiển thị lỗi; nút Thử lại bắt đầu lại truy vấn không có cursor. Lỗi mạng thông thường thử lại cùng lô đang tải dở. Cursor ký mặc định sống 30 phút; snapshot Redis cho giám sát chỉ sống 60 giây từ lúc tạo. Metadata/facets giám sát gắn với danh sách thành công của tài khoản/vai trò hiện tại; unavailable/partial và count null không được hiển thị như dữ liệu đầy đủ hoặc số 0.
