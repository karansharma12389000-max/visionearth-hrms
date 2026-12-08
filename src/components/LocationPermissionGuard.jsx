// src/components/LocationPermissionGuard.jsx
//
// Vision Earth HRMS — Android / iOS / Desktop GPS Permission Guard
//
// ✅ Detects in-app browsers (WhatsApp, Facebook, Instagram, WebView) and escapes into real Android Chrome
// ✅ Triggers the native OS "Allow Location" popup on a single tap
// ✅ Shows a crystal-clear visual address-bar guide (no broken intent://settings links) when blocked
// ✅ Auto-unlocks the instant Location is turned ON without requiring a manual page reload

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../context/ThemeContext';
import { THEME, isDark } from '../utils/designTokens';

const ChromeTuneBadge = () => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '22px',
      height: '22px',
      borderRadius: '50%',
      background: '#1E293B',
      verticalAlign: 'middle',
      margin: '0 4px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
    }}
    aria-label="Chrome site settings icon"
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

export const LocationPermissionGuard = ({ onLocationReady, children }) => {
  const { theme } = useTheme();
  const dark = isDark(theme);

  const [status, setStatus] = useState('checking'); // 'checking' | 'granted' | 'prompt' | 'denied'
  const [requesting, setRequesting] = useState(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isDesktop = !isAndroid && !isIOS;
  const isInAppBrowser =
    isAndroid &&
    (/wv\)|WebView|FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger/i.test(ua) ||
      !/Chrome\//i.test(ua));

  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F0FDF4';
  const textPrimary = dark ? '#F8FAFC' : '#14532D';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const border = dark ? 'rgba(134, 239, 172, 0.25)' : '#BBF7D0';

  const requestLocation = useCallback(
    (manualClick = false) => {
      if (!navigator.geolocation) {
        setStatus('denied');
        return;
      }

      setRequesting(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setRequesting(false);
          setStatus('granted');
          if (manualClick) {
            toast.success('Location enabled!');
          }
          onLocationReady?.(pos.coords);
        },
        (err) => {
          setRequesting(false);
          if (err.code === err.PERMISSION_DENIED) {
            setStatus('denied');
            if (manualClick) {
              toast.error(
                isInAppBrowser
                  ? 'Tap "Open in Google Chrome" below first.'
                  : 'Still blocked — tap the icon next to the website link at the top and set Location to Allow.'
              );
            }
          } else {
            setStatus('prompt');
            if (manualClick) {
              toast.error('Please turn ON your phone GPS from the top quick panel and try again.');
            }
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    },
    [onLocationReady, isInAppBrowser]
  );

  useEffect(() => {
    let permissionStatus = null;
    let isMounted = true;

    const checkNow = () => {
      if (!navigator.permissions?.query) return;
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (!isMounted) return;
          permissionStatus = res;
          setStatus(res.state);

          if (res.state === 'granted') {
            requestLocation(false);
          }

          res.onchange = () => {
            if (!isMounted) return;
            setStatus(res.state);
            if (res.state === 'granted') {
              requestLocation(false);
            }
          };
        })
        .catch(() => {
          if (isMounted) setStatus('prompt');
        });
    };

    if (navigator.permissions && navigator.permissions.query) {
      checkNow();
    } else {
      setStatus('prompt');
    }

    const onReturnToTab = () => {
      if (document.visibilityState === 'visible') {
        checkNow();
      }
    };

    window.addEventListener('focus', checkNow);
    document.addEventListener('visibilitychange', onReturnToTab);

    return () => {
      isMounted = false;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
      window.removeEventListener('focus', checkNow);
      document.removeEventListener('visibilitychange', onReturnToTab);
    };
  }, [requestLocation]);

  // Breaks out of WhatsApp / in-app WebView into real Google Chrome on Android
  const getOpenInRealChromeHref = () => {
    if (typeof window === 'undefined') return '#';
    const currentUrl = window.location.href;
    const withoutScheme = currentUrl.replace(/^https?:\/\//i, '');
    const scheme = window.location.protocol.replace(':', '') || 'https';
    return `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
      currentUrl
    )};end`;
  };

  if (status === 'granted' || status === 'checking') {
    return children;
  }

  return (
    <div
      style={{
        padding: '22px 18px',
        borderRadius: '22px',
        background: cardBg,
        border: `1.5px solid ${border}`,
        boxShadow: dark
          ? '0 12px 32px rgba(2, 6, 23, 0.55)'
          : '0 10px 28px rgba(22, 101, 52, 0.11)',
        textAlign: 'center',
        maxWidth: '440px',
        margin: '0 auto',
        fontFamily: THEME.font,
      }}
    >
      <div style={{ fontSize: '40px', marginBottom: '8px' }}>
        {status === 'denied' ? '🚫📍' : '📍'}
      </div>

      <h3
        style={{
          margin: '0 0 6px',
          fontSize: '17px',
          fontWeight: 900,
          color: textPrimary,
        }}
      >
        {isInAppBrowser
          ? 'Open in Google Chrome'
          : status === 'denied'
          ? 'Location Access is Blocked'
          : 'Allow Location for Attendance'}
      </h3>

      <p
        style={{
          margin: '0 0 14px',
          fontSize: '12.5px',
          color: textSecondary,
          lineHeight: 1.45,
          fontWeight: 500,
        }}
      >
        {isInAppBrowser
          ? 'WhatsApp / in-app browsers block GPS. Open this page in Google Chrome to check in:'
          : status === 'denied'
          ? 'Chrome blocks websites from opening Settings automatically. Turn Location ON in 2 taps:'
          : 'Tap below and press "Allow" when your phone asks.'}
      </p>

      {/* If opened inside WhatsApp / In-App Browser on Android */}
      {isInAppBrowser && (
        <a
          href={getOpenInRealChromeHref()}
          style={{
            display: 'block',
            width: '100%',
            padding: '14px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
            color: '#FFFFFF',
            fontSize: '14.5px',
            fontWeight: 800,
            textDecoration: 'none',
            boxShadow: '0 6px 18px rgba(22, 163, 74, 0.32)',
            marginBottom: '10px',
            boxSizing: 'border-box',
          }}
        >
          🌐 Open in Google Chrome
        </a>
      )}

      {status !== 'denied' && !isInAppBrowser ? (
        <button
          type="button"
          onClick={() => requestLocation(true)}
          disabled={requesting}
          style={{
            width: '100%',
            padding: '14px',
            borderRadius: '14px',
            border: 'none',
            background: requesting
              ? '#64748B'
              : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
            color: '#FFFFFF',
            fontSize: '15px',
            fontWeight: 800,
            cursor: requesting ? 'wait' : 'pointer',
            boxShadow: '0 6px 18px rgba(22, 163, 74, 0.32)',
            fontFamily: THEME.font,
          }}
        >
          {requesting ? '⏳ Requesting GPS...' : '📍 Allow Location Now'}
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {isAndroid && !isInAppBrowser && (
            <div
              style={{
                padding: '12px',
                borderRadius: '14px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                fontSize: '12.5px',
                fontWeight: 700,
                color: textPrimary,
                lineHeight: 1.55,
                textAlign: 'left',
              }}
            >
              <div>
                1. Tap <ChromeTuneBadge /> (or <strong>⋮ → ⓘ</strong>) at the top bar
              </div>
              <div>
                2. Tap <strong>Permissions → Location → Allow</strong>
              </div>
            </div>
          )}

          {isIOS && (
            <div
              style={{
                padding: '12px',
                borderRadius: '14px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                fontSize: '12.5px',
                fontWeight: 700,
                color: textPrimary,
                lineHeight: 1.55,
                textAlign: 'left',
              }}
            >
              <div>
                1. Tap <strong>AA</strong> or <strong>⚙️</strong> in Safari's address bar
              </div>
              <div>
                2. Tap <strong>Website Settings → Location → Allow</strong>
              </div>
            </div>
          )}

          {isDesktop && (
            <div
              style={{
                padding: '12px',
                borderRadius: '14px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                fontSize: '12.5px',
                fontWeight: 700,
                color: textPrimary,
                lineHeight: 1.55,
                textAlign: 'left',
              }}
            >
              <div>
                1. Click <ChromeTuneBadge /> on the left of the top address bar
              </div>
              <div>
                2. Switch <strong>Location</strong> to <strong>Allow</strong>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => requestLocation(true)}
            disabled={requesting}
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: '14px',
              border: 'none',
              background: requesting
                ? '#64748B'
                : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 800,
              cursor: requesting ? 'wait' : 'pointer',
              boxShadow: '0 6px 18px rgba(22, 163, 74, 0.3)',
              fontFamily: THEME.font,
            }}
          >
            {requesting ? '⏳ Checking...' : '🔄 I Turned It On — Check Again'}
          </button>
        </div>
      )}
    </div>
  );
};

export default LocationPermissionGuard;