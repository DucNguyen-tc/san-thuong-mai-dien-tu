import https from 'https';

function postTelegramApi(token: string, payload: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = https.request(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        family: 4,
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        res.resume();
        resolve();
      }
    );
    req.on('timeout', () => req.destroy(new Error('Telegram request timeout')));
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

/**
 * Gửi thông báo tức thì tới Telegram Admin khi có Ticket CSKH / Khiếu nại mới.
 * Chạy non-blocking để không làm chậm hoặc lỗi luồng tạo Ticket.
 */
export async function notifyNewTicketTelegram(params: {
  ticketNumber: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  category?: string | null;
  source: string;
  priority?: string;
}): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const isEscalated = params.source === 'AI_ESCALATE';
  const header = isEscalated
    ? '🚨 <b>KHIẾU NẠI KHẨN TỪ TRỢ LÝ AI</b>'
    : '📩 <b>TICKET CSKH / KHIẾU NẠI MỚI</b>';

  const text = [
    header,
    `• <b>Mã Ticket:</b> <code>${params.ticketNumber}</code>`,
    `• <b>Khách hàng:</b> ${params.customerName} (${params.customerEmail})`,
    `• <b>Phân loại:</b> ${params.category || 'OTHER'}${params.priority ? ` | Ưu tiên: ${params.priority}` : ''}`,
    `• <b>Tiêu đề:</b> ${params.subject}`,
    `\n👉 Vui lòng vào trang Quản trị CSKH (<code>/admin/tickets</code>) để xử lý.`
  ].join('\n');

  try {
    await postTelegramApi(token, {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    });
  } catch (err) {
    console.warn('[Telegram] Không gửi được thông báo Ticket mới:', err);
  }
}

/**
 * Gửi bản nháp gợi ý của AI tới Telegram Admin kèm nút bấm duyệt & gửi cho khách.
 */
export async function notifyTicketDraftTelegram(params: {
  ticketId: string;
  ticketNumber: string;
  customerName: string;
  draft: string;
  confidence?: number;
  tone?: string;
}): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const safeDraft = escapeHtml(
    params.draft.length > 2800 ? params.draft.slice(0, 2800) + '...' : params.draft
  );

  const text = [
    `🤖 <b>GỢI Ý PHẢN HỒI AI — <code>${escapeHtml(params.ticketNumber)}</code></b>`,
    `• <b>Khách hàng:</b> ${escapeHtml(params.customerName)}`,
    params.confidence !== undefined
      ? `• <b>Độ tin cậy:</b> ${params.confidence}%${params.tone ? ` (${escapeHtml(params.tone)})` : ''}`
      : '',
    `\n<b>Nội dung gợi ý:</b>\n<pre>${safeDraft}</pre>`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    await postTelegramApi(token, {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '✅ Gửi phản hồi cho khách',
              callback_data: `approve_ticket:${params.ticketId}`,
            },
            {
              text: '✏️ Sửa nội dung',
              callback_data: `edit_ticket:${params.ticketId}`,
            },
          ],
        ],
      },
    });
  } catch (err) {
    console.warn('[Telegram] Không gửi được AI Draft tới Telegram:', err);
  }
}
