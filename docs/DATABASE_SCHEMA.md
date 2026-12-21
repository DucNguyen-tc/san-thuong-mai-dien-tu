# Tài liệu Thiết kế Cơ sở Dữ liệu (Database Schema)

Hệ thống áp dụng kiến trúc **Database-per-Service** trên nền tảng **PostgreSQL 16** (image `pgvector/pgvector:pg16`, quản lý qua **Prisma ORM**). Tổng cộng có **9 cơ sở dữ liệu PostgreSQL** độc lập cho 9 microservice, kết hợp **Elasticsearch 8.15.0** cho `search-service`.

---

## 1. `identity_db` (`identity-service`)

### Bảng `users` — Thông tin tài khoản người dùng
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh duy nhất của người dùng |
| `email` | `VARCHAR(255)` | `UNIQUE`, `NOT NULL` | Email đăng nhập |
| `password_hash` | `VARCHAR(255)` | Nullable | Mật khẩu đã băm (null nếu đăng nhập Google OAuth) |
| `full_name` | `VARCHAR(150)` | `NOT NULL` | Họ và tên hiển thị |
| `phone` | `VARCHAR(20)` | Nullable | Số điện thoại liên hệ |
| `avatar_url` | `TEXT` | Nullable | Đường dẫn ảnh đại diện |
| `role` | `Role` | Default `CUSTOMER` | Vai trò (`CUSTOMER`, `ADMIN`) |
| `auth_provider` | `AuthProvider` | Default `LOCAL` | Nguồn xác thực (`LOCAL`, `GOOGLE`) |
| `google_id` | `VARCHAR(255)` | `UNIQUE`, Nullable | ID tài khoản Google (nếu đăng nhập OAuth) |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái hoạt động của tài khoản |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo tài khoản |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật gần nhất |

### Bảng `user_addresses` — Sổ địa chỉ giao hàng
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh địa chỉ |
| `user_id` | `UUID` | FK → `users.id` (Cascade) | ID người dùng sở hữu địa chỉ |
| `receiver_name` | `VARCHAR(150)` | Nullable | Tên người nhận hàng |
| `phone` | `VARCHAR(20)` | Nullable | Số điện thoại người nhận |
| `address_line` | `TEXT` | `NOT NULL` | Địa chỉ giao hàng chi tiết |
| `is_default` | `BOOLEAN` | Default `false` | Đánh dấu địa chỉ mặc định |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |

### Bảng `refresh_tokens` — Quản lý phiên đăng nhập (Refresh Token)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh bản ghi token |
| `user_id` | `UUID` | FK → `users.id` (Cascade) | ID người dùng sở hữu token |
| `token_hash` | `VARCHAR(255)` | `NOT NULL` | Chuỗi Refresh Token đã băm |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm hết hạn token |
| `revoked_at` | `TIMESTAMPTZ` | Nullable | Thời điểm thu hồi token (đăng xuất) |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm cấp phát |

---

## 2. `catalog_db` (`catalog-service`)

### Bảng `categories` — Danh mục sản phẩm (đa cấp)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh danh mục |
| `name` | `VARCHAR(150)` | `NOT NULL` | Tên danh mục |
| `slug` | `VARCHAR(160)` | `UNIQUE`, `NOT NULL` | Đường dẫn thân thiện SEO |
| `parent_id` | `UUID` | FK → `categories.id`, Nullable | ID danh mục cha (hỗ trợ cây danh mục) |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `products` — Sản phẩm gốc
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh sản phẩm |
| `category_id` | `UUID` | FK → `categories.id` | ID danh mục chứa sản phẩm |
| `name` | `VARCHAR(255)` | `NOT NULL` | Tên sản phẩm |
| `slug` | `VARCHAR(280)` | `UNIQUE`, `NOT NULL` | Slug URL sản phẩm |
| `description` | `TEXT` | `NOT NULL` | Mô tả chi tiết sản phẩm |
| `specs` | `JSONB` | Nullable | Thông số kỹ thuật dạng JSON (RAM, pin, hãng, v.v.) |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái hiển thị/kinh doanh |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `product_variants` — Biến thể sản phẩm (SKU & Tồn kho)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh biến thể |
| `product_id` | `UUID` | FK → `products.id` (Cascade) | ID sản phẩm cha |
| `attributes` | `JSONB` | `NOT NULL` | Thuộc tính biến thể (VD: `{"color": "Đen", "size": "256GB"}`) |
| `price` | `DECIMAL(12,0)` | `NOT NULL` | Giá bán (VNĐ) |
| `stock_quantity` | `INT` | Default `0` | Tổng số lượng tồn kho thực tế |
| `stock_reserved` | `INT` | Default `0` | Số lượng đang được giữ chỗ cho đơn hàng chưa hoàn tất |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái mở bán của biến thể |

