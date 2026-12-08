// src/components/LocationPermissionGuard.jsx
//
// Vision Earth HRMS — Automatic GPS Permission & Recovery Guard
//
// ✅ Silently checks GPS permission state via navigator.permissions.query
// ✅ Triggers the phone's native "Allow Location" popup on a single tap
// ✅ Detects permanent blocks ('denied') and gives Android users a 1-tap jump to Chrome App Settings
// ✅ Auto-unlocks the moment the user turns Location ON without needing a page refresh

import React, { useState, useEffect, useCallback } from 'react';
import { useTheme } from '../context/ThemeContext';
import { THEME, isDark } from '../utils/designTokens';

export const LocationPermissionGuard = ({ onLocationReady, children }) => {
  const { theme } = useTheme();
  const dark = isDark(theme);

  // 'checking' | 'granted' | 'prompt' | 'denied'
  const [status, setStatus] = useState('checking');
  const [requesting, setRequesting] = useState(false);

  const isAndroid = /Android/i.test(navigator.userAgent);
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F0FDF4';
  const textPrimary = dark ? '#F8FAFC' : '#14532D';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const border = dark ? 'rgba(134, 239, 172, 0.25)' : '#BBF7D0';

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setStatus('denied');
      return;
    }

    setRequesting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRequesting(false);
        setStatus('granted');
        onLocationReady?.(pos.coords);
      },
      (err) => {
        setRequesting(false);
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
        } else {
          // Timeout or temporary signal loss — allow user to retry
          setStatus('prompt');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [onLocationReady]);

  useEffect(() => {
    let permissionStatus = null;
    let isMounted = true;

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (!isMounted) return;
          permissionStatus = res;
          setStatus(res.state); // 'granted' | 'prompt' | 'denied'

          if (res.state === 'granted') {
            requestLocation();
          }

          res.onchange = () => {
            if (!isMounted) return;
            setStatus(res.state);
            if (res.state === 'granted') {
              requestLocation();
            }
          };
        })
        .catch(() => {
          if (isMounted) setStatus('prompt');
        });
    } else {
      setStatus('prompt');
    }

    return () => {
      isMounted = false;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, [requestLocation]);

  // Android Intent shortcut: opens Chrome's Android App Info screen directly
  const openAndroidChromeSettings = () => {
    window.location.href =
      'intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:com.android.chrome;end';
  };

  // While checking initial permission state, render children smoothly without flicker
  if (status === 'granted' || status === 'checking') {
    return children;
  }

  return (
    <div
      style={{
        padding: '24px 18px',
        borderRadius: '22px',
        background: cardBg,
        border: `1.5px solid ${border}`,
        boxShadow: dark
          ? '0 12px 32px rgba(2, 6, 23, 0.55)'
          : '0 10px 28px rgba(22, 101, 52, 0.11)',
        textAlign: 'center',
        maxWidth: '440px',
        margin: '16px auto',
        fontFamily: THEME.font,
      }}
    >
      <div style={{ fontSize: '44px', marginBottom: '10px' }}>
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
        {status === 'denied'
          ? 'Location Access is Blocked'
          : 'Allow Location for Attendance'}
      </h3>

      <p
        style={{
          margin: '0 0 18px',
          fontSize: '13px',
          color: textSecondary,
          lineHeight: 1.45,
          fontWeight: 500,
        }}
      >
        {status === 'denied'
          ? 'Your browser blocked GPS for Vision Earth HRMS. Tap the green button below to turn Location ON.'
          : 'Tap below and press "Allow" on the popup to enable check-in.'}
      </p>

      {status !== 'denied' ? (
        <button
          type="button"
          onClick={requestLocation}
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
          {isAndroid && (
            <button
              type="button"
              onClick={openAndroidChromeSettings}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '14px',
                border: 'none',
                background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(22, 163, 74, 0.32)',
                fontFamily: THEME.font,
              }}
            >
              ⚙️ Open Chrome Settings (Tap Permissions → Location)
            </button>
          )}

          {isIOS && (
            <div
              style={{
                padding: '12px',
                borderRadius: '12px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                fontSize: '12.5px',
                fontWeight: 700,
                color: textPrimary,
                lineHeight: 1.45,
              }}
            >
              Tap <strong>AA</strong> or the <strong>Lock / Settings icon</strong> in your Safari address bar →{' '}
              <strong>Website Settings → Location → Allow</strong>
            </div>
          )}

          <button
            type="button"
            onClick={requestLocation}
            disabled={requesting}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '14px',
              border: '1.5px solid #16A34A',
              background: 'transparent',
              color: dark ? '#4ADE80' : '#15803D',
              fontSize: '13.5px',
              fontWeight: 800,
              cursor: requesting ? 'wait' : 'pointer',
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