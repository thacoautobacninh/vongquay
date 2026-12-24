# Vòng Quay May Mắn – THACO AUTO Bắc Ninh

Dự án độc lập, không liên quan web quản trị Marketing. Trang tĩnh trên GitHub Pages, dữ liệu trên dự án Supabase riêng `vongquay-livestream`.

## Cài đặt một lần
1. Supabase > SQL Editor: chạy `supabase/schema.sql`.
2. Supabase > Edge Functions: triển khai `supabase/functions/vq-live/index.ts` với tên `vq-live`, tắt "Verify JWT" (hàm tự kiểm tra phiên đăng nhập).
3. Chỉ cần nếu livestream Facebook: Supabase > Edge Functions > Secrets, đặt `FB_TOKEN`. Token cần đọc được Fanpage: `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`. Không gửi token qua chat, không ghi vào kho mã này.
4. Mở trang và tạo mật khẩu điều khiển ngay.

## Hai màn hình
- **Quản trị**: `/vongquay/`. **Chiếu**: `/vongquay/?chieu=1`, mở bằng nút **Mở màn hình chiếu**, hoặc **Sao chép link cho máy khác** (máy đó đăng nhập một lần).
- Bấm QUAY, Quay tiếp ở màn hình quản trị; màn hình chiếu tự làm theo.

## Mỗi lần livestream TikTok
1. Trên máy chạy vòng quay: mở TikFinity Desktop, đăng nhập và kết nối tài khoản TikTok đang live.
2. Mở trang vòng quay bằng Chrome hoặc Edge trên **cùng máy đó**, tạo **Chương trình mới**, nhập giải thưởng và chữ khách cần bình luận.
3. Chọn nền tảng **TikTok**, bấm **Bắt đầu nhận**, chọn **Cho phép** nếu trình duyệt hỏi. Chỉ nhận bình luận gửi sau lúc bấm. Nếu tải lại trang, bấm lại nút này.
4. Bấm **Dừng nhận, chốt danh sách**, rồi **QUAY**. Cuối buổi bấm **Tải Excel**.

## Livestream Facebook
Cần đặt `FB_TOKEN`. Chọn nền tảng **Facebook**, **Tải danh sách**, chọn Fanpage và livestream, bấm **Bắt đầu nhận**.

Quên mật khẩu: chạy `delete from vq_admin; delete from vq_sess;` trong SQL Editor rồi mở lại trang để tạo mật khẩu mới.
