// src/pages/employee/Dashboard.jsx
//
// Vision Earth HRMS — Premium Dashboard
//
// ✅ LIVE fetch — no pre-fetch, no cache
// ✅ Shows GPS accuracy in the modal
// ✅ Check-In BLOCKED until proper address + accuracy ≤ 500m
// ✅ Modal closes INSTANTLY after DB write
// ✅ Any-language address (no filtering)
// ✅ Location logic in ../../utils/locationService
// ✅ ⏻ End Session button — full session wipe (SVG icon, works on all phones)
// ➕ ADDED: Salary Slip quick action

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { formatTime, formatDate, confirmMsg } from '../../utils/helpers';
import { getTodayIST } from '../../utils/timeUtils';
import BottomNavigation from '../../components/BottomNavigation';
import AttendanceFormModal from '../../components/AttendanceFormModal';
import ForgotCheckoutBanner from '../../components/ForgotCheckoutBanner';
import useCheckInOut from '../../hooks/useCheckInOut';
import { getTopQuote, getBottomQuote } from '../../utils/quotes';
import { THEME, isDark } from '../../utils/designTokens';

import {
  getCurrentLocationDetailed,
  isValidAddress,
} from '../../utils/locationService';

export const Dashboard = () => {
  const navigate = useNavigate();
  const { theme, toggleDark } = useTheme();
  const { user, logout } = useAuth();
  const dark = isDark(theme);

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

  const [location, setLocation] = useState(null);
  const [address, setAddress] = useState('');
  const [accuracy, setAccuracy] = useState(null);
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationFetched, setLocationFetched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const topQuote = getTopQuote();
  const bottomQuote = getBottomQuote();

  const pageBg = dark ? THEME.dark.bg : THEME.greenBg;
  const cardBg = dark ? THEME.dark.card : THEME.cardBg;
  const textPrimary = dark ? THEME.dark.text : THEME.text;
  const textSecondary = dark ? THEME.dark.textSecondary : THEME.textSecondary;
  const textMuted = dark ? THEME.dark.textMuted : THEME.textMuted;
  const border = dark ? THEME.dark.border : THEME.border;
  const cardShadow = dark ? THEME.shadowDarkSm : THEME.shadowSm;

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
          total: attData?.length || 0,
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
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;
    if (!hasInitialFetchedRef.current) {
      hasInitialFetchedRef.current = true;
      return;
    }
    fetchDashboardStats();
  }, [isCheckedIn, isCheckedOut]);

  // ============================================
  // LIVE LOCATION FETCH
  // ============================================
  const getCurrentLocation = () => {
    return new Promise(async (resolve) => {
      setFetchingLocation(true);
      setLocationError('');
      setAddress('');
      setLocation(null);
      setAccuracy(null);
      setLocationFetched(false);

      const result = await getCurrentLocationDetailed();

      if (result.error && !result.lat) {
        setLocationError(result.error);
        setFetchingLocation(false);
        resolve({ error: result.error });
        return;
      }

      if (result.lat && result.lng) {
        const loc = { lat: result.lat, lng: result.lng };
        setLocation(loc);
        if (typeof result.accuracy === 'number') {
          setAccuracy(result.accuracy);
        }

        if (isValidAddress(result.address)) {
          setAddress(result.address);
          setLocationFetched(true);
          setFetchingLocation(false);
          setLocationError('');
          resolve({ loc, addr: result.address });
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
  // LOCATION FUNCTIONS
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

  const refreshLocation = async () => {
    await getCurrentLocation();
  };

  // ============================================
  // FAST CHECK-IN
  // ============================================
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

      const { checkIn } = await import('../../services/checkInOutService');
      const result = await checkIn(user?.id, location, address);

      if (result.blocked) {
        setShowCheckInModal(false);
        setLocationFetched(false);
        setLocation(null);
        setAddress('');
        setAccuracy(null);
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
      setLocationFetched(false);
      setLocation(null);
      setAddress('');
      setAccuracy(null);
      setSubmitting(false);

      Promise.allSettled([refetchCheckIn(), fetchDashboardStats()]);
    } catch (err) {
      console.error('Check-in error:', err);
      toast.error(err.message || 'Failed to check in');
      setShowCheckInModal(true);
      setSubmitting(false);
    }
  };

  const handleResolvePending = () => {
    if (!pendingRecord) return;
    openAttendanceForm(pendingRecord, 'forgotten');
  };

  const handleNormalCheckOut = () => {
    if (!todayRecord) return;
    openAttendanceForm(todayRecord, 'normal');
  };

  const handleAttendanceSuccess = async () => {
    await refetchCheckIn();
    fetchDashboardStats();
    setLocationFetched(false);
    setLocation(null);
    setAddress('');
    setAccuracy(null);
  };

  // ============================================
  // END SESSION — clears everything, forces fresh login
  // ============================================
  const handleEndSession = () => {
    confirmMsg(
      'End Session',
      'This will sign you out completely and return to the login screen. Your attendance, check-ins, and leave records are safe. Re-login will prompt for location again if permission is reset in your browser (tap the 🔒 icon in the address bar).',
      async () => {
        try {
          try {
            sessionStorage.clear();
          } catch {
            /* ignore */
          }

          try {
            localStorage.removeItem('ve_login_email');
          } catch {
            /* ignore */
          }

          setLocation(null);
          setAddress('');
          setAccuracy(null);
          setLocationFetched(false);
          setLocationError('');
          setShowCheckInModal(false);
          setShowAttendanceForm(false);
          setFormRecord(null);
          setFormMode('normal');

          if (typeof logout === 'function') {
            await Promise.resolve(logout());
          }
        } catch (err) {
          console.warn('End session error:', err);
        } finally {
          navigate('/login', { replace: true });
        }
      }
    );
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
  let statusSubtext = 'Check in to start your day';
  let statusColor = THEME.red;
  let statusIcon = '⚠️';

  if (isOnLeave) {
    statusText = 'On Approved Leave';
    statusSubtext = `${todayLeave.leave_type || 'Leave'} · ${formatDate(
      todayLeave.leave_start_date
    )} → ${formatDate(todayLeave.leave_end_date)}`;
    statusColor = THEME.blue;
    statusIcon = '📅';
  } else if (hasPendingCheckout) {
    statusText = 'Blocked — Resolve Pending';
    statusSubtext = "Complete yesterday's check-out to continue";
    statusColor = THEME.amber;
    statusIcon = '🚫';
  } else if (isCheckedIn) {
    statusText = 'Checked In';
    statusSubtext = `Since ${formatTime(todayRecord?.check_in_time)}`;
    statusColor = THEME.primary;
    statusIcon = '✓';
  } else if (isCheckedOut) {
    statusText = 'Checked Out';
    statusSubtext = `Out at ${formatTime(todayRecord?.check_out_time)} • ${
      todayRecord?.working_hours || 0
    }h worked`;
    statusColor = THEME.purple;
    statusIcon = '📌';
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

  // ============================================
  // QUICK ACTIONS CONFIG
  // ============================================
  const quickActions = [
    {
      label: 'Attendance',
      path: '/attendance',
      gradient: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
      tint: 'rgba(16, 185, 129, 0.25)',
      accent: '#10B981',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4.5" width="16" height="16" rx="3.5" />
          <path d="M8.5 2.5v4M15.5 2.5v4M4 10h16" />
          <path d="M9 15l2 2 4-4" strokeWidth="2.4" />
        </svg>
      ),
    },
    {
      label: 'Report',
      path: '/report',
      gradient: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
      tint: 'rgba(59, 130, 246, 0.25)',
      accent: '#3B82F6',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20V11" />
          <path d="M10 20V5" />
          <path d="M16 20v-6" />
          <path d="M22 20H2" />
        </svg>
      ),
    },
    {
      label: 'Leave',
      path: '/leave',
      gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
      tint: 'rgba(245, 158, 11, 0.25)',
      accent: '#F59E0B',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M3 10h18M8 2.5v4M16 2.5v4" />
          <circle cx="12" cy="15.5" r="2" fill="#FFFFFF" stroke="none" />
        </svg>
      ),
    },
    {
      label: 'Salary Slip',
      path: '/salary-slip',
      gradient: 'linear-gradient(135deg, #EAB308 0%, #CA8A04 100%)',
      tint: 'rgba(234, 179, 8, 0.25)',
      accent: '#EAB308',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      ),
    },
    {
      label: 'Profile',
      path: '/profile',
      gradient: 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)',
      tint: 'rgba(139, 92, 246, 0.25)',
      accent: '#8B5CF6',
      icon: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
      {/* HEADER CARD */}
      <div style={{ padding: '16px 16px 8px' }}>
        <div
          style={{
            background: dark
              ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
              : 'linear-gradient(135deg, #FFFFFF 0%, #F0FDF4 100%)',
            borderRadius: THEME.radius2xl,
            padding: '22px 20px 20px',
            boxShadow: dark ? THEME.shadowDark : THEME.shadowLg,
            border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : '#E6F5EE'}`,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -60,
              right: -60,
              width: '160px',
              height: '160px',
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(16,185,129,0.15) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: '20px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: THEME.radiusMd,
                  background: dark ? '#0F172A' : '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(16,185,129,0.15)',
                  border: '1px solid #D1FAE5',
                  overflow: 'hidden',
                }}
              >
                <img
                  src="/vision-earth-logo.png"
                  alt="Vision EarthCare"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div
                  style={{
                    fontSize: '16px',
                    fontWeight: 800,
                    color: textPrimary,
                    letterSpacing: '0.5px',
                    lineHeight: 1.1,
                  }}
                >
                  VISION EARTHCARE
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: THEME.primary,
                    letterSpacing: '3px',
                    marginTop: '3px',
                  }}
                >
                  H R M S
                </div>
              </div>
            </div>

            {/* ⏻ End Session (SVG) + Theme toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={handleEndSession}
                title="End session (sign out completely)"
                aria-label="End session and sign out"
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  border: 'none',
                  background: dark
                    ? 'rgba(239,68,68,0.15)'
                    : 'linear-gradient(135deg, #FEE2E2, #FECACA)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(239,68,68,0.25)',
                  padding: 0,
                  lineHeight: 1,
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={THEME.red}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3v9" />
                  <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
                </svg>
              </button>

              <button
                type="button"
                onClick={toggleDark}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  border: 'none',
                  background: dark
                    ? 'rgba(255,255,255,0.08)'
                    : 'linear-gradient(135deg, #FEF3C7, #FDE68A)',
                  fontSize: '16px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(245,158,11,0.2)',
                }}
              >
                {dark ? '☀️' : '🌙'}
              </button>
            </div>
          </div>

          <div
            style={{
              fontSize: '11px',
              color: textMuted,
              letterSpacing: '0.8px',
              fontWeight: 500,
              marginBottom: '18px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            People · Projects · A Greener Tomorrow
          </div>

          <div style={{ marginBottom: '14px', position: 'relative', zIndex: 1 }}>
            <div
              style={{
                fontSize: '13px',
                color: textSecondary,
                fontWeight: 500,
                marginBottom: '4px',
              }}
            >
              Welcome back,
            </div>
            <div
              style={{
                fontSize: '26px',
                fontWeight: 800,
                color: textPrimary,
                lineHeight: 1.1,
                letterSpacing: '-0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {firstName}
              <span style={{ fontSize: '22px' }}>👋</span>
            </div>
          </div>

          <div
            style={{
              padding: '10px 14px',
              background: dark
                ? 'rgba(16,185,129,0.08)'
                : 'linear-gradient(135deg, #ECFDF5, #D1FAE5)',
              borderRadius: '12px',
              border: `1px solid ${dark ? 'rgba(16,185,129,0.2)' : '#A7F3D0'}`,
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <span style={{ fontSize: '14px' }}>💬</span>
            <span
              style={{
                fontSize: '12px',
                fontStyle: 'italic',
                color: dark ? THEME.primaryLight : THEME.primaryDeep,
                fontWeight: 500,
                lineHeight: 1.3,
              }}
            >
              "{topQuote}"
            </span>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              background: dark ? 'rgba(255,255,255,0.05)' : '#FFFFFF',
              borderRadius: '20px',
              border: `1px solid ${
                dark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'
              }`,
              position: 'relative',
              zIndex: 1,
              boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
            }}
          >
            <span style={{ fontSize: '11px' }}>📅</span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: dark ? '#CBD5E1' : THEME.text,
                letterSpacing: '0.2px',
              }}
            >
              {todayDate}
            </span>
          </div>
        </div>
      </div>

      {/* FORGOT BANNER */}
      {hasPendingCheckout && !isOnLeave && (
        <div style={{ padding: '0 16px' }}>
          <ForgotCheckoutBanner
            record={pendingRecord}
            onResolve={handleResolvePending}
          />
        </div>
      )}

      {/* STATUS CARD - PREMIUM REDESIGN */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            padding: '20px 22px',
            background: isCheckedIn
              ? dark
                ? 'linear-gradient(135deg, #047857 0%, #064E3B 100%)'
                : 'linear-gradient(135deg, #10B981 0%, #047857 100%)'
              : isOnLeave
              ? dark
                ? 'linear-gradient(135deg, #1E40AF 0%, #1E3A8A 100%)'
                : 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)'
              : dark
              ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
              : 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 100%)',
            borderRadius: '24px',
            border: isCheckedIn || isOnLeave
              ? 'none'
              : `1px solid ${dark ? 'rgba(255,255,255,0.05)' : THEME.border}`,
            boxShadow: isCheckedIn
              ? '0 10px 30px rgba(16,185,129,0.35)'
              : isOnLeave
              ? '0 10px 30px rgba(59,130,246,0.35)'
              : dark
              ? '0 4px 20px rgba(0,0,0,0.3)'
              : '0 4px 20px rgba(0,0,0,0.05)',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Frosted Icon Circle */}
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background:
                isCheckedIn || isOnLeave
                  ? 'rgba(255,255,255,0.2)'
                  : statusColor + '15',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '26px',
              flexShrink: 0,
              color: isCheckedIn || isOnLeave ? '#FFFFFF' : statusColor,
              fontWeight: 900,
              backdropFilter: isCheckedIn || isOnLeave ? 'blur(4px)' : 'none',
            }}
          >
            {statusIcon}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Uppercase Mini Label */}
            <div
              style={{
                fontSize: '11px',
                color: isCheckedIn || isOnLeave
                  ? 'rgba(255,255,255,0.8)'
                  : textSecondary,
                marginBottom: '2px',
                fontWeight: 700,
                letterSpacing: '1px',
                textTransform: 'uppercase',
              }}
            >
              {isOnLeave
                ? 'Status'
                : isCheckedIn
                ? 'You Are'
                : hasPendingCheckout
                ? 'Action Required'
                : isCheckedOut
                ? 'Today'
                : 'Status'}
            </div>

            {/* Bold Main Text */}
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: isCheckedIn || isOnLeave ? '#FFFFFF' : textPrimary,
                lineHeight: 1.1,
                letterSpacing: '-0.5px',
              }}
            >
              {statusText}
            </div>

            {/* Subtext */}
            <div
              style={{
                fontSize: '13px',
                color: isCheckedIn || isOnLeave
                  ? 'rgba(255,255,255,0.9)'
                  : textSecondary,
                marginTop: '4px',
                fontWeight: 600,
              }}
            >
              {statusSubtext}
            </div>
          </div>

          {/* CHECK IN BUTTON */}
          {!isOnLeave &&
            !hasPendingCheckout &&
            !isCheckedIn &&
            !isCheckedOut && (
              <button
                onClick={openCheckInModal}
                style={{
                  padding: '12px 22px',
                  borderRadius: '16px',
                  border: 'none',
                  background:
                    'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: 'pointer',
                  boxShadow: '0 6px 16px rgba(16,185,129,0.4)',
                  whiteSpace: 'nowrap',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                Check In
              </button>
            )}

          {/* CHECK OUT BUTTON (Premium Red) */}
          {!isOnLeave && isCheckedIn && (
            <button
              onClick={handleNormalCheckOut}
              style={{
                padding: '12px 22px',
                borderRadius: '16px',
                border: 'none',
                background:
                  'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(239,68,68,0.4)',
                whiteSpace: 'nowrap',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
              }}
            >
              Check Out
            </button>
          )}

          {/* VIEW LEAVE BUTTON */}
          {isOnLeave && (
            <button
              onClick={() => navigate('/leave')}
              style={{
                padding: '10px 18px',
                borderRadius: '20px',
                border: '1px solid rgba(255,255,255,0.3)',
                background: 'rgba(255,255,255,0.15)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
              }}
            >
              View Leave →
            </button>
          )}

          {/* DONE BADGE */}
          {!isOnLeave && isCheckedOut && (
            <div
              style={{
                padding: '10px 18px',
                borderRadius: '20px',
                background: 'rgba(139,92,246,0.2)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '13px',
                whiteSpace: 'nowrap',
              }}
            >
              ✅ Done
            </div>
          )}
        </div>
      </div>

      {/* ON-LEAVE INFO BANNER */}
      {isOnLeave && (
        <div style={{ padding: '0 16px 16px' }}>
          <div
            style={{
              padding: '14px 16px',
              background: dark
                ? 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(37,99,235,0.08))'
                : 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
              borderRadius: THEME.radiusLg,
              border: `1px solid ${dark ? 'rgba(59,130,246,0.3)' : '#BFDBFE'}`,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'rgba(59,130,246,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '16px',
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
                    ? 'rgba(59,130,246,0.25)'
                    : 'rgba(59,130,246,0.15)',
                  color: dark ? '#DBEAFE' : '#1E40AF',
                  fontWeight: 800,
                  fontSize: '11px',
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                Go to Leave Page →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK ACTIONS (3-COLUMN LAYOUT) */}
      <div style={{ padding: '0 16px 16px' }}>
        <h3
          style={{
            fontSize: '15px',
            fontWeight: 800,
            color: textPrimary,
            marginBottom: '12px',
            letterSpacing: '-0.2px',
          }}
        >
          Quick Actions
        </h3>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '12px',
          }}
        >
          {quickActions.map((action, idx) => (
            <button
              key={idx}
              onClick={() => navigate(action.path)}
              aria-label={action.label}
              style={{
                background: cardBg,
                border: `1px solid ${border}`,
                borderRadius: '16px',
                padding: '16px 8px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
                boxShadow: cardShadow,
                fontFamily: THEME.font,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                minWidth: 0,
                width: '100%',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = dark
                  ? '0 8px 20px rgba(0,0,0,0.35)'
                  : '0 8px 20px rgba(15,23,42,0.08)';
                e.currentTarget.style.borderColor = action.accent + '40';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = cardShadow;
                e.currentTarget.style.borderColor = border;
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '14px',
                  background: action.gradient,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: dark
                    ? '0 4px 10px rgba(0,0,0,0.3)'
                    : `0 4px 10px ${action.tint}`,
                  flexShrink: 0,
                }}
              >
                {action.icon}
              </div>

              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: dark ? '#E2E8F0' : THEME.text,
                  letterSpacing: '0.2px',
                  textTransform: 'uppercase',
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  width: '100%',
                  padding: '0 2px',
                  textAlign: 'center',
                }}
              >
                {action.label}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* THIS MONTH STATS */}
      <div style={{ padding: '0 16px 16px' }}>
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
              fontSize: '15px',
              fontWeight: 800,
              color: textPrimary,
              letterSpacing: '-0.2px',
            }}
          >
            This Month
          </h3>
          <button
            onClick={() => navigate('/report')}
            style={{
              background: 'none',
              border: 'none',
              color: THEME.primary,
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: THEME.font,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            View All →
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
            { value: dashboardData?.present || 0, label: 'Present', color: THEME.primary, accent: THEME.primary },
            { value: dashboardData?.delayed || 0, label: 'Delayed', color: THEME.amber, accent: THEME.amber },
            { value: dashboardData?.beyondDelay || 0, label: 'Beyond', color: THEME.red, accent: THEME.red },
            { value: dashboardData?.leave || 0, label: 'Leave', color: THEME.blue, accent: THEME.blue },
            { value: dashboardData?.absent || 0, label: 'Absent', color: THEME.red, accent: THEME.red },
            { value: forgottenCount || 0, label: 'Forgot', color: THEME.orange, accent: THEME.orange },
          ].map((stat, idx) => (
            <div
              key={idx}
              style={{
                background: dark
                  ? `linear-gradient(145deg, ${stat.accent}15 0%, #1E293B 60%)`
                  : `linear-gradient(145deg, ${stat.accent}10 0%, #FFFFFF 60%)`,
                borderRadius: THEME.radiusMd,
                padding: '18px 10px 16px',
                textAlign: 'center',
                border: `1px solid ${dark ? 'rgba(255,255,255,0.05)' : stat.accent + '25'}`,
                boxShadow: dark
                  ? '0 4px 12px rgba(0,0,0,0.25)'
                  : `0 4px 12px ${stat.accent}10`,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '3px',
                  background: `linear-gradient(90deg, ${stat.accent}, ${stat.accent}80)`,
                  opacity: 0.9,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: stat.accent,
                  boxShadow: `0 0 8px ${stat.accent}80`,
                }}
              />
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: 900,
                  color: stat.color,
                  lineHeight: 1,
                  marginBottom: '8px',
                  letterSpacing: '-1px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </div>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.7px',
                }}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* BOTTOM QUOTE */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            padding: '16px 18px',
            background: dark
              ? 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(5,150,105,0.05))'
              : 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
            borderRadius: THEME.radiusLg,
            border: `1px solid ${dark ? 'rgba(16,185,129,0.2)' : '#A7F3D0'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'rgba(16,185,129,0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px',
              flexShrink: 0,
            }}
          >
            🌿
          </div>
          <span
            style={{
              fontSize: '12px',
              fontStyle: 'italic',
              color: dark ? THEME.primaryLight : THEME.primaryDeep,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            "{bottomQuote}"
          </span>
        </div>
      </div>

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
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
          }}
          onClick={() => {
            if (submitting) return;
            setShowCheckInModal(false);
            setLocationFetched(false);
            setLocation(null);
            setAddress('');
            setAccuracy(null);
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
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
                onClick={() => {
                  if (submitting) return;
                  setShowCheckInModal(false);
                  setLocationFetched(false);
                  setLocation(null);
                  setAddress('');
                  setAccuracy(null);
                }}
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
                background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC',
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
                    background: 'rgba(16,185,129,0.1)',
                    color: THEME.primaryDark,
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  ⏳ Getting your location...
                </div>
              ) : locationError && !location ? (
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
                  ⚠️ {locationError}
                </div>
              ) : location ? (
                <>
                  {hasValidAddress ? (
                    <div
                      style={{
                        padding: '10px 12px',
                        background: dark ? 'rgba(16,185,129,0.08)' : '#ECFDF5',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: textPrimary,
                        wordBreak: 'break-word',
                        border: `1px solid ${THEME.primary}40`,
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
                onClick={refreshLocation}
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
                onClick={() => {
                  if (submitting) return;
                  setShowCheckInModal(false);
                  setLocationFetched(false);
                  setLocation(null);
                  setAddress('');
                  setAccuracy(null);
                }}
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
                    ? `linear-gradient(135deg, ${THEME.primary}, ${THEME.primaryDark})`
                    : '#94A3B8',
                  opacity: canSubmitCheckIn ? 1 : 0.6,
                  fontFamily: THEME.font,
                  boxShadow: canSubmitCheckIn
                    ? '0 4px 14px rgba(16,185,129,0.4)'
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