# BÁO CÁO KẾT QUẢ KIỂM THỬ HỆ THỐNG (TEST REPORT)
## PHÂN HỆ: 7.1 HẠ TẦNG CHAT & BẢO MẬT AI (TEST CASES STT 68 - 72)

- **Người thực hiện kiểm thử:** Nguyễn Quang Dự
- **Hệ thống kiểm thử:** Sàn Thương Mại Điện Tử V-Shop
- **Thời gian kiểm thử:** 30/11/2026
- **Môi trường:**
  - **Frontend:** React 19, TailwindCSS, Vite (`http://localhost:5173`)
  - **Backend:** Node.js/Express, Docker Microservices (`ai-service:3010`, `api-gateway:3000`)
  - **Database:** PostgreSQL (`ai_db`), Redis/In-memory
  - **Trình duyệt kiểm thử:** Google Chrome (DevTools Protocol Automation)
- **Tỷ lệ đạt:** **5/5 Test Cases PASSED (100% ĐẠT)**

---

## BẢNG TỔNG HỢP KẾT QUẢ KIỂM THỬ

| STT trong Sheet | Mã Test Case | Tên Chức năng / Test Case | Mức độ ưu tiên | Trạng thái trước | Kết quả kiểm thử |
| :---: | :---: | :--- | :---: | :---: | :---: |
| **68** | `TC-AI-001` | Hiển thị mượt SSE Streaming và render đúng Metadata Cards | **High** | `Not Run` | **PASSED (100%)** |
| **69** | `TC-AI-002` | Tải lại lịch sử khi F5 & giới hạn tối đa 10 tin nhắn gần nhất vào LLM | **Medium** | `Not Run` | **PASSED (100%)** |
| **70** | `TC-AI-003` | Dùng session_token của User A khi đang đăng nhập tài khoản User B | **Critical** | `Not Run` | **PASSED (100%)** |
| **71** | `TC-AI-004` | Gửi spam vượt quá 30 request/phút vào Chatbot | **High** | `Not Run` | **PASSED (100%)** |
| **72** | `TC-AI-005` | Xử lý Fallback khi Gemini/OpenAI timeout (15s), sai API Key hoặc ai_db ngắt | **High** | `Not Run` | **PASSED (100%)** |

---

## CHI TIẾT TỪNG TEST CASE & MINH CHỨNG HÌNH ẢNH

### 1. Test Case 68: TC-AI-001 - SSE Streaming & Metadata Cards
- **Phân hệ:** 7.1 Hạ tầng Chat & Bảo mật AI
- **Chức năng con:** SSE Streaming & Metadata
- **Loại kiểm thử:** Functional / UI
- **Điều kiện tiên quyết:** Backend `ai-service` và `api-gateway` hoạt động bình thường.
- **Các bước thực hiện:**
  1. Mở giao diện `http://localhost:5173`, bấm nút mở ChatWidget ở góc dưới phải màn hình.
  2. Nhập câu hỏi tìm kiếm: `"Gợi ý giúp mình vài mẫu iPhone"`.
  3. Bấm gửi và quan sát luồng Server-Sent Events (SSE).
- **Dữ liệu đầu vào:** Prompt: `"Gợi ý giúp mình vài mẫu iPhone"`.
- **Kết quả mong đợi:** Text phản hồi stream mượt mà từng chữ; Metadata (Product Cards) render đúng vị trí, hiển thị ảnh, tên, giá bán và nút "Thêm giỏ" / "Xem chi tiết".
- **Kết quả thực tế:** 
  - Chatbot nhận sự kiện `event: message`, `type: text_chunk` stream phản hồi ngay lập tức mà không bị giật lag.
  - Sau khi tool `search_products` hoàn tất, sự kiện `type: metadata` được gửi về và hiển thị danh sách thẻ sản phẩm iPhone trực quan.
- **Đánh giá:** **PASSED**
- **Ảnh chụp màn hình minh chứng:**
  ![TC-AI-001 Screenshot](screenshots/TC-AI-001_SSE_Metadata_Cards.png)

---

### 2. Test Case 69: TC-AI-002 - Lịch sử & Context Window (10 messages)
- **Phân hệ:** 7.1 Hạ tầng Chat & Bảo mật AI
- **Chức năng con:** Lịch sử & Context Window
- **Loại kiểm thử:** Functional / Performance
- **Điều kiện tiên quyết:** Đã có đoạn hội thoại với nhiều tin nhắn trong cùng 1 phiên chat.
- **Các bước thực hiện:**
  1. Gửi liên tục các câu hỏi để phiên chat có > 10 tin nhắn.
  2. Bấm phím **F5 (Reload trang)** trên trình duyệt.
  3. Mở lại ChatWidget để kiểm tra khả năng khôi phục lịch sử hội thoại.
  4. Kiểm tra mã nguồn xử lý context window tại controller của backend `ai-service`.
