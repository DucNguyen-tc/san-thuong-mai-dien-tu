import { Request, Response, NextFunction } from 'express';
import { tryOnService } from '../services/tryon.service';

export const generateVirtualTryOn = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { human_image, garment_image_url, garment_description, garment_type } = req.body || {};

    if (!human_image || typeof human_image !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Vui lòng tải lên ảnh của bạn để thử đồ.',
      });
      return;
    }

    if (!garment_image_url || typeof garment_image_url !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Thiếu đường dẫn ảnh sản phẩm.',
      });
      return;
    }

    const allowedTypes = ['upper_body', 'dresses', 'furniture', 'eyewear', 'earrings'] as const;
    const normalizedType = allowedTypes.includes(garment_type) ? garment_type : 'upper_body';

    const result = await tryOnService.generateTryOn({
      humanImageBase64: human_image,
      garmentImageUrl: garment_image_url,
      garmentDescription: typeof garment_description === 'string' ? garment_description : undefined,
      garmentType: normalizedType,
    });

    res.status(200).json({
      success: true,
      message: 'Tạo ảnh thử đồ ảo thành công',
      data: {
        result_image: result.resultImage,
        processing_time_ms: result.processingTimeMs,
      },
    });
  } catch (error) {
    next(error);
  }
};

