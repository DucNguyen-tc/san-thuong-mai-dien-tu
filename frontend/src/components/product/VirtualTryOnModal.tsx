import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Sparkles,
  Loader2,
  Download,
  ShoppingCart,
  RotateCcw,
  Image as ImageIcon,
  Wand2,
  Eye,
  CheckCircle2,
  Lightbulb,
  ShieldCheck,
} from 'lucide-react';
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
  const [isDragging, setIsDragging] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [hasConsented, setHasConsented] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isFurniture = garmentType === 'furniture';
  const isAccessory = garmentType === 'eyewear' || garmentType === 'earrings';

  if (!isOpen) return null;

  const processFile = async (file: File) => {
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
      setShowOriginal(false);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể xử lý ảnh vừa chọn');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleTryOn = async () => {
    if (!humanImage) {
      toast.error('Vui lòng tải lên ảnh của bạn trước');
      return;
    }

    setLoading(true);
    setResultImage(null);
    setShowOriginal(false);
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
    setShowOriginal(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const titleText = isFurniture
    ? 'Ướm thử nội thất vào phòng với AI'
    : garmentType === 'eyewear'
      ? 'Thử đeo kính ảo với AI'
      : garmentType === 'earrings'
        ? 'Thử đeo trang sức ảo với AI'
        : 'AI Fitting Studio — Thử đồ ảo';

  const tipText = isFurniture
    ? 'Ảnh chụp góc rộng căn phòng với ánh sáng rõ sẽ cho phối cảnh tự nhiên nhất.'
    : isAccessory
      ? 'Ảnh chân dung nhìn thẳng, không bị tóc che mắt/tai sẽ cho kết quả tự nhiên nhất.'
      : 'Ảnh chụp thẳng, đủ sáng, ít che khuất phần thân trên sẽ cho kết quả ghép áo tự nhiên nhất.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-3 sm:p-6">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-6xl h-[92vh] max-h-[860px] overflow-hidden flex flex-col border border-slate-200/80">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-1 ring-white/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold tracking-tight text-white">{titleText}</h3>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                  AI Powered
                </span>
              </div>
              <p className="text-xs text-slate-300 line-clamp-1 mt-0.5">{productName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Studio Body */}
        {!hasConsented ? (
          <div className="flex-1 flex items-center justify-center p-6 sm:p-10 bg-slate-50/70">
            <div className="max-w-lg w-full bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-lg text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto ring-1 ring-indigo-100">
                <ShieldCheck className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h4 className="text-lg font-bold text-slate-900">
                  Xác nhận sử dụng hình ảnh cá nhân cho AI
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Bạn có đồng ý sử dụng hình ảnh cá nhân để AI thực hiện thử đồ ảo không?
                </p>
              </div>

              <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 text-left text-xs sm:text-sm text-amber-900 leading-relaxed">
                <span className="font-semibold">Cam kết quyền riêng tư:</span> Ảnh của bạn chỉ được dùng để xử lý thử đồ AI và{' '}
                <span className="font-semibold">không lưu trữ công khai</span>.
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Không đồng ý
                </button>
                <button
                  type="button"
                  onClick={() => setHasConsented(true)}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-md shadow-indigo-500/20 transition-colors cursor-pointer"
                >
                  Đồng ý &amp; Tiếp tục
                </button>
              </div>
            </div>
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-slate-50/70">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
            {/* Left Column: Product + User Photo Upload (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* 1. Selected Product Card */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center gap-4">
                <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-xl bg-slate-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center p-2">
                  <img
                    src={garmentImageUrl}
                    alt={productName}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md mb-1">
                    {isFurniture || isAccessory ? '1. Sản phẩm đang chọn' : '1. Mẫu đồ đang chọn'}
                  </span>
                  <p className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug">
                    {productName}
                  </p>
                </div>
              </div>

              {/* 2. User Photo Upload / Preview */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex-1 flex flex-col min-h-[240px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    {isFurniture ? '2. Ảnh căn phòng của bạn' : '2. Ảnh của bạn'}
                  </span>
                  {humanImage && !loading && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-medium text-slate-600 hover:text-indigo-600 px-2 py-1 rounded-lg hover:bg-indigo-50 transition-colors cursor-pointer"
                      >
                        Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={handleReset}
                        className="text-xs font-medium text-rose-600 hover:text-rose-700 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Xóa
                      </button>
                    </div>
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
                  <div className="relative flex-1 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center min-h-[195px]">
                    <img
                      src={humanImage}
                      alt="Ảnh của bạn"
                      className="w-full h-full object-contain max-h-[315px]"
                    />
                    <div className="absolute bottom-3 left-3 bg-slate-900/70 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Đã sẵn sàng
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex-1 rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-5 text-center cursor-pointer min-h-[195px] ${
                      isDragging
                        ? 'border-indigo-500 bg-indigo-50/70 scale-[0.99]'
                        : 'border-slate-300 bg-slate-50/60 hover:bg-indigo-50/40 hover:border-indigo-400'
                    }`}
                  >
                    <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3 shadow-xs">
                      <Upload className="w-7 h-7" />
                    </div>
                    <span className="text-base font-bold text-slate-800">
                      {isFurniture ? 'Tải ảnh căn phòng lên' : 'Tải ảnh của bạn lên'}
                    </span>
                    <span className="text-xs text-slate-500 mt-1.5 max-w-xs leading-relaxed">
                      Kéo thả ảnh vào đây hoặc bấm để chọn từ thiết bị (PNG, JPG, WEBP &le; 10MB)
                    </span>
                  </button>
                )}

                {/* Tip box */}
                <div className="mt-3 flex items-start gap-2 bg-amber-50/80 border border-amber-200/70 rounded-xl px-3 py-2.5 text-xs text-amber-900">
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{tipText}</span>
                </div>
              </div>
            </div>

            {/* Right Column: Large AI Result Showcase (7 cols) */}
            <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col min-h-[400px]">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    {isFurniture ? '3. Phối cảnh AI' : '3. Kết quả thử đồ AI'}
                  </span>
                  {processingMs && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ⚡ {(processingMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>

                {resultImage && humanImage && (
                  <button
                    type="button"
                    onMouseDown={() => setShowOriginal(true)}
                    onMouseUp={() => setShowOriginal(false)}
                    onMouseLeave={() => setShowOriginal(false)}
                    onClick={() => setShowOriginal((prev) => !prev)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer ${
                      showOriginal
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {showOriginal ? 'Đang xem ảnh gốc' : 'So sánh ảnh gốc'}
                  </button>
                )}
              </div>

              <div className="relative flex-1 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 overflow-hidden flex items-center justify-center min-h-[340px]">
                {/* Subtle studio grid pattern */}
                <div
                  className="absolute inset-0 opacity-15 pointer-events-none"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.35) 1px, transparent 0)',
                    backgroundSize: '24px 24px',
                  }}
                />

                {loading ? (
                  <div className="relative z-10 flex flex-col items-center justify-center p-8 text-center">
                    <div className="relative mb-4">
                      <div className="w-16 h-16 rounded-full border-4 border-indigo-400/30 border-t-indigo-400 animate-spin" />
                      <Sparkles className="w-6 h-6 text-indigo-300 absolute inset-0 m-auto animate-pulse" />
                    </div>
                    <p className="text-base font-bold text-white">
                      {isFurniture
                        ? 'AI đang đặt sản phẩm vào phòng...'
                        : isAccessory
                          ? 'AI đang ướm thử phụ kiện lên ảnh...'
                          : 'AI đang ướm thử trang phục cho bạn...'}
                    </p>
                    <p className="text-xs text-slate-300 mt-1.5">
                      Quá trình xử lý thường mất khoảng 15–30 giây
                    </p>
                  </div>
                ) : resultImage ? (
                  <img
                    src={showOriginal && humanImage ? humanImage : resultImage}
                    alt={showOriginal ? 'Ảnh gốc của bạn' : 'Kết quả thử đồ AI'}
                    className="relative z-10 w-full h-full object-contain max-h-[580px] p-2 transition-opacity duration-200"
                  />
                ) : (
                  <div className="relative z-10 flex flex-col items-center justify-center p-8 text-center max-w-sm">
                    <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-4">
                      <ImageIcon className="w-8 h-8 text-indigo-300" />
                    </div>
                    <p className="text-base font-semibold text-white">
                      Khung xem trước kết quả AI
                    </p>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                      Tải ảnh của bạn ở bên trái, sau đó nhấn{' '}
                      <strong className="text-indigo-300">
                        {isFurniture ? 'Phối cảnh ngay' : 'Thử đồ ngay'}
                      </strong>{' '}
                      để xem kết quả sắc nét tại đây.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 hidden sm:block">
            Ảnh của bạn chỉ được dùng để xử lý thử đồ AI và không lưu trữ công khai.
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {resultImage && (
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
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
                    className="px-4 py-2.5 text-sm font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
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
              className="px-6 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-700 hover:via-indigo-700 hover:to-blue-700 disabled:from-slate-300 disabled:via-slate-300 disabled:to-slate-300 disabled:cursor-not-allowed rounded-xl flex items-center gap-2 transition-all shadow-md shadow-indigo-500/25 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              {loading
                ? 'Đang xử lý...'
                : resultImage
                  ? 'Thử lại'
                  : isFurniture
                    ? 'Phối cảnh ngay'
                    : 'Thử đồ ngay'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
