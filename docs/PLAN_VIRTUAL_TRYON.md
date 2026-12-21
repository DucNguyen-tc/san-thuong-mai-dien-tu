# KẾ HOẠCH TRIỂN KHAI TÍNH NĂNG AI VIRTUAL TRY-ON (THỬ ĐỒ ẢO — ÁO NAM & ÁO NỮ)

## 1. Mục tiêu & Phạm vi (Phase 1)
- **Phạm vi áp dụng:** Chỉ hiển thị tính năng **Thử đồ ảo với AI** trên trang chi tiết sản phẩm ([ProductDetail.tsx](file:///c:/Users/DUC/Desktop/san-thuong-mai/frontend/src/pages/user/ProductDetail.tsx)) đối với các danh mục áo:
  - `mens-shirts` (*Áo nam*)
  - `tops` (*Áo nữ*)
  - `mens-apparel` (*Thời trang nam — lọc thêm tên có từ khóa áo*)
  - `womens-apparel` (*Thời trang nữ — lọc thêm tên có từ khóa áo*)
- **Kiến trúc:**
  `Frontend (VirtualTryOnModal)` → `API Gateway (/api/ai/try-on)` → `AI Service (tryon.service.ts)` → `Replicate / Fal.ai API (IDM-VTON / Kolors Virtual Try-On)` → Trả ảnh kết quả về cho Frontend.

---

## 2. Chuẩn bị Hạ tầng & API Key
1. **Chọn nhà cung cấp AI Virtual Try-On:**
   - **Khuyên dùng:** **Fal.ai** (`fal-ai/idm-vton` hoặc `fashn/tryon`) hoặc **Replicate** (`cuuupid/idm-vton`) vì hỗ trợ REST API đơn giản, tốc độ xử lý ~10–20 giây, có credit miễn phí để test và demo.
2. **Cấu hình biến môi trường (`backend/ai-service/.env` & `backend/ai-service/src/config/env.ts`):**
   - Thêm `TRYON_API_KEY` (hoặc `FAL_KEY` / `REPLICATE_API_TOKEN`) và `TRYON_PROVIDER` (optional).
3. **Tăng giới hạn Body Size trong `ai-service`:**
   - Trong [app.ts](file:///c:/Users/DUC/Desktop/san-thuong-mai/backend/ai-service/src/app.ts#L10-L11), nâng `express.json({ limit: '10mb' })` và `express.urlencoded({ limit: '10mb', extended: true })` để nhận được ảnh chân dung người dùng gửi lên dạng Base64 / Data URL.

---

## 3. Triển khai Backend (`backend/ai-service`)

### Bước 3.1: Tạo `tryon.service.ts` (`backend/ai-service/src/services/tryon.service.ts`)
- Nhận vào:
  - `humanImageBase64`: Ảnh người dùng tải lên (định dạng `data:image/...;base64,...` hoặc URL).
  - `garmentImageUrl`: URL ảnh sản phẩm áo hiện tại (`primaryImage` từ `ProductDetail`).
  - `garmentDescription`: Tên/mô tả ngắn sản phẩm (VD: `"Áo sơ mi nam trắng"`).
  - `category`: Mặc định `"upper_body"` cho áo nam/áo nữ.
- Luồng xử lý:
  1. Validate input (kiểm tra dung lượng ảnh <= 5MB, định dạng `jpeg/png/webp`).
  2. Gọi API `IDM-VTON` (qua Replicate / Fal.ai) với timeout bảo vệ (khoảng 45s–60s).
  3. Trả về `{ resultImageUrl, processingTimeMs }`.
  4. **Xử lý lỗi & Fallback:** Nếu chưa cấu hình `TRYON_API_KEY` hoặc API lỗi/hết quota → trả thông báo lỗi rõ ràng (`503` / `400`) thay vì crash server.

### Bước 3.2: Tạo Controller & Route (`POST /api/ai/try-on`)
- `backend/ai-service/src/controllers/tryon.controller.ts`
- `backend/ai-service/src/routes/tryon.routes.ts`, gắn vào `backend/ai-service/src/routes/index.ts` tại `/try-on`.
- **Rate Limiting:** Tận dụng `createRateLimiter` trong [rateLimiter.ts](file:///c:/Users/DUC/Desktop/san-thuong-mai/backend/ai-service/src/middlewares/rateLimiter.ts) để giới hạn **tối đa 5 lượt / 5 phút** cho mỗi user/IP nhằm chống spam tốn credit.
- **Bảo vệ qua API Gateway:** Kiểm tra [routes.ts](file:///c:/Users/DUC/Desktop/san-thuong-mai/backend/api-gateway/src/routes.ts#L85) — `/api/ai` đã proxy sang `ai-service` sẵn (có thể yêu cầu đăng nhập `verifyToken` riêng cho `/api/ai/try-on` để quản lý quota theo `userId`).

---

## 4. Triển khai Frontend (`frontend/src`)

### Bước 4.1: Service gọi API (`frontend/src/services/tryOnService.ts`)
- Hàm `generateVirtualTryOn({ humanImage, garmentImageUrl, garmentDescription })` gọi `POST /ai/try-on` qua `apiClient` với `timeout: 65000`.

### Bước 4.2: Component `VirtualTryOnModal.tsx` (`frontend/src/components/product/VirtualTryOnModal.tsx`)
- **Khu vực bên trái:** Ảnh áo đang xem + ô kéo/chọn ảnh chân dung của khách (hỗ trợ preview ảnh, tự động nén/resize ảnh xuống tối đa ~1024px bằng Canvas trước khi gửi để upload nhanh & nhẹ).
- **Hướng dẫn chụp ảnh chuẩn:** Nhắc ngắn gọn (*"Nên chọn ảnh nửa thân/toàn thân rõ mặt, đứng thẳng, đủ sáng"*).
- **Trạng thái Loading:** Hiệu ứng skeleton/spinner + thông báo *"AI đang ướm thử trang phục lên ảnh của bạn (khoảng 10–20 giây)..."*.
- **Khu vực kết quả:** Hiển thị ảnh **Before / After** (Ảnh gốc vs Ảnh đã mặc áo), nút **Tải ảnh về**, **Thử ảnh khác**, và nút **Thêm ngay vào giỏ hàng**.

### Bước 4.3: Tích hợp vào `ProductDetail.tsx`
- Kiểm tra điều kiện hiển thị nút **"✨ Thử đồ ảo AI"**:
  - `product.category?.slug` thuộc `['mens-shirts', 'tops']` (hoặc `mens-apparel`/`womens-apparel` có tên chứa `"áo"`).
- Đặt nút bấm nổi bật cạnh nút **Mua Ngay / Thêm vào giỏ**.

---

## 5. Kế hoạch Kiểm thử (Verification)
1. **Kiểm tra hiển thị:** Sản phẩm Áo nam / Áo nữ phải hiện nút **"Thử đồ ảo AI"**; sản phẩm Điện thoại / Nước hoa / Giày **không** được hiện.
2. **Kiểm tra Validate:** Upload file không phải ảnh (`.pdf`, `.txt`) hoặc ảnh quá lớn → chặn ở client & server.
3. **Kiểm tra Rate Limit:** Thử quá số lần quy định → báo lỗi thân thiện kèm thời gian chờ.
4. **Kiểm tra E2E:** Upload ảnh chân dung thật → chờ AI trả về ảnh mặc đúng chiếc áo đang xem → bấm **Thêm vào giỏ** từ trong Modal hoạt động chuẩn xác.

