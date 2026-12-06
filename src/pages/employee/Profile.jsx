// src/pages/employee/Profile.jsx
//
// Vision Earth HRMS — Executive Profile Page
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ Modals rendered via Portal → never blink
// ✅ Live data fetch (mount + focus + 30s + Realtime)
// ✅ No re-render loop (fetch does NOT touch AuthContext)
// ✅ AuthContext synced ONLY when user saves their own edit

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { changePassword } from '../../services/api';
import { confirmMsg } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

const emptyEditData = () => ({
  name: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  emergency_contact: '',
});

const emptyPasswordData = () => ({
  current: '',
  new: '',
  confirm: '',
});

export const Profile = () => {
  const navigate = useNavigate();
  const { theme, toggleDark } = useTheme();
  const { user, logout, isAdmin, updateUser } = useAuth();
  const dark = isDark(theme);

  // ============================================
  // STATE
  // ============================================
  const [liveProfile, setLiveProfile] = useState(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [passwordData, setPasswordData] = useState(emptyPasswordData);
  const [loading, setLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState(emptyEditData);
  const [editLoading, setEditLoading] = useState(false);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ============================================
  // HARMONIZED SLATE/NAVY & BOTANICAL THEME
  // ============================================
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  // ============================================
  // IDENTITY
  // ============================================
  const isDemoUser = String(user?.id || '').startsWith('demo-');
  const identityColumn = isDemoUser ? 'email' : 'id';
  const identityValue = isDemoUser ? user?.email : user?.id;

  const source = liveProfile || user || {};

  // ============================================
  // LIVE FETCH (does NOT touch AuthContext)
  // ============================================
  const loadLiveProfile = useCallback(async () => {
    if (!identityValue) return;

    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq(identityColumn, identityValue)
        .maybeSingle();

      if (error) {
        console.warn('Profile fetch error:', error.message);
        return;
      }

      if (!data || !mountedRef.current) return;
      setLiveProfile(data);
    } catch (err) {
      console.warn('Profile fetch failed:', err);
    }
  }, [identityColumn, identityValue]);

  useEffect(() => {
    loadLiveProfile();
  }, [loadLiveProfile]);

  useEffect(() => {
    const onFocus = () => loadLiveProfile();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadLiveProfile]);

  useEffect(() => {
    const id = setInterval(loadLiveProfile, 30000);
    return () => clearInterval(id);
  }, [loadLiveProfile]);

  useEffect(() => {
    if (!identityValue) return;

    const channel = supabase
      .channel(`profile-sync-${identityColumn}-${identityValue}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'employees',
          filter: `${identityColumn}=eq.${identityValue}`,
        },
        (payload) => {
          if (!payload?.new || !mountedRef.current) return;
          setLiveProfile(payload.new);
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        /* ignore */
      }
    };
  }, [identityColumn, identityValue]);

  // ============================================
  // MODAL OPENERS
  // ============================================
  const openEditModal = useCallback(() => {
    const s = source || {};
    setEditData({
      name: s.name || '',
      phone: s.phone || '',
      address: s.address || '',
      city: s.city || '',
      state: s.state || '',
      pincode: s.pincode || '',
      emergency_contact: s.emergency_contact || '',
    });
    setIsEditing(true);
  }, [source]);

  const openPasswordModal = useCallback(() => {
    setPasswordError('');
    setPasswordData(emptyPasswordData());
    setShowChangePassword(true);
  }, []);

  const closePasswordModal = useCallback(() => {
    setShowChangePassword(false);
    setPasswordError('');
    setPasswordData(emptyPasswordData());
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (showChangePassword) closePasswordModal();
      if (isEditing) setIsEditing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showChangePassword, isEditing, closePasswordModal]);

  useEffect(() => {
    const anyOpen = isEditing || showChangePassword;
    if (!anyOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isEditing, showChangePassword]);

  // ============================================
  // PROFILE FIELDS
  // ============================================
  const profileFields = useMemo(() => {
    const s = source || {};
    return [
      { label: 'Employee ID', value: s.employee_id || '-', icon: '🆔', color: '#6366F1' },
      { label: 'Email', value: s.email || '-', icon: '✉️', color: '#0EA5E9' },
      { label: 'Department', value: s.department || 'N/A', icon: '🏢', color: '#16A34A' },
      { label: 'Designation', value: s.designation || 'N/A', icon: '💼', color: '#F59E0B' },
      { label: 'Reporting Location', value: s.reporting_location || '-', icon: '📍', color: '#EF4444' },
      { label: 'Phone', value: s.phone || '-', icon: '📞', color: '#8B5CF6' },
      { label: 'Role', value: s.role || 'Employee', icon: '👑', color: '#0D9488' },
    ];
  }, [source]);

  // ============================================
  // MENU ITEMS
  // ============================================
  const menuItems = useMemo(() => {
    const baseItems = [
      {
        key: 'password',
        icon: '🔒',
        label: 'Change Password',
        subtitle: 'Update your account password',
        color: '#6366F1',
        onClick: openPasswordModal,
      },
      {
        key: 'edit',
        icon: '✏️',
        label: 'Edit Profile',
        subtitle: 'Update personal information',
        color: '#0EA5E9',
        onClick: openEditModal,
      },
      {
        key: 'settings',
        icon: '⚙️',
        label: 'App Settings',
        subtitle: 'Notifications, theme, privacy',
        color: '#16A34A',
        onClick: () => toast.info('App settings coming soon!'),
      },
      {
        key: 'help',
        icon: '❓',
        label: 'Help & Support',
        subtitle: 'Get help with the app',
        color: '#F59E0B',
        onClick: () => toast.info('Help & Support coming soon!'),
      },
      {
        key: 'about',
        icon: 'ℹ️',
        label: 'About',
        subtitle: 'Vision Earth HRMS v1.0',
        color: '#8B5CF6',
        onClick: () => toast.info('Vision Earth HRMS v1.0'),
      },
    ];

    if (isAdmin) {
      return [
        {
          key: 'admin',
          icon: '🛠️',
          label: 'Admin Dashboard',
          subtitle: 'Manage employees and leave requests',
          color: '#F97316',
          onClick: () => navigate('/admin'),
        },
        ...baseItems,
      ];
    }

    return baseItems;
  }, [isAdmin, navigate, openEditModal, openPasswordModal]);

  // ============================================
  // CHANGE PASSWORD
  // ============================================
  const handleChangePassword = async () => {
    setPasswordError('');

    if (!passwordData.current || !passwordData.new || !passwordData.confirm) {
      setPasswordError('All fields are required');
      return;
    }
    if (passwordData.new !== passwordData.confirm) {
      setPasswordError('New password and confirm password do not match');
      return;
    }
    if (passwordData.new.length < 6) {
      setPasswordError('New password must be at least 6 characters');
      return;
    }
    if (!source?.email) {
      setPasswordError('Your email is missing. Please re-login and try again.');
      return;
    }

    try {
      setLoading(true);
      const result = await changePassword(
        source.email,
        passwordData.current,
        passwordData.new
      );

      if (result?.ok) {
        toast.success('Password changed successfully!');
        closePasswordModal();
      } else {
        setPasswordError(result?.message || 'Failed to change password');
      }
    } catch (error) {
      setPasswordError(error?.message || 'Failed to change password');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  // ============================================
  // UPDATE PROFILE
  // ============================================
  const handleUpdateProfile = async () => {
    const trimmedName = (editData.name || '').trim();
    const trimmedPhone = (editData.phone || '').trim();
    const trimmedPincode = (editData.pincode || '').trim();

    if (!trimmedName) {
      toast.error('Name is required');
      return;
    }
    if (trimmedPhone && !/^[0-9+\-()\s]{6,20}$/.test(trimmedPhone)) {
      toast.error('Enter a valid phone number');
      return;
    }
    if (trimmedPincode && !/^\d{6}$/.test(trimmedPincode)) {
      toast.error('Pincode must be exactly 6 digits');
      return;
    }
    if (!identityValue) {
      toast.error('Cannot update profile: missing user identity');
      return;
    }

    try {
      setEditLoading(true);

      const updateData = {
        name: trimmedName,
        phone: trimmedPhone,
        address: (editData.address || '').trim(),
        city: (editData.city || '').trim(),
        state: (editData.state || '').trim(),
        pincode: trimmedPincode,
        emergency_contact: (editData.emergency_contact || '').trim(),
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('employees')
        .update(updateData)
        .eq(identityColumn, identityValue);

      if (error) throw error;

      toast.success('Profile updated successfully!');
      setIsEditing(false);

      if (typeof updateUser === 'function') {
        updateUser({
          name: updateData.name,
          phone: updateData.phone,
          address: updateData.address,
          city: updateData.city,
          state: updateData.state,
          pincode: updateData.pincode,
          emergency_contact: updateData.emergency_contact,
        });
      }

      await loadLiveProfile();
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error(error?.message || 'Failed to update profile');
    } finally {
      if (mountedRef.current) setEditLoading(false);
    }
  };

  const handleLogout = () => {
    confirmMsg('Logout', 'Are you sure you want to logout?', () => {
      logout();
      navigate('/login');
    });
  };

  // ============================================
  // MODALS (portalled to document.body)
  // ============================================
  const editModalJSX = isEditing
    ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditing(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            zIndex: 99999,
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.5)',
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
              <h3
                id="edit-profile-title"
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                ✏️ Edit Profile
              </h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Close edit profile"
                style={{
                  fontSize: '22px',
                  color: textMuted,
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: '4px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            {[
              { label: 'Full Name', key: 'name', type: 'text', placeholder: 'Enter full name', autoComplete: 'name' },
              { label: 'Phone', key: 'phone', type: 'tel', placeholder: 'Enter phone number', autoComplete: 'tel', inputMode: 'tel' },
              { label: 'Address', key: 'address', type: 'text', placeholder: 'Enter address', autoComplete: 'street-address' },
            ].map((field) => (
              <ModalInput
                key={field.key}
                label={field.label}
                value={editData[field.key]}
                onChange={(v) => setEditData({ ...editData, [field.key]: v })}
                type={field.type}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
            ))}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
              }}
            >
              <ModalInput
                label="City"
                value={editData.city}
                onChange={(v) => setEditData({ ...editData, city: v })}
                placeholder="City"
                autoComplete="address-level2"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
              <ModalInput
                label="State"
                value={editData.state}
                onChange={(v) => setEditData({ ...editData, state: v })}
                placeholder="State"
                autoComplete="address-level1"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
            </div>

            <ModalInput
              label="Pincode"
              value={editData.pincode}
              onChange={(v) => setEditData({ ...editData, pincode: v })}
              placeholder="Enter pincode"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />

            <ModalInput
              label="Emergency Contact"
              value={editData.emergency_contact}
              onChange={(v) =>
                setEditData({ ...editData, emergency_contact: v })
              }
              placeholder="Emergency contact number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />

            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateProfile}
                disabled={editLoading}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: editLoading
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: editLoading ? 'not-allowed' : 'pointer',
                  boxShadow: editLoading
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  const passwordModalJSX = showChangePassword
    ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePasswordModal();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            zIndex: 99999,
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.5)',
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
              <h3
                id="change-password-title"
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                🔒 Change Password
              </h3>
              <button
                type="button"
                onClick={closePasswordModal}
                aria-label="Close change password"
                style={{
                  fontSize: '22px',
                  color: textMuted,
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: '4px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            {passwordError && (
              <div
                role="alert"
                style={{
                  background: THEME.redSoft,
                  padding: '10px 14px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${THEME.red}40`,
                  marginBottom: '16px',
                }}
              >
                <p
                  style={{
                    color: THEME.red,
                    fontSize: '12px',
                    fontWeight: 700,
                    margin: 0,
                  }}
                >
                  {passwordError}
                </p>
              </div>
            )}

            <ModalInput
              label="Current Password"
              value={passwordData.current}
              onChange={(v) => setPasswordData({ ...passwordData, current: v })}
              type="password"
              placeholder="Enter current password"
              autoComplete="current-password"
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />

            <ModalInput
              label="New Password"
              value={passwordData.new}
              onChange={(v) => setPasswordData({ ...passwordData, new: v })}
              type="password"
              placeholder="Enter new password (min 6)"
              autoComplete="new-password"
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />

            <ModalInput
              label="Confirm Password"
              value={passwordData.confirm}
              onChange={(v) => setPasswordData({ ...passwordData, confirm: v })}
              type="password"
              placeholder="Confirm new password"
              autoComplete="new-password"
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />

            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <button
                type="button"
                onClick={closePasswordModal}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleChangePassword}
                disabled={loading}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: loading
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  boxShadow: loading
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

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
      <div style={{ padding: '14px 16px 14px' }}>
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

          {/* Top Brand Row */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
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
                  border: dark
                    ? '1px solid rgba(134, 239, 172, 0.3)'
                    : '1.5px solid #DCFCE7',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/vision-earth-logo.png"
                  alt="Vision Earth"
                  width="48"
                  height="48"
                  style={{ width: '90%', height: '90%', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 900,
                    color: dark ? '#F8FAFC' : '#14532D',
                    letterSpacing: '0.5px',
                    lineHeight: 1.15,
                  }}
                >
                  MY PROFILE
                </div>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    color: dark ? '#4ADE80' : '#16A34A',
                    letterSpacing: '2.3px',
                    marginTop: '3px',
                  }}
                >
                  ACCOUNT & SETTINGS
                </div>
              </div>
            </div>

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

          {/* Bottom Subtitle Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 12px',
              background: dark
                ? 'rgba(15, 23, 42, 0.45)'
                : 'rgba(220, 252, 231, 0.65)',
              borderRadius: '12px',
              border: dark
                ? '1px solid rgba(74, 222, 128, 0.18)'
                : '1px solid #BBF7D0',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <span
              style={{
                fontSize: '11px',
                color: dark ? '#BBF7D0' : '#14532D',
                fontWeight: 600,
              }}
            >
              👤 Manage your personal details & security
            </span>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: dark ? '#4ADE80' : '#15803D',
                background: dark ? 'rgba(15, 23, 42, 0.55)' : '#FFFFFF',
                padding: '3px 9px',
                borderRadius: '999px',
                border: dark
                  ? '1px solid rgba(74, 222, 128, 0.25)'
                  : '1px solid #BBF7D0',
                whiteSpace: 'nowrap',
              }}
            >
              {source.employee_id || 'ID'}
            </span>
          </div>
        </div>
      </div>

      {/* AVATAR CARD */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            background: cardBg,
            borderRadius: '22px',
            padding: '22px 20px',
            textAlign: 'center',
            position: 'relative',
            overflow: 'hidden',
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
          }}
        >
          <div
            style={{
              width: '82px',
              height: '82px',
              borderRadius: '50%',
              margin: '0 auto 12px',
              background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '32px',
              fontWeight: 800,
              color: '#FFFFFF',
              boxShadow: '0 8px 22px rgba(22, 163, 74, 0.32)',
              border: `3px solid ${dark ? 'rgba(74, 222, 128, 0.35)' : '#DCFCE7'}`,
            }}
          >
            {source.name?.charAt(0).toUpperCase() || '👤'}
          </div>
          <div
            style={{
              fontSize: '20px',
              fontWeight: 800,
              color: textPrimary,
              letterSpacing: '-0.3px',
              marginBottom: '3px',
            }}
          >
            {source.name || 'User'}
          </div>
          <div
            style={{
              fontSize: '12px',
              color: textMuted,
              fontWeight: 600,
              marginBottom: '12px',
            }}
          >
            {source.designation || source.department || source.employee_id || 'N/A'}
          </div>
          <div
            style={{
              display: 'flex',
              gap: '8px',
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: '10.5px',
                fontWeight: 800,
                background: 'rgba(14, 165, 233, 0.14)',
                color: '#0EA5E9',
                border: '1px solid rgba(14, 165, 233, 0.3)',
                letterSpacing: '0.3px',
              }}
            >
              {source.role || 'Employee'}
            </span>
            <span
              style={{
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: '10.5px',
                fontWeight: 800,
                background: 'rgba(22, 163, 74, 0.14)',
                color: '#16A34A',
                border: '1px solid rgba(22, 163, 74, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                letterSpacing: '0.3px',
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: '#16A34A',
                  boxShadow: '0 0 0 3px rgba(22, 163, 74, 0.22)',
                }}
              />
              Active
            </span>
          </div>
        </div>
      </div>

      {/* PERSONAL INFO */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            fontSize: '12px',
            fontWeight: 800,
            color: textSecondary,
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '10px',
            paddingLeft: '4px',
          }}
        >
          Personal Information
        </div>
        <div
          style={{
            background: cardBg,
            borderRadius: THEME.radiusLg,
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            overflow: 'hidden',
          }}
        >
          {profileFields.map((field, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '13px 16px',
                borderBottom:
                  idx < profileFields.length - 1
                    ? `1px solid ${border}`
                    : 'none',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: field.color + '15',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '15px',
                  flexShrink: 0,
                  color: field.color,
                }}
              >
                {field.icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    marginBottom: '2px',
                  }}
                >
                  {field.label}
                </div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={field.value}
                >
                  {field.value}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MENU */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            fontSize: '12px',
            fontWeight: 800,
            color: textSecondary,
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '10px',
            paddingLeft: '4px',
          }}
        >
          Settings
        </div>
        <div
          style={{
            background: cardBg,
            borderRadius: THEME.radiusLg,
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            overflow: 'hidden',
          }}
        >
          {menuItems.map((item, idx) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                padding: '14px 16px',
                borderBottom:
                  idx < menuItems.length - 1
                    ? `1px solid ${border}`
                    : 'none',
                gap: '12px',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background 0.2s ease',
                fontFamily: THEME.font,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = dark
                  ? 'rgba(255,255,255,0.03)'
                  : '#F8FAFC';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: item.color + '15',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '16px',
                  flexShrink: 0,
                }}
              >
                {item.icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: textPrimary,
                    marginBottom: '1px',
                  }}
                >
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    color: textMuted,
                    fontWeight: 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.subtitle}
                </div>
              </div>
              <span
                style={{
                  fontSize: '16px',
                  color: textMuted,
                  flexShrink: 0,
                }}
              >
                ›
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* LOGOUT */}
      <div style={{ padding: '0 16px 16px' }}>
        <button
          type="button"
          onClick={handleLogout}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
            borderRadius: THEME.radiusLg,
            border: `1.5px solid ${THEME.red}30`,
            background: dark ? 'rgba(239,68,68,0.1)' : THEME.redSoft,
            color: THEME.red,
            fontWeight: 800,
            fontSize: '14px',
            cursor: 'pointer',
            fontFamily: THEME.font,
            gap: '8px',
            letterSpacing: '0.3px',
            boxShadow: cardShadow,
          }}
        >
          <span style={{ fontSize: '16px' }}>🚪</span>
          Logout
        </button>
      </div>

      {/* FOOTER */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            padding: '14px 16px',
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
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px',
              flexShrink: 0,
            }}
          >
            🌿
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '12px',
                fontStyle: 'italic',
                color: textSecondary,
                fontWeight: 600,
                lineHeight: 1.4,
              }}
            >
              "People · Projects · A Greener Tomorrow"
            </div>
            <div
              style={{
                fontSize: '9px',
                color: textMuted,
                marginTop: '3px',
                fontWeight: 700,
                letterSpacing: '0.5px',
              }}
            >
              VISION EARTH HRMS v1.0
            </div>
          </div>
        </div>
      </div>

      {/* MODALS — portalled to body */}
      {editModalJSX}
      {passwordModalJSX}

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// MODAL INPUT HELPER
// ============================================
const ModalInput = ({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  autoComplete,
  inputMode,
  maxLength,
  cardBg,
  textPrimary,
  textMuted,
  border,
}) => (
  <div style={{ marginBottom: '14px' }}>
    <label
      style={{
        display: 'block',
        fontSize: '11px',
        fontWeight: 700,
        color: textMuted,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '6px',
      }}
    >
      {label}
    </label>
    <input
      type={type}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      inputMode={inputMode}
      maxLength={maxLength}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      style={{
        width: '100%',
        padding: '12px 14px',
        borderRadius: THEME.radiusMd,
        border: `1px solid ${border}`,
        background: cardBg,
        color: textPrimary,
        fontSize: '13px',
        fontWeight: 600,
        outline: 'none',
        fontFamily: THEME.font,
        boxSizing: 'border-box',
      }}
    />
  </div>
);

export default Profile;