# Tìm kiếm quản trị — 2026-12-11

Navbar nay chỉ hiện tìm kiếm ở các danh sách có consumer, thay cho ô tìm kiếm chung luôn hiện. Từ khóa được xóa theo route; các danh sách giữ bộ lọc nghiệp vụ.

Danh mục nhỏ lọc tại client; các danh sách phân trang được bổ sung `q` phía máy chủ. Bộ lọc chạy cùng quyền hiện tại và trước tính tổng/phân trang, không tìm nội dung bài làm hay danh tính học viên. Hàng chấm có thể tải tiếp vượt giới hạn 100 bài trước đây.

Đã kiểm tra typecheck/ESLint frontend và 108 test backend chọn lọc, gồm test PostgreSQL và kiến trúc. Không chạy test/build frontend theo yêu cầu. Chưa commit/push hoặc cập nhật các service đang chạy. [Báo cáo file và kiểm chứng](../../plans/261210-admin-navigation-search/reports/implementation.md).