### Bảng `product_images` — Hình ảnh sản phẩm & biến thể
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh ảnh |
| `product_id` | `UUID` | FK → `products.id` (Cascade) | ID sản phẩm |
| `variant_id` | `UUID` | FK → `product_variants.id`, Nullable | ID biến thể riêng (nếu có) |
| `url` | `TEXT` | `NOT NULL` | Đường dẫn ảnh |
| `is_primary` | `BOOLEAN` | Default `false` | Ảnh đại diện chính |
| `sort_order` | `SMALLINT` | Default `0` | Thứ tự sắp xếp hiển thị |

### Bảng `promotions` — Chương trình & Mã khuyến mãi
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh khuyến mãi |
| `code` | `VARCHAR(50)` | `UNIQUE`, `NOT NULL` | Mã khuyến mãi |
| `name` | `VARCHAR(255)` | `NOT NULL` | Tên chương trình khuyến mãi |
| `discount_type` | `DiscountType` | `NOT NULL` | Loại giảm giá (`PERCENT`, `FIXED`) |
| `discount_value` | `DECIMAL(12,0)` | `NOT NULL` | Mức giảm (% từ 0–100 hoặc số tiền VNĐ) |
| `min_order_value` | `DECIMAL(12,0)` | Nullable | Giá trị đơn hàng tối thiểu để áp dụng |
| `usage_limit` | `INT` | Nullable | Giới hạn số lượt sử dụng |
| `used_count` | `INT` | Default `0` | Số lượt đã sử dụng |
| `valid_from` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm bắt đầu hiệu lực |
| `valid_to` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm hết hiệu lực |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái kích hoạt |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `promotion_items` — Phạm vi áp dụng khuyến mãi
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh bản ghi |
| `promotion_id` | `UUID` | FK → `promotions.id` (Cascade) | ID chương trình khuyến mãi |
| `product_id` | `UUID` | FK → `products.id`, Nullable | ID sản phẩm được áp dụng |
| `variant_id` | `UUID` | FK → `product_variants.id`, Nullable | ID biến thể được áp dụng |

### Bảng `stock_reservations` — Giữ chỗ tồn kho (Saga)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh bản ghi |
| `reservation_id` | `UUID` | `UNIQUE`, `NOT NULL` | Mã giữ chỗ phục vụ Idempotency |
| `order_id` | `UUID` | `NOT NULL` | ID đơn hàng liên quan |
| `variant_id` | `UUID` | FK → `product_variants.id` | ID biến thể được giữ chỗ |
| `quantity` | `INT` | `NOT NULL` | Số lượng giữ chỗ |
| `status` | `ReservationStatus` | Default `RESERVED` | Trạng thái (`RESERVED`, `COMMITTED`, `RELEASED`) |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

---

## 3. `cart_db` (`cart-service`)

### Bảng `carts` — Giỏ hàng của khách hàng
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh giỏ hàng |
| `customer_id` | `UUID` | `NOT NULL` | ID khách hàng sở hữu giỏ |
| `status` | `CartStatus` | Default `ACTIVE` | Trạng thái giỏ (`ACTIVE`, `CHECKED_OUT`) |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `cart_items` — Chi tiết mặt hàng trong giỏ
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh dòng sản phẩm trong giỏ |
| `cart_id` | `UUID` | FK → `carts.id` (Cascade) | ID giỏ hàng |
| `product_id` | `UUID` | `NOT NULL` | ID sản phẩm |
| `variant_id` | `UUID` | `NOT NULL` | ID biến thể |
| `product_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Tên sản phẩm tại thời điểm thêm vào giỏ |
| `variant_attributes_snapshot` | `JSONB` | `NOT NULL` | Thuộc tính biến thể tại thời điểm thêm |
| `unit_price_snapshot` | `DECIMAL(12,0)` | `NOT NULL` | Đơn giá tại thời điểm thêm |
| `quantity` | `INT` | `NOT NULL` | Số lượng |
| `added_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm thêm vào giỏ |

---

## 4. `order_db` (`order-service`)

