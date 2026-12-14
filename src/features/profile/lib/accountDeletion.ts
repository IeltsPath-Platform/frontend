/** The word the user types to show the deletion is deliberate. */
export const DELETE_CONFIRM_WORD = 'XÓA'

/** What happens to the learner's data; mirrors the account deletion policy agreed for the backend. */
export const DELETION_CONSEQUENCES = [
  'Bạn bị đăng xuất khỏi mọi thiết bị và không thể đăng nhập lại bằng tài khoản này.',
  'Hồ sơ, tiến độ học, bài nộp, bản ghi âm, flashcard và thông báo của bạn bị xóa.',
  'Bài viết và bình luận cộng đồng được giữ lại nhưng hiển thị tác giả là "Người dùng đã xóa".',
  'Lịch sử giao dịch và điểm được giữ ở dạng không định danh để đối soát; số dư điểm và gói Premium đang dùng bị hủy.',
  'Bạn có thể đăng ký lại bằng cùng email, nhưng đó là một tài khoản mới hoàn toàn.',
]

/** Data that outlives the deletion, with its reason and time limit, as the store listing and the privacy policy require. */
export const RETAINED_AFTER_DELETION = [
  'Bài viết và bình luận cộng đồng: giữ để cuộc thảo luận không bị mất, tác giả hiển thị là "Người dùng đã xóa". Nếu bạn đã tự viết thông tin cá nhân vào nội dung đó, thông tin ấy vẫn còn.',
  'Sổ giao dịch point, mã kích hoạt và gói: giữ để đối soát, không còn gắn với tên hay email của bạn, trong thời hạn pháp luật về kế toán quy định.',
  'Nhật ký bảo mật (sự kiện đăng nhập kèm địa chỉ IP và trình duyệt): tự động xóa sau 365 ngày. Lịch sử đăng nhập bị xóa ngay khi bạn xóa tài khoản.',
]
