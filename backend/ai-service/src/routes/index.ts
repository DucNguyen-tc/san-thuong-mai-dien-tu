import { Router } from 'express';
import chatRoutes from './chat.routes';
import ragRoutes from './rag.routes';
import tryOnRoutes from './tryon.routes';

const router = Router();

// Mount endpoints: /api/ai/...
router.use('/', chatRoutes);
router.use('/rag', ragRoutes);
router.use('/try-on', tryOnRoutes);

export default router;