### Bảng `orders` — Đơn hàng
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh đơn hàng |
| `customer_id` | `UUID` | `NOT NULL` | ID khách hàng đặt đơn |
| `status` | `OrderStatus` | Default `PENDING_PAYMENT` | Trạng thái (`PENDING_PAYMENT`, `CONFIRMED`, `SHIPPING`, `COMPLETED`, `CANCELLED`) |
| `shipping_address` | `TEXT` | `NOT NULL` | Địa chỉ giao hàng |
| `payment_method` | `PaymentMethod` | `NOT NULL` | Phương thức thanh toán (`VNPAY`, `MOMO`, `CASH`) |
| `subtotal` | `DECIMAL(12,0)` | `NOT NULL` | Tổng tiền hàng trước giảm giá/ship |
| `discount_amount` | `DECIMAL(12,0)` | Default `0` | Số tiền được giảm giá |
| `shipping_fee` | `DECIMAL(12,0)` | Default `0` | Phí vận chuyển |
| `total_amount` | `DECIMAL(12,0)` | `NOT NULL` | Tổng tiền thanh toán cuối cùng |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm đặt hàng |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật trạng thái |

### Bảng `order_items` — Chi tiết sản phẩm trong đơn hàng
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh dòng chi tiết đơn |
| `order_id` | `UUID` | FK → `orders.id` (Cascade) | ID đơn hàng |
| `product_id` | `UUID` | `NOT NULL` | ID sản phẩm |
| `variant_id` | `UUID` | `NOT NULL` | ID biến thể |
| `product_name_snapshot` | `VARCHAR(255)` | `NOT NULL` | Tên sản phẩm lúc đặt |
| `product_image_snapshot` | `TEXT` | Nullable | Ảnh sản phẩm lúc đặt |
| `variant_attributes_snapshot` | `JSONB` | `NOT NULL` | Thuộc tính biến thể lúc đặt |
| `original_unit_price` | `DECIMAL(12,0)` | `NOT NULL` | Đơn giá gốc |
| `unit_price_snapshot` | `DECIMAL(12,0)` | `NOT NULL` | Đơn giá thực tính lúc đặt |
| `quantity` | `INT` | `NOT NULL` | Số lượng mua |
| `line_total` | `DECIMAL(12,0)` | `NOT NULL` | Thành tiền (`unit_price_snapshot * quantity`) |

---

## 5. `payment_db` (`payment-service`)

### Bảng `payments` — Giao dịch thanh toán
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `gen_random_uuid()` | Định danh giao dịch thanh toán |
| `order_id` | `UUID` | `UNIQUE`, `NOT NULL` | ID đơn hàng tương ứng |
| `amount` | `DECIMAL(12,0)` | `NOT NULL` | Số tiền thanh toán |
| `method` | `PaymentMethod` | `NOT NULL` | Cổng/phương thức (`VNPAY`, `MOMO`, `CASH`) |
| `status` | `PaymentStatus` | Default `PENDING` | Trạng thái (`PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`) |
| `gateway_transaction_id` | `VARCHAR(100)` | Nullable | Mã giao dịch trả về từ cổng VNPay/MoMo |
| `payment_url` | `TEXT` | Nullable | URL chuyển hướng thanh toán |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo giao dịch |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật kết quả |

---

## 6. `notification_db` (`notification-service`)

### Bảng `notification_templates` — Mẫu nội dung thông báo
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh mẫu |
| `code` | `VARCHAR(50)` | `UNIQUE`, `NOT NULL` | Mã template (VD: `ORDER_CONFIRMED`) |
| `subject_template` | `TEXT` | `NOT NULL` | Mẫu tiêu đề email |
| `body_template` | `TEXT` | `NOT NULL` | Mẫu nội dung HTML email |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `notifications` — Lịch sử gửi thông báo
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh thông báo |
| `recipient_email` | `VARCHAR(255)` | `NOT NULL` | Email người nhận |
| `template_code` | `VARCHAR(50)` | FK → `notification_templates.code` | Mã template sử dụng |
| `related_order_id` | `UUID` | Nullable | ID đơn hàng liên quan (nếu có) |
| `payload` | `JSONB` | Nullable | Dữ liệu biến truyền vào template |
| `status` | `NotificationStatus` | Default `PENDING` | Trạng thái gửi (`PENDING`, `SENT`, `FAILED`) |
| `retry_count` | `SMALLINT` | Default `0` | Số lần đã thử gửi lại |
| `sent_at` | `TIMESTAMPTZ` | Nullable | Thời điểm gửi thành công |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |

