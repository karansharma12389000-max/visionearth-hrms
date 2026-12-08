// src/pages/employee/Dashboard.jsx
//
// Vision Earth HRMS — Executive Redesigned Dashboard
//
// ✅ Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header (matches VEC lime/olive/forest logo)
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ 100% of existing business logic, Supabase queries, and handlers preserved untouched
// ✅ Automatic LocationPermissionGuard wrapping Check-In/Check-Out card + 1-tap Android Chrome Settings shortcut
// ✅ LIVE fetch — no pre-fetch, no cache
// ✅ Shows GPS accuracy in the modal + Check-In blocked until valid English address
// ✅ Site Controls & Session Button (Shield/Controls SVG + blocked status dot)
//    - Live Location & Camera permission pills (Allowed / Allow / Blocked · Enable)
//    - 3-Device Guide Selector: Android Chrome | iPhone / Safari | Laptop / PC
//    - Real Chrome Tune Icon rendered inline in steps + English / हिंदी toggle
//    - "End Session & Reset" button (wipes local cache/storage/SW, DB records untouched)
// ➕ Salary Slip quick action

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { formatTime, formatDate } from '../../utils/helpers';
import { getTodayIST } from '../../utils/timeUtils';
import BottomNavigation from '../../components/BottomNavigation';
import AttendanceFormModal from '../../components/AttendanceFormModal';
import ForgotCheckoutBanner from '../../components/ForgotCheckoutBanner';
import LocationPermissionGuard from '../../components/LocationPermissionGuard';
import useCheckInOut from '../../hooks/useCheckInOut';
import { getTopQuote, getBottomQuote } from '../../utils/quotes';
import { THEME, isDark } from '../../utils/designTokens';

import {
  getCurrentLocationDetailed,
  isValidAddress,
} from '../../utils/locationService';

// ============================================
// ENGLISH ADDRESS NORMALIZER
// ============================================
const hasNonEnglishScript = (text) => {
  if (!text) return false;
  return /[^\u0000-\u024F\s\d.,\-\/()#&'":;+]/.test(text);
};

const ensureEnglishAddress = async (rawAddress) => {
  const candidate = (rawAddress || '').trim();
  if (!candidate || !hasNonEnglishScript(candidate)) {
    return candidate;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(
        candidate
      )}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((part) => part?.[0] || '').join('')
        : '';
      if (translated && isValidAddress(translated)) {
        return translated.trim();
      }
    }
  } catch (err) {
    console.warn('Address translation fallback:', err);
  }

  return candidate;
};

// ============================================
// DEEP SITE DATA & SESSION WIPE (Preserves DB)
// ============================================
const wipeAllSiteData = async () => {
  try {
    sessionStorage.clear();
  } catch {
    /* ignore */
  }
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }

  try {
    document.cookie.split(';').forEach((cookie) => {
      const eqPos = cookie.indexOf('=');
      const name = (eqPos > -1 ? cookie.slice(0, eqPos) : cookie).trim();
      if (name) {
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      }
    });
  } catch {
    /* ignore */
  }

  try {
    if (window.indexedDB && typeof window.indexedDB.databases === 'function') {
      const dbs = await window.indexedDB.databases();
      await Promise.allSettled(
        (dbs || []).map(
          (db) =>
            new Promise((resolve) => {
              if (!db?.name) return resolve();
              const req = window.indexedDB.deleteDatabase(db.name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            })
        )
      );
    }
  } catch {
    /* ignore */
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.allSettled(keys.map((k) => caches.delete(k)));
    }
  } catch {
    /* ignore */
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((r) => r.unregister()));
    }
  } catch {
    /* ignore */
  }
};

// ============================================
// REAL CHROME SITE CONTROL TUNE ICON
// ============================================
const ChromeTuneIcon = () => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '20px',
      height: '20px',
      borderRadius: '50%',
      background: '#334155',
      verticalAlign: 'middle',
      margin: '0 3px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
    }}
    aria-label="Chrome site controls icon"
  >
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7" cy="8" r="3" />
      <line x1="13" y1="8" x2="21" y2="8" />
      <line x1="3" y1="16" x2="11" y2="16" />
      <circle cx="17" cy="16" r="3" />
    </svg>
  </span>
);

// ============================================
// BILINGUAL (ENGLISH / HINDI) 3-DEVICE GUIDE DATA
// ============================================
const detectInitialGuideDevice = () => {
  if (typeof window === 'undefined') return 'android_chrome';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iphone_safari';
  if (/Android/i.test(ua)) return 'android_chrome';
  return 'laptop_pc';
};

const DEVICE_GUIDE_OPTIONS = [
  { id: 'android_chrome', icon: '📱', labelEn: 'Android Chrome', labelHi: 'एंड्रॉइड क्रोम' },
  { id: 'iphone_safari', icon: '🍎', labelEn: 'iPhone / Safari', labelHi: 'आईफोन' },
  { id: 'laptop_pc', icon: '💻', labelEn: 'Laptop / PC', labelHi: 'लैपटॉप / पीसी' },
];

const PERMISSION_STEPS_DATA = {
  android_chrome: {
    en: {
      heading: 'Enable Location & Camera on Android Chrome',
      steps: [
        <>
          Open the web app in <strong>Chrome</strong> using the website link.
        </>,
        <>
          Click on the <strong>three vertical dots (⋮)</strong> at the right side
          of the top corner, then you will see the site control icon{' '}
          <ChromeTuneIcon /> — click on that.
        </>,
        <>
          Tap <strong>Permissions</strong> (or <strong>Site settings</strong>).
        </>,
        <>
          Tap <strong>Location</strong> and select <strong>Allow</strong> (do the
          same for <strong>Camera</strong> if needed).
        </>,
        <>Come back to this screen — the status will turn green automatically.</>,
      ],
      note: 'Also make sure your phone’s top quick-panel GPS / Location icon is turned ON.',
    },
    hi: {
      heading: 'एंड्रॉइड क्रोम (Android Chrome) में लोकेशन और कैमरा चालू करें',
      steps: [
        <>
          वेबसाइट लिंक का उपयोग करके वेब ऐप को <strong>Chrome</strong> में खोलें।
        </>,
        <>
          ऊपर दाईं तरफ कोने में <strong>तीन डॉट्स (⋮)</strong> पर क्लिक करें, वहाँ
          आपको साइट कंट्रोल आइकन <ChromeTuneIcon /> दिखेगा — उस पर क्लिक करें।
        </>,
        <>
          <strong>Permissions</strong> (या <strong>Site settings</strong>) पर टैप
          करें।
        </>,
        <>
          <strong>Location</strong> पर टैप करें और <strong>Allow</strong> चुनें
          (कैमरा के लिए भी <strong>Camera</strong> को <strong>Allow</strong> करें)।
        </>,
        <>वापस इस स्क्रीन पर आएं — स्टेटस अपने आप हरा (Allowed) हो जाएगा।</>,
      ],
      note: 'कृपया अपने मोबाइल के ऊपर के नोटिफिकेशन पैनल से GPS / Location भी ON रखें।',
    },
  },
  iphone_safari: {
    en: {
      heading: 'Enable Location & Camera on iPhone (Safari)',
      steps: [
        <>
          Tap the <strong>AA</strong> or <strong>⚙️</strong> icon on the left side of
          the Safari address bar.
        </>,
        <>Tap <strong>Website Settings</strong>.</>,
        <>
          Set <strong>Location</strong> to <strong>Allow</strong> and{' '}
          <strong>Camera</strong> to <strong>Allow</strong>, then tap{' '}
          <strong>Done</strong>.
        </>,
        <>
          If still blocked, open{' '}
          <strong>
            iPhone Settings → Privacy & Security → Location Services → Safari
            Websites → While Using the App
          </strong>
          .
        </>,
      ],
      note: 'Make sure iPhone Location Services is switched ON.',
    },
    hi: {
      heading: 'आईफोन (iPhone / Safari) में लोकेशन और कैमरा चालू करें',
      steps: [
        <>
          Safari एड्रेस बार के बाईं तरफ बने <strong>AA</strong> या <strong>⚙️</strong>{' '}
          आइकन पर टैप करें।
        </>,
        <>
          <strong>Website Settings</strong> पर टैप करें।
        </>,
        <>
          <strong>Location</strong> को <strong>Allow</strong> और{' '}
          <strong>Camera</strong> को <strong>Allow</strong> करें, फिर{' '}
          <strong>Done</strong> दबाएं।
        </>,
        <>
          यदि फिर भी बंद हो, तो{' '}
          <strong>
            iPhone Settings → Privacy & Security → Location Services → Safari
            Websites → While Using the App
          </strong>{' '}
          चुनें।
        </>,
      ],
      note: 'सुनिश्चित करें कि iPhone की मुख्य Location Services चालू (ON) है।',
    },
  },
  laptop_pc: {
    en: {
      heading: 'Enable Location & Camera on Laptop / Desktop (Chrome / Edge)',
      steps: [
        <>
          Click the <ChromeTuneIcon /> icon on the left side of the top browser
          address bar.
        </>,
        <>
          Toggle ON the switches for <strong>Location</strong> and{' '}
          <strong>Camera</strong> (or click <strong>Site settings</strong> → set both
          to <strong>Allow</strong>).
        </>,
        <>Close the popup and reload the page if prompted.</>,
        <>The permission badges above will immediately switch to green (Allowed).</>,
      ],
      note: 'On Windows/Mac laptops, ensure system Location access is enabled in OS Settings.',
    },
    hi: {
      heading: 'लैपटॉप / कंप्यूटर (Chrome / Edge) में लोकेशन और कैमरा चालू करें',
      steps: [
        <>
          ऊपर ब्राउज़र के एड्रेस बार में वेबसाइट लिंक के बाईं तरफ बने <ChromeTuneIcon />{' '}
          आइकन पर क्लिक करें।
        </>,
        <>
          <strong>Location</strong> और <strong>Camera</strong> के स्विच को ON करें
          (या <strong>Site settings</strong> में जाकर दोनों को <strong>Allow</strong>{' '}
          चुनें)।
        </>,
        <>यदि Reload का बटन दिखे तो पेज को रीलोड करें।</>,
        <>ऊपर दिए गए दोनों स्टेटस तुरंत हरे (Allowed) हो जाएंगे।</>,
      ],
      note: 'Windows या Mac लैपटॉप की मुख्य Settings में भी Location ON होना ज़रूरी है।',
    },
  },
};