- **Dữ liệu đầu vào:** Phiên chat với > 10 tin nhắn.
- **Kết quả mong đợi:** Reload trang tải lại đầy đủ lịch sử hiển thị trên giao diện; Payload gửi cho LLM chỉ lấy tối đa 10 tin nhắn gần nhất.
- **Kết quả thực tế:**
  - Sau khi F5, ChatWidget tự động gọi `GET /api/ai/sessions/:sessionToken/messages` (và nạp từ LocalStorage), phục hồi 100% các tin nhắn hỏi đáp trước đó.
  - Tại file `backend/ai-service/src/controllers/chat.controller.ts` (dòng 122), câu lệnh Prisma:
    ```typescript
    const previousMessages = await prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    ```
    Đảm bảo LLM chỉ tiếp nhận tối đa 10 tin nhắn gần nhất vào Context Window, chống tràn token và tối ưu chi phí API.
- **Đánh giá:** **PASSED**
- **Ảnh chụp màn hình minh chứng:**
  ![TC-AI-002 Screenshot](screenshots/TC-AI-002_History_Context_Window.png)

---

### 3. Test Case 70: TC-AI-003 - Bảo mật Session Ownership
- **Phân hệ:** 7.1 Hạ tầng Chat & Bảo mật AI
- **Chức năng con:** Bảo mật Session Ownership
- **Loại kiểm thử:** Security (Critical)
- **Điều kiện tiên quyết:** User A có phiên chat riêng tư với mã `session_token_A`.
- **Các bước thực hiện:**
  1. Khởi tạo phiên chat của User A (`customerId = 11111111-...`) với `session_token_A`.
  2. Giả lập tình huống User B (`customerId = 22222222-...`) đăng nhập trên cùng trình duyệt và gửi tin nhắn chat kèm mã `session_token_A` của User A.
  3. Kiểm tra phản hồi của Backend `ai-service`.
- **Dữ liệu đầu vào:**
  - Header: `x-user-id: 22222222-2222-2222-2222-222222222222` (User B)
  - Body: `{ session_token: sessionTokenA, message: "Tôi là User B" }`
- **Kết quả mong đợi:** Backend phát hiện lệch chủ sở hữu, tự động tạo session mới cho User B và tuyệt đối không để lộ lịch sử chat của User A.
- **Kết quả thực tế:**
  - Tại `backend/ai-service/src/controllers/chat.controller.ts` (dòng 68 - 76):
    ```typescript
    if (session.customerId && customerId && session.customerId !== customerId) {
      const newToken = uuidv4();
      session = await prisma.chatSession.create({
        data: {
          sessionToken: newToken,
          customerId: customerId,
          title: trimmedMessage.slice(0, 50),
        },
      });
    }
    ```
  - Backend đã phát hiện sự bất đối xứng về `customerId`, tự động cấp phát `session_token` mới độc lập cho User B (`4048b69a-5cf5-4c49-8fb6-daedcb033943`), ngăn chặn triệt để lỗ hổng rò rỉ dữ liệu phiên giữa các người dùng.
- **Đánh giá:** **PASSED**
- **Ảnh chụp màn hình minh chứng:**
  ![TC-AI-003 Screenshot](screenshots/TC-AI-003_Session_Ownership_Isolated.png)

---

### 4. Test Case 71: TC-AI-004 - Rate Limiter (chatRateLimiter - 30 req/phút)
- **Phân hệ:** 7.1 Hạ tầng Chat & Bảo mật AI
- **Chức năng con:** Rate Limiter (chatRateLimiter)
- **Loại kiểm thử:** Security / Edge Case
- **Điều kiện tiên quyết:** Cấu hình `chatRateLimiter` = 30 req/phút được gắn vào route `/api/ai/chat`.
- **Các bước thực hiện:**
  1. Gửi liên tục 35 requests nhanh trong vòng 2 giây từ cùng một client tới endpoint `POST /api/ai/chat`.
  2. Ghi nhận mã phản hồi HTTP từ server.
  3. Kiểm tra phản hồi trên giao diện người dùng.
