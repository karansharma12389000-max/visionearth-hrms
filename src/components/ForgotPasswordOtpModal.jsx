// src/components/ForgotPasswordOtpModal.jsx
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../context/ThemeContext';
import { THEME, isDark } from '../utils/designTokens';
import {
  sendPasswordResetOtp,
  verifyPasswordResetOtp,
  completePasswordReset,
} from '../services/otpResetService';

export const ForgotPasswordOtpModal = ({
  isOpen,
  onClose,
  initialEmail = '',
  onPasswordUpdated,
}) => {
  const { theme } = useTheme();
  const dark = isDark(theme);

  // 1 = Enter Email, 2 = Enter & Verify 6-Digit OTP, 3 = Set New Password
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F8FAFC';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.08)';

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setEmail(initialEmail || '');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPass(false);
      setBusy(false);
      setCooldown(0);
    }
  }, [isOpen, initialEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  // STEP 1: Send 6-digit OTP
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean) {
      toast.error('Please enter your registered email address');
      return;
    }

    try {
      setBusy(true);
      await sendPasswordResetOtp(clean);
      toast.success(`6-digit OTP sent to ${clean}`);
      setOtp('');
      setStep(2);
      setCooldown(45);
    } catch (err) {
      toast.error(err.message || 'Could not send OTP');
    } finally {
      setBusy(false);
    }
  };

  // STEP 2: Verify 6-digit OTP FIRST before showing New Password fields
  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      toast.error('Please enter the 6-digit OTP sent to your email');
      return;
    }

    try {
      setBusy(true);
      await verifyPasswordResetOtp({ email: cleanEmail, otp: cleanOtp });
      toast.success('OTP verified! Now set your new password.');
      setStep(3);
    } catch (err) {
      toast.error(err.message || 'Invalid or expired OTP');
    } finally {
      setBusy(false);
    }
  };

  // STEP 3: Save New Password (disables old password immediately)
  const handleResetPassword = async (e) => {
    e?.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    try {
      setBusy(true);
      await completePasswordReset({
        email: cleanEmail,
        otp: cleanOtp,
        newPassword,
      });
      toast.success('Password updated! Please sign in with your new password.');
      onPasswordUpdated?.(cleanEmail);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to update password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={() => !busy && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(6px)',
        zIndex: 2500,
        fontFamily: THEME.font,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: cardBg,
          borderRadius: THEME.radiusXl,
          padding: '24px',
          maxWidth: '410px',
          width: '100%',
          border: `1px solid ${border}`,
          boxShadow: '0 24px 60px rgba(2, 6, 23, 0.55)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: 900,
              color: textPrimary,
            }}
          >
            {step === 1
              ? '🔐 Forgot Password'
              : step === 2
              ? '📩 Verify 6-Digit OTP'
              : '🔑 Set New Password'}
          </h3>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              color: textMuted,
              cursor: busy ? 'not-allowed' : 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {/* 3-Step Progress Pill Indicator */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '6px',
            marginBottom: '16px',
          }}
        >
          {[
            { num: 1, label: '1. Email' },
            { num: 2, label: '2. Verify OTP' },
            { num: 3, label: '3. New Password' },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <div
                key={item.num}
                style={{
                  padding: '6px 4px',
                  borderRadius: '8px',
                  textAlign: 'center',
                  fontSize: '10px',
                  fontWeight: 800,
                  background: done
                    ? 'rgba(22, 163, 74, 0.16)'
                    : active
                    ? '#16A34A'
                    : surfaceBg,
                  color: done
                    ? '#16A34A'
                    : active
                    ? '#FFFFFF'
                    : textMuted,
                  border: `1px solid ${
                    done || active ? '#16A34A' : border
                  }`,
                }}
              >
                {done ? `✓ ${item.label.slice(3)}` : item.label}
              </div>
            );
          })}
        </div>

        {/* ============================================
            STEP 1: ENTER REGISTERED EMAIL
           ============================================ */}
        {step === 1 && (
          <form onSubmit={handleSendOtp}>
            <p
              style={{
                margin: '0 0 16px',
                fontSize: '12.5px',
                color: textSecondary,
                lineHeight: 1.5,
              }}
            >
              Enter your registered email address. We will send a 6-digit
              One-Time Password (OTP) to verify your account.
            </p>

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 800,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Registered Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@visionearthcare.com"
              required
              autoFocus
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13.5px',
                fontWeight: 600,
                outline: 'none',
                boxSizing: 'border-box',
                marginBottom: '16px',
                fontFamily: THEME.font,
              }}
            />

            <button
              type="submit"
              disabled={busy}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: busy
                  ? '#64748B'
                  : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 800,
                cursor: busy ? 'wait' : 'pointer',
                boxShadow: busy
                  ? 'none'
                  : '0 6px 18px rgba(22, 163, 74, 0.32)',
                fontFamily: THEME.font,
              }}
            >
              {busy ? '⏳ Sending OTP...' : 'Send 6-Digit OTP →'}
            </button>
          </form>
        )}

        {/* ============================================
            STEP 2: ENTER & VERIFY 6-DIGIT OTP FIRST
           ============================================ */}
        {step === 2 && (
          <form onSubmit={handleVerifyOtp}>
            <p
              style={{
                margin: '0 0 14px',
                fontSize: '12.5px',
                color: textSecondary,
                lineHeight: 1.5,
              }}
            >
              Enter the 6-digit OTP sent to <strong>{email}</strong> to unlock
              password reset:
            </p>

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 800,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              6-Digit OTP Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              required
              autoFocus
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: THEME.radiusMd,
                border: `1.5px solid #16A34A`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '22px',
                fontWeight: 900,
                letterSpacing: '8px',
                textAlign: 'center',
                outline: 'none',
                boxSizing: 'border-box',
                marginBottom: '16px',
                fontFamily: THEME.font,
              }}
            />

            <button
              type="submit"
              disabled={busy || otp.trim().length !== 6}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background:
                  busy || otp.trim().length !== 6
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 800,
                cursor:
                  busy || otp.trim().length !== 6 ? 'not-allowed' : 'pointer',
                boxShadow:
                  busy || otp.trim().length !== 6
                    ? 'none'
                    : '0 6px 18px rgba(22, 163, 74, 0.32)',
                fontFamily: THEME.font,
              }}
            >
              {busy ? '⏳ Verifying OTP...' : 'Verify OTP →'}
            </button>

            <div
              style={{
                marginTop: '14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '11.5px',
              }}
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOtp('');
                  setStep(1);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: textMuted,
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  fontFamily: THEME.font,
                }}
              >
                ← Change Email
              </button>

              <button
                type="button"
                disabled={busy || cooldown > 0}
                onClick={handleSendOtp}
                style={{
                  background: 'none',
                  border: 'none',
                  color: cooldown > 0 ? textMuted : '#16A34A',
                  fontWeight: 800,
                  cursor: busy || cooldown > 0 ? 'not-allowed' : 'pointer',
                  padding: 0,
                  fontFamily: THEME.font,
                }}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {/* ============================================
            STEP 3: SET NEW PASSWORD (ONLY AFTER OTP VERIFIED)
           ============================================ */}
        {step === 3 && (
          <form onSubmit={handleResetPassword}>
            <div
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                background: dark ? 'rgba(22, 163, 74, 0.14)' : '#F0FDF4',
                border: '1px solid rgba(22, 163, 74, 0.35)',
                color: '#16A34A',
                fontSize: '11.5px',
                fontWeight: 800,
                marginBottom: '14px',
              }}
            >
              ✅ OTP Verified for {email}
            </div>

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 800,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '5px',
              }}
            >
              New Password
            </label>
            <div style={{ position: 'relative', marginBottom: '12px' }}>
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                required
                autoFocus
                style={{
                  width: '100%',
                  padding: '12px 42px 12px 14px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: surfaceBg,
                  color: textPrimary,
                  fontSize: '13.5px',
                  fontWeight: 600,
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: THEME.font,
                }}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 800,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '5px',
              }}
            >
              Confirm New Password
            </label>
            <input
              type={showPass ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              required
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13.5px',
                fontWeight: 600,
                outline: 'none',
                boxSizing: 'border-box',
                marginBottom: '16px',
                fontFamily: THEME.font,
              }}
            />

            <button
              type="submit"
              disabled={busy}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: busy
                  ? '#64748B'
                  : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 800,
                cursor: busy ? 'wait' : 'pointer',
                boxShadow: busy
                  ? 'none'
                  : '0 6px 18px rgba(22, 163, 74, 0.32)',
                fontFamily: THEME.font,
              }}
            >
              {busy ? '⏳ Updating Password...' : 'Save New Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordOtpModal;