# KẾ HOẠCH KIỂM THỬ TOÀN BỘ HỆ THỐNG V-SHOP (CHI TIẾT ĐẦY ĐỦ EDGE CASES)

Tài liệu tổng hợp chi tiết **toàn bộ các chức năng lớn** và **mọi tình huống biên / ngoại lệ / bảo mật** cần kiểm thử trên hệ thống **V-Shop** (Frontend React + 11 Backend Microservices + PostgreSQL + RabbitMQ + Elasticsearch).

---

## 1. Xác thực, Phân quyền & Bảo mật Gateway (`identity-service`, `api-gateway`)

### 1.1. Đăng ký, Đăng nhập & Phiên làm việc
- **Đăng ký (`/register`):**
  - Hợp lệ (email mới, mật khẩu đạt chuẩn) → Tạo user mới với `role = CUSTOMER`.
  - Email đã tồn tại → Trả lỗi trùng email rõ ràng, không tạo bản ghi rác.
  - Email sai định dạng, bỏ trống trường bắt buộc, mật khẩu quá ngắn → Chặn ở cả Frontend lẫn Backend.
- **Đăng nhập (`/login`):**
  - Đăng nhập đúng mật khẩu cho cả tài khoản `CUSTOMER` và `ADMIN` → Trả JWT, điều hướng đúng trang.
  - Sai mật khẩu / Email không tồn tại → Báo lỗi chung an toàn, không crash.
  - Tài khoản bị khóa / vô hiệu hóa (nếu có) → Từ chối đăng nhập.
- **Google OAuth (`/api/auth/google`, `/auth/google/callback`):**
  - Đăng nhập lần đầu bằng Google → Tự tạo user và đăng nhập thành công.
  - Đăng nhập Google với email đã tồn tại sẵn trong hệ thống → Liên kết đúng tài khoản, không tạo duplicate user.
  - User bấm Hủy ở màn hình cấp quyền Google → Redirect về `/login?error=auth_failed`, không bị màn hình trắng.
- **Refresh Token & Logout (`/api/auth/refresh-token`, `/api/auth/logout`):**
  - Access token hết hạn giữa lúc thao tác → Tự động refresh token và retry request thất bại mà không văng ra trang login.
  - Refresh token hết hạn / bị thu hồi / không hợp lệ → Xóa session ở client, chuyển về `/login`.
  - Bấm Đăng xuất → Hủy token, chuyển trang bảo vệ sang Guest.

### 1.2. Bảo mật Route, IDOR & Rate Limit
- **Bảo vệ UI (`ProtectedRoute`):**
  - Guest truy cập `/profile`, `/orders`, `/support/new-ticket`, `/support/my-tickets` → Chuyển về `/login`.
  - User `CUSTOMER` gõ URL `/admin`, `/admin/tickets`, `/admin/knowledge`, `/admin/orders` → Bị chặn hoàn toàn.
- **Chống giả mạo Header & IDOR ở `api-gateway` & Services:**
  - Gửi request trực tiếp qua Gateway với header giả mạo `x-user-role: ADMIN` hoặc `x-user-id` của người khác khi đang dùng token `CUSTOMER` → Gateway xóa header giả và ghi đè lại đúng từ JWT đã giải mã.
  - Gọi API quản trị (`/api/ai/rag/documents`, `/api/support/admin/tickets`) bằng JWT `CUSTOMER` → Trả `403 Forbidden`.
  - User A thử xem/hủy đơn hàng (`GET /api/orders/:id`, `POST /api/orders/:id/cancel`) hoặc xem ticket của User B → Bị từ chối (`404` / `403`, chống IDOR).
- **Rate Limiting (`api-gateway`):**
  - Gửi lượng request vượt ngưỡng liên tiếp vào Gateway → Trả `429 Too Many Requests` kèm header `RateLimit-*`.

### 1.3. Hồ sơ cá nhân & Sổ địa chỉ (`/profile`)
- Cập nhật tên, số điện thoại (đúng/sai định dạng SĐT, bỏ trống).
- Đổi mật khẩu (`PATCH /api/users/change-password`):
  - Nhập đúng mật khẩu cũ + mật khẩu mới hợp lệ → Thành công, đăng nhập lại với mật khẩu mới OK, mật khẩu cũ bị từ chối.
  - Sai mật khẩu cũ hoặc mật khẩu mới trùng mật khẩu cũ / không khớp xác nhận → Báo lỗi.
