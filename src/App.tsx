/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { EducationalLevel, SubmittedRegistration } from './types';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ProgramSection } from './components/ProgramSection';
import { TentangSection } from './components/TentangSection';
import { TutorSection } from './components/TutorSection';
import { GaleriSection } from './components/GaleriSection';
import { CaraBelajarSection } from './components/CaraBelajarSection';
import { CostCalculator } from './components/CostCalculator';
import { TestimoniSection } from './components/TestimoniSection';
import { FaqSection } from './components/FaqSection';
import { RegistrationForm } from './components/RegistrationForm';
import { Footer } from './components/Footer';
import { MaintenanceModal } from './components/MaintenanceModal';
import {
  isMaintenanceActive,
  getMaintenanceTargetTimestamp,
  disableMaintenanceMode,
  syncMaintenanceMemoryState,
} from './utils/maintenanceManager';
import { saveMidtransSettings } from './utils/midtransSettings';
import {
  subscribeMaintenanceStatus,
  saveMaintenanceStatus,
  subscribeMidtransSettings,
} from './lib/supabase/settingsRepo';
import {
  getCurrentAuthSession,
  onAuthSessionChange,
  signOutSession,
} from './lib/supabase/authService';
import { AuthTransitionOverlay } from './components/AuthTransitionOverlay';
import type { AuthRole, AuthSession } from './types/database';

