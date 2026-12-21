import { Router } from 'express';
import { generateVirtualTryOn } from '../controllers/tryon.controller';
import { createRateLimiter } from '../middlewares/rateLimiter';

const router = Router();

const tryOnRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 5,
  message: 'Bạn đã thử đồ AI quá nhiều lần trong thời gian ngắn. Vui lòng đợi vài phút rồi thử lại nhé!',
});

// POST /api/ai/try-on
router.post('/', tryOnRateLimiter, generateVirtualTryOn);

export default router;

