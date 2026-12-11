import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'

const CONTACT_EMAIL = 'theenglishspace01@gmail.com'
const CONTACT_PHONE = '0888.861.786'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 space-y-3 text-[var(--classroom-text-muted)]">{children}</div>
    </section>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, index) => <li key={index}>{item}</li>)}
    </ul>
  )
}

/**
 * Public privacy policy linked from the site footer and from the store listings. The statements mirror what the
 * services actually collect, send to other providers and keep (see the account deletion design in the backend docs).
 */
export function PrivacyPolicyPage() {
  return (
    <>
      <SiteNavbar />
      <main className="flex min-h-dvh justify-center bg-[var(--classroom-canvas)] px-6 py-24 text-[var(--classroom-text)]">
        <article
          className="flex w-full max-w-3xl flex-col rounded-3xl border border-[var(--classroom-border)] bg-white p-8 shadow-[var(--classroom-shadow)]"
          aria-labelledby="privacy-heading"
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--classroom-soft)] text-[var(--classroom-primary)]">
            <ShieldCheck aria-hidden="true" size={26} />
          </span>
          <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--classroom-primary)]">IeltsPath</p>
          <h1 id="privacy-heading" className="mt-2 text-3xl font-extrabold">Chính sách bảo mật</h1>
          <p className="mt-3 text-sm text-[var(--classroom-text-muted)]">Cập nhật lần cuối: 11/12/2026</p>
          <p className="mt-4 text-[var(--classroom-text-muted)]">
            Chính sách này áp dụng cho website và ứng dụng IeltsPath do CÔNG TY CỔ PHẦN GD&amp;ĐT The Space (mã số thuế
            0110883975, Tòa nhà Hoà Phát, 257 Giải Phóng, Bạch Mai, Hà Nội) vận hành. Dưới đây là những dữ liệu chúng tôi
            thu thập, dùng để làm gì, chia sẻ với ai và giữ trong bao lâu.
          </p>

          <Section title="1. Dữ liệu chúng tôi thu thập">
            <Bullets
              items={[
                'Tài khoản: họ tên, email, số điện thoại nếu bạn cung cấp, mật khẩu (chỉ lưu dạng đã mã hóa một chiều, chúng tôi không đọc được mật khẩu của bạn) và liên kết đăng nhập Google nếu bạn dùng.',
                'Hồ sơ: tên hiển thị, ảnh đại diện, giới thiệu bản thân, band tự khai, múi giờ và chế độ hiển thị hồ sơ.',
                'Việc học: câu trả lời, bài Writing, bản ghi âm Speaking, kết quả và nhận xét, tiến độ, flashcard, ghi chú, điểm kinh nghiệm, lịch sử mua và dùng point.',
                'Cộng đồng: bài viết, bình luận, lượt thích, theo dõi và báo cáo bạn gửi.',
                'Kỹ thuật: địa chỉ IP và loại trình duyệt hoặc thiết bị mỗi lần đăng nhập, danh sách phiên đăng nhập, và mã thiết bị để gửi thông báo đẩy trên ứng dụng.',
                'Biểu mẫu nhận tư vấn: thông tin liên hệ bạn điền vào, như số điện thoại, chỉ dùng để cố vấn liên hệ với bạn.',
              ]}
            />
            <p>
              Trên website, chúng tôi chỉ dùng cookie cần thiết để giữ bạn đăng nhập. Chúng tôi không dùng cookie quảng
              cáo và không dùng công cụ phân tích hành vi của bên thứ ba.
            </p>
          </Section>

          <Section title="2. Chúng tôi dùng dữ liệu để làm gì">
            <Bullets
              items={[
                'Cung cấp dịch vụ học và chấm bài: lưu tiến độ, chấm Writing và Speaking, gợi ý bài ôn.',
                'Đăng nhập an toàn: xác minh email, đặt lại mật khẩu, lưu lịch sử đăng nhập để bạn xem và đăng xuất khỏi thiết bị khác.',
                'Gửi thông báo và email liên quan đến tài khoản, như xác minh email, kết quả chấm bài, gói sắp hết hạn.',
                'Đối soát giao dịch point, mã kích hoạt, gói Premium và xử lý khiếu nại.',
                'Vận hành cộng đồng: hiển thị bài viết, bình luận và hồ sơ theo chế độ bạn chọn.',
              ]}
            />
            <p>Chúng tôi không bán dữ liệu cá nhân của bạn.</p>
          </Section>

          <Section title="3. Bên thứ ba xử lý dữ liệu cùng chúng tôi">
            <Bullets
              items={[
                'Nhà cung cấp mô hình ngôn ngữ (AI): nhận nội dung bài Writing, và văn bản được tách từ bài Speaking, để chấm và viết nhận xét. Chúng tôi chỉ gửi đề, tiêu chí chấm và bài làm; không gửi họ tên, email hay số điện thoại của bạn.',
                'Microsoft Azure Speech: nhận bản ghi âm Speaking để chuyển thành văn bản và đo phát âm.',
                'Supabase: lưu trữ tệp như ảnh đại diện và bản ghi âm.',
                'Google: đăng nhập bằng Google, và Firebase Cloud Messaging để gửi thông báo đẩy tới ứng dụng.',
                'Nhà cung cấp dịch vụ gửi email: chuyển email xác minh, đặt lại mật khẩu và thông báo tới hộp thư của bạn.',
                'Giám khảo của chúng tôi: xem bài Writing và Speaking được gửi để chấm.',
              ]}
            />
            <p>
              Chúng tôi chỉ chia sẻ dữ liệu với cơ quan nhà nước khi có yêu cầu hợp lệ theo quy định của pháp luật.
            </p>
          </Section>

          <Section title="4. Ai nhìn thấy thông tin của bạn">
            <p>
              Tên hiển thị, ảnh đại diện, bài viết và bình luận cộng đồng của bạn hiển thị cho người dùng khác. Hồ sơ mặc
              định ở chế độ công khai; bạn có thể chuyển sang riêng tư trong mục Hồ sơ, phần Quyền riêng tư. Bài làm, kết
              quả, flashcard và ghi chú của bạn là riêng tư, chỉ bạn và giám khảo được giao chấm bài đó xem được.
            </p>
            <p>
              Hãy cân nhắc trước khi viết thông tin cá nhân (số điện thoại, địa chỉ, ảnh có thể nhận ra bạn) vào bài viết
              hoặc bình luận công khai.
            </p>
          </Section>

          <Section title="5. Thời gian lưu giữ">
            <Bullets
              items={[
                'Dữ liệu tài khoản và việc học: giữ cho đến khi bạn xóa tài khoản.',
                'Bản ghi âm Speaking: tự động xóa sau 90 ngày.',
                'Lịch sử đăng nhập: xóa ngay khi bạn xóa tài khoản. Nhật ký bảo mật (sự kiện đăng nhập kèm địa chỉ IP và trình duyệt): xóa sau 365 ngày.',
                'Sổ giao dịch point, mã kích hoạt và gói: giữ để đối soát, theo thời hạn mà pháp luật về kế toán quy định.',
              ]}
            />
          </Section>

          <Section title="6. Xóa tài khoản và dữ liệu còn lại sau khi xóa">
            <p>
              Bạn có thể tự xóa tài khoản bất cứ lúc nào ở trang{' '}
              <Link className="font-semibold text-[var(--classroom-primary)] underline" to="/account/delete">Xóa tài khoản</Link>{' '}
              hoặc trong ứng dụng. Việc xóa có hiệu lực ngay và không hoàn tác. Hồ sơ, tiến độ học, bài nộp, bản ghi âm,
              flashcard, ghi chú và thông báo của bạn bị xóa.
            </p>
            <p>Một số dữ liệu vẫn còn sau khi xóa, vì lý do chính đáng và đã bỏ tên của bạn:</p>
            <Bullets
              items={[
                'Bài viết và bình luận cộng đồng được giữ để cuộc thảo luận không bị mất, tác giả hiển thị là "Người dùng đã xóa". Nếu bạn đã tự viết thông tin cá nhân vào nội dung đó, thông tin ấy vẫn còn.',
                'Sổ giao dịch point, mã kích hoạt và gói được giữ để đối soát, không còn gắn với tên hay email của bạn. Số dư point còn lại và gói Premium đang dùng bị hủy.',
                'Nhật ký bảo mật được giữ tối đa 365 ngày.',
              ]}
            />
          </Section>

          <Section title="7. Quyền của bạn">
            <p>
              Bạn có thể xem và sửa thông tin trong mục Hồ sơ, đổi chế độ riêng tư, đăng xuất khỏi các thiết bị khác
              và xóa tài khoản. Nếu bạn muốn truy cập, chỉnh sửa hoặc xóa dữ liệu mà bạn không tự làm được trong ứng dụng,
              hãy gửi yêu cầu tới email ở mục 9, kèm email đăng ký tài khoản để chúng tôi xác minh.
            </p>
          </Section>

          <Section title="8. Bảo mật dữ liệu">
            <p>
              Mật khẩu được mã hóa một chiều. Phiên đăng nhập trên web dùng cookie HttpOnly, nên mã đăng nhập không đọc
              được từ mã chạy trên trang. Bạn có thể xem và thu hồi các phiên đăng nhập của mình trong mục Hồ sơ. Không
              hệ thống nào an toàn tuyệt đối; nếu nghi ngờ tài khoản bị lộ, hãy đổi mật khẩu và liên hệ chúng tôi.
            </p>
          </Section>

          <Section title="9. Liên hệ">
            <p>
              CÔNG TY CỔ PHẦN GD&amp;ĐT The Space, Tòa nhà Hoà Phát, 257 Giải Phóng, Bạch Mai, Hà Nội.
              <br />
              Email:{' '}
              <a className="font-semibold text-[var(--classroom-primary)] underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              <br />
              Điện thoại: {CONTACT_PHONE}
            </p>
            <p>Khi chính sách thay đổi, chúng tôi cập nhật trang này và ghi lại ngày cập nhật ở đầu trang.</p>
          </Section>
        </article>
      </main>
    </>
  )
}
