# Vòng Quay May Mắn – THACO AUTO Bắc Ninh

Dự án độc lập, không liên quan web quản trị Marketing. Trang tĩnh trên GitHub Pages, dữ liệu trên dự án Supabase riêng `vongquay-livestream`.

## Cài đặt một lần
1. Supabase > SQL Editor: chạy `supabase/schema.sql`.
2. Supabase > Edge Functions: triển khai `supabase/functions/vq-live/index.ts` với tên `vq-live`, tắt "Verify JWT" (hàm tự kiểm tra phiên đăng nhập).
3. Supabase > Edge Functions > Secrets: đặt `FB_TOKEN`. Token cần đọc được Fanpage: `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`. Không gửi token qua chat, không ghi vào kho mã này.
4. Mở trang và tạo mật khẩu điều khiển ngay.

## Mỗi lần livestream
1. Tạo **Chương trình mới**, nhập giải thưởng.
2. Khi đã lên sóng: **Tải danh sách**, chọn Fanpage và livestream, đặt chữ khách cần bình luận, bấm **Bắt đầu nhận**. Giữ trang mở trong lúc nhận.
3. Bấm **Dừng nhận, chốt danh sách**, rồi **QUAY**. Nút **Trình chiếu** ẩn bảng điều khiển.
4. **Tải Excel** để lưu kết quả (file CSV mở bằng Excel).

Quên mật khẩu: chạy `delete from vq_admin; delete from vq_sess;` trong SQL Editor rồi mở lại trang để tạo mật khẩu mới.
