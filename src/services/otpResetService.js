// src/services/otpResetService.js
import { supabase } from './supabase';

const extractFunctionError = async (error, fallbackMsg) => {
  try {
    if (error?.context) {
      if (typeof error.context.clone === 'function') {
        const cloned = error.context.clone();
        const text = await cloned.text();
        if (text) {
          try {
            const parsed = JSON.parse(text);
            if (parsed?.error) return parsed.error;
            if (parsed?.message) return parsed.message;
          } catch {
            return text;
          }
        }
      } else if (typeof error.context.json === 'function') {
        const parsed = await error.context.json();
        if (parsed?.error) return parsed.error;
        if (parsed?.message) return parsed.message;
      }
    }
  } catch {
    /* ignore */
  }
  return error?.message || fallbackMsg;
};

export const sendPasswordResetOtp = async (email) => {
  const { data, error } = await supabase.functions.invoke('send-reset-otp', {
    body: {
      action: 'send',
      email: String(email || '').trim().toLowerCase(),
    },
  });

  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to send OTP email'));
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data;
};

export const verifyPasswordResetOtp = async ({ email, otp }) => {
  const { data, error } = await supabase.functions.invoke('send-reset-otp', {
    body: {
      action: 'verify_otp',
      email: String(email || '').trim().toLowerCase(),
      otp: String(otp || '').trim(),
    },
  });

  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to verify OTP'));
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data;
};

export const completePasswordReset = async ({ email, otp, newPassword }) => {
  const { data, error } = await supabase.functions.invoke('send-reset-otp', {
    body: {
      action: 'reset_password',
      email: String(email || '').trim().toLowerCase(),
      otp: String(otp || '').trim(),
      newPassword,
    },
  });

  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to update password'));
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  return data;
};