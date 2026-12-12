import { Link } from 'react-router-dom'
import { ScrollText } from 'lucide-react'
import { LegalBullets, LegalContact, LegalDocument, LegalSection } from '../components/LegalDocument'

const LINK_CLASS = 'font-semibold text-[var(--classroom-primary)] underline'

/**
 * Public terms of use linked from the site footer. The rules about packages, points, activation keys and grading
 * mirror what the services enforce (daily teacher gradings, the 48-hour grading window, the point wallet limit).
 */
export function TermsOfUsePage() {
  return (
    <LegalDocument
      id="terms-heading"
      title="Điều khoản sử dụng"
      updated="12/12/2026"
      icon={ScrollText}
      intro={
        <>
          Điều khoản này áp dụng khi bạn dùng website và ứng dụng IeltsPath do CÔNG TY CỔ PHẦN GD&amp;ĐT The Space (mã số
          thuế 0110883975, Tòa nhà Hoà Phát, 257 Giải Phóng, Bạch Mai, Hà Nội) vận hành. Khi tạo tài khoản hoặc sử dụng
          dịch vụ, bạn đồng ý với các điều khoản dưới đây. Cách chúng tôi xử lý dữ liệu cá nhân được nêu ở{' '}
          <Link className={LINK_CLASS} to="/privacy">Chính sách bảo mật</Link>.
        </>
      }
    >
      <LegalSection title="1. Tài khoản">
        <LegalBullets
          items={[
            'Bạn cung cấp thông tin đúng và chịu trách nhiệm về mọi hoạt động trong tài khoản của mình.',
            'Hãy giữ kín mật khẩu. Bạn có thể xem các phiên đăng nhập và đăng xuất khỏi thiết bị khác trong mục Hồ sơ.',
            'Bạn có thể xóa tài khoản bất cứ lúc nào ở trang Xóa tài khoản. Việc xóa có hiệu lực ngay và không hoàn tác.',
          ]}
        />
      </LegalSection>

      <LegalSection title="2. Các gói dịch vụ">
        <LegalBullets
          items={[
            'Gói Free dành cho mọi tài khoản đăng ký, gồm bài học và câu hỏi tiêu chuẩn. Gói này không mở khóa nội dung Premium và không có lượt chấm của giáo viên.',
            'Gói Premium (30 ngày hoặc 90 ngày) mở khóa nội dung Premium, cho phép AI chấm Writing và Speaking mà không trừ point, và cho nhờ giáo viên chấm theo hạn mức mỗi ngày nêu ở mục 5.',
            'Thẻ Point nạp point vào Ví Point để dùng cho AI chấm bài. Thẻ Point không cấp Premium và không cấp lượt chấm của giáo viên.',
          ]}
        />
        <p>
          Hiện tại bạn không thanh toán trực tiếp trên website: Premium và Point được cấp bằng mã kích hoạt (Activation
          Key) mà bạn nhận được từ chúng tôi hoặc đơn vị phân phối.
        </p>
      </LegalSection>

      <LegalSection title="3. Mã kích hoạt">
        <LegalBullets
          items={[
            'Mỗi mã chỉ dùng được một lần. Mã đã dùng, đã hết hạn hoặc đã bị thu hồi không dùng lại được.',
            'Khi kích hoạt mã Premium lúc bạn đang có gói Premium, thời hạn được cộng thêm vào cuối gói hiện tại. Số lượt chấm của giáo viên mỗi ngày lấy mức cao hơn trong hai gói, không cộng dồn.',
            'Khi gói Premium hết hạn, bạn không còn quyền Premium và lượt chấm của giáo viên.',
            'Không bán lại, trao đổi hoặc phát tán mã kích hoạt khi chưa được chúng tôi cho phép.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Point">
        <LegalBullets
          items={[
            'Point dùng cho AI chấm bài và mở khóa nội dung có ghi giá. Giá được hiển thị trước khi bạn xác nhận.',
            'Point không hết hạn theo thời gian. Ví Point giữ tối đa 1.000 point.',
            'Khi AI không chấm được bài vì lỗi của hệ thống, point của lần chấm đó được trả lại. Khi bạn hủy chờ giáo viên hoặc bài tự đóng vì chưa có giáo viên nhận, point đã trả cho lần gửi đó được trả lại.',
            'Số dư point còn lại và gói Premium đang dùng bị hủy khi bạn xóa tài khoản.',
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Chấm bài bởi AI và giáo viên">
        <LegalBullets
          items={[
            'Điểm và nhận xét của AI hoặc của giáo viên trên IeltsPath dùng để bạn luyện tập và theo dõi tiến bộ. Đó không phải kết quả thi IELTS chính thức và chúng tôi không đảm bảo bạn sẽ đạt band điểm nào trong kỳ thi thật.',
            'Gói Premium 30 ngày có 4 lượt giáo viên chấm mỗi ngày, gói Premium 90 ngày có 8 lượt mỗi ngày. Mã do đơn vị phân phối cấp có thể có số lượt khác, số lượt được ghi trong mô tả gói.',
            'Ngày được tính theo giờ Việt Nam. Đến 00:00 mỗi ngày bạn có lại đủ lượt, lượt chưa dùng không cộng dồn sang ngày sau. Số lượt dùng chung cho Writing, Speaking, bài viết trong bài kiểm tra và thi thử.',
            'Bài đã gửi cho giáo viên bị khóa, bạn không sửa được. Giáo viên có tối đa 48 giờ để chấm. Nếu quá hạn, bạn có thể chờ tiếp, đổi sang giáo viên khác hoặc hủy yêu cầu. Nếu bạn không chọn gì thêm 48 giờ sau thông báo quá hạn, yêu cầu tự hủy.',
            'Lượt chấm được hoàn lại khi yêu cầu bị hủy. Lượt dùng trong ngày trở về hạn mức của ngày đó; lượt đã dùng từ ngày trước trở thành một lượt bù, dùng được đến hết gói Premium, hết hạn cùng gói và không chuyển sang gói mới.',
            'Khi gửi bài, hạn mức của ngày được dùng trước, lượt bù chỉ được dùng khi đã hết lượt trong ngày.',
            'Khi AI không ra điểm vì lỗi kỹ thuật, bạn có thể gửi bài cho giáo viên. Việc này mất số point bằng một lần AI chấm bài đó (Premium không mất point) và có giới hạn số bài mỗi ngày.',
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Nội dung bạn tạo và cộng đồng">
        <LegalBullets
          items={[
            'Bài làm, bài viết và bình luận là của bạn. Bạn cho phép IeltsPath lưu, hiển thị và gửi nội dung đó cho AI hoặc giáo viên đúng mục đích cung cấp dịch vụ, như mô tả trong Chính sách bảo mật.',
            'Không đăng nội dung vi phạm pháp luật, xúc phạm hoặc quấy rối người khác, spam, quảng cáo, hay thông tin cá nhân của người khác.',
            'Bạn có thể báo cáo nội dung vi phạm. Chúng tôi xem xét các báo cáo và có thể gỡ nội dung vi phạm.',
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Nội dung của IeltsPath và quyền sở hữu">
        <p>
          Bài học, đề luyện tập, câu hỏi, tài liệu, giao diện và nhãn hiệu IeltsPath thuộc về CÔNG TY CỔ PHẦN GD&amp;ĐT
          The Space hoặc đối tác cấp phép cho chúng tôi. Bạn được dùng cho việc học cá nhân; không sao chép, phát hành
          lại hay bán lại khi chưa được chúng tôi đồng ý. IELTS là nhãn hiệu của chủ sở hữu tương ứng, IeltsPath là dịch
          vụ luyện thi độc lập.
        </p>
      </LegalSection>

      <LegalSection title="8. Những việc không được làm">
        <LegalBullets
          items={[
            'Dùng công cụ tự động để lấy hàng loạt nội dung, hoặc gây quá tải cho hệ thống.',
            'Tìm cách vượt qua giới hạn lượt, point hoặc quyền Premium, hoặc làm sai lệch kết quả chấm bài.',
            'Truy cập tài khoản của người khác hoặc khai thác lỗ hổng của hệ thống. Nếu thấy lỗi bảo mật, hãy báo cho chúng tôi.',
          ]}
        />
        <p>
          Chúng tôi có thể hạn chế hoặc ngừng cung cấp dịch vụ cho tài khoản vi phạm các điều khoản này.
        </p>
      </LegalSection>

      <LegalSection title="9. Thay đổi dịch vụ và giới hạn trách nhiệm">
        <p>
          Chúng tôi cố gắng giữ dịch vụ hoạt động liên tục nhưng không đảm bảo không có gián đoạn hay sai sót, kể cả ở kết
          quả chấm bài. Chúng tôi có thể cập nhật, thay đổi hoặc ngừng một tính năng. Trong phạm vi pháp luật cho phép, chúng tôi không chịu trách nhiệm về thiệt
          hại gián tiếp phát sinh từ việc dùng hoặc không dùng được dịch vụ, và không chịu trách nhiệm về kết quả kỳ thi
          IELTS của bạn.
        </p>
      </LegalSection>

      <LegalSection title="10. Thay đổi điều khoản, luật áp dụng và liên hệ">
        <p>
          Khi điều khoản thay đổi, chúng tôi cập nhật trang này và ghi lại ngày cập nhật ở đầu trang. Việc bạn tiếp tục
          dùng dịch vụ sau đó nghĩa là bạn đồng ý với điều khoản mới. Điều khoản này theo pháp luật Việt Nam.
        </p>
        <LegalContact />
      </LegalSection>
    </LegalDocument>
  )
}
