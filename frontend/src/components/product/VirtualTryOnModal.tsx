import React, { useState, useRef } from 'react';
import { X, Upload, Sparkles, Loader2, Download, ShoppingCart, RotateCcw, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { generateVirtualTryOn } from '@/services/tryOnService';

interface VirtualTryOnModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  garmentImageUrl: string;
  garmentType?: 'upper_body' | 'dresses' | 'furniture' | 'eyewear' | 'earrings';
  onAddToCart?: () => Promise<boolean> | void;
}

/**
 * Nén ảnh xuống kích thước tối đa 1024px để gửi nhanh và nhẹ
 */
async function resizeImageToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const VirtualTryOnModal: React.FC<VirtualTryOnModalProps> = ({
  isOpen,
  onClose,
  productName,
  garmentImageUrl,
  garmentType = 'upper_body',
  onAddToCart,
}) => {
  const [humanImage, setHumanImage] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [processingMs, setProcessingMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isFurniture = garmentType === 'furniture';
  const isAccessory = garmentType === 'eyewear' || garmentType === 'earrings';

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ảnh quá lớn, vui lòng chọn ảnh dưới 10MB');
      return;
    }

    try {
      const resized = await resizeImageToDataUrl(file);
      setHumanImage(resized);
      setResultImage(null);
      setProcessingMs(null);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xử lý ảnh vừa chọn');
    }
  };

  const handleTryOn = async () => {
    if (!humanImage) {
      toast.error('Vui lòng tải lên ảnh của bạn trước');
      return;
    }

    setLoading(true);
    setResultImage(null);
    try {
      const data = await generateVirtualTryOn({
        human_image: humanImage,
        garment_image_url: garmentImageUrl,
        garment_description: productName,
        garment_type: garmentType,
      });
      setResultImage(data.result_image);
      setProcessingMs(data.processing_time_ms);
      toast.success('Đã tạo ảnh thử đồ thành công!');
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể thử đồ lúc này. Vui lòng thử lại sau.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!resultImage) return;
    const link = document.createElement('a');
    link.href = resultImage;
    link.download = `try-on-${Date.now()}.png`;
    link.click();
  };

  const handleReset = () => {
    setHumanImage(null);
    setResultImage(null);
    setProcessingMs(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-indigo-50 to-blue-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">
                {isFurniture
                  ? 'Ướm thử nội thất vào phòng với AI'
                  : garmentType === 'eyewear'
                    ? 'Thử đeo kính ảo với AI'
                    : garmentType === 'earrings'
                      ? 'Thử đeo trang sức ảo với AI'
                      : 'Thử đồ ảo với AI (Virtual Try-On)'}
              </h3>
              <p className="text-xs text-gray-500 line-clamp-1">{productName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Cột 1: Ảnh sản phẩm */}
            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 flex flex-col">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
                {isFurniture || isAccessory ? '1. Sản phẩm đang chọn' : '1. Mẫu áo đang chọn'}
              </span>
              <div className="aspect-[3/4] rounded-lg bg-white border border-gray-100 overflow-hidden flex items-center justify-center">
                <img
                  src={garmentImageUrl}
                  alt={productName}
                  className="w-full h-full object-contain p-2"
                />
              </div>
              <p className="text-xs text-gray-600 mt-3 font-medium line-clamp-2">{productName}</p>
            </div>

            {/* Cột 2: Ảnh người dùng upload */}
            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  {isFurniture ? '2. Ảnh căn phòng của bạn' : '2. Ảnh của bạn'}
                </span>
                {humanImage && !loading && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Chọn lại
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {humanImage ? (
                <div className="aspect-[3/4] rounded-lg bg-white border border-gray-100 overflow-hidden flex items-center justify-center">
                  <img
                    src={humanImage}
                    alt="Ảnh của bạn"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[3/4] rounded-lg border-2 border-dashed border-indigo-200 bg-white hover:bg-indigo-50/40 hover:border-indigo-400 transition-colors flex flex-col items-center justify-center p-4 text-center cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-indigo-500 mb-2" />
                  <span className="text-sm font-semibold text-gray-800">
                    {isFurniture ? 'Tải ảnh căn phòng lên' : 'Tải ảnh của bạn lên'}
                  </span>
                  <span className="text-xs text-gray-400 mt-1">
                    {isFurniture
                      ? 'Nên chọn ảnh chụp rõ không gian phòng, góc rộng, đủ sáng'
                      : isAccessory
                        ? 'Nên chọn ảnh chân dung rõ khuôn mặt (thấy rõ mắt/tai), đủ sáng'
                        : 'Nên chọn ảnh nửa thân hoặc toàn thân rõ nét, đủ sáng'}
                  </span>
                </button>
              )}
            </div>

            {/* Cột 3: Kết quả AI */}
            <div className="border border-indigo-100 rounded-xl p-4 bg-indigo-50/30 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  {isFurniture ? '3. Phối cảnh AI' : '3. Kết quả thử đồ AI'}
                </span>
                {processingMs && (
                  <span className="text-[11px] text-indigo-600 font-medium">
                    {(processingMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>

              <div className="aspect-[3/4] rounded-lg bg-white border border-indigo-100 overflow-hidden flex items-center justify-center relative">
                {loading ? (
                  <div className="flex flex-col items-center justify-center p-5 text-center">
                    <Loader2 className="w-9 h-9 text-indigo-600 animate-spin mb-3" />
                    <p className="text-sm font-semibold text-gray-800">
                      {isFurniture
                        ? 'AI đang đặt sản phẩm vào phòng...'
                        : isAccessory
                          ? 'AI đang ướm thử phụ kiện lên ảnh...'
                          : 'AI đang ướm thử áo cho bạn...'}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">Quá trình này mất khoảng 15–30 giây</p>
                  </div>
                ) : resultImage ? (
                  <img
                    src={resultImage}
                    alt="Kết quả thử đồ AI"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-5 text-center text-gray-400">
                    <ImageIcon className="w-9 h-9 mb-2 text-gray-300" />
                    <p className="text-xs">
                      Tải ảnh của bạn lên và bấm <strong>Thử đồ ngay</strong> để xem kết quả
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            {isFurniture
              ? 'Mẹo: Ảnh chụp góc rộng căn phòng với ánh sáng rõ sẽ cho phối cảnh tự nhiên nhất.'
              : isAccessory
                ? 'Mẹo: Ảnh chân dung nhìn thẳng, không bị tóc che mắt/tai sẽ cho kết quả tự nhiên nhất.'
                : 'Mẹo: Ảnh chụp thẳng, ít che khuất phần thân trên sẽ cho kết quả ghép áo tự nhiên nhất.'}
          </p>

          <div className="flex items-center gap-3">
            {resultImage && (
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Tải ảnh
                </button>
                {onAddToCart && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onAddToCart();
                      onClose();
                    }}
                    className="px-4 py-2.5 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Thêm vào giỏ
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              disabled={!humanImage || loading}
              onClick={handleTryOn}
              className="px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-xl flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'Đang xử lý...' : resultImage ? 'Thử lại' : isFurniture ? 'Phối cảnh ngay' : 'Thử đồ ngay'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
