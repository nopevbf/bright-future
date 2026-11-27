import React, { useState } from 'react';
import {
  X,
  Shield,
  User,
  GraduationCap,
  Users,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  Database,
  Loader2,
} from 'lucide-react';
import { signInWithIdentifier } from '../lib/supabase/authService';
import type { AuthSession } from '../types/database';

export interface LoggedUserPayload {
  name: string;
  identifier: string;
  role?: string;
  session?: AuthSession;
}

interface LoginModalProps {
  onClose: () => void;
  onAdminLoginSuccess?: (user?: LoggedUserPayload) => void;
  onTutorLoginSuccess?: (user?: LoggedUserPayload) => void;
  onSiswaLoginSuccess?: (user?: LoggedUserPayload) => void;
  onOrangTuaLoginSuccess?: (user?: LoggedUserPayload) => void;
}

type UserRole = 'admin' | 'tutor' | 'siswa' | 'orang_tua';

export const LoginModal: React.FC<LoginModalProps> = ({
  onClose,
  onAdminLoginSuccess,
  onTutorLoginSuccess,
  onSiswaLoginSuccess,
  onOrangTuaLoginSuccess,
}) => {
  const [activeRole, setActiveRole] = useState<UserRole>('admin');
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [loginSuccessData, setLoginSuccessData] = useState<{
    name: string;
    identifier: string;
    role: string;
    summary: string;
    source: string;
    session?: AuthSession;
  } | null>(null);

  const roleConfigs = {
    admin: {
      title: 'Admin & Owner',
      desc: 'Kelola data siswa, penugasan tutor, rute geofence, tagihan, dan rekonsiliasi Midtrans.',
      badge: 'Super Admin',
      icon: <Shield className="w-5 h-5 text-[#3F5A46]" />,
    },
    tutor: {
      title: 'Tutor / Guru',
      desc: 'Melihat rute & alamat kunjungan rumah siswa, isi presensi geofence, dan input catatan perkembangan.',
      badge: 'Tutor Tematik Terakreditasi',
      icon: <GraduationCap className="w-5 h-5 text-[#C1683F]" />,
    },
    siswa: {
      title: 'Siswa (TK - SMA)',
      desc: 'Akses materi belajar, LKPD praktikum, kuis kilat berhadiah XP, nilai, dan jadwal belajar.',
      badge: 'ID Siswa Resmi',
      icon: <User className="w-5 h-5 text-[#3F5A46]" />,
    },
    orang_tua: {
      title: 'Orang Tua / Wali',
      desc: 'Pantau presensi GPS tutor ke rumah, nilai berkala, dan pelunasan tagihan via Midtrans Snap.',
      badge: 'Portal Transparan Wali',
      icon: <Users className="w-5 h-5 text-[#C1683F]" />,
    },
  };

  const handleRoleSwitch = (role: UserRole) => {
    setActiveRole(role);
    setIdentifier('');
    setPassword('');
    setErrorMessage(null);
    setLoginSuccessData(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsAuthenticating(true);

    try {
      const authResult = await signInWithIdentifier(activeRole, identifier, password);
      if (authResult.success && authResult.session && authResult.profile) {
        const payload: LoggedUserPayload = {
          name: authResult.profile.name,
          identifier: authResult.profile.identifier,
          role: authResult.profile.subRole || authResult.profile.role,
          session: authResult.session,
        };

        if (activeRole === 'admin' && onAdminLoginSuccess) {
          onAdminLoginSuccess(payload);
          onClose();
          return;
        }

        setLoginSuccessData({
          name: authResult.profile.name,
          identifier: authResult.profile.identifier,
          role: authResult.profile.subRole || authResult.profile.role,
          summary: authResult.profile.summary || 'Akun terhubung dengan Supabase Auth & RLS.',
          source: 'Supabase Auth (profiles)',
          session: authResult.session,
        });
      } else {
        setErrorMessage(
          authResult.error ||
            'Kredensial tidak ditemukan atau kata sandi salah. Silakan periksa kembali.'
        );
      }
    } catch (err) {
      console.error('Login submit error:', err);
      setErrorMessage('Terjadi kendala saat menghubungi layanan autentikasi Supabase.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const currentConfig = roleConfigs[activeRole];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="max-w-lg w-full rounded-[28px] bg-white border border-[rgba(42,40,35,0.1)] shadow-2xl overflow-hidden relative">
        {/* Header */}
        <div className="p-6 bg-[#FAF7F1] border-b border-[rgba(42,40,35,0.08)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo.svg"
              alt="Bright Future"
              className="w-11 h-11 rounded-full object-cover shadow-xs border border-[#C1683F]/20"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#2A2823] font-display">
                  Portal Masuk Multi-Role
                </h3>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#284230] bg-[#EAF2ED] px-2 py-0.5 rounded-full border border-[#284230]/20">
                  <Database className="w-3 h-3 text-[#284230]" />
                  <span>Supabase Auth</span>
                </span>
              </div>
              <p className="text-xs text-[#6B675F]">
                Otentikasi aman tersambung langsung ke Supabase PostgreSQL &amp; RLS
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-black/5 text-[#6B675F] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div className="p-4 bg-white border-b border-[rgba(42,40,35,0.06)]">
          <label className="block text-[11px] font-bold text-[#6B675F] uppercase mb-2">
            Pilih Peran Pengguna:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
            {(['admin', 'orang_tua', 'siswa', 'tutor'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleSwitch(r)}
                className={`py-2 px-2 rounded-xl font-bold transition-all cursor-pointer text-center ${
                  activeRole === r
                    ? 'bg-[#3F5A46] text-white shadow-xs'
                    : 'bg-[#FAF7F1] text-[#2A2823] hover:bg-[#F1ECE1]'
                }`}
              >
                {roleConfigs[r].title.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {!loginSuccessData ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF7F1] border border-[rgba(42,40,35,0.08)]">
                <div className="flex items-center gap-2 mb-1">
                  {currentConfig.icon}
                  <span className="font-bold text-xs text-[#2A2823]">{currentConfig.title}</span>
                  <span className="ml-auto text-[10px] font-semibold bg-white px-2 py-0.5 rounded-full text-[#6F8F76] border border-[rgba(42,40,35,0.08)]">
                    {currentConfig.badge}
                  </span>
                </div>
                <p className="text-xs text-[#6B675F] leading-relaxed">{currentConfig.desc}</p>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#2A2823] uppercase mb-1">
                  {activeRole === 'siswa'
                    ? 'ID Siswa (Format: BF-XXXX-YY-ZZZZ)'
                    : activeRole === 'orang_tua'
                    ? 'Nomor WhatsApp / Email'
                    : 'Email atau Nomor WhatsApp'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    activeRole === 'admin'
                      ? 'Email akun admin resmi'
                      : activeRole === 'tutor'
                      ? 'Nomor WhatsApp atau email resmi tutor'
                      : activeRole === 'siswa'
                      ? 'ID Siswa (contoh: BF-2026-09-8492)'
                      : 'Nomor WhatsApp wali murid terdaftar'
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-[rgba(42,40,35,0.12)] bg-white text-sm text-[#2A2823] focus:outline-none focus:ring-2 focus:ring-[#3F5A46] placeholder:text-[#6B675F]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2A2823] uppercase mb-1">
                  Kata Sandi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi akun"
                  className="w-full px-4 py-2.5 rounded-xl border border-[rgba(42,40,35,0.12)] bg-white text-sm text-[#2A2823] focus:outline-none focus:ring-2 focus:ring-[#3F5A46] placeholder:text-[#6B675F]/60"
                />
              </div>

              <button
                type="submit"
                disabled={isAuthenticating}
                className="w-full py-3 rounded-xl bg-[#3F5A46] hover:bg-[#284230] text-white font-bold text-sm shadow-sm transition-all cursor-pointer active:scale-98 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isAuthenticating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi Supabase Auth...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Dashboard {currentConfig.title}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-4 py-2">
              <div className="w-12 h-12 rounded-full bg-[#EAF2ED] text-[#3F5A46] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7 text-[#3F5A46]" />
              </div>

              <div>
                <span className="text-[10px] font-bold text-[#3F5A46] bg-[#EAF2ED] px-2.5 py-0.5 rounded-full uppercase inline-flex items-center gap-1 border border-[#3F5A46]/20">
                  <Database className="w-3 h-3" />
                  Sesi Supabase Terverifikasi
                </span>
                <h4 className="text-lg font-bold text-[#2A2823] font-display mt-1">
                  Selamat Datang, {loginSuccessData.name}
                </h4>
                <p className="text-xs text-[#6B675F] mt-1">
                  Akun: <span className="font-semibold text-[#2A2823]">{loginSuccessData.identifier}</span>
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FAF7F1] border border-[rgba(42,40,35,0.08)] text-left text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#3F5A46] text-xs uppercase">
                    Status Autentikasi:
                  </span>
                  <span className="text-[10px] bg-white px-2 py-0.5 rounded-md font-mono text-[#6B675F] border border-[rgba(42,40,35,0.08)]">
                    {loginSuccessData.source}
                  </span>
                </div>
                <div className="text-[#2A2823] font-medium leading-relaxed">
                  {loginSuccessData.summary}
                </div>
              </div>

              <div className="flex gap-2">
                {activeRole === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onAdminLoginSuccess) {
                        onAdminLoginSuccess({
                          name: loginSuccessData.name,
                          identifier: loginSuccessData.identifier,
                          role: loginSuccessData.role,
                          session: loginSuccessData.session,
                        });
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#3F5A46] text-white text-xs font-bold hover:bg-[#284230] cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span>Buka Halaman Admin Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : activeRole === 'tutor' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onTutorLoginSuccess) {
                        onTutorLoginSuccess({
                          name: loginSuccessData.name,
                          identifier: loginSuccessData.identifier,
                          role: loginSuccessData.role,
                          session: loginSuccessData.session,
                        });
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span>Buka Portal Tutor Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : activeRole === 'siswa' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onSiswaLoginSuccess) {
                        onSiswaLoginSuccess({
                          name: loginSuccessData.name,
                          identifier: loginSuccessData.identifier,
                          role: loginSuccessData.role,
                          session: loginSuccessData.session,
                        });
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span>Buka Portal Siswa Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOrangTuaLoginSuccess) {
                        onOrangTuaLoginSuccess({
                          name: loginSuccessData.name,
                          identifier: loginSuccessData.identifier,
                          role: loginSuccessData.role,
                          session: loginSuccessData.session,
                        });
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#284230] text-white text-xs font-bold hover:bg-[#3F5A46] cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                  >
                    <span>Buka Portal Orang Tua Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