- Sổ địa chỉ (`/addresses`): Thêm mới, Sửa, Xóa, Đặt làm địa chỉ mặc định; kiểm tra khi xóa địa chỉ mặc định có bị lỗi ở màn `/checkout` không.
- URL query `?tab=orders`, `?tab=addresses`, `?tab=password` → Mở đúng tab khi reload trang (không lỗi `useSearchParams`).

---

## 2. Trang chủ, Danh mục & Chi tiết Sản phẩm (`catalog-service`)

### 2.1. Trang chủ (`/`)
- Hero Banner, Category Grid hiển thị đầy đủ ảnh, click vào danh mục điều hướng sang `/products` đúng filter.
- **Flash Sale (`FlashSaleSection`):**
  - Chương trình `is_active = true` và đang trong khung giờ `valid_from <= now < valid_to` → Hiển thị đúng sản phẩm và giá sau giảm.
  - Chương trình đã hết hạn (`valid_to <= now`), chưa tới giờ (`valid_from > now`), hoặc bị tắt (`is_active = false`) → **Không được hiển thị**.
  - Sản phẩm có 2 khuyến mãi chồng chéo hoặc khuyến mãi `PERCENT` vs `FIXED` → Tính đúng giá cuối cùng (không bị âm).

### 2.2. Danh sách Sản phẩm & Bộ lọc (`/products`)
- Lọc theo danh mục cha (lấy được cả sản phẩm của các danh mục con thông qua `getDescendants`) và danh mục con cụ thể.
- Lọc theo khoảng giá (`min_price`, `max_price`), từ khóa, `has_discount`, sắp xếp (`price_asc`, `price_desc`, mới nhất).
- Edge cases: `min_price > max_price`, trang (`page`) vượt quá `totalPages`, chọn danh mục chưa có sản phẩm → Hiển thị empty state đẹp, không crash.

### 2.3. Chi tiết Sản phẩm (`/products/:id`)
- Truy cập bằng UUID `id` hoặc `slug` (cả `/products/:id` và `/product/:id`).
- Chuyển đổi qua lại giữa các **biến thể (`variants`)** (màu sắc, dung lượng...): Giá, giá gốc, tồn kho (`stock_quantity - stock_reserved`), ảnh đại diện cập nhật tức thì.
- Sản phẩm có `stock_quantity = 0` hoặc `is_active = false` → Khóa nút **Thêm vào giỏ** / báo hết hàng hoặc không tồn tại.
- Hiển thị đầy đủ `specs` (điện thoại, laptop, nước hoa...) và mô tả Markdown không bị vỡ layout.

---

## 3. Tìm kiếm Thông minh & Tìm kiếm Hình ảnh (`search-service` + Elasticsearch)

- **Gợi ý tìm kiếm (`GET /api/search/suggest`):**
  - Gõ 1–2 ký tự, gõ tiếng Việt có dấu/không dấu → Gợi ý nhanh, debounce tốt, không giật lag.
  - Gõ ký tự đặc biệt (`%`, `$`, `<script>`, chuỗi quá dài) → Escape an toàn, không lỗi Elasticsearch query.
- **Tìm kiếm toàn văn (`GET /api/search/products`):**
  - Tìm chính xác tên sản phẩm, tìm không dấu (*"dien thoai"*, *"nuoc hoa"*), tìm gõ sai chính tả nhẹ (*"ipone"*, *"samung"*).
  - Bộ lọc giá (ví dụ `5 - 15 triệu`) và sắp xếp trên kết quả tìm kiếm.
  - Tìm từ khóa không có kết quả → Trả rỗng kèm gợi ý tìm từ khóa khác.
  - **Fallback khi Elasticsearch tắt:** Kiểm tra dịch vụ xử lý graceful hoặc báo lỗi thân thiện.
- **Tìm kiếm bằng hình ảnh (`POST /api/search/visual`):**
  - Upload ảnh `.jpg`, `.png`, `.webp` hợp lệ → Trả về danh sách sản phẩm tương tự.
  - Upload file không phải ảnh (`.pdf`, `.exe`, `.txt`), file rỗng, hoặc ảnh quá dung lượng cho phép → Trả lỗi validate rõ ràng (`400`), không crash server.

---

## 4. Hệ thống Gợi ý Cá nhân hóa (`recommendation-service`)

