import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User, ArrowRight } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { getDemoAccountHints, signInWithMockCredentials } from '../services/authService';
import { EcProfile } from '../types/ec';

interface LoginPageProps {
  onLoginSuccess: (profile: EcProfile) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const demoAccounts = getDemoAccountHints();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = signInWithMockCredentials(identifier, password);
    if (!result.success || !result.profile) {
      setErrorMessage(result.error ?? 'Gagal masuk. Periksa kembali data Anda.');
      return;
    }
    setErrorMessage(null);
    onLoginSuccess(result.profile);
  };

  const handleFillDemoAccount = (code: string, demoPassword: string) => {
    setIdentifier(code);
    setPassword(demoPassword);
    setErrorMessage(null);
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
          <h1 className="text-lg font-bold text-[#0F2544]">Masuk ke Akun EC</h1>
          <p className="text-xs text-slate-500 mt-1">
            Gunakan kode EC atau email terdaftar Anda untuk melanjutkan.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ec-identifier"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Username EC atau Email
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="ec-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Contoh: EC001"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-[#0F2544] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544] focus:border-transparent transition-colors"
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
                  className="w-full min-h-[46px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-[#0F2544] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544] focus:border-transparent transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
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
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0F2544] hover:bg-[#17345E] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <span>Login</span>
              <ArrowRight className="w-4 h-4 text-amber-400" aria-hidden="true" />
            </button>
          </form>
        </section>

        <section
          aria-label="Akun Demo Prototype"
          className="mt-4 rounded-2xl bg-white border border-slate-200/80 p-4"
        >
          <p className="text-xs font-semibold text-[#0F2544]">
            Akun Demo Prototype
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Ketuk salah satu akun di bawah untuk mengisi kredensial otomatis.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {demoAccounts.map((acc) => (
              <button
                key={acc.code}
                type="button"
                onClick={() => handleFillDemoAccount(acc.code, acc.passwordHint)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold font-mono text-[#0F2544]">
                    {acc.code}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {acc.passwordHint}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 truncate mt-0.5">
                  {acc.name}
                </p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
};
