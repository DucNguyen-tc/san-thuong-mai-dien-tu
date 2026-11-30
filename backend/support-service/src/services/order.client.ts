export interface OrderContextInfo {
  id: string;
  status: string;
  status_text: string;
  payment_method?: string;
  payment_status?: string;
  total_amount?: number;
  created_at?: string;
  shipping_address?: string;
  items_summary?: string;
}

const ORDER_STATUS_TEXT: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  PROCESSING: "Đang chuẩn bị hàng",
  SHIPPING: "Đang giao hàng",
  DELIVERED: "Đã giao hàng",
  COMPLETED: "Đã giao thành công (Hoàn thành)",
  CANCELLED: "Đã hủy",
  RETURNED: "Đã hoàn trả"
};

export class OrderClient {
  private static getBaseUrl(): string {
    return process.env.ORDER_SERVICE_URL || "http://order-service:3004";
  }

  /**
   * Tra cứu thông tin đơn hàng thực tế từ order-service (Internal service-to-service)
   */
  static async getOrderById(orderId?: string | null): Promise<OrderContextInfo | null> {
    if (!orderId) return null;

    const url = `${this.getBaseUrl()}/api/orders/${orderId}`;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": "00000000-0000-0000-0000-000000000001",
          "x-user-role": "ADMIN"
        },
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      if (!response.ok) return null;

      const json = (await response.json()) as any;
      const order = json?.data || json;
      if (!order?.id) return null;

      const status = String(order.status || "UNKNOWN").toUpperCase();
      const itemsSummary = Array.isArray(order.items)
        ? order.items
            .map((i: any) => `${i.product_name_snapshot || i.product_name || "Sản phẩm"} (x${i.quantity || 1})`)
            .join(", ")
        : undefined;

      return {
        id: order.id,
        status,
        status_text: ORDER_STATUS_TEXT[status] || status,
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        total_amount: order.total_amount !== undefined ? Number(order.total_amount) : undefined,
        created_at: order.created_at,
        shipping_address: order.shipping_address,
        items_summary: itemsSummary
      };
    } catch (err: any) {
      console.warn(`[OrderClient] Không thể tra cứu đơn hàng ${orderId}: ${err?.message || err}`);
      return null;
    }
  }
}