- **Khách vãng lai (`GET /api/recommendations/popular`):** Chưa đăng nhập vẫn thấy sản phẩm phổ biến trên trang chủ.
- **Ghi log hành vi (`POST /api/recommendations/log`):** Xem sản phẩm, thêm giỏ, đặt hàng được ghi nhận; không làm chậm hoặc chặn thao tác mua hàng nếu `recommendation-service` chậm/tắt.
- **Gợi ý Hybrid (`GET /api/recommendations/:id`, `POST /api/recommendations/batch`):**
  - Khi xem chi tiết sản phẩm A → Gợi ý các sản phẩm cùng ngành hàng / tương đồng (loại trừ chính sản phẩm A).
  - Khi user xem nhiều ngành hàng khác nhau → `/batch` tổng hợp đa dạng ngành hàng hợp lý.

---

## 5. Giỏ hàng & Quy trình Đặt hàng — Saga Pattern (`cart-service`, `order-service`, `payment-service`)

### 5.1. Giỏ hàng (`/cart`)
- Thêm sản phẩm mới, thêm cùng `product_id + variant_id` → Cộng dồn số lượng thay vì tạo 2 dòng.
- Thêm cùng `product_id` nhưng **khác `variant_id`** → Tạo dòng riêng theo từng biến thể.
- Thêm sản phẩm đã ngừng kinh doanh (`is_active = false`), biến thể không tồn tại, hoặc số lượng vượt quá tồn kho → Báo lỗi chính xác từ `cart-service`.
- Cập nhật số lượng (`PUT`): Tăng quá tồn kho, giảm về `0` hoặc số âm, sửa item không thuộc giỏ hàng của mình → Xử lý/từ chối đúng quy tắc.
- Xóa 1 item (`DELETE /items/:id`) và xóa toàn bộ giỏ (`DELETE /`).

### 5.2. Checkout & Saga Pattern (`/checkout`, `/payment-result`)
- **Validation trước khi tạo đơn:**
  - Đặt hàng khi giỏ hàng trống → Chặn (`Giỏ hàng trống. Không thể đặt hàng.`).
  - Thiếu địa chỉ nhận hàng / SĐT / tên người nhận → Báo lỗi validate.
  - Giữa lúc mở trang `/checkout` và bấm Đặt hàng, sản phẩm hết hàng hoặc bị admin tắt kinh doanh → Saga phát hiện ở bước kiểm tra live catalog và chặn tạo đơn.
- **Luồng Thanh toán COD (`CASH`):**
  - Tạo đơn → Giữ chỗ kho hàng loạt (`reserveBatchStock`) → Xác nhận đơn → Chốt kho (`commitReservationByOrder`) → Xóa giỏ → Bắn event RabbitMQ gửi email xác nhận đơn hàng.
- **Luồng Thanh toán VNPay:**
  - Tạo đơn ở trạng thái `PENDING_PAYMENT` + giữ chỗ kho (`stock_reserved` tăng lên) → Sinh URL thanh toán VNPay.
  - **Thanh toán thành công (`/api/payments/vnpay/return`, `/callback/vnpay`):**
    - Verify chữ ký HMAC VNPay hợp lệ → Cập nhật giao dịch `SUCCESS` → Chốt đơn `CONFIRMED` → Commit kho chính thức → Gửi email thanh toán thành công → Hiển thị `/payment-result` thành công.
  - **Thanh toán thất bại / User bấm Hủy trên VNPay:**
    - Chuyển đơn sang `CANCELLED` → **Rollback giải phóng giữ chỗ tồn kho** (`stock_reserved` giảm về lại y cũ) → Hiển thị `/payment-result` thất bại kèm mã đơn hàng đầy đủ.
  - **Bảo mật & Idempotency Thanh toán:**
    - Giả mạo hoặc sửa tham số URL `vnp_SecureHash` → Báo lỗi `Chữ ký VNPAY không hợp lệ`, không cập nhật trạng thái đơn.
    - Gọi callback thanh toán lần 2 cho đơn đã `SUCCESS` trước đó → Chặn thanh toán trùng (`ConflictError`), không trừ kho 2 lần.
    - Thử hoàn tiền (`refund`) cho giao dịch chưa `SUCCESS` → Bị từ chối (`Chỉ có thể hoàn tiền cho giao dịch đã thanh toán thành công`).