// Lazy-loaded heavy dashboards & modals for fast landing page initial load
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const TutorDashboard = lazy(() =>
  import('./components/TutorDashboard').then((m) => ({ default: m.TutorDashboard }))
);
const StudentDashboard = lazy(() =>
  import('./components/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const ParentDashboard = lazy(() =>
  import('./components/ParentDashboard').then((m) => ({ default: m.ParentDashboard }))
);
const LoginModal = lazy(() =>
  import('./components/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const MidtransDemoModal = lazy(() =>
  import('./components/MidtransDemoModal').then((m) => ({ default: m.MidtransDemoModal }))
);
const TutorRegistrationModal = lazy(() =>
  import('./components/TutorRegistrationModal').then((m) => ({ default: m.TutorRegistrationModal }))
);

const PortalLoader = () => (
  <div className="min-h-screen bg-[#FAF7F1] flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="w-10 h-10 rounded-full border-3 border-[#3F5A46]/20 border-t-[#3F5A46] animate-spin" />
      <p className="text-xs font-semibold text-[#6B675F]">Memuat portal Bright Future...</p>
    </div>
  </div>
);

export default function App() {
  const [activeSession, setActiveSession] = useState<AuthSession | null>(null);
  const activeSessionRef = useRef<AuthSession | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [isTutorLoggedIn, setIsTutorLoggedIn] = useState<boolean>(false);
  const [isSiswaLoggedIn, setIsSiswaLoggedIn] = useState<boolean>(false);
  const [isOrangTuaLoggedIn, setIsOrangTuaLoggedIn] = useState<boolean>(false);

  const [transitionState, setTransitionState] = useState<{
    mode: 'login' | 'logout';
    role: AuthRole;
    userName: string;
    onComplete: () => void;
  } | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState<boolean>(false);
  const [isTutorRegisterOpen, setIsTutorRegisterOpen] = useState<boolean>(false);
  const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState<boolean>(false);
  const [selectedLevel, setSelectedLevel] = useState<EducationalLevel | ''>('sd');
  const [selectedSessionsPerWeek, setSelectedSessionsPerWeek] = useState<number | undefined>(undefined);
  const [selectedSiblingDiscount, setSelectedSiblingDiscount] = useState<boolean | undefined>(undefined);
  const [tutorNotes, setTutorNotes] = useState<string>('');
  const [activeMidtransSubmission, setActiveMidtransSubmission] =
    useState<SubmittedRegistration | null>(null);

  const [currentAdminName, setCurrentAdminName] = useState<string>('Admin');
  const [currentAdminEmail, setCurrentAdminEmail] = useState<string>('');
  const [currentAdminRole, setCurrentAdminRole] = useState<string>('admin');
  const [currentTutorName, setCurrentTutorName] = useState<string>('');
  const [currentTutorEmail, setCurrentTutorEmail] = useState<string>('');
  const [currentStudentName, setCurrentStudentName] = useState<string>('');
  const [currentStudentId, setCurrentStudentId] = useState<string>('');
  const [currentParentName, setCurrentParentName] = useState<string>('');
  const [currentParentPhone, setCurrentParentPhone] = useState<string>('');

  const [isMaintenanceMode, setIsMaintenanceMode] = useState<boolean>(() => isMaintenanceActive());
  const [maintenanceTargetTime, setMaintenanceTargetTime] = useState<number>(() =>
    getMaintenanceTargetTimestamp()
  );

  const applySessionToState = (session: AuthSession | null) => {
    activeSessionRef.current = session;
    setActiveSession(session);
    if (!session) {
      setIsAdminLoggedIn(false);
      setIsTutorLoggedIn(false);
      setIsSiswaLoggedIn(false);
      setIsOrangTuaLoggedIn(false);
      return;
    }

    if (session.role === 'admin') {
      setCurrentAdminName(session.name);
      setCurrentAdminEmail(session.identifier);
      setCurrentAdminRole(session.subRole || 'admin');
    } else if (session.role === 'tutor') {
      setCurrentTutorName(session.name);
      setCurrentTutorEmail(session.identifier);
    } else if (session.role === 'siswa') {
      setCurrentStudentName(session.name);
      setCurrentStudentId(session.identifier);
    } else if (session.role === 'orang_tua') {
      setCurrentParentName(session.name);
      setCurrentParentPhone(session.identifier);
    }
  };

  useEffect(() => {
    const handleMaintenanceChange = () => {
      setIsMaintenanceMode(isMaintenanceActive());
      setMaintenanceTargetTime(getMaintenanceTargetTimestamp());
    };
    window.addEventListener('bf_maintenance_status_changed', handleMaintenanceChange);

    const unsubscribeMaint = subscribeMaintenanceStatus((data) => {
      syncMaintenanceMemoryState(Boolean(data.isActive), data.targetTimestamp || 0);
      setIsMaintenanceMode(Boolean(data.isActive));
      setMaintenanceTargetTime(data.targetTimestamp || 0);
    });

    const unsubscribeMidtrans = subscribeMidtransSettings((settings) => {
      saveMidtransSettings(settings);
    });

    return () => {
      window.removeEventListener('bf_maintenance_status_changed', handleMaintenanceChange);
      unsubscribeMaint();
      unsubscribeMidtrans();
    };
  }, []);

  // Sync Supabase Auth session & enforce strict URL hash route guard
  useEffect(() => {
    let mounted = true;

    const enforceHashWithSession = (session: AuthSession | null) => {
      if (!mounted) return;
      const hash = window.location.hash;

      if (hash === '#admin') {
        if (session?.role === 'admin') {
          setIsAdminLoggedIn(true);
          setIsTutorLoggedIn(false);
          setIsSiswaLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
        } else {
          setIsAdminLoggedIn(false);
          window.location.hash = '';
        }
      } else if (hash === '#tutor') {
        if (session?.role === 'tutor') {
          setIsTutorLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsSiswaLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
        } else {
          setIsTutorLoggedIn(false);
          window.location.hash = '';
        }
      } else if (hash === '#siswa') {
        if (session?.role === 'siswa') {
          setIsSiswaLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsTutorLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
        } else {
          setIsSiswaLoggedIn(false);
          window.location.hash = '';
        }
      } else if (hash === '#orangtua' || hash === '#wali') {
        if (session?.role === 'orang_tua') {
          setIsOrangTuaLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsTutorLoggedIn(false);
          setIsSiswaLoggedIn(false);
        } else {
          setIsOrangTuaLoggedIn(false);
          window.location.hash = '';
        }
      }
    };

    void getCurrentAuthSession().then((session) => {
      if (!mounted) return;
      applySessionToState(session);
      enforceHashWithSession(session);
    });

    const unsubAuth = onAuthSessionChange((session) => {
      if (!mounted) return;
      applySessionToState(session);
      enforceHashWithSession(session);
    });

    const onHashChange = () => {
      void getCurrentAuthSession().then((session) => {
        enforceHashWithSession(session || activeSessionRef.current);
      });
    };

    window.addEventListener('hashchange', onHashChange);
    return () => {
      mounted = false;
      unsubAuth();
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const handleTriggerLoginTransition = (
    role: AuthRole,
    user: { name?: string; identifier?: string; role?: string; session?: AuthSession }
  ) => {
    setIsLoginOpen(false);
    const resolvedName = user.name || 'Pengguna Portal';
    const resolvedIdentifier = user.identifier || '';

    setTransitionState({
      mode: 'login',
      role,
      userName: resolvedName,
      onComplete: () => {
        if (user.session) {
          applySessionToState(user.session);
        }

        if (role === 'admin') {
          setCurrentAdminName(resolvedName);
          if (resolvedIdentifier) setCurrentAdminEmail(resolvedIdentifier);
          if (user.role) setCurrentAdminRole(user.role);
          setIsAdminLoggedIn(true);
          setIsTutorLoggedIn(false);
          setIsSiswaLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
          window.location.hash = '#admin';
        } else if (role === 'tutor') {
          setCurrentTutorName(resolvedName);
          if (resolvedIdentifier) setCurrentTutorEmail(resolvedIdentifier);
          setIsTutorLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsSiswaLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
          window.location.hash = '#tutor';
        } else if (role === 'siswa') {
          setCurrentStudentName(resolvedName);
          if (resolvedIdentifier) setCurrentStudentId(resolvedIdentifier);
          setIsSiswaLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsTutorLoggedIn(false);
          setIsOrangTuaLoggedIn(false);
          window.location.hash = '#siswa';
        } else if (role === 'orang_tua') {
          setCurrentParentName(resolvedName);
          if (resolvedIdentifier) setCurrentParentPhone(resolvedIdentifier);
          setIsOrangTuaLoggedIn(true);
          setIsAdminLoggedIn(false);
          setIsTutorLoggedIn(false);
          setIsSiswaLoggedIn(false);
          window.location.hash = '#orangtua';
        }
        setTransitionState(null);
      },
    });
  };

  const handleTriggerLogoutTransition = (role: AuthRole, userName: string) => {
    setTransitionState({
      mode: 'logout',
      role,
      userName,
      onComplete: () => {
        void signOutSession();
        activeSessionRef.current = null;
        setActiveSession(null);
        setIsAdminLoggedIn(false);
        setIsTutorLoggedIn(false);
        setIsSiswaLoggedIn(false);
        setIsOrangTuaLoggedIn(false);
        window.location.hash = '';
        setTransitionState(null);
      },
    });
  };

  const scrollToRegistration = () => {
    const el = document.getElementById('form-daftar');
    if (el) {
      const yOffset = -110;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const scrollToCaraBelajar = () => {
    const el = document.getElementById('cara-belajar');
    if (el) {
      const yOffset = -110;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  const handleSelectProgram = (level: EducationalLevel) => {
    setSelectedLevel(level);
    scrollToRegistration();
  };

  const handleRequestTutor = (tutorName: string) => {
    setTutorNotes(`Request sesi bimbingan bersama ${tutorName}`);
    scrollToRegistration();
  };

  const handleApplyCalculatedPlan = (
    level: EducationalLevel,
    sessions: number,
    discount: boolean
  ) => {
    setSelectedLevel(level);
    setSelectedSessionsPerWeek(sessions);
    setSelectedSiblingDiscount(discount);
    scrollToRegistration();
  };

  if (transitionState) {
    return (
      <AuthTransitionOverlay
        mode={transitionState.mode}
        role={transitionState.role}
        userName={transitionState.userName}
        durationMs={1100}
        onComplete={transitionState.onComplete}
      />
    );
  }

  if (isAdminLoggedIn) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <AdminDashboard
          onLogout={() => handleTriggerLogoutTransition('admin', currentAdminName)}
          onViewLanding={() => {
            setIsAdminLoggedIn(false);
            window.location.hash = '';
          }}
          adminName={currentAdminName}
          adminEmail={currentAdminEmail}
          adminRole={currentAdminRole}
        />
      </Suspense>
    );
  }

  if (isTutorLoggedIn) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <TutorDashboard
          onLogout={() => handleTriggerLogoutTransition('tutor', currentTutorName)}
          onViewLanding={() => {
            setIsTutorLoggedIn(false);
            window.location.hash = '';
          }}
          tutorName={currentTutorName}
          tutorEmail={currentTutorEmail}
        />
      </Suspense>
    );
  }

  if (isSiswaLoggedIn) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <StudentDashboard
          onLogout={() => handleTriggerLogoutTransition('siswa', currentStudentName)}
          onViewLanding={() => {
            setIsSiswaLoggedIn(false);
            window.location.hash = '';
          }}
          studentName={currentStudentName}
          studentId={currentStudentId}
        />
      </Suspense>
    );
  }

  if (isOrangTuaLoggedIn) {
    return (
      <Suspense fallback={<PortalLoader />}>
        <ParentDashboard
          onLogout={() => handleTriggerLogoutTransition('orang_tua', currentParentName)}
          onViewLanding={() => {
            setIsOrangTuaLoggedIn(false);
            window.location.hash = '';
          }}
          parentName={currentParentName}
          parentPhone={currentParentPhone}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F1] text-[#2A2823] flex flex-col selection:bg-[#6F8F76]/25 selection:text-[#3F5A46]">
      <Navbar
        onOpenLogin={() => setIsLoginOpen(true)}
        onOpenCalculator={() => setIsCalculatorModalOpen(true)}
        onSelectRegister={scrollToRegistration}
        currentUser={
          activeSession
            ? {
                name: activeSession.name,
                role: activeSession.role,
                identifier: activeSession.identifier,
              }
            : null
        }
        onOpenDashboard={() => {
          if (!activeSession) return;
          if (activeSession.role === 'admin') {
            setIsAdminLoggedIn(true);
            window.location.hash = '#admin';
          } else if (activeSession.role === 'tutor') {
            setIsTutorLoggedIn(true);
            window.location.hash = '#tutor';
          } else if (activeSession.role === 'siswa') {
            setIsSiswaLoggedIn(true);
            window.location.hash = '#siswa';
          } else if (activeSession.role === 'orang_tua') {
            setIsOrangTuaLoggedIn(true);
            window.location.hash = '#orangtua';
          }
        }}
      />

      <main className="flex-1 pt-20 sm:pt-24">
        <HeroSection
          onSelectRegister={scrollToRegistration}
          onExploreWorkflow={scrollToCaraBelajar}
        />
        <ProgramSection onSelectProgram={handleSelectProgram} />
        <TentangSection />
        <TutorSection onRequestTutor={handleRequestTutor} />
        <GaleriSection />
        <CaraBelajarSection />
        <CostCalculator onApplyPlan={handleApplyCalculatedPlan} />
        <TestimoniSection />
        <FaqSection />
        <RegistrationForm
          initialLevel={selectedLevel}
          initialNotes={tutorNotes}
          initialSessionsPerWeek={selectedSessionsPerWeek}
          initialHasSiblingDiscount={selectedSiblingDiscount}
          onOpenMidtransDemo={(sub) => setActiveMidtransSubmission(sub)}
        />
      </main>

      <Footer
        onOpenAdminLogin={() => setIsLoginOpen(true)}
        onOpenTutorRegister={() => setIsTutorRegisterOpen(true)}
      />

      <a
        href="https://wa.me/6285173230198?text=Halo%20Admin%20Bright%20Future%2C%20saya%20ingin%20konsultasi%20jadwal%20bimbel%20privat%20di%20Kabupaten%20Magelang"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Hubungi WhatsApp Hotline +62 851-7323-0198"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#25D366] text-white shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all group"
      >
        <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24">
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
        </svg>
        <span className="hidden sm:inline font-bold text-xs">WhatsApp Hotline</span>
      </a>

      {isLoginOpen && (
        <Suspense fallback={null}>
          <LoginModal
            onClose={() => setIsLoginOpen(false)}
            onAdminLoginSuccess={(user) => {
              if (user) handleTriggerLoginTransition('admin', user);
            }}
            onTutorLoginSuccess={(user) => {
              if (user) handleTriggerLoginTransition('tutor', user);
            }}
            onSiswaLoginSuccess={(user) => {
              if (user) handleTriggerLoginTransition('siswa', user);
            }}
            onOrangTuaLoginSuccess={(user) => {
              if (user) handleTriggerLoginTransition('orang_tua', user);
            }}
          />
        </Suspense>
      )}

      {isCalculatorModalOpen && (
        <CostCalculator
          isModal
          onClose={() => setIsCalculatorModalOpen(false)}
          onApplyPlan={handleApplyCalculatedPlan}
        />
      )}

      {activeMidtransSubmission && (
        <Suspense fallback={null}>
          <MidtransDemoModal
            submission={activeMidtransSubmission}
            onClose={() => setActiveMidtransSubmission(null)}
          />
        </Suspense>
      )}

      {isTutorRegisterOpen && (
        <Suspense fallback={null}>
          <TutorRegistrationModal onClose={() => setIsTutorRegisterOpen(false)} />
        </Suspense>
      )}

      {isMaintenanceMode && (
        <MaintenanceModal
          isOpen={isMaintenanceMode}
          targetTimestamp={maintenanceTargetTime}
          onDeactivate={() => {
            disableMaintenanceMode();
            saveMaintenanceStatus(false, 0).catch(console.warn);
            setIsMaintenanceMode(false);
          }}
        />
      )}
    </div>
  );
}
