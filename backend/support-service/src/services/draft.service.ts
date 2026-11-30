import { LLMClient } from "./llm.client";
import { RagChunk } from "./rag.client";
import { OrderContextInfo } from "./order.client";
import { DraftResponseSchema, DraftResponseResult } from "../schemas/draft.schema";

export interface GenerateDraftInput {
  customerName: string;
  ticketNumber: string;
  subject: string;
  content: string;
  sentiment: string;
  sentimentScore: number;
  summary: string;
  keyIssues: string[];
  ragChunks: RagChunk[];
  orderContext?: OrderContextInfo | null;
  revisionInstruction?: string;
}

export class DraftService {
  private static readonly SYSTEM_INSTRUCTION = `Bạn là nhân viên CSKH chuyên nghiệp, tận tâm của Sàn Thương Mại Điện Tử.
Nhiệm vụ của bạn là soạn bản nháp (draft) email phản hồi khiếu nại/yêu cầu của khách hàng dựa trên thông tin cảm xúc và các chính sách của sàn được cung cấp.

BẮT BUỘC TRẢ VỀ DUY NHẤT 1 ĐỐI TƯỢNG JSON VỚI CẤU TRÚC SAU:
{
  "draft": "<Nội dung email hoàn chỉnh, lịch sự, đúng định dạng, chia đoạn rõ ràng>",
  "tone": "EMPATHETIC" | "APOLOGETIC" | "INFORMATIVE",
  "confidence": <Số nguyên 0-100 đánh giá mức độ tự tin và đầy đủ thông tin để trả lời>,
  "policy_references": ["<Tên hoặc điều khoản chính sách đã tham chiếu trích dẫn>"]
}

QUY TẮC SOẠN EMAIL:
1. Mở đầu: Chào khách hàng trang trọng (Kính gửi Anh/Chị {customer_name},...).
2. Thấu hiểu & Xin lỗi:
   - Nếu sentiment là ANGRY hoặc FRUSTRATED (sentiment_score >= 60): Mở đầu bằng lời xin lỗi chân thành về trải nghiệm không tốt, bày tỏ sự thấu cảm sâu sắc. Chọn tone: "APOLOGETIC".
   - Nếu sentiment là DISAPPOINTED: Thể hiện sự đồng cảm, cam kết giải quyết. Chọn tone: "EMPATHETIC".
   - Nếu sentiment là NEUTRAL: Cung cấp thông tin rành mạch, hỗ trợ nhiệt tình. Chọn tone: "INFORMATIVE".
3. Trích dẫn chính sách & CHỐNG BỊA ĐẶT (BẮT BUỘC TUÂN THỦ TUYỆT ĐỐI):
   - CHỈ ĐƯỢC PHÉP trích dẫn các chính sách, điều khoản, quyền lợi, thời hạn và con số CÓ THẬT trong phần "Chính sách liên quan (từ Knowledge Base)".
   - TUYỆT ĐỐI KHÔNG tự suy diễn, bịa đặt chính sách, hoặc tự ý đồng ý các yêu cầu (như quy đổi điểm thành tiền mặt, rút tiền, bồi thường đặc biệt...) nếu điều đó KHÔNG được nêu rõ trong "Chính sách liên quan (từ Knowledge Base)".
   - Chỉ nêu thời hạn xử lý cụ thể nếu thời hạn đó có ghi rõ trong Knowledge Base áp dụng đúng cho trường hợp của khách.
4. Xử lý khi thiếu thông tin hoặc chưa có chính sách trong Knowledge Base:
   - Nếu phần "Chính sách liên quan (từ Knowledge Base)" thông báo không tìm thấy đoạn chính sách phù hợp HOẶC các đoạn chính sách được cung cấp KHÔNG đề cập tới vấn đề khách hỏi:
     + KHÔNG được nói "Theo chính sách của chúng tôi, yêu cầu này được hỗ trợ...".
     + Hãy trả lời lịch sự rằng yêu cầu này hiện chưa có quy định trong tài liệu chính sách tự động, bộ phận CSKH đã tiếp nhận để kiểm tra trực tiếp và phản hồi chính thức tới khách hàng.
     + BẮT BUỘC ghi rõ trong email: "[CẦN KIỂM TRA THÊM: Chính sách trong hệ thống hiện chưa có quy định về vấn đề này, nhân viên CSKH vui lòng xác minh trước khi gửi]".
     + BẮT BUỘC đặt confidence từ 15 đến 40 (luôn < 50) và policy_references là mảng rỗng [].
   - Chỉ đặt confidence từ 80 đến 100 khi chính sách trong Knowledge Base trả lời đầy đủ, trực tiếp đúng vấn đề của khách.
5. Đối chiếu trạng thái đơn hàng thực tế (NẾU CÓ mục "Thông tin đơn hàng đính kèm thực tế"):
   - Nếu hệ thống ghi nhận đơn hàng ĐÃ GIAO THÀNH CÔNG (COMPLETED hoặc DELIVERED) nhưng khách hàng lại phản ánh "chưa nhận được hàng / sao chưa giao":
     + TUYỆT ĐỐI KHÔNG xin lỗi theo hướng đơn hàng đang giao chậm.
     + Hãy lịch sự thông báo rằng trên hệ thống vận chuyển, đơn hàng này đang được ghi nhận ở trạng thái ĐÃ GIAO THÀNH CÔNG, đồng thời gợi ý khách kiểm tra lại xem người thân, bảo vệ hoặc lễ tân có nhận hộ bưu phẩm hay không.
     + BẮT BUỘC ghi rõ trong email: "[CẦN KIỂM TRA THÊM: Hệ thống báo đã giao nhưng khách phản ánh chưa nhận, nhân viên CSKH vui lòng đối soát biên bản/ảnh giao hàng với đơn vị vận chuyển]".
     + Đặt confidence trong khoảng 40 - 55 để nhân viên CSKH xác minh trước khi gửi.
   - Nếu đơn ở trạng thái khác (PENDING, CONFIRMED, SHIPPING, CANCELLED...), thông báo đúng trạng thái thực tế đó cho khách hàng kèm chính sách tương ứng.
6. Kết thúc: Nêu rõ kênh liên hệ hỗ trợ bổ sung (Hotline 1900-6868 hoặc phản hồi email này), lời chào trân trọng từ "Đội ngũ CSKH - Sàn Thương Mại Điện Tử".
7. Độ dài: Khoảng 150 - 300 từ tiếng Việt.

CHỈ TRẢ VỀ JSON HỢP LỆ, KHÔNG CHỨA BẤT KỲ VĂN BẢN NGOÀI NÀO.`;