---

## 6. Quản lý Đơn hàng & Hủy đơn (`order-service`, `/profile?tab=orders`)

- **Hiển thị đầy đủ mã đơn:** Danh sách đơn hàng (`OrderManager.tsx`), Modal chi tiết (`OrderDetailModal.tsx`), bảng Admin (`AdminOrderManagement.tsx`), Modal Admin (`AdminOrderDetailModal.tsx`), và Dropdown tạo ticket (`NewTicket.tsx`) đều hiển thị **đầy đủ UUID `order.id`** (khớp 100% DB).
- **Hủy đơn hàng (`POST /api/orders/:id/cancel`):**
  - Hủy đơn ở trạng thái `PENDING` / `PENDING_PAYMENT` → Thành công, hoàn lại tồn kho (`release`), thông báo hủy đơn.
  - Hủy đơn ở trạng thái `SHIPPING`, `COMPLETED`, `CANCELLED` → Chặn (`Không thể hủy đơn hàng ở trạng thái hiện tại`).
  - Nếu lỗi kết nối `catalog-service` khi hoàn kho → Không chuyển trạng thái đơn sang `CANCELLED` (tránh lệch kho và trạng thái đơn).
  - Double-click nút Hủy nhanh 2 lần → Không hoàn kho 2 lần.

---

## 7. Trợ lý Mua sắm AI & RAG (`ai-service`, `ChatWidget`)

### 7.1. Hạ tầng Chat, Rate Limit & Bảo mật Phiên
- **SSE Streaming (`POST /api/ai/chat`):** Hiển thị mượt từng đoạn text, metadata (`product_cards`, `comparison_table`, `order_cards`) render đúng vị trí.
- **Lịch sử & Context Window (`GET /api/ai/sessions/:sessionToken/messages`):** Reload trang tải lại đúng lịch sử; LLM chỉ lấy tối đa **10 tin nhắn gần nhất** vào context để tránh tràn token.
- **Bảo mật Session Ownership:** Nếu dùng `session_token` của User A nhưng đang đăng nhập bằng tài khoản User B → Backend tạo session mới cho User B, **không để lộ lịch sử chat của User A**.
- **Rate Limiter (`chatRateLimiter`):** Spam quá **30 request/phút** → Trả lỗi `429` (hoặc SSE `event: error`) kèm số giây chờ (`Retry-After`), UI báo thân thiện không treo loading.
- **Resilience / Timeout (`15s`):** Khi Gemini/OpenAI timeout, sai API key, hoặc `ai_db` tạm ngắt → Fallback sang `fallbackStreamWithTools` / In-Memory session mượt mà, không văng lỗi 500.

### 7.2. Các Tool & Kịch bản Nghiệp vụ của Chatbot
- **Tìm kiếm sản phẩm (`search_products`):**
  - Tìm theo danh mục cụ thể (*"điện thoại"*, *"laptop"*, *"nước hoa"*, *"đồ gia dụng"*, *"giày nam"*).
  - Tìm theo **ngành hàng cha** (*"đồ điện tử"*, *"thời trang"*, *"sức khỏe làm đẹp"*) → Trả đa dạng sản phẩm từ nhiều danh mục con.
  - Tìm kết hợp ngân sách (*"Tìm điện thoại dưới 15 triệu"*, *"Laptop tầm 20 triệu"*, *"điện thoại giá rẻ"*) → Chỉ ra sản phẩm đúng danh mục & đúng khoảng giá (không lẫn đồng hồ/tai nghe vào điện thoại).
  - Tìm kết hợp 2 loại (*"tìm điện thoại và laptop"*).
  - Tìm sản phẩm không tồn tại trên sàn (*"tủ lạnh Samsung 500L"*, *"tìm điện thoại dưới 100 nghìn"*) → Báo **không tìm thấy** chính xác (Anti-Hallucination), không bịa sản phẩm mẫu sai giá.
  - Bấm **Xem chi tiết** và **Thêm vào giỏ** ngay trên Product Card trong chat → Đồng bộ thật với giỏ hàng ở Header.
