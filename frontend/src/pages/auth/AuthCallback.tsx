import React, { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import api from '@/lib/axios';

const AuthCallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;
    const accessToken = searchParams.get('accessToken');
    const refreshToken = searchParams.get('refreshToken');

    if (accessToken && refreshToken) {
      const handleCallback = async () => {
        try {
          const payload = JSON.parse(atob(accessToken.split('.')[1]));
          let user = {
            id: payload.userId,
            email: '',
            full_name: 'Người dùng Google',
            role: payload.role,
          };

          try {
            const profileRes = await api.get('/users/profile', {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            const profile = profileRes.data?.data;
            if (profile) {
              user = {
                ...user,
                ...profile,
                full_name: profile.full_name || user.full_name,
              };
            }
          } catch {
            // Fallback giữ user cơ bản từ JWT nếu tạm thời chưa lấy được profile
          }

          login(user as any, accessToken, refreshToken);
          const redirectTo = sessionStorage.getItem('post_login_redirect') || '/';
          sessionStorage.removeItem('post_login_redirect');
          navigate(payload.role === 'ADMIN' ? '/admin' : redirectTo, { replace: true });
        } catch (e) {
          navigate('/login?error=auth_failed');
        }
      };

      handleCallback();
    } else {
      navigate('/login?error=auth_failed');
    }
  }, [searchParams, navigate, login]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <p className="text-gray-500">Đang xử lý đăng nhập...</p>
    </div>
  );
};

export default AuthCallback;
