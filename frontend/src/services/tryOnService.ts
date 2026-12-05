import { apiClient } from '@/lib/api-client';

export interface VirtualTryOnPayload {
  human_image: string;
  garment_image_url: string;
  garment_description?: string;
  garment_type?: 'upper_body' | 'dresses' | 'furniture' | 'eyewear' | 'earrings';
}

export interface VirtualTryOnResponse {
  success: boolean;
  message: string;
  data: {
    result_image: string;
    processing_time_ms: number;
  };
}

export async function generateVirtualTryOn(
  payload: VirtualTryOnPayload
): Promise<VirtualTryOnResponse['data']> {
  const { data } = await apiClient.post<VirtualTryOnResponse>('/ai/try-on', payload, {
    timeout: 95000,
  });
  return data.data;
}