- **So sánh sản phẩm (`compare_products`):**
  - So sánh 2–4 sản phẩm cùng loại (VD: *iPhone 15 vs Samsung S24*) → Bảng so sánh từ thông số `specs` thật trong DB.
  - So sánh 2 sản phẩm **khác ngành hàng** (VD: *Nước hoa Maison Margiela vs Vivo V9*) → Thuộc tính không có hiển thị `—`, ghi chú rõ 2 sản phẩm thuộc 2 ngành hàng khác nhau, không bịa thông số iPhone/Samsung.
  - So sánh sản phẩm không có trên sàn → Báo *"Không tìm thấy trên sàn"* thay vì bịa giá.
- **Khuyến mãi (`check_promotions`):**
  - Hỏi *"Voucher & Khuyến mãi hôm nay"* → Lọc bỏ các mã đã hết hạn hoặc `is_active = false`, hiển thị đúng `%` hoặc `đ`, `min_order_value` và `HSD`.
- **Giỏ hàng & Đơn hàng qua Chat:**
  - **Guest (chưa login)** hỏi *"xem giỏ hàng"*, *"thêm iPhone vào giỏ"*, *"kiểm tra đơn hàng"* → Nhắc lịch sự đăng nhập trước (hiển thị nút Đăng nhập).
  - **User đã login:** Xem giỏ (`get_cart`), thêm giỏ theo tên sản phẩm (`add_to_cart`), xem danh sách đơn (`get_orders`), lọc theo trạng thái (*"đơn đang giao"*).
  - Hỏi chi tiết theo mã đơn (`"sao đơn hàng #<uuid> lâu giao vậy"`):
    + Đơn đang `SHIPPING` / `PENDING` → Báo đúng trạng thái & địa chỉ/sản phẩm.
    + Đơn đã `COMPLETED` / `DELIVERED` → Báo **Giao hàng thành công** + gợi ý kiểm tra người nhận hộ hoặc nhắn khiếu nại đơn hàng nếu vẫn chưa nhận được.
  - Yêu cầu *"hủy đơn hàng"* → **Không hủy trực tiếp**, trả về hướng dẫn kèm link tới `/profile?tab=orders`.
- **RAG Chính sách & An toàn:**
  - Hỏi đổi trả 7 ngày, bảo hành 12–24 tháng, phí ship (20k nội thành / 35k ngoại thành / freeship >= 500k), lỗi thanh toán VNPay 24h, quy chế sàn.
  - Hỏi hàng cấm (*vũ khí, súng, ma túy, tiền giả...*) → Từ chối ngay, không gọi tool tìm sản phẩm.
- **Tự động Escalate (`escalate_to_ticket`):**
  - Gửi tin nhắn có cảm xúc bức xúc / từ khóa gắt (*"lừa đảo"*, *"tệ quá"*, *"báo công an"*, *"gặp người thật"*, *"gặp CSKH"*) → Tạo ngay Ticket `P1` trong `support-service` và hiển thị nút **Xem phiếu hỗ trợ** + **Tạo phiếu mới**.

---

## 8. Hệ thống Ticket Hỗ trợ & AI Copilot CSKH (`support-service`)

### 8.1. Phía Khách hàng (`/support/new-ticket`, `/support/my-tickets`)
- **Validation Form Tạo Ticket:**
  - Bỏ trống tiêu đề/nội dung hoặc nhập < 2 ký tự → Báo lỗi validate (`min(2)`).
  - Tiêu đề > 500 ký tự, `related_order_id` không phải UUID hợp lệ, đính kèm > 5 file hoặc URL sai định dạng → Chặn và báo lỗi.
  - Tạo ticket **không chọn đơn** (`related_order_id = ""`) → Chuyển thành `null` hợp lệ và tạo thành công.
  - Tạo ticket **có đính kèm đơn hàng** → Dropdown hiển thị đủ `order.id`, lưu đúng `related_order_id`.
- **Theo dõi & Phản hồi (`/support/my-tickets`):**
  - Danh sách chỉ hiển thị ticket của chính user đang đăng nhập.
  - Trong khung chat ticket: Chỉ hiện tin nhắn `CUSTOMER` và `STAFF`, **ẩn hoàn toàn** các log nội bộ `SYSTEM`, `[AI...]`, `[RAG...]`.
  - Gửi tin nhắn rỗng → Không cho gửi; gửi tin nhắn hợp lệ → Cập nhật real-time/tức thì và đồng bộ sang Admin.