---

## 7. `recommendation_db` (`recommendation-service`)

### Bảng `product_vectors` — Vector đặc trưng sản phẩm (pgvector)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `product_id` | `UUID` | PK | ID sản phẩm |
| `embedding` | `vector(500)` | `NOT NULL` | Vector đặc trưng văn bản 500 chiều phục vụ Content-based |
| `computed_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tính toán vector |

### Bảng `recommendation_logs` — Nhật ký tương tác gợi ý (Collaborative Filtering)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh log |
| `source_product_id` | `UUID` | `NOT NULL` | ID sản phẩm nguồn đang xem |
| `recommended_product_id` | `UUID` | `NOT NULL` | ID sản phẩm được gợi ý |
| `customer_id` | `UUID` | Nullable | ID khách hàng tương tác |
| `event_type` | `RecommendationEventType` | `NOT NULL` | Loại sự kiện (`IMPRESSION`, `CLICK`, `PURCHASE`) |
| `similarity_score` | `DOUBLE PRECISION` | Nullable | Điểm tương đồng tại thời điểm gợi ý |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm ghi nhận |

---

## 8. `ai_db` (`ai-service`)

### Bảng `chat_sessions` — Phiên hội thoại Trợ lý AI
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `uuid()` | Định danh phiên chat |
| `customer_id` | `UUID` | Nullable | ID khách hàng (null nếu khách vãng lai) |
| `session_token` | `VARCHAR(255)` | `UNIQUE`, `NOT NULL` | Token định danh phiên phía client |
| `title` | `VARCHAR(255)` | Nullable | Tiêu đề tóm tắt cuộc hội thoại |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái phiên chat |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `chat_messages` — Lịch sử tin nhắn AI
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh tin nhắn |
| `session_id` | `UUID` | FK → `chat_sessions.id` (Cascade) | ID phiên chat |
| `role` | `VARCHAR(20)` | `NOT NULL` | Vai trò gửi (`user`, `assistant`, `tool`) |
| `content` | `TEXT` | Nullable | Nội dung văn bản tin nhắn |
| `tool_calls` | `JSONB` | Nullable | Danh sách tool AI đã gọi (tìm sản phẩm, so sánh, v.v.) |
| `tool_call_id` | `VARCHAR(100)` | Nullable | ID liên kết kết quả trả về từ tool |
| `metadata` | `JSONB` | Nullable | Dữ liệu đính kèm (thẻ sản phẩm, bảng so sánh SSE) |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm gửi |

### Bảng `knowledge_documents` — Tài liệu tri thức RAG
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `uuid()` | Định danh tài liệu |
| `title` | `VARCHAR(500)` | `NOT NULL` | Tiêu đề tài liệu (VD: Chính sách đổi trả) |
| `source_type` | `VARCHAR(50)` | `NOT NULL` | Phân loại (`POLICY`, `FAQ`, `SHIPPING`, `WARRANTY`) |
| `original_content` | `TEXT` | `NOT NULL` | Nội dung gốc toàn văn |
| `is_active` | `BOOLEAN` | Default `true` | Trạng thái sử dụng cho RAG |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `document_chunks` — Các đoạn văn bản & Vector RAG (pgvector)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh chunk |
| `document_id` | `UUID` | FK → `knowledge_documents.id` (Cascade) | ID tài liệu gốc |
| `chunk_index` | `INT` | `NOT NULL` | Thứ tự đoạn trong tài liệu |
| `content` | `TEXT` | `NOT NULL` | Nội dung văn bản của đoạn |
| `embedding` | `vector(1536)` | Nullable | Vector embedding 1536 chiều phục vụ tìm kiếm ngữ nghĩa |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |

---

## 9. `support_db` (`support-service`)

### Bảng `tickets` — Phiếu hỗ trợ khách hàng (CSKH)
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK, `uuid()` | Định danh ticket |
| `ticket_number` | `VARCHAR(20)` | `UNIQUE`, `NOT NULL` | Mã ticket hiển thị (VD: `TK-20261205-...`) |
| `customer_id` | `UUID` | `NOT NULL` | ID khách hàng gửi ticket |
| `customer_email` | `VARCHAR(255)` | `NOT NULL` | Email khách hàng |
| `customer_name` | `VARCHAR(255)` | Nullable | Tên khách hàng |
| `subject` | `VARCHAR(500)` | `NOT NULL` | Tiêu đề khiếu nại / hỗ trợ |
| `category` | `VARCHAR(50)` | Default `OTHER` | Phân loại do khách chọn |
| `related_order_id` | `UUID` | Nullable | ID đơn hàng liên quan (nếu có) |
| `source` | `TicketSource` | Default `FORM` | Nguồn tạo (`FORM`, `AI_ESCALATE`) |
| `chat_session_id` | `UUID` | Nullable | ID phiên chat AI (nếu chuyển từ chatbot) |
| `sentiment` | `TicketSentiment` | Nullable | Cảm xúc AI phân tích (`ANGRY`, `FRUSTRATED`, `DISAPPOINTED`, `NEUTRAL`) |
| `sentiment_score` | `INT` | Nullable | Điểm mức độ cảm xúc (0–100) |
| `priority` | `TicketPriority` | Default `P3` | Mức độ ưu tiên (`P1`, `P2`, `P3`, `P4`) |
| `ai_category` | `VARCHAR(50)` | Nullable | Phân loại do AI nhận diện |
| `ai_summary` | `TEXT` | Nullable | Tóm tắt nội dung ticket do AI tạo |
| `status` | `TicketStatus` | Default `OPEN` | Trạng thái (`OPEN`, `ANALYZING`, `PENDING_REVIEW`, `RESPONDED`, `REOPENED`, `RESOLVED`, `CLOSED`) |
| `assigned_to` | `UUID` | Nullable | ID nhân viên được phân công |
| `resolved_at` | `TIMESTAMPTZ` | Nullable | Thời điểm giải quyết xong |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | Auto-update | Thời điểm cập nhật |

### Bảng `ticket_messages` — Lịch sử trao đổi trong Ticket
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh tin nhắn |
| `ticket_id` | `UUID` | FK → `tickets.id` (Cascade) | ID ticket |
| `sender_type` | `SenderType` | `NOT NULL` | Người gửi (`CUSTOMER`, `STAFF`, `SYSTEM`) |
| `sender_id` | `UUID` | Nullable | ID người gửi |
| `content` | `TEXT` | `NOT NULL` | Nội dung trao đổi |
| `attachments` | `JSONB` | Nullable | Danh sách tệp/ảnh đính kèm |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm gửi |

### Bảng `ticket_responses` — Bản nháp AI & Phản hồi chính thức
| Trường | Kiểu dữ liệu | Ràng buộc / Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | PK, `autoincrement` | Định danh phản hồi |
| `ticket_id` | `UUID` | FK → `tickets.id` (Cascade) | ID ticket |
| `ai_draft` | `TEXT` | `NOT NULL` | Nội dung bản nháp do AI soạn |
| `rag_chunks_used` | `JSONB` | Nullable | Các đoạn chính sách RAG đã tham chiếu |
| `ai_tone` | `VARCHAR(30)` | Nullable | Giọng điệu phản hồi AI (VD: `EMPATHETIC`) |
| `ai_confidence` | `INT` | Nullable | Độ tin cậy của bản nháp AI (%) |
| `staff_id` | `UUID` | Nullable | ID nhân viên/admin duyệt (hoặc nil UUID nếu duyệt qua Telegram) |
| `final_response` | `TEXT` | Nullable | Nội dung phản hồi cuối cùng gửi cho khách |
| `staff_notes` | `TEXT` | Nullable | Ghi chú nội bộ của nhân viên |
| `review_status` | `ReviewStatus` | Default `PENDING` | Trạng thái duyệt (`PENDING`, `APPROVED`, `REJECTED`) |
| `reviewed_at` | `TIMESTAMPTZ` | Nullable | Thời điểm duyệt |
| `sent_at` | `TIMESTAMPTZ` | Nullable | Thời điểm gửi email cho khách hàng |
| `created_at` | `TIMESTAMPTZ` | Default `now()` | Thời điểm tạo bản nháp |

---

## 10. Elasticsearch (`search-service`)
`search-service` không dùng PostgreSQL mà lưu dữ liệu tìm kiếm trên **Elasticsearch 8.15.0** (index sản phẩm):
- Lưu thông tin văn bản sản phẩm (`name`, `description`, `category`, `price`, `discount_percent`, `is_active`) phục vụ **Full-text Search** & **Autocomplete**.
- Lưu trường **`image_vector`** (`dense_vector` **512 chiều**) được trích xuất từ mô hình **CLIP (`ViT-B/32`)** phục vụ **Visual Search**.

