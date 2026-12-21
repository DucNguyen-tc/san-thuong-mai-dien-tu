import axios from 'axios';
import { env } from '../config/env';

export interface VirtualTryOnInput {
  humanImageBase64: string;
  garmentImageUrl: string;
  garmentDescription?: string;
  garmentType?: 'upper_body' | 'dresses' | 'furniture' | 'eyewear' | 'earrings';
}

export interface VirtualTryOnResult {
  resultImage: string;
  processingTimeMs: number;
}

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
  if (!match) {
    const err: any = new Error('Định dạng ảnh không hợp lệ. Vui lòng chọn ảnh PNG, JPG hoặc WEBP.');
    err.status = 400;
    throw err;
  }

  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length > 5 * 1024 * 1024) {
    const err: any = new Error('Dung lượng ảnh tối đa là 5MB. Vui lòng chọn ảnh nhẹ hơn.');
    err.status = 400;
    throw err;
  }

  return { mimeType, buffer };
}

export class TryOnService {
  /**
   * Ghép áo sản phẩm lên ảnh người dùng bằng OpenAI Images Edit API (gpt-image-1)
   */
  async generateTryOn(input: VirtualTryOnInput): Promise<VirtualTryOnResult> {
    if (!env.OPENAI_API_KEY) {
      const err: any = new Error('Chưa cấu hình OPENAI_API_KEY trên ai-service.');
      err.status = 503;
      throw err;
    }

    const startTime = Date.now();
    const { mimeType: humanMime, buffer: humanBuffer } = parseDataUrl(input.humanImageBase64);

    // Tải ảnh sản phẩm áo từ URL
    let garmentBuffer: Buffer;
    let garmentMime = 'image/jpeg';
    try {
      const imgRes = await axios.get(input.garmentImageUrl, {
        responseType: 'arraybuffer',
        timeout: 10000,
      });
      const contentType = String(imgRes.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('png')) garmentMime = 'image/png';
      else if (contentType.includes('webp')) garmentMime = 'image/webp';
      garmentBuffer = Buffer.from(imgRes.data);
    } catch {
      const err: any = new Error('Không thể tải ảnh sản phẩm để thử đồ. Vui lòng thử lại sau.');
      err.status = 400;
      throw err;
    }

    const model = process.env.OPENAI_TRYON_MODEL || 'gpt-image-2';
    const garmentDesc = input.garmentDescription ? ` (${input.garmentDescription})` : '';
    const isFurniture = input.garmentType === 'furniture';
    const isEyewear = input.garmentType === 'eyewear';
    const isEarrings = input.garmentType === 'earrings';
    const isDress =
      !isFurniture &&
      !isEyewear &&
      !isEarrings &&
      (input.garmentType === 'dresses' ||
        /\b(dress|váy|đầm|jumpsuit)\b/i.test(input.garmentDescription || ''));

    const prompt = isFurniture
      ? `Interior design staging task: Keep the room in the FIRST image completely unchanged — preserve its exact walls, floor, ceiling, windows, lighting, camera angle, and existing architecture. ` +
        `Naturally place or integrate the exact furniture/decor item shown in the SECOND image${garmentDesc} into an appropriate open space in the room (replacing any similar old item if needed). ` +
        `Match the exact design, color, material, and proportions of the item from the second image with realistic perspective, scale, contact shadows, and ambient room lighting.`
      : isEyewear
        ? `Virtual eyewear try-on task: Keep the person in the FIRST image completely unchanged — preserve their exact face, facial features, expression, hairstyle, skin tone, clothing, and background. ` +
          `Place the exact pair of sunglasses/eyeglasses shown in the SECOND image${garmentDesc} naturally onto the person's face resting on the nose bridge and ears. ` +
          `Match the exact frame shape, frame color, lens tint, transparency, and subtle reflections with realistic proportions, shadows, and lighting.`
        : isEarrings
          ? `Virtual jewelry try-on task: Keep the person in the FIRST image completely unchanged — preserve their exact face, facial features, expression, hairstyle, clothing, and background. ` +
            `Place the exact earrings shown in the SECOND image${garmentDesc} naturally onto the person's visible earlobes (replacing any existing earrings). ` +
            `Match the exact shape, color, material, pattern, and realistic scale/drop of the earrings with natural shadows and lighting.`
          : isDress
        ? `Virtual try-on task: Keep the person in the FIRST image completely unchanged — preserve their exact face, facial expression, hairstyle, skin tone, body pose, arms, legs, shoes, handbag/accessories, and background. ` +
          `Replace the entire outfit/dress (both upper and lower body clothing) they are wearing with the exact full-length dress shown in the SECOND image${garmentDesc}. ` +
          `Match the exact color, fabric texture, pattern, straps/sleeves, neckline, length, and silhouette of the dress from the second image naturally onto the person's body with realistic lighting, shadows, and natural cloth folds.`
        : `Virtual try-on task: Keep the person in the FIRST image completely unchanged — preserve their exact face, facial expression, hairstyle, skin tone, body pose, hands, pants/lower clothing, and background. ` +
          `Replace ONLY the upper-body shirt/top they are wearing with the exact shirt/top shown in the SECOND image${garmentDesc}. ` +
          `Match the exact color, fabric texture, pattern, collar, sleeves, and fit of the garment from the second image naturally onto the person's body with realistic lighting, shadows, and natural cloth folds.`;

    const formData = new FormData();
    formData.append('model', model);
    formData.append('prompt', prompt);
    formData.append('size', '1024x1024');
    formData.append('quality', 'medium');
    formData.append('image[]', new Blob([new Uint8Array(humanBuffer)], { type: humanMime }), 'person.png');
    formData.append('image[]', new Blob([new Uint8Array(garmentBuffer)], { type: garmentMime }), 'garment.png');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90000);

    try {
      const response = await fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: formData,
        signal: controller.signal,
      });

      const data = (await response.json()) as any;
      if (!response.ok) {
        const apiMsg = data?.error?.message || `OpenAI API lỗi (${response.status})`;
        const err: any = new Error(`Không thể tạo ảnh thử đồ: ${apiMsg}`);
        err.status = response.status === 401 || response.status === 403 ? 502 : response.status;
        throw err;
      }

      const firstItem = data?.data?.[0];
      let resultImage = '';
      if (firstItem?.b64_json) {
        resultImage = `data:image/png;base64,${firstItem.b64_json}`;
      } else if (firstItem?.url) {
        resultImage = firstItem.url;
      }

      if (!resultImage) {
        throw new Error('OpenAI không trả về dữ liệu ảnh kết quả.');
      }

      return {
        resultImage,
        processingTimeMs: Date.now() - startTime,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        const timeoutErr: any = new Error('Quá thời gian xử lý thử đồ AI. Vui lòng thử lại nhé!');
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const tryOnService = new TryOnService();