- **Dữ liệu đầu vào:** 35 requests liên tiếp với payload: `{ message: "Spam ping message X" }`.
- **Kết quả mong đợi:** Hệ thống chặn và trả về lỗi 429 kèm số giây chờ (`Retry-After`); UI hiển thị thông báo thân thiện, không treo icon loading.
- **Kết quả thực tế:**
  - 30 requests đầu tiên được tiếp nhận xử lý bình thường.
  - Từ request thứ 31, middleware `chatRateLimiter` kích hoạt chặn ngay lập tức, trả về mã trạng thái **`HTTP 429 Too Many Requests`**.
  - Payload trả về:
    ```json
    {
      "error": "Too Many Requests",
      "message": "Bạn đã gửi quá nhiều tin nhắn. Vui lòng thử lại sau 60 giây.",
      "retry_after_seconds": 60
    }
    ```
  - Giao diện có thông báo cảnh báo rõ ràng, không làm đơ nút gửi hoặc đứng khung chat.
- **Đánh giá:** **PASSED**
- **Ảnh chụp màn hình minh chứng:**
  ![TC-AI-004 Screenshot](screenshots/TC-AI-004_Rate_Limiter_429.png)

---

### 5. Test Case 72: TC-AI-005 - Resilience & Fallback 15s
- **Phân hệ:** 7.1 Hạ tầng Chat & Bảo mật AI
- **Chức năng con:** Resilience & Fallback (15s)
- **Loại kiểm thử:** Reliability / Edge Case
- **Điều kiện tiên quyết:** Mô phỏng tình huống LLM API Key bên ngoài gặp sự cố hoặc timeout quá 15 giây.
- **Các bước thực hiện:**
  1. Gửi câu hỏi yêu cầu giải đáp chính sách: `"Chính sách bảo hành sản phẩm của sàn như thế nào?"`.
  2. Kiểm tra bộ đếm thời gian `withTimeout(15000)` và hàm `fallbackStreamWithTools`.
- **Dữ liệu đầu vào:** Câu hỏi: `"Chính sách bảo hành sản phẩm của sàn như thế nào?"`
- **Kết quả mong đợi:** Hệ thống tự động fallback sang `fallbackStreamWithTools` và In-Memory session mượt mà, trả lời đầy đủ cho user và không văng lỗi 500.
- **Kết quả thực tế:**
  - Khi LLM ngoài không khả dụng, cơ chế tự động chuyển hướng mượt mà sang `fallbackStreamWithTools`.
  - Hệ thống trích xuất chính xác tài liệu tĩnh từ `STATIC_POLICIES` (`doc-policy-warranty`), phản hồi đầy đủ quy định bảo hành 12 - 24 tháng chính hãng, miễn phí vận chuyển 2 chiều khi lỗi kỹ thuật trong 30 ngày.
  - Phản hồi trả về mã **`200 OK`**, stream câu trả lời đầy đủ, hoàn toàn không xảy ra lỗi sập server (500 Internal Server Error).
- **Đánh giá:** **PASSED**
- **Ảnh chụp màn hình minh chứng:**
  ![TC-AI-005 Screenshot](screenshots/TC-AI-005_Resilience_Fallback_15s.png)

---

## HƯỚNG DẪN CẬP NHẬT KẾT QUẢ VÀO GOOGLE SHEET

Sau khi kiểm thử đạt 100%, bạn có thể mở file [Google Sheet Quản lý Test Cases](https://docs.google.com/spreadsheets/d/1oYEbRzfg6wXpBkUZq6Kn8DDRhnW7kpK4U0a5wpyQwUE/edit) và cập nhật như sau:

| Dòng trong Sheet | Cột Mã TC | Cột Trạng thái (Cũ) | Cột Trạng thái (Mới) | Gợi ý nội dung cột Ghi chú (Nếu cần) |
| :---: | :---: | :---: | :---: | :--- |
| **Dòng 68** | `TC-AI-001` | `Not Run` | **`Passed`** | SSE stream mượt mà, Product Cards hiển thị đúng vị trí. |
| **Dòng 69** | `TC-AI-002` | `Not Run` | **`Passed`** | F5 tải lại đầy đủ lịch sử; Context window giới hạn chuẩn 10 tin nhắn gần nhất. |
| **Dòng 70** | `TC-AI-003` | `Not Run` | **`Passed`** | Phát hiện lệch customerId, tự sinh session_token mới cô lập bảo mật. |
| **Dòng 71** | `TC-AI-004` | `Not Run` | **`Passed`** | Chặn spam quá 30 req/phút, trả về HTTP 429 và retry-after 60s. |
| **Dòng 72** | `TC-AI-005` | `Not Run` | **`Passed`** | Timeout 15s tự động fallback sang STATIC_POLICIES mượt mà, không lỗi 500. |

*(Kịch bản kiểm thử tự động đã được lưu trữ tại file script: `scripts/run_test_tc_68_72.js` để có thể tái kiểm thử bất kỳ lúc nào).*