export const Dashboard = () => {
  const navigate = useNavigate();
  const { theme, toggleDark } = useTheme();
  const { user, logout } = useAuth();
  const dark = isDark(theme);

  const isAndroidDevice = /Android/i.test(navigator.userAgent || '');

  const {
    todayRecord,
    pendingRecord,
    forgottenCount,
    loading: checkInLoading,
    hasPendingCheckout,
    isCheckedIn,
    isCheckedOut,
    refetch: refetchCheckIn,
  } = useCheckInOut();

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [todayLeave, setTodayLeave] = useState(null);
  const [leaveLoading, setLeaveLoading] = useState(true);

  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [showAttendanceForm, setShowAttendanceForm] = useState(false);
  const [formMode, setFormMode] = useState('normal');
  const [formRecord, setFormRecord] = useState(null);

  // Site Controls & Session Modal state
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [checkingPerms, setCheckingPerms] = useState(false);
  const [permStates, setPermStates] = useState({
    geolocation: 'prompt',
    camera: 'prompt',
  });

  const prevGeoStateRef = useRef(null);
  const prevCamStateRef = useRef(null);

  const [guideDevice, setGuideDevice] = useState(detectInitialGuideDevice);
  const [guideLang, setGuideLang] = useState('en');
  const [showGuidePanel, setShowGuidePanel] = useState(false);

  const [location, setLocation] = useState(null);
  const [address, setAddress] = useState('');
  const [accuracy, setAccuracy] = useState(null);
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationPermissionDenied, setLocationPermissionDenied] = useState(false);
  const [locationFetched, setLocationFetched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const topQuote = getTopQuote();
  const bottomQuote = getBottomQuote();

  // Harmonized Slate/Navy Dark Theme Colors
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F8FAFC';
  const subSurfaceBg = dark ? '#334155' : '#E2E8F0';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  const resetLocationState = () => {
    setLocationFetched(false);
    setLocation(null);
    setAddress('');
    setAccuracy(null);
  };

  const closeCheckInModal = () => {
    if (submitting) return;
    setShowCheckInModal(false);
    resetLocationState();
  };

  const openAndroidChromeSettings = () => {
    window.location.href =
      'intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.android.chrome;end';
  };

  // ============================================
  // REFRESH & MONITOR SITE PERMISSIONS (DEDUPLICATED)
  // ============================================
  const refreshPermissionStates = async () => {
    try {
      if (!navigator.permissions?.query) return;
      const geo = await navigator.permissions.query({ name: 'geolocation' });
      let camState = 'prompt';
      try {
        const cam = await navigator.permissions.query({ name: 'camera' });
        camState = cam.state;
      } catch {
        /* Safari fallback */
      }

      prevGeoStateRef.current = geo.state;
      prevCamStateRef.current = camState;

      setPermStates({ geolocation: geo.state, camera: camState });
      setLocationPermissionDenied(geo.state === 'denied');
      if (geo.state === 'denied' || camState === 'denied') {
        setShowGuidePanel(true);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    let active = true;
    let geoStatus = null;
    let camStatus = null;

    const handleGeoChange = () => {
      if (!active || !geoStatus) return;
      const nextState = geoStatus.state;
      const prevState = prevGeoStateRef.current;
      prevGeoStateRef.current = nextState;

      setPermStates((prev) =>
        prev.geolocation === nextState ? prev : { ...prev, geolocation: nextState }
      );
      setLocationPermissionDenied(nextState === 'denied');

      if (nextState === 'granted' && prevState !== 'granted') {
        toast.success('Location enabled', { id: 'geo-perm-toast' });
      } else if (nextState === 'denied') {
        setShowGuidePanel(true);
      }
    };

    const handleCamChange = () => {
      if (!active || !camStatus) return;
      const nextState = camStatus.state;
      const prevState = prevCamStateRef.current;
      prevCamStateRef.current = nextState;

      setPermStates((prev) =>
        prev.camera === nextState ? prev : { ...prev, camera: nextState }
      );

      if (nextState === 'granted' && prevState !== 'granted') {
        toast.success('Camera enabled', { id: 'cam-perm-toast' });
      } else if (nextState === 'denied') {
        setShowGuidePanel(true);
      }
    };

    const initPerms = async () => {
      await refreshPermissionStates();
      if (!active) return;
      try {
        if (navigator.permissions?.query) {
          geoStatus = await navigator.permissions.query({ name: 'geolocation' });
          if (!active) return;
          prevGeoStateRef.current = geoStatus.state;
          geoStatus.addEventListener('change', handleGeoChange);

          try {
            camStatus = await navigator.permissions.query({ name: 'camera' });
            if (!active) return;
            prevCamStateRef.current = camStatus.state;
            camStatus.addEventListener('change', handleCamChange);
          } catch {
            /* ignore if camera query unsupported */
          }
        }
      } catch {
        /* ignore */
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshPermissionStates();
      }
    };

    initPerms();
    window.addEventListener('focus', refreshPermissionStates);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      if (geoStatus) geoStatus.removeEventListener('change', handleGeoChange);
      if (camStatus) camStatus.removeEventListener('change', handleCamChange);
      window.removeEventListener('focus', refreshPermissionStates);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // ============================================
  // PERMISSION REQUEST / GUIDE OPENER
  // ============================================
  const handleRequestLocationPermission = async () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported', { id: 'geo-perm-toast' });
      return;
    }

    if (permStates.geolocation === 'denied') {
      setShowGuidePanel(true);
      toast.error(
        guideLang === 'hi'
          ? 'लोकेशन ब्राउज़र से ब्लॉक है — नीचे दिए गए स्टेप्स से चालू करें'
          : 'Location is blocked in browser — follow the easy steps below to enable it',
        { id: 'geo-perm-toast' }
      );
      return;
    }

    setCheckingPerms(true);
    navigator.geolocation.getCurrentPosition(
      async () => {
        const wasGranted = prevGeoStateRef.current === 'granted';
        await refreshPermissionStates();
        setCheckingPerms(false);
        setLocationPermissionDenied(false);
        if (!wasGranted) {
          toast.success('Location Allowed', { id: 'geo-perm-toast' });
        }
      },
      async (err) => {
        await refreshPermissionStates();
        setCheckingPerms(false);
        if (err.code === 1) {
          prevGeoStateRef.current = 'denied';
          setPermStates((prev) => ({ ...prev, geolocation: 'denied' }));
          setLocationPermissionDenied(true);
          setShowGuidePanel(true);
          toast.error(
            guideLang === 'hi'
              ? 'लोकेशन ब्लॉक हो गई है — नीचे दिए गए स्टेप्स देखें'
              : 'Location was blocked — see the steps below to enable it',
            { id: 'geo-perm-toast' }
          );
        } else {
          toast.error('Turn on device GPS and retry', { id: 'geo-perm-toast' });
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const handleRequestCameraPermission = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error('Camera not supported', { id: 'cam-perm-toast' });
      return;
    }

    if (permStates.camera === 'denied') {
      setShowGuidePanel(true);
      toast.error(
        guideLang === 'hi'
          ? 'कैमरा ब्राउज़र से ब्लॉक है — नीचे दिए गए स्टेप्स से चालू करें'
          : 'Camera is blocked in browser — follow the easy steps below to enable it',
        { id: 'cam-perm-toast' }
      );
      return;
    }

    setCheckingPerms(true);
    try {
      const wasGranted = prevCamStateRef.current === 'granted';
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      await refreshPermissionStates();
      setPermStates((prev) => ({ ...prev, camera: 'granted' }));
      if (!wasGranted) {
        toast.success('Camera Allowed', { id: 'cam-perm-toast' });
      }
    } catch (err) {
      await refreshPermissionStates();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        prevCamStateRef.current = 'denied';
        setPermStates((prev) => ({ ...prev, camera: 'denied' }));
        setShowGuidePanel(true);
        toast.error(
          guideLang === 'hi'
            ? 'कैमरा ब्लॉक हो गया है — नीचे दिए गए स्टेप्स देखें'
            : 'Camera was blocked — see the steps below to enable it',
          { id: 'cam-perm-toast' }
        );
      } else {
        toast.error('Could not access camera', { id: 'cam-perm-toast' });
      }
    } finally {
      setCheckingPerms(false);
    }
  };

  // ============================================
  // FETCH TODAY'S APPROVED LEAVE
  // ============================================
  const fetchTodayLeave = async () => {
    if (!user?.id) {
      setTodayLeave(null);
      setLeaveLoading(false);
      return;
    }
    try {
      setLeaveLoading(true);
      const today = getTodayIST();

      const { data, error } = await supabase
        .from('leave_requests')
        .select('id, leave_type, leave_start_date, leave_end_date, reason')
        .eq('employee_id', user.id)
        .eq('status', 'Approved')
        .lte('leave_start_date', today)
        .gte('leave_end_date', today)
        .maybeSingle();

      if (error) {
        if (error.code !== 'PGRST116') {
          console.error('Error fetching today leave:', error);
        }
        setTodayLeave(null);
        return;
      }
      setTodayLeave(data || null);
    } catch (err) {
      console.error('fetchTodayLeave failed:', err);
      setTodayLeave(null);
    } finally {
      setLeaveLoading(false);
    }
  };

  // ============================================
  // FETCH DASHBOARD DATA
  // ============================================
  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const now = new Date();
      const currentMonth = parseInt(
        now.toLocaleDateString('en-GB', {
          timeZone: 'Asia/Kolkata',
          month: '2-digit',
        })
      );
      const currentYear = parseInt(
        now.toLocaleDateString('en-GB', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
        })
      );
      const mm = String(currentMonth).padStart(2, '0');
      const lastDay = new Date(currentYear, currentMonth, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const startDate = `${currentYear}-${mm}-01`;
      const endDate = `${currentYear}-${mm}-${dd}`;

      const { data: attData, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', user?.id)
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate);

      if (!error) {
        setDashboardData({
          present:
            attData?.filter((a) => a.status === 'P' || a.status === 'Present')
              .length || 0,
          delayed:
            attData?.filter((a) => a.status === 'D' || a.status === 'Delayed')
              .length || 0,
          beyondDelay:
            attData?.filter(
              (a) => a.status === 'B' || a.status === 'Beyond Delay'
            ).length || 0,
          absent:
            attData?.filter((a) => a.status === 'A' || a.status === 'Absent')
              .length || 0,
          leave:
            attData?.filter((a) => a.status === 'L' || a.status === 'Leave')
              .length || 0,
        });
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // Guards when user changes
  // ============================================
  const hasInitialFetchedRef = useRef(false);
  const lastUserIdRef = useRef(null);

  useEffect(() => {
    if (!user?.id) return;

    if (lastUserIdRef.current !== user.id) {
      lastUserIdRef.current = user.id;
      hasInitialFetchedRef.current = false;
    }

    fetchDashboardStats();
    fetchTodayLeave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;
    if (!hasInitialFetchedRef.current) {
      hasInitialFetchedRef.current = true;
      return;
    }
    fetchDashboardStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckedIn, isCheckedOut]);

  // ============================================
  // LIVE LOCATION FETCH
  // ============================================
  const getCurrentLocation = () => {
    return new Promise(async (resolve) => {
      setFetchingLocation(true);
      setLocationError('');
      resetLocationState();

      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({ name: 'geolocation' });
          if (perm.state === 'denied') {
            const deniedMsg = 'Location is blocked in browser permissions';
            setLocationPermissionDenied(true);
            setPermStates((prev) => ({ ...prev, geolocation: 'denied' }));
            setShowGuidePanel(true);
            setLocationError(deniedMsg);
            setFetchingLocation(false);
            toast.error(deniedMsg, { id: 'geo-perm-toast' });
            resolve({ error: deniedMsg, denied: true });
            return;
          }
          setLocationPermissionDenied(false);
        }
      } catch {
        /* ignore */
      }

      const result = await getCurrentLocationDetailed();

      if (result.error && !result.lat) {
        const isDenied = /denied|blocked|permission/i.test(result.error);
        setLocationPermissionDenied(isDenied);
        if (isDenied) {
          setPermStates((prev) => ({ ...prev, geolocation: 'denied' }));
          setShowGuidePanel(true);
        }
        setLocationError(
          isDenied ? 'Location is blocked in browser permissions' : result.error
        );
        setFetchingLocation(false);
        resolve({ error: result.error, denied: isDenied });
        return;
      }

      if (result.lat && result.lng) {
        setLocationPermissionDenied(false);
        prevGeoStateRef.current = 'granted';
        setPermStates((prev) => ({ ...prev, geolocation: 'granted' }));
        const loc = { lat: result.lat, lng: result.lng };
        setLocation(loc);
        if (typeof result.accuracy === 'number') {
          setAccuracy(result.accuracy);
        }

        const englishAddress = await ensureEnglishAddress(result.address);

        if (isValidAddress(englishAddress)) {
          setAddress(englishAddress);
          setLocationFetched(true);
          setFetchingLocation(false);
          setLocationError('');
          resolve({ loc, addr: englishAddress });
        } else {
          setAddress('');
          setLocationFetched(false);
          setFetchingLocation(false);
          setLocationError(
            result.error || 'Address unavailable — tap refresh to retry'
          );
          resolve({ loc, addr: '' });
        }
        return;
      }

      setFetchingLocation(false);
      setLocationError('Could not fetch location');
      resolve({ error: 'Could not fetch location' });
    });
  };

  // ============================================
  // LOCATION & CHECK-IN/OUT FUNCTIONS
  // ============================================
  const openCheckInModal = () => {
    setShowCheckInModal(true);
    getCurrentLocation();
  };

  const openAttendanceForm = async (record, mode) => {
    setFormRecord(record);
    setFormMode(mode);
    setShowAttendanceForm(true);
    await getCurrentLocation();
  };

  const handleCheckIn = async () => {
    if (!locationFetched || !location) {
      toast.error('Please wait — location is still being fetched');
      return;
    }

    if (!isValidAddress(address)) {
      toast.error('Address not ready yet — tap refresh to retry');
      return;
    }

    try {
      setSubmitting(true);

      const finalEnglishAddress = await ensureEnglishAddress(address);

      const { checkIn } = await import('../../services/checkInOutService');
      const result = await checkIn(user?.id, location, finalEnglishAddress);

      if (result.blocked) {
        setShowCheckInModal(false);
        resetLocationState();
        setSubmitting(false);

        if (result.onLeave) {
          toast.error(
            result.message ||
              "You're on approved leave today. Revoke it first."
          );
          await fetchTodayLeave();
          return;
        }

        toast.error(result.message || 'Check-in blocked');
        if (result.pendingRecord) refetchCheckIn();
        return;
      }

      toast.success(`✅ Checked in at ${formatTime(new Date().toISOString())}`);

      setShowCheckInModal(false);
      resetLocationState();
      setSubmitting(false);

      Promise.allSettled([refetchCheckIn(), fetchDashboardStats()]);
    } catch (err) {
      console.error('Check-in error:', err);
      toast.error(err.message || 'Failed to check in');
      setShowCheckInModal(true);
      setSubmitting(false);
    }
  };

  const handleAttendanceSuccess = async () => {
    await refetchCheckIn();
    fetchDashboardStats();
    resetLocationState();
  };

  // ============================================
  // SITE CONTROLS & SESSION MODAL LAUNCHER
  // ============================================
  const openSessionControlsModal = async () => {
    await refreshPermissionStates();
    setShowSessionModal(true);
  };

  const executeFullReset = async () => {
    try {
      setEndingSession(true);
      resetLocationState();
      setLocationError('');
      setShowCheckInModal(false);
      setShowAttendanceForm(false);
      setFormRecord(null);
      setFormMode('normal');

      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        /* ignore */
      }

      if (typeof logout === 'function') {
        await Promise.resolve(logout());
      }

      await wipeAllSiteData();
    } catch (err) {
      console.warn('End session error:', err);
    } finally {
      window.location.replace('/login');
    }
  };

  // ============================================
  // LOADING
  // ============================================
  if (loading || checkInLoading || leaveLoading) {
    return (
      <div
        style={{
          maxWidth: '480px',
          margin: '0 auto',
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pageBg,
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              border: `4px solid ${THEME.primaryLight}33`,
              borderTopColor: THEME.primary,
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto',
            }}
          />
          <p
            style={{
              marginTop: '16px',
              color: textSecondary,
              fontSize: '14px',
            }}
          >
            Loading...
          </p>
        </div>
      </div>
    );
  }

  // ============================================
  // STATUS DISPLAY
  // ============================================
  const isOnLeave = !!todayLeave;

  let statusText = 'Not Checked In';
  let statusSubtext = 'Tap Check In to start your shift';
  let statusColor = '#EF4444';
  let statusBadgeBg = 'rgba(239, 68, 68, 0.14)';

  if (isOnLeave) {
    statusText = 'On Approved Leave';
    statusSubtext = `${todayLeave.leave_type || 'Leave'} · ${formatDate(
      todayLeave.leave_start_date
    )} → ${formatDate(todayLeave.leave_end_date)}`;
    statusColor = '#3B82F6';
    statusBadgeBg = 'rgba(59, 130, 246, 0.14)';
  } else if (hasPendingCheckout) {
    statusText = 'Pending Check-Out';
    statusSubtext = 'Resolve previous shift to continue';
    statusColor = '#F59E0B';
    statusBadgeBg = 'rgba(245, 158, 11, 0.14)';
  } else if (isCheckedIn) {
    statusText = 'Active Shift';
    statusSubtext = `Checked in at ${formatTime(todayRecord?.check_in_time)}`;
    statusColor = '#10B981';
    statusBadgeBg = 'rgba(16, 185, 129, 0.14)';
  } else if (isCheckedOut) {
    statusText = 'Shift Completed';
    statusSubtext = `Out at ${formatTime(todayRecord?.check_out_time)} · ${
      todayRecord?.working_hours || 0
    }h logged`;
    statusColor = '#8B5CF6';
    statusBadgeBg = 'rgba(139, 92, 246, 0.14)';
  }

  const todayDate = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const firstName = (user?.name || 'User').split(' ')[0] || user?.name;

  const hasValidAddress = isValidAddress(address);
  const canSubmitCheckIn =
    locationFetched &&
    !!location &&
    hasValidAddress &&
    !fetchingLocation &&
    !submitting;

  const accColor = (() => {
    if (typeof accuracy !== 'number') return textMuted;
    if (accuracy <= 50) return THEME.primary;
    if (accuracy <= 150) return THEME.blue;
    if (accuracy <= 500) return THEME.amber;
    return THEME.red;
  })();

  const permBadgeMeta = (state) => {
    if (state === 'granted') {
      return {
        label: guideLang === 'hi' ? 'चालू (Allowed)' : 'Allowed',
        color: '#10B981',
        bg: 'rgba(16,185,129,0.14)',
        border: 'rgba(16,185,129,0.35)',
      };
    }
    if (state === 'denied') {
      return {
        label: guideLang === 'hi' ? 'ब्लॉक · चालू करें' : 'Blocked · Enable',
        color: '#EF4444',
        bg: 'rgba(239,68,68,0.14)',
        border: 'rgba(239,68,68,0.35)',
      };
    }
    return {
      label: guideLang === 'hi' ? 'अनुमति दें' : 'Allow',
      color: '#D97706',
      bg: 'rgba(245,158,11,0.15)',
      border: 'rgba(245,158,11,0.4)',
    };
  };

  const anyPermissionDenied =
    permStates.geolocation === 'denied' || permStates.camera === 'denied';
  const activeGuideContent =
    (PERMISSION_STEPS_DATA[guideDevice] || PERMISSION_STEPS_DATA.android_chrome)[
      guideLang
    ];

  // ============================================
  // EXECUTIVE QUICK ACTIONS CONFIG
  // ============================================
  const quickActions = [
    {
      label: 'Attendance Logs',
      subtitle: 'Daily timeline & GPS route',
      path: '/attendance',
      gradient: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
      accent: '#16A34A',
      featured: true,
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4.5" width="16" height="16" rx="3.5" />
          <path d="M8.5 2.5v4M15.5 2.5v4M4 10h16" />
          <path d="M9 15l2 2 4-4" strokeWidth="2.4" />
        </svg>
      ),
    },
    {
      label: 'Monthly Report',
      subtitle: 'Summary & hours',
      path: '/report',
      gradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
      accent: '#3B82F6',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20V11" />
          <path d="M10 20V5" />
          <path d="M16 20v-6" />
          <path d="M22 20H2" />
        </svg>
      ),
    },
    {
      label: 'Leave Portal',
      subtitle: 'Apply & balance',
      path: '/leave',
      gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
      accent: '#F59E0B',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M3 10h18M8 2.5v4M16 2.5v4" />
          <circle cx="12" cy="15.5" r="2" fill="#FFFFFF" stroke="none" />
        </svg>
      ),
    },
    {
      label: 'Salary Slip',
      subtitle: 'Monthly payslips',
      path: '/salary-slip',
      gradient: 'linear-gradient(135deg, #EAB308 0%, #CA8A04 100%)',
      accent: '#EAB308',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
    {
      label: 'My Profile',
      subtitle: 'Details & ID card',
      path: '/profile',
      gradient: 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)',
      accent: '#8B5CF6',
      icon: (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4.2" />
          <path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5" />
        </svg>
      ),
    },
  ];

  // ============================================
  // RENDER
  // ============================================
  return (
    <div
      style={{
        maxWidth: '480px',
        margin: '0 auto',
        minHeight: '100vh',
        backgroundColor: pageBg,
        paddingBottom: '120px',
        fontFamily: THEME.font,
      }}
    >
      {/* ============================================
          VEC LOGO-HARMONIZED BOTANICAL IVORY & FOREST HERO HEADER
         ============================================ */}
      <div style={{ padding: '14px 16px 12px' }}>
        <div
          style={{
            background: dark
              ? 'linear-gradient(145deg, #1E293B 0%, #143326 65%, #1A4231 100%)'
              : 'linear-gradient(145deg, #FFFFFF 0%, #F4FBF6 55%, #E6F7EC 100%)',
            borderRadius: '26px',
            padding: '20px 20px 18px',
            boxShadow: dark
              ? '0 16px 36px rgba(2, 6, 23, 0.55)'
              : '0 14px 32px rgba(22, 101, 52, 0.11)',
            border: dark
              ? '1px solid rgba(134, 239, 172, 0.22)'
              : '1.5px solid #BBF7D0',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Top Lime-to-Forest Signature Accent Bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background:
                'linear-gradient(90deg, #65A30D 0%, #22C55E 50%, #15803D 100%)',
              pointerEvents: 'none',
            }}
          />

          {/* Subtle Leaf-Green Corner Glow */}
          <div
            style={{
              position: 'absolute',
              top: -55,
              right: -45,
              width: '175px',
              height: '175px',
              borderRadius: '50%',
              background: dark
                ? 'radial-gradient(circle, rgba(74, 222, 128, 0.14) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(34, 197, 94, 0.15) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          {/* Top Brand Bar + Controls */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '18px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '15px',
                  background: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: dark
                    ? '0 4px 14px rgba(0, 0, 0, 0.35)'
                    : '0 6px 16px rgba(22, 101, 52, 0.12)',
                  border: dark ? '1px solid rgba(134, 239, 172, 0.3)' : '1.5px solid #DCFCE7',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/vision-earth-logo.png"
                  alt="Vision EarthCare"
                  style={{ width: '90%', height: '90%', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div
                  style={{
                    fontSize: '14.5px',
                    fontWeight: 900,
                    color: dark ? '#F8FAFC' : '#14532D',
                    letterSpacing: '0.5px',
                    lineHeight: 1.15,
                  }}
                >
                  VISION EARTHCARE
                </div>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    color: dark ? '#4ADE80' : '#16A34A',
                    letterSpacing: '2.5px',
                    marginTop: '3px',
                  }}
                >
                  H R M S · PORTAL
                </div>
              </div>
            </div>

            {/* Action Buttons: Site Controls & Theme */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={openSessionControlsModal}
                title="Site Controls & Session"
                aria-label="Site Controls and Session"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  border: `1px solid ${
                    anyPermissionDenied
                      ? 'rgba(239, 68, 68, 0.45)'
                      : dark
                      ? 'rgba(74, 222, 128, 0.28)'
                      : '#BBF7D0'
                  }`,
                  background: anyPermissionDenied
                    ? '#EF4444'
                    : dark
                    ? 'rgba(34, 197, 94, 0.14)'
                    : '#F0FDF4',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  position: 'relative',
                }}
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={
                    anyPermissionDenied
                      ? '#FFFFFF'
                      : dark
                      ? '#4ADE80'
                      : '#15803D'
                  }
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <line x1="9" y1="10" x2="15" y2="10" />
                  <line x1="9" y1="14" x2="15" y2="14" />
                  <circle
                    cx="11"
                    cy="10"
                    r="1.3"
                    fill={
                      anyPermissionDenied
                        ? '#FFFFFF'
                        : dark
                        ? '#4ADE80'
                        : '#15803D'
                    }
                  />
                  <circle
                    cx="13"
                    cy="14"
                    r="1.3"
                    fill={
                      anyPermissionDenied
                        ? '#FFFFFF'
                        : dark
                        ? '#4ADE80'
                        : '#15803D'
                    }
                  />
                </svg>

                {anyPermissionDenied && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '-3px',
                      right: '-3px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: '#FBBF24',
                      border: `2px solid ${dark ? '#1E293B' : '#FFFFFF'}`,
                    }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={toggleDark}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  border: `1px solid ${
                    dark ? 'rgba(148, 163, 184, 0.25)' : '#FDE68A'
                  }`,
                  background: dark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'linear-gradient(135deg, #FEF9C3, #FEF08A)',
                  fontSize: '15px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {dark ? '☀️' : '🌙'}
              </button>
            </div>
          </div>

          {/* Greeting + Date Pill Row */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '10px',
              marginBottom: '14px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '12px',
                  color: dark ? '#86EFAC' : '#15803D',
                  fontWeight: 600,
                  marginBottom: '2px',
                }}
              >
                Welcome back,
              </div>
              <div
                style={{
                  fontSize: '26px',
                  fontWeight: 800,
                  color: dark ? '#FFFFFF' : '#0F172A',
                  lineHeight: 1.1,
                  letterSpacing: '-0.5px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                {firstName}
                <span style={{ fontSize: '20px' }}>👋</span>
              </div>
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                background: dark ? 'rgba(15, 23, 42, 0.55)' : '#FFFFFF',
                borderRadius: '999px',
                border: dark
                  ? '1px solid rgba(74, 222, 128, 0.25)'
                  : '1px solid #BBF7D0',
                boxShadow: dark ? 'none' : '0 2px 8px rgba(22, 101, 52, 0.06)',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: '11px' }}>📅</span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: dark ? '#DCFCE7' : '#14532D',
                  letterSpacing: '0.2px',
                }}
              >
                {todayDate}
              </span>
            </div>
          </div>

          {/* Botanical Quote Strip */}
          <div
            style={{
              padding: '9px 13px',
              background: dark
                ? 'rgba(15, 23, 42, 0.45)'
                : 'rgba(220, 252, 231, 0.65)',
              borderRadius: '12px',
              border: dark
                ? '1px solid rgba(74, 222, 128, 0.18)'
                : '1px solid #BBF7D0',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <span style={{ fontSize: '13px', flexShrink: 0 }}>🌿</span>
            <span
              style={{
                fontSize: '11.5px',
                fontStyle: 'italic',
                color: dark ? '#BBF7D0' : '#14532D',
                fontWeight: 600,
                lineHeight: 1.35,
              }}
            >
              "{topQuote}"
            </span>
          </div>
        </div>
      </div>

      {/* LOCATION BLOCKED WARNING BANNER */}
      {locationPermissionDenied && (
        <div style={{ padding: '0 16px 12px' }}>
          <div
            style={{
              padding: '12px 14px',
              background: dark ? 'rgba(239, 68, 68, 0.16)' : '#FEF2F2',
              borderRadius: '16px',
              border: `1px solid ${dark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <span style={{ fontSize: '18px' }}>📍</span>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  color: dark ? '#FCA5A5' : '#991B1B',
                }}
              >
                Location Access Blocked
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isAndroidDevice) {
                  openAndroidChromeSettings();
                } else {
                  setShowGuidePanel(true);
                  openSessionControlsModal();
                }
              }}
              style={{
                padding: '7px 14px',
                borderRadius: '10px',
                border: 'none',
                background: '#EF4444',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '11px',
                cursor: 'pointer',
                fontFamily: THEME.font,
                whiteSpace: 'nowrap',
              }}
            >
              {isAndroidDevice ? 'Open Chrome Settings' : 'How to Enable'}
            </button>
          </div>
        </div>
      )}

      {/* FORGOT BANNER */}
      {hasPendingCheckout && !isOnLeave && (
        <div style={{ padding: '0 16px' }}>
          <ForgotCheckoutBanner
            record={pendingRecord}
            onResolve={() => openAttendanceForm(pendingRecord, 'forgotten')}
          />
        </div>
      )}

      {/* ============================================
          ELEVATED ATTENDANCE STATUS & ACTION CARD
          (Wrapped with LocationPermissionGuard when active shift needs GPS)
         ============================================ */}
      <div style={{ padding: '0 16px 18px' }}>
        {!isOnLeave && !isCheckedOut ? (
          <LocationPermissionGuard
            onLocationReady={() => {
              refreshPermissionStates();
            }}
          >
            <div
              style={{
                padding: '18px',
                background: cardBg,
                borderRadius: '22px',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: '14px',
                  bottom: '14px',
                  width: '4px',
                  borderRadius: '0 4px 4px 0',
                  background: statusColor,
                }}
              />

              <div style={{ flex: 1, minWidth: 0, paddingLeft: '6px' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: statusBadgeBg,
                    marginBottom: '6px',
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: statusColor,
                      boxShadow: `0 0 0 3px ${statusColor}25`,
                    }}
                  />
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: statusColor,
                      letterSpacing: '0.6px',
                      textTransform: 'uppercase',
                    }}
                  >
                    {isCheckedIn
                      ? 'On Duty'
                      : hasPendingCheckout
                      ? 'Action Needed'
                      : 'Off Duty'}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '19px',
                    fontWeight: 800,
                    color: textPrimary,
                    lineHeight: 1.15,
                    letterSpacing: '-0.3px',
                  }}
                >
                  {statusText}
                </div>

                <div
                  style={{
                    fontSize: '12px',
                    color: textMuted,
                    marginTop: '3px',
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {statusSubtext}
                </div>
              </div>

              {!hasPendingCheckout && !isCheckedIn && (
                <button
                  onClick={openCheckInModal}
                  style={{
                    padding: '13px 20px',
                    borderRadius: '15px',
                    border: 'none',
                    background:
                      'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    boxShadow: '0 8px 18px rgba(22, 163, 74, 0.32)',
                    whiteSpace: 'nowrap',
                    fontFamily: THEME.font,
                    letterSpacing: '0.2px',
                    flexShrink: 0,
                  }}
                >
                  Check In →
                </button>
              )}

              {isCheckedIn && (
                <button
                  onClick={() => todayRecord && openAttendanceForm(todayRecord, 'normal')}
                  style={{
                    padding: '13px 20px',
                    borderRadius: '15px',
                    border: 'none',
                    background:
                      'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    boxShadow: '0 8px 18px rgba(239, 68, 68, 0.32)',
                    whiteSpace: 'nowrap',
                    fontFamily: THEME.font,
                    letterSpacing: '0.2px',
                    flexShrink: 0,
                  }}
                >
                  Check Out
                </button>
              )}
            </div>
          </LocationPermissionGuard>
        ) : (
          <div
            style={{
              padding: '18px',
              background: cardBg,
              borderRadius: '22px',
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: '14px',
                bottom: '14px',
                width: '4px',
                borderRadius: '0 4px 4px 0',
                background: statusColor,
              }}
            />

            <div style={{ flex: 1, minWidth: 0, paddingLeft: '6px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: statusBadgeBg,
                  marginBottom: '6px',
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: statusColor,
                    boxShadow: `0 0 0 3px ${statusColor}25`,
                  }}
                />
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: statusColor,
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                  }}
                >
                  {isOnLeave ? 'Leave Active' : 'Completed'}
                </span>
              </div>

              <div
                style={{
                  fontSize: '19px',
                  fontWeight: 800,
                  color: textPrimary,
                  lineHeight: 1.15,
                  letterSpacing: '-0.3px',
                }}
              >
                {statusText}
              </div>

              <div
                style={{
                  fontSize: '12px',
                  color: textMuted,
                  marginTop: '3px',
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {statusSubtext}
              </div>
            </div>

            {isOnLeave && (
              <button
                onClick={() => navigate('/leave')}
                style={{
                  padding: '11px 16px',
                  borderRadius: '14px',
                  border: '1px solid rgba(59, 130, 246, 0.3)',
                  background: 'rgba(59, 130, 246, 0.1)',
                  color: '#3B82F6',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontFamily: THEME.font,
                  flexShrink: 0,
                }}
              >
                View Leave →
              </button>
            )}

            {!isOnLeave && isCheckedOut && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '14px',
                  background: 'rgba(139, 92, 246, 0.12)',
                  color: '#8B5CF6',
                  fontWeight: 800,
                  fontSize: '12px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                ✓ Done
              </div>
            )}
          </div>
        )}
      </div>

      {/* ON-LEAVE INFO BANNER */}
      {isOnLeave && (
        <div style={{ padding: '0 16px 18px' }}>
          <div
            style={{
              padding: '14px 16px',
              background: dark ? 'rgba(59, 130, 246, 0.14)' : '#EFF6FF',
              borderRadius: '18px',
              border: `1px solid ${dark ? 'rgba(59, 130, 246, 0.3)' : '#BFDBFE'}`,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                background: 'rgba(59, 130, 246, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px',
                flexShrink: 0,
              }}
            >
              ℹ️
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  color: dark ? '#93C5FD' : '#1E40AF',
                  marginBottom: '3px',
                }}
              >
                Check-in is disabled today
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: dark ? '#BFDBFE' : '#3B82F6',
                  fontWeight: 500,
                  lineHeight: 1.45,
                }}
              >
                You have an approved leave covering today. To check in, first
                revoke or edit your leave from the Leave page.
              </div>
              <button
                onClick={() => navigate('/leave')}
                style={{
                  marginTop: '8px',
                  padding: '6px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  background: dark
                    ? 'rgba(59, 130, 246, 0.25)'
                    : 'rgba(59, 130, 246, 0.15)',
                  color: dark ? '#DBEAFE' : '#1E40AF',
                  fontWeight: 800,
                  fontSize: '11px',
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Go to Leave Page →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================
          SYMMETRIC EXECUTIVE QUICK ACTIONS GRID
         ============================================ */}
      <div style={{ padding: '0 16px 20px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h3
            style={{
              fontSize: '14px',
              fontWeight: 800,
              color: textPrimary,
              letterSpacing: '0.2px',
              textTransform: 'uppercase',
              margin: 0,
            }}
          >
            Quick Workspace
          </h3>
          <span style={{ fontSize: '11px', fontWeight: 600, color: textMuted }}>
            5 Tools
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
          }}
        >
          {quickActions.map((action, idx) => (
            <button
              key={idx}
              onClick={() => navigate(action.path)}
              aria-label={action.label}
              style={{
                gridColumn: action.featured ? '1 / -1' : 'auto',
                background: cardBg,
                border: `1px solid ${border}`,
                borderRadius: '18px',
                padding: action.featured ? '14px 16px' : '14px 13px',
                cursor: 'pointer',
                transition:
                  'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease',
                boxShadow: cardShadow,
                fontFamily: THEME.font,
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                textAlign: 'left',
                minWidth: 0,
                width: '100%',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.borderColor = action.accent + '55';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = border;
              }}
            >
              <div
                style={{
                  width: action.featured ? '44px' : '40px',
                  height: action.featured ? '44px' : '40px',
                  borderRadius: '13px',
                  background: action.gradient,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: `0 6px 14px ${action.accent}30`,
                  flexShrink: 0,
                }}
              >
                {action.icon}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: action.featured ? '13.5px' : '12.5px',
                    fontWeight: 800,
                    color: textPrimary,
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {action.label}
                </div>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 500,
                    color: textMuted,
                    marginTop: '2px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {action.subtitle}
                </div>
              </div>

              <span
                style={{
                  fontSize: '14px',
                  fontWeight: 700,
                  color: textMuted,
                  opacity: 0.6,
                  flexShrink: 0,
                }}
              >
                ›
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ============================================
          CLEAN 3x2 MONTHLY PERFORMANCE MATRIX
         ============================================ */}
      <div style={{ padding: '0 16px 18px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h3
            style={{
              fontSize: '14px',
              fontWeight: 800,
              color: textPrimary,
              letterSpacing: '0.2px',
              textTransform: 'uppercase',
              margin: 0,
            }}
          >
            Monthly Overview
          </h3>
          <button
            onClick={() => navigate('/report')}
            style={{
              background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
              border: 'none',
              color: dark ? '#4ADE80' : '#15803D',
              fontSize: '11px',
              fontWeight: 800,
              padding: '5px 11px',
              borderRadius: '999px',
              cursor: 'pointer',
              fontFamily: THEME.font,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            Full Report →
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '10px',
          }}
        >
          {[
            { value: dashboardData?.present || 0, label: 'Present', color: '#16A34A' },
            { value: dashboardData?.delayed || 0, label: 'Delayed', color: '#F59E0B' },
            { value: dashboardData?.beyondDelay || 0, label: 'Beyond', color: '#EF4444' },
            { value: dashboardData?.leave || 0, label: 'Leave', color: '#3B82F6' },
            { value: dashboardData?.absent || 0, label: 'Absent', color: '#DC2626' },
            { value: forgottenCount || 0, label: 'Forgot', color: '#F97316' },
          ].map((stat, idx) => (
            <div
              key={idx}
              style={{
                background: cardBg,
                borderRadius: '18px',
                padding: '16px 12px 14px',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
              }}
            >
              <div
                style={{
                  width: '22px',
                  height: '3.5px',
                  borderRadius: '999px',
                  background: stat.color,
                  marginBottom: '10px',
                }}
              />

              <div
                style={{
                  fontSize: '26px',
                  fontWeight: 900,
                  color: textPrimary,
                  lineHeight: 1,
                  marginBottom: '6px',
                  letterSpacing: '-0.8px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </div>

              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: stat.color,
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                }}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ============================================
          MINIMALIST EDITORIAL QUOTE FOOTER
         ============================================ */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            padding: '15px 16px',
            background: cardBg,
            borderRadius: '18px',
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '12px',
              background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '17px',
              flexShrink: 0,
            }}
          >
            🌿
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '9.5px',
                fontWeight: 800,
                color: dark ? '#4ADE80' : '#15803D',
                textTransform: 'uppercase',
                letterSpacing: '0.8px',
                marginBottom: '2px',
              }}
            >
              Daily Note
            </div>
            <div
              style={{
                fontSize: '12px',
                fontStyle: 'italic',
                color: textSecondary,
                fontWeight: 600,
                lineHeight: 1.4,
              }}
            >
              "{bottomQuote}"
            </div>
          </div>
        </div>
      </div>

      {/* ============================================
          SITE CONTROLS & SESSION MODAL
          (3-Device Guide + English/Hindi Switcher)
         ============================================ */}
      {showSessionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 2500,
          }}
          onClick={() => {
            if (!endingSession) setShowSessionModal(false);
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '20px',
              maxWidth: '430px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              boxShadow: '0 24px 64px rgba(2, 6, 23, 0.55)',
              border: `1px solid ${border}`,
              fontFamily: THEME.font,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '12px',
                    background: 'rgba(22, 163, 74, 0.14)',
                    color: '#16A34A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px',
                  }}
                >
                  🛡️
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: textPrimary }}>
                    Site Controls & Session
                  </div>
                  <div style={{ fontSize: '10px', color: textMuted, fontWeight: 600 }}>
                    {guideLang === 'hi'
                      ? 'परमिशन चालू करें या सेशन रीसेट करें'
                      : 'Enable permissions or reset app session'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={endingSession}
                onClick={() => setShowSessionModal(false)}
                style={{
                  fontSize: '20px',
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  cursor: endingSession ? 'not-allowed' : 'pointer',
                  padding: '4px',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '14px',
                borderRadius: THEME.radiusMd,
                background: surfaceBg,
                border: `1px solid ${border}`,
                marginBottom: '14px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                }}
              >
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: textSecondary,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  🔐{' '}
                  {guideLang === 'hi'
                    ? 'ब्राउज़र परमिशन स्थिति'
                    : 'Browser Site Permissions'}
                </span>

                <button
                  type="button"
                  onClick={() => setShowGuidePanel((v) => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#16A34A',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                    padding: 0,
                  }}
                >
                  {showGuidePanel
                    ? guideLang === 'hi'
                      ? '▲ छुपाएं'
                      : '▲ Hide Guide'
                    : guideLang === 'hi'
                    ? '❓ मदद / स्टेप्स'
                    : '❓ How to Enable'}
                </button>
              </div>

              {/* Location Row */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: `1px solid ${border}`,
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15px' }}>📍</span>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: textPrimary }}>
                    Location (GPS)
                  </span>
                </div>
                {(() => {
                  const meta = permBadgeMeta(permStates.geolocation);
                  return (
                    <button
                      type="button"
                      disabled={checkingPerms}
                      onClick={handleRequestLocationPermission}
                      style={{
                        padding: '5px 14px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: 800,
                        background: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                        cursor: checkingPerms ? 'wait' : 'pointer',
                        fontFamily: THEME.font,
                      }}
                    >
                      {meta.label}
                    </button>
                  );
                })()}
              </div>

              {/* Camera Row */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15px' }}>📷</span>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: textPrimary }}>
                    Camera (Selfie)
                  </span>
                </div>
                {(() => {
                  const meta = permBadgeMeta(permStates.camera);
                  return (
                    <button
                      type="button"
                      disabled={checkingPerms}
                      onClick={handleRequestCameraPermission}
                      style={{
                        padding: '5px 14px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: 800,
                        background: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                        cursor: checkingPerms ? 'wait' : 'pointer',
                        fontFamily: THEME.font,
                      }}
                    >
                      {meta.label}
                    </button>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={handleRequestLocationPermission}
                disabled={checkingPerms}
                style={{
                  marginTop: '10px',
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  background:
                    permStates.geolocation === 'granted'
                      ? 'rgba(22, 163, 74, 0.14)'
                      : 'linear-gradient(135deg, #16A34A, #15803D)',
                  color:
                    permStates.geolocation === 'granted'
                      ? '#16A34A'
                      : '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: checkingPerms ? 'wait' : 'pointer',
                  fontFamily: THEME.font,
                  boxShadow:
                    permStates.geolocation === 'granted'
                      ? 'none'
                      : '0 4px 12px rgba(22, 163, 74, 0.3)',
                }}
              >
                {checkingPerms
                  ? '⏳ Checking...'
                  : permStates.geolocation === 'granted'
                  ? guideLang === 'hi'
                    ? '✅ लोकेशन चालू है'
                    : '✅ Location Enabled'
                  : guideLang === 'hi'
                  ? '📍 लोकेशन चालू करें'
                  : '📍 Allow Location Permission'}
              </button>

              {/* Direct 1-tap Chrome App Info launcher on Android when blocked */}
              {anyPermissionDenied && isAndroidDevice && (
                <button
                  type="button"
                  onClick={openAndroidChromeSettings}
                  style={{
                    marginTop: '8px',
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0EA5E9, #0284C7)',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  ⚙️{' '}
                  {guideLang === 'hi'
                    ? 'Chrome App Settings खोलें (Permissions → Location)'
                    : 'Open Chrome App Settings (Permissions → Location)'}
                </button>
              )}

              {(anyPermissionDenied || showGuidePanel) && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '12px',
                    borderRadius: '12px',
                    background: anyPermissionDenied
                      ? dark
                        ? 'rgba(239,68,68,0.12)'
                        : '#FEF2F2'
                      : dark
                      ? '#1E293B'
                      : '#FFFFFF',
                    border: `1.5px solid ${
                      anyPermissionDenied ? THEME.red + '50' : border
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '10px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: anyPermissionDenied ? THEME.red : textPrimary,
                      }}
                    >
                      {guideLang === 'hi'
                        ? 'डिवाइस चुनें:'
                        : 'Select Your Device:'}
                    </span>

                    <div
                      style={{
                        display: 'inline-flex',
                        padding: '2px',
                        borderRadius: '999px',
                        background: subSurfaceBg,
                        border: `1px solid ${border}`,
                      }}
                    >
                      {[
                        { code: 'en', label: 'English' },
                        { code: 'hi', label: 'हिंदी' },
                      ].map((lng) => {
                        const active = guideLang === lng.code;
                        return (
                          <button
                            key={lng.code}
                            type="button"
                            onClick={() => setGuideLang(lng.code)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '999px',
                              border: 'none',
                              background: active ? '#16A34A' : 'transparent',
                              color: active ? '#FFFFFF' : textSecondary,
                              fontSize: '10px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              fontFamily: THEME.font,
                            }}
                          >
                            {lng.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '6px',
                      marginBottom: '10px',
                    }}
                  >
                    {DEVICE_GUIDE_OPTIONS.map((dev) => {
                      const selected = guideDevice === dev.id;
                      return (
                        <button
                          key={dev.id}
                          type="button"
                          onClick={() => setGuideDevice(dev.id)}
                          style={{
                            padding: '8px 6px',
                            borderRadius: '10px',
                            border: `1.5px solid ${
                              selected ? '#16A34A' : border
                            }`,
                            background: selected
                              ? 'rgba(22, 163, 74, 0.14)'
                              : dark
                              ? '#0F172A'
                              : '#F8FAFC',
                            color: selected ? '#16A34A' : textPrimary,
                            fontSize: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px',
                            fontFamily: THEME.font,
                            textAlign: 'center',
                          }}
                        >
                          <span style={{ fontSize: '14px' }}>{dev.icon}</span>
                          <span>
                            {guideLang === 'hi' ? dev.labelHi : dev.labelEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: textPrimary,
                      marginBottom: '6px',
                    }}
                  >
                    {activeGuideContent.heading}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    {activeGuideContent.steps.map((stepNode, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px',
                          fontSize: '11px',
                          color: textSecondary,
                          lineHeight: 1.5,
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            minWidth: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            background: '#16A34A',
                            color: '#FFFFFF',
                            fontSize: '10px',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginTop: '1px',
                            flexShrink: 0,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span>{stepNode}</span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      marginTop: '8px',
                      paddingTop: '7px',
                      borderTop: `1px dashed ${border}`,
                      fontSize: '10px',
                      color: textMuted,
                      fontWeight: 600,
                      lineHeight: 1.4,
                    }}
                  >
                    💡 {activeGuideContent.note}
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                background: dark ? 'rgba(22, 163, 74, 0.08)' : '#F0FDF4',
                border: '1px solid rgba(22, 163, 74, 0.28)',
                fontSize: '11px',
                color: textSecondary,
                lineHeight: 1.45,
                marginBottom: '16px',
              }}
            >
              {guideLang === 'hi' ? (
                <>
                  <strong>End Session & Reset:</strong> यह आपको साइन-आउट करके
                  ब्राउज़र की पुरानी कैश और कुकीज़ साफ़ कर देगा। डेटाबेस में आपकी
                  अटेंडेंस और लीव रिकॉर्ड <strong>100% सुरक्षित</strong> रहेंगे।
                </>
              ) : (
                <>
                  <strong>End Session & Reset:</strong> Signs you out and clears
                  all local browser cache, cookies, and temporary site storage. Your
                  attendance, check-ins, and leave records in the database are{' '}
                  <strong>100% safe</strong>.
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                disabled={endingSession}
                onClick={() => setShowSessionModal(false)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: endingSession ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                {guideLang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
              <button
                type="button"
                disabled={endingSession}
                onClick={executeFullReset}
                style={{
                  flex: 1.4,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: endingSession
                    ? '#64748B'
                    : 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: endingSession ? 'not-allowed' : 'pointer',
                  boxShadow: endingSession
                    ? 'none'
                    : '0 4px 14px rgba(239,68,68,0.4)',
                  fontFamily: THEME.font,
                }}
              >
                {endingSession
                  ? 'Resetting…'
                  : guideLang === 'hi'
                  ? '🔄 सेशन रीसेट करें'
                  : '🔄 End Session & Reset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHECK-IN MODAL */}
      {showCheckInModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
          }}
          onClick={closeCheckInModal}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.45)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              <h3 style={{ fontSize: '18px', fontWeight: 800, color: textPrimary }}>
                Check In
              </h3>
              <button
                onClick={closeCheckInModal}
                style={{
                  fontSize: '24px',
                  color: textMuted,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  background: 'none',
                  border: 'none',
                  opacity: submitting ? 0.4 : 1,
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                background: surfaceBg,
                borderRadius: THEME.radiusMd,
                padding: '16px',
                marginBottom: '16px',
                border: `1px solid ${border}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '10px',
                }}
              >
                <span style={{ fontSize: '16px' }}>📍</span>
                <span style={{ fontSize: '13px', fontWeight: 700, color: textPrimary }}>
                  Current Location
                </span>
              </div>

              {fetchingLocation ? (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'rgba(22, 163, 74, 0.1)',
                    color: '#15803D',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  ⏳ Getting your location...
                </div>
              ) : locationError && !location ? (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'rgba(239,68,68,0.1)',
                    color: THEME.red,
                    fontSize: '12px',
                    fontWeight: 600,
                    lineHeight: 1.45,
                  }}
                >
                  <div>⚠️ {locationError}</div>
                  {locationPermissionDenied && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isAndroidDevice) {
                          openAndroidChromeSettings();
                        } else {
                          setShowCheckInModal(false);
                          setShowGuidePanel(true);
                          openSessionControlsModal();
                        }
                      }}
                      style={{
                        marginTop: '10px',
                        padding: '7px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        background: THEME.red,
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontFamily: THEME.font,
                      }}
                    >
                      {isAndroidDevice
                        ? 'Open Chrome Settings'
                        : 'How to Enable Location'}
                    </button>
                  )}
                </div>
              ) : location ? (
                <>
                  {hasValidAddress ? (
                    <div
                      style={{
                        padding: '10px 12px',
                        background: dark ? 'rgba(22, 163, 74, 0.1)' : '#F0FDF4',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: textPrimary,
                        wordBreak: 'break-word',
                        border: '1px solid rgba(22, 163, 74, 0.35)',
                        lineHeight: 1.5,
                        fontWeight: 500,
                      }}
                    >
                      📍 {address}
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '10px 12px',
                        background: dark ? 'rgba(245,158,11,0.12)' : '#FEF3C7',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: dark ? '#FDE68A' : '#92400E',
                        wordBreak: 'break-word',
                        border: `1px solid ${THEME.amber}40`,
                        lineHeight: 1.5,
                        fontWeight: 600,
                      }}
                    >
                      ⚠️ {locationError || 'Getting address, please wait...'}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginTop: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '10px',
                        color: textMuted,
                        fontWeight: 500,
                      }}
                    >
                      Lat: {location.lat.toFixed(6)}, Lng: {location.lng.toFixed(6)}
                    </div>

                    {typeof accuracy === 'number' && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '10px',
                          background: accColor + '15',
                          border: `1px solid ${accColor}40`,
                          fontSize: '10px',
                          fontWeight: 800,
                          color: accColor,
                          letterSpacing: '0.3px',
                        }}
                      >
                        🎯 ±{Math.round(accuracy)}m
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'rgba(239,68,68,0.1)',
                    color: THEME.red,
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  ⚠️ Click refresh to get location
                </div>
              )}

              <button
                onClick={getCurrentLocation}
                disabled={fetchingLocation || submitting}
                style={{
                  marginTop: '12px',
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: fetchingLocation || submitting ? 'not-allowed' : 'pointer',
                  opacity: fetchingLocation || submitting ? 0.5 : 1,
                  fontFamily: THEME.font,
                }}
              >
                {fetchingLocation ? '⏳ Fetching...' : '🔄 Refresh Location'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={closeCheckInModal}
                disabled={submitting}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.5 : 1,
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleCheckIn}
                disabled={!canSubmitCheckIn}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: canSubmitCheckIn ? 'pointer' : 'not-allowed',
                  background: canSubmitCheckIn
                    ? 'linear-gradient(135deg, #16A34A, #15803D)'
                    : '#64748B',
                  opacity: canSubmitCheckIn ? 1 : 0.6,
                  fontFamily: THEME.font,
                  boxShadow: canSubmitCheckIn
                    ? '0 4px 14px rgba(22, 163, 74, 0.4)'
                    : 'none',
                }}
              >
                {fetchingLocation
                  ? 'Fetching…'
                  : submitting
                  ? 'Saving…'
                  : !locationFetched || !location
                  ? 'Wait for Location'
                  : !hasValidAddress
                  ? 'Waiting for Address…'
                  : 'Confirm Check In'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AttendanceFormModal
        isOpen={showAttendanceForm}
        onClose={() => {
          setShowAttendanceForm(false);
          setFormRecord(null);
        }}
        mode={formMode}
        record={formRecord}
        location={location}
        address={address}
        onSuccess={handleAttendanceSuccess}
      />

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default Dashboard;