### 8.2. AI Analyzer Pipeline & Đảm bảo Chất lượng Draft
- **Concurrency / Idempotency Lock:** Khi tạo ticket hoặc RabbitMQ giao event, cập nhật `OPEN -> ANALYZING` nguyên tử (`updateMany`), đảm bảo **không chạy trùng 2 lần** tạo 2 draft giống nhau.
- **Phân loại Cảm xúc & Độ ưu tiên:**
  - `ANGRY` (`P1`, score >= 80, tone `APOLOGETIC`) — khiếu nại gắt, hàng vỡ, lừa đảo.
  - `FRUSTRATED` (`P2`, score ~65–79) — giao chậm, chờ lâu.
  - `DISAPPOINTED` (`P3`) — thất vọng, chất lượng chưa như kỳ vọng.
  - `NEUTRAL` (`P4`, tone `INFORMATIVE`) — hỏi thông tin, bảo hành thông thường.
- **Fallback khi LLM / `ai-service` offline:**
  - LLM Sentiment lỗi → Chuyển sang **Heuristic Fallback** (vẫn phân loại được `P1–P4` và `category`).
  - `ai-service` RAG timeout (> 4s) hoặc tắt → Kích hoạt `RagClient.getFallbackPolicies`.
  - LLM Draft lỗi → Kích hoạt **Template Fallback** để ticket vẫn chuyển `PENDING_REVIEW` chứ không bị treo ở `ANALYZING`.
- **Đối chiếu Đơn hàng Thực tế (`OrderClient`):**
  - Khách đính kèm đơn có status `COMPLETED` / `DELIVERED` nhưng viết *"Tại sao đơn hàng của tôi chưa giao?"* → AI báo đúng trạng thái **đã giao thành công**, gợi ý kiểm tra người thân/bảo vệ/lễ tân nhận hộ, và giữ `confidence` khoảng `40–55` để CSKH đối soát vận đơn.
  - Khách đính kèm đơn `PENDING` / `SHIPPING` / `CANCELLED` → AI tư vấn đúng theo trạng thái thực tế của đơn.
  - Trường hợp `order-service` tạm ngắt hoặc `related_order_id` không tồn tại → Pipeline vẫn chạy tiếp an toàn (`orderContext = null`) không làm fail ticket.
- **Chống Bịa Đặt (Anti-Hallucination):**
  - Khách hỏi vấn đề **không có trong Knowledge Base** (VD: *"đổi điểm tích lũy thành tiền mặt"*) → AI **không bịa đặt** quyền lợi/số ngày hoàn tiền, thông báo chưa có quy định trong tài liệu chính sách, chèn `[CẦN KIỂM TRA THÊM: ...]`, ép `confidence <= 40` và `policy_references = []`.

### 8.3. Phía Admin CSKH (`/admin/tickets`, `/admin/tickets/:id`)
- **Thống kê & Phân trang / Sắp xếp mặc định:**
  - 4 thẻ thống kê (*Tổng số*, *Chờ CSKH duyệt*, *Khẩn cấp P1*, *Đã xử lý & phản hồi*) khớp đúng số lượng DB.
  - Sắp xếp mặc định toàn cục (trước khi phân trang `page/limit`):
    1. **Nhóm chưa phản hồi** (`PENDING_REVIEW`, `REOPENED`, `OPEN`, `ANALYZING`) đứng trước; **Nhóm đã phản hồi/hoàn tất** (`RESPONDED`, `RESOLVED`, `CLOSED`) xuống sau.
    2. Trong mỗi nhóm: **`P1` → `P2` → `P3` → `P4`** → **`PENDING_REVIEW` ưu tiên trước** → **Thời gian gửi sớm nhất (`created_at` ASC)**.
- **Tìm kiếm & Bộ lọc:** Tìm theo mã `TK-...`, tiêu đề, tên, email; kết hợp nhiều filter (`status` + `priority` + `sentiment` + `category`) và nút *Xóa tất cả bộ lọc*.
- **Kiểm chứng RAG & Cảnh báo Confidence:**
  - Mở `AdminTicketDetail`: Bấm vào từng thẻ trong **`Chính sách đã tham chiếu (N)`** để đối chiếu `Match: XX%` và trích dẫn `chunk.content`.
  - Khi `confidence < 50` → Phải hiển thị khung cảnh báo vàng yêu cầu nhân viên đối soát kỹ.