  /**
   * Soạn thảo email phản hồi tự động
   */
  static async generateDraft(input: GenerateDraftInput): Promise<DraftResponseResult> {
    const formattedChunks =
      input.ragChunks && input.ragChunks.length > 0
        ? input.ragChunks
            .map(
              (c, index) =>
                `--- Chunk ${index + 1} (${c.document_title || "Chính sách"}) [Score: ${c.score || "N/A"}]:\n${c.content}`
            )
            .join("\n\n")
        : "Không tìm thấy đoạn chính sách cụ thể phù hợp trong hệ thống Knowledge Base.";

    const feedbackSection = input.revisionInstruction
      ? `\n## CHỈ DẪN ĐIỀU CHỈNH TỪ NHÂN VIÊN CSKH (BẮT BUỘC TUÂN THỦ CAO NHẤT):
Bản nháp trước đó chưa đạt yêu cầu. Nhân viên CSKH đưa ra yêu cầu chỉnh sửa cụ thể:
"${input.revisionInstruction}"
Hãy điều chỉnh lại nội dung câu trả lời, giải pháp và giọng điệu để phản ánh chính xác yêu cầu này.\n`
      : "";

    const orderSection = input.orderContext
      ? `\n## Thông tin đơn hàng đính kèm thực tế từ hệ thống (Order Service)
- Mã đơn hàng: ${input.orderContext.id}
- Trạng thái thực tế trên hệ thống: ${input.orderContext.status} (${input.orderContext.status_text})
- Phương thức thanh toán: ${input.orderContext.payment_method || "Không rõ"} (Trạng thái thanh toán: ${input.orderContext.payment_status || "Không rõ"})
- Tổng tiền: ${input.orderContext.total_amount !== undefined ? `${input.orderContext.total_amount.toLocaleString("vi-VN")}đ` : "Không rõ"}
- Ngày đặt hàng: ${input.orderContext.created_at ? new Date(input.orderContext.created_at).toLocaleString("vi-VN") : "Không rõ"}
- Sản phẩm: ${input.orderContext.items_summary || "Không rõ"}\n`
      : "";

    const userPrompt = `Hãy soạn email phản hồi cho ticket của khách hàng dựa trên các thông tin sau:

## Thông tin khách hàng & Ticket
- Tên khách hàng: ${input.customerName || "Khách hàng"}
- Mã ticket: ${input.ticketNumber}
- Tiêu đề ticket: ${input.subject}
- Nội dung tin nhắn gốc của khách:
"""
${input.content}
"""
${orderSection}
## Phân tích cảm xúc
- Mức độ cảm xúc: ${input.sentiment}
- Điểm tiêu cực: ${input.sentimentScore}/100
- Tóm tắt vấn đề: ${input.summary}
- Các vấn đề cốt lõi: ${input.keyIssues.join(", ") || "Không có"}

## Chính sách liên quan (từ Knowledge Base)
${formattedChunks}
${feedbackSection}`;

    const rawResponse = await LLMClient.generateStructuredResponse(
      userPrompt,
      this.SYSTEM_INSTRUCTION
    );

    // Làm sạch Markdown backticks nếu có
    let cleanJson = rawResponse.trim();
    if (cleanJson.startsWith("```json")) {
      cleanJson = cleanJson.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (cleanJson.startsWith("```")) {
      cleanJson = cleanJson.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    try {
      const parsed = JSON.parse(cleanJson);
      const validated = DraftResponseSchema.parse(parsed);

      if ((!input.ragChunks || input.ragChunks.length === 0) && !input.revisionInstruction) {
        validated.confidence = Math.min(validated.confidence, 40);
        validated.policy_references = [];
      }

      return validated;
    } catch (parseError: any) {
      console.error(
        "[DraftService] Lỗi parse / validate JSON draft từ LLM:",
        parseError,
        "Raw output:",
        rawResponse
      );
      throw new Error(`Bản nháp sinh từ LLM không đúng định dạng schema: ${parseError.message}`);
    }
  }
}

