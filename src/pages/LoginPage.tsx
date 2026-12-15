
import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User, ArrowRight } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { signInWithCredentials } from '../services/authService';
import { EcProfile } from '../types/ec';

interface LoginPageProps {
  onLoginSuccess: (profile: EcProfile) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await signInWithCredentials(username, password);

      if (!result.success || !result.profile) {
        setErrorMessage(
          result.error ?? 'Gagal masuk. Periksa kembali data Anda.'
        );
        return;
      }

      onLoginSuccess(result.profile);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F5F7FA] flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-7 text-center flex flex-col items-center">
          <BrandLogo size="lg" />
          <p className="mt-3 text-sm text-slate-600 max-w-xs leading-relaxed">
            Monitor aktivitas sales harian, jadwal trial, dan follow-up orang tua.
          </p>
        </div>

        <section className="rounded-2xl bg-white border border-slate-200/90 p-6 shadow-xs">
          <h1 className="text-lg font-bold text-[#0F2544]">
            Masuk ke Akun EC
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Gunakan username dan password yang terdaftar untuk melanjutkan.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ec-username"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Username EC
              </label>

              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />

                <input
                  id="ec-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Masukkan username"
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-[#0F2544] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544] focus:border-transparent transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ec-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>

              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />

                <input
                  id="ec-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Masukkan password"
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-[#0F2544] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544] focus:border-transparent transition-colors disabled:opacity-60"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                  }
                  disabled={isSubmitting}
                  className="min-h-[44px] min-w-[44px] absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0F2544] hover:bg-[#17345E] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>{isSubmitting ? 'Memproses...' : 'Login'}</span>
              {!isSubmitting && (
                <ArrowRight
                  className="w-4 h-4 text-amber-400"
                  aria-hidden="true"
                />
              )}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
};
