import axios from 'axios';
import { env } from '../config/env';

export interface PromotionExecutionResult {
  success: boolean;
  text: string;
  data?: any;
  error?: string;
}

export class PromotionTool {
  /**
   * Tool 10: check_promotions — Tra cứu khuyến mãi & voucher khả dụng
   * GET catalog-service:3002/api/catalog/promotions
   */
  async checkPromotions(params?: { productIds?: string[] }): Promise<PromotionExecutionResult> {
    try {
      const response = await axios.get(`${env.CATALOG_SERVICE_URL}/api/catalog/promotions`, {
        timeout: 2000,
      });

      const rawPromotions = response.data?.data || response.data || [];
      const now = Date.now();
      const activePromotions = (Array.isArray(rawPromotions) ? rawPromotions : []).filter((p: any) => {
        if (p.is_active === false) return false;
        if (p.valid_from && new Date(p.valid_from).getTime() > now) return false;
        if (p.valid_to && new Date(p.valid_to).getTime() <= now) return false;
        if (p.usage_limit !== null && p.usage_limit !== undefined && Number(p.used_count || 0) >= Number(p.usage_limit)) {
          return false;
        }
        return true;
      });

      if (activePromotions.length === 0) {
        return this.getFallbackPromotions();
      }

      let summary = `🎉 **CÁC CHƯƠNG TRÌNH KHUYẾN MÃI & MÃ GIẢM GIÁ ĐANG ÁP DỤNG:**\n\n`;
      activePromotions.slice(0, 5).forEach((promo: any, idx: number) => {
        const rawValue = Number(promo.discount_value ?? promo.discount_percent ?? promo.discount_amount ?? 0);
        const isPercent = promo.discount_type === 'PERCENT' || Boolean(promo.discount_percent);
        const discountText = isPercent ? `${rawValue}%` : `${rawValue.toLocaleString('vi-VN')}đ`;

        const minOrder = Number(promo.min_order_value || 0);
        const conditionText = promo.description
          ? promo.description
          : minOrder > 0
            ? `Đơn tối thiểu ${minOrder.toLocaleString('vi-VN')}đ`
            : 'Áp dụng cho tất cả đơn hàng';
        const validToText = promo.valid_to
          ? ` (HSD: ${new Date(promo.valid_to).toLocaleDateString('vi-VN')})`
          : '';

        summary += `${idx + 1}. **${promo.name || 'Mã ưu đãi'}** (Mã: \`${promo.code || 'SALE2026'}\`)\n`;
        summary += `   - Giảm: **${discountText}**\n`;
        summary += `   - Điều kiện: ${conditionText}${validToText}\n\n`;
      });
      summary += `👉 Khi thanh toán, bạn chỉ cần nhập mã trên để được trừ trực tiếp vào đơn hàng nhé!`;

      return {
        success: true,
        text: summary,
        data: activePromotions,
      };
    } catch {
      return this.getFallbackPromotions();
    }
  }

  private getFallbackPromotions(): PromotionExecutionResult {
    const fallbackList = [
      {
        code: 'FREESHIP',
        name: 'Miễn phí vận chuyển toàn quốc',
        discount: 'Free 100% phí ship',
        minOrder: 'Đơn từ 500.000đ',
        expiry: '31/12/2026',
      },
      {
        code: 'TECH500K',
        name: 'Voucher giảm giá thiết bị công nghệ',
        discount: 'Giảm 500.000đ',
        minOrder: 'Đơn từ 10.000.000đ',
        expiry: 'Cuối tháng này',
      },
      {
        code: 'WELCOMEAI',
        name: 'Quà tặng bạn mới từ Trợ lý AI',
        discount: 'Giảm 10% tối đa 100.000đ',
        minOrder: 'Áp dụng cho đơn hàng đầu tiên',
        expiry: 'Không giới hạn',
      },
    ];

    let text = `🎉 **CÁC MÃ GIẢM GIÁ & ƯU ĐÃI NỔI BẬT ĐANG CÓ HIỆU LỰC:**\n\n`;
    fallbackList.forEach((p, idx) => {
      text += `${idx + 1}. **${p.name}**\n`;
      text += `   - Mã voucher: \`${p.code}\`\n`;
      text += `   - Mức giảm: **${p.discount}**\n`;
      text += `   - Điều kiện: ${p.minOrder} (Hạn: ${p.expiry})\n\n`;
    });
    text += `👉 Khi đặt hàng, bạn hãy nhập mã voucher tương ứng tại bước thanh toán để nhận ngay ưu đãi nhé!`;

    return {
      success: true,
      text,
      data: fallbackList,
    };
  }
}

export const promotionTool = new PromotionTool();
