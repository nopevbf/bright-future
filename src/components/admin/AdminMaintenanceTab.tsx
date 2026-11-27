import React from 'react';
import { enableMaintenanceMode, isMaintenanceActive } from '../../utils/maintenanceManager';
import { saveMaintenanceStatus } from '../../lib/supabase';

export interface AdminMaintenanceTabProps {
  onLogout: () => void;
}

export const AdminMaintenanceTab: React.FC<AdminMaintenanceTabProps> = ({ onLogout }) => {
  const active = isMaintenanceActive();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2 border-b border-[#2A2823]/10">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EFC9AE]/50 border-2 border-[#C1683F]/30 flex items-center justify-center text-[#C1683F] shadow-xs">
            <span className="material-symbols-outlined text-[28px]">construction</span>
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#284230] tracking-tight">
              Manajemen Mode Pemeliharaan
            </h2>
            <p className="text-xs text-[#6B675F]">
              Kontrol status darurat pemeliharaan sistem, countdown 7 hari landing page, dan proteksi operasional.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
              active
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                active ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'
              }`}
            ></span>
            Status: {active ? 'Sedang Aktif' : 'Normal / Siap'}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#2A2823]/10 shadow-xs space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[#C1683F] font-bold text-sm">
            <span className="material-symbols-outlined text-[20px]">warning</span>
            <span>Pemberitahuan Prosedur Pemeliharaan Sistem</span>
          </div>
          <p className="text-xs sm:text-sm text-[#424843] leading-relaxed">
            Mengaktifkan Mode Maintenance akan mengunci akses publik pada landing page dan menampilkan modal layar penuh dengan latar belakang buram berhitung mundur <strong>7 hari</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-[#2A2823]/8 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#284230]">
              <span className="material-symbols-outlined text-[18px] text-[#3F5A46]">lock</span>
              <span>Modal Tak Dapat Ditutup</span>
            </div>
            <p className="text-[11px] text-[#6B675F] leading-tight">
              Modal maintenance di landing page tidak memiliki tombol close normal dan memblokir klik latar belakang.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-[#2A2823]/8 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#284230]">
              <span className="material-symbols-outlined text-[18px] text-[#C1683F]">logout</span>
              <span>Auto-Logout Sesi Admin</span>
            </div>
            <p className="text-[11px] text-[#6B675F] leading-tight">
              Sesi akun admin akan otomatis dikeluarkan seketika dan langsung dialihkan (<em>redirect</em>) ke Landing Page.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F1] border border-[#2A2823]/8 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#284230]">
              <span className="material-symbols-outlined text-[18px] text-amber-600">keyboard</span>
              <span>Cheat Bypass 7x Spasi</span>
            </div>
            <p className="text-[11px] text-[#6B675F] leading-tight">
              Menekan tombol spasi 7 kali pada modal maintenance akan memunculkan toggle rahasia untuk mematikan mode maintenance.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#2A2823]/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-[#6B675F]">
            Durasi default: <strong>7 Hari (168 Jam)</strong> hitung mundur otomatis.
          </div>
          <button
            type="button"
            data-testid="btn-activate-maintenance"
            onClick={() => {
              enableMaintenanceMode(7);
              saveMaintenanceStatus(true, 7).catch(console.warn);
              onLogout();
            }}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#C1683F] hover:bg-[#a8552f] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95"
          >
            <span className="material-symbols-outlined text-[20px]">power_settings_new</span>
            <span>Aktifkan Maintenance &amp; Logout ke Landing Page</span>
          </button>
        </div>
      </div>
    </div>
  );
};