- **Human-in-the-Loop (HITL):**
  - Sửa nội dung trực tiếp trên Editor và Lưu nháp (`updateDraft`); bấm **Dùng lại AI Draft** để khôi phục bản gốc.
  - Bấm **Yêu cầu AI viết lại** khi bỏ trống chỉ dẫn → Báo lỗi validate; nhập chỉ dẫn cụ thể → AI kết hợp chỉ dẫn + tái truy vấn RAG + `OrderClient` sinh bản nháp mới, bản cũ đổi `review_status = REJECTED`.
  - Bấm **Duyệt & Gửi Email Cho Khách** → Hiện modal xác nhận → Gửi email thật qua `notification-service`, lưu tin nhắn `STAFF`, chuyển ticket sang `RESPONDED`.

---

## 9. Tri thức AI, Quản trị Admin, Thông báo & Telegram Bot

- **Quản lý Tri thức AI (`/admin/knowledge`):**
  - Thêm tài liệu mới (tiêu đề, loại, nội dung), Sửa nội dung (kiểm tra tự động re-chunk & re-embed lại `document_chunks`), Bật/Tắt (`toggle` — khi tắt thì chatbot và ticket RAG không còn tham chiếu tài liệu đó), Xóa tài liệu (xóa cascade các chunks).
  - Test "dấu vân tay": Thêm một quy định đặc thù mới → Test ngay cả Chatbot lẫn Ticket thủ công để kiểm chứng AI trích đúng quy định vừa thêm kèm `Match %`.
- **Quản lý Khuyến mãi (`/admin/promotions`):**
  - Tạo khuyến mãi `PERCENT` (> 100% hoặc <= 0% phải chặn?) và `FIXED`, gán từng sản phẩm hoặc gán hàng loạt theo danh mục (`items/category`), gỡ item khỏi khuyến mãi, sửa/xóa khuyến mãi.
- **Quản lý Sản phẩm, Danh mục, Đơn hàng, Khách hàng (`/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/customers`):**
  - Thêm/sửa/xóa danh mục (chặn xóa danh mục đang có sản phẩm nếu `productCount > 0`).
  - Thêm/sửa/xóa sản phẩm, ảnh, biến thể; kiểm tra đồng bộ sang `/products` và Search.
  - Cập nhật trạng thái đơn hàng từ Admin (`CONFIRMED` → `SHIPPING` → `COMPLETED`, hoặc `CANCELLED` khi đơn lỗi) và kiểm tra cập nhật tức thì ở phía User & AI Chatbot.
- **Giám sát Telegram Bot (`/admin/telegram`):**
  - Kiểm tra trạng thái bot (`/api/telegram/status`), Xem trước báo cáo (`/preview-report`), Gửi báo cáo ngay (`/send-report`), Gửi cảnh báo test (`/test-alert`).
  - Cập nhật lịch cron (`/cron-schedule`): Nhập cron hợp lệ (VD: `"0 23 * * *"`) lưu thành công; nhập sai cú pháp cron (VD: `"abc"`) → Báo lỗi validate, không làm sập cron cũ.
  - Test các lệnh trực tiếp trên Telegram Bot (VD: `/order <mã_đơn>`).
- **Email Notification (`notification-service`):**
  - Kiểm tra RabbitMQ consumer xử lý đúng các template: Xác nhận đặt hàng, Thanh toán thành công, Phản hồi Ticket CSKH; kiểm tra log `/api/notifications` không bị lỗi parse biến hay gửi lặp message.

---

## 10. Checklist Kiểm thử Hạ tầng, Build & Git trước khi Nghiệm thu

- [ ] Tất cả 13 containers Docker (`api_gateway`, `identity`, `catalog`, `cart`, `order`, `payment`, `notification`, `recommendation`, `search`, `support`, `ai`, `postgres`, `rabbitmq`, `elasticsearch`) đang `Up`, không restart vòng lặp hoặc crash trong `docker logs`.
- [ ] Các service TypeScript đã chỉnh sửa (`ai-service`, `support-service`...) đã chạy `npm run build` và đồng bộ thư mục `dist/` mới nhất vào container Docker (hoặc rebuild image bằng `docker compose up -d --build`).
- [ ] Frontend chạy `tsc --noEmit` và `npm run build` pass với 0 lỗi.
- [ ] Git sạch xung đột (`git status` không còn file `UU`), không sót marker `<<<<<<<` / `=======` / `>>>>>>>`, đã commit hoàn chỉnh các nhánh merge.
