// src/pages/employee/Leave.jsx
//
// Vision Earth HRMS — Executive Leave Management
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ Monthly Accrual (2.5 days/month) with Carry-Forward preserved untouched
// ✅ Edit + Revoke + Cancel Revoke with admin-approval flow preserved untouched

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  formatDate,
  getStatusColor,
  getStatusLabel,
} from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

export const Leave = () => {
  const { theme, toggleDark } = useTheme();
  const { user } = useAuth();
  const dark = isDark(theme);

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('apply');
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingLeaveId, setEditingLeaveId] = useState(null);
  const [editingWasApproved, setEditingWasApproved] = useState(false);

  const [formData, setFormData] = useState({
    leaveType: 'Casual Leave',
    fromDate: '',
    toDate: '',
    reason: '',
  });

  const leaveTypes = [
    { code: 'CL', label: 'Casual Leave', full: 'Casual Leave', color: '#0EA5E9', bg: '#F0F9FF' },
    { code: 'SL', label: 'Sick Leave', full: 'Sick Leave', color: '#EF4444', bg: '#FEF2F2' },
    { code: 'PL', label: 'Privilege Leave', full: 'Earned Leave', color: '#16A34A', bg: '#F0FDF4' },
    { code: 'ML', label: 'Maternity Leave', full: 'Maternity Leave', color: '#8B5CF6', bg: '#F5F3FF' },
    { code: 'UL', label: 'Unpaid Leave', full: 'Unpaid Leave', color: '#F59E0B', bg: '#FFFBEB' },
  ];

  // Harmonized Slate/Navy Dark Theme Colors
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F8FAFC';
  const pillTrackBg = dark ? '#1E293B' : '#E2E8F0';
  const pillActiveBg = dark ? '#334155' : '#FFFFFF';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  // ============================================
  // FETCH LEAVES
  // ============================================
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('employee_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setLeaves(data || []);
    } catch (error) {
      console.error('Error fetching leaves:', error);
      toast.error('Failed to load leaves');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) fetchLeaves();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ============================================
  // MONTHLY LEAVE BALANCE CALCULATION (CARRY FORWARD)
  // ============================================
  const leaveBalance = useMemo(() => {
    const now = new Date();
    const currentMonth = parseInt(
      now.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', month: '2-digit' })
    );
    const currentYear = parseInt(
      now.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric' })
    );

    const monthsAccrued = currentMonth;
    const totalAccrued = monthsAccrued * 2.5;

    let usedLeaves = 0;
    leaves.forEach((leave) => {
      const leaveYear = leave.leave_start_date
        ? leave.leave_start_date.split('-')[0]
        : null;

      if (leaveYear === currentYear.toString()) {
        if (['Approved', 'Pending', 'Revoke Requested'].includes(leave.status)) {
          if (leave.leave_start_date && leave.leave_end_date) {
            const from = new Date(leave.leave_start_date + 'T00:00:00+05:30');
            const to = new Date(leave.leave_end_date + 'T00:00:00+05:30');
            if (!isNaN(from.getTime()) && !isNaN(to.getTime())) {
              const diffDays = Math.round((to - from) / (1000 * 60 * 60 * 24));
              const days = Math.max(0, diffDays + 1);
              if (leave.leave_type !== 'Unpaid Leave') {
                usedLeaves += days;
              }
            }
          }
        }
      }
    });

    const availableBalance = Math.max(0, totalAccrued - usedLeaves);

    return {
      totalAccrued,
      usedLeaves,
      availableBalance,
    };
  }, [leaves]);

  // ============================================
  // SUBMIT NEW LEAVE
  // ============================================
  const handleSubmit = async () => {
    if (!formData.fromDate || !formData.toDate) {
      toast.error('Please select start and end dates');
      return;
    }

    const from = new Date(formData.fromDate);
    const to = new Date(formData.toDate);
    if (to < from) {
      toast.error('End date cannot be before start date');
      return;
    }

    try {
      setSubmitting(true);

      const { error } = await supabase.from('leave_requests').insert({
        employee_id: user?.id,
        leave_type: formData.leaveType,
        leave_start_date: formData.fromDate,
        leave_end_date: formData.toDate,
        reason: formData.reason || null,
        status: 'Pending',
      });

      if (error) throw error;

      toast.success('✅ Leave request submitted!');
      setFormData({
        leaveType: 'Casual Leave',
        fromDate: '',
        toDate: '',
        reason: '',
      });
      fetchLeaves();
      setActiveTab('my');
      setStatusFilter('all');
    } catch (error) {
      console.error('Error submitting leave:', error);
      toast.error(error.message || 'Failed to submit leave');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // OPEN EDIT
  // ============================================
  const handleEditLeave = (leave) => {
    setFormData({
      leaveType: leave.leave_type || 'Casual Leave',
      fromDate: leave.leave_start_date || '',
      toDate: leave.leave_end_date || '',
      reason: leave.reason || '',
    });
    setEditingLeaveId(leave.id);
    setEditingWasApproved(leave.status === 'Approved');
    setActiveTab('apply');
  };

  // ============================================
  // SAVE EDIT
  // ============================================
  const handleSaveEdit = async () => {
    if (!editingLeaveId) return;

    if (!formData.fromDate || !formData.toDate) {
      toast.error('Please select start and end dates');
      return;
    }

    const from = new Date(formData.fromDate);
    const to = new Date(formData.toDate);
    if (to < from) {
      toast.error('End date cannot be before start date');
      return;
    }

    try {
      setSubmitting(true);

      const { error } = await supabase
        .from('leave_requests')
        .update({
          leave_type: formData.leaveType,
          leave_start_date: formData.fromDate,
          leave_end_date: formData.toDate,
          reason: formData.reason || null,
          status: 'Pending',
          updated_at: new Date().toISOString(),
          approved_by: null,
          rejection_reason: null,
        })
        .eq('id', editingLeaveId)
        .eq('employee_id', user?.id);

      if (error) throw error;

      if (editingWasApproved) {
        toast.success('✅ Leave updated · re-approval pending');
      } else {
        toast.success('✅ Leave updated successfully!');
      }

      setEditingLeaveId(null);
      setEditingWasApproved(false);
      setFormData({
        leaveType: 'Casual Leave',
        fromDate: '',
        toDate: '',
        reason: '',
      });
      fetchLeaves();
      setActiveTab('my');
      setStatusFilter('all');
    } catch (error) {
      console.error('Error updating leave:', error);
      toast.error(error.message || 'Failed to update leave');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // CANCEL EDIT
  // ============================================
  const handleCancelEdit = () => {
    setEditingLeaveId(null);
    setEditingWasApproved(false);
    setFormData({
      leaveType: 'Casual Leave',
      fromDate: '',
      toDate: '',
      reason: '',
    });
  };

  // ============================================
  // REVOKE
  // ============================================
  const handleRevokeLeave = async (leave) => {
    const isApproved = leave.status === 'Approved';

    const message = isApproved
      ? `Request to revoke this APPROVED leave?\n\n${leave.leave_type}\nFrom ${leave.leave_start_date} to ${leave.leave_end_date}\n\nAn admin must approve the revoke.`
      : `Revoke this leave request?\n\n${leave.leave_type}\nFrom ${leave.leave_start_date} to ${leave.leave_end_date}\n\nThis will be deleted immediately.`;

    const confirmed = window.confirm(message);
    if (!confirmed) return;

    try {
      setSubmitting(true);

      if (isApproved) {
        const { error } = await supabase
          .from('leave_requests')
          .update({
            status: 'Revoke Requested',
            updated_at: new Date().toISOString(),
          })
          .eq('id', leave.id)
          .eq('employee_id', user?.id);

        if (error) throw error;
        toast.success('✅ Revoke request sent to admin');
      } else {
        const { error } = await supabase
          .from('leave_requests')
          .delete()
          .eq('id', leave.id)
          .eq('employee_id', user?.id);

        if (error) throw error;
        toast.success('✅ Leave request revoked');
      }

      fetchLeaves();
    } catch (error) {
      console.error('Error revoking leave:', error);
      toast.error(error.message || 'Failed to revoke leave');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // CANCEL REVOKE
  // ============================================
  const handleCancelRevoke = async (leave) => {
    const confirmed = window.confirm(
      `Cancel the revoke request?\n\n${leave.leave_type}\nFrom ${leave.leave_start_date} to ${leave.leave_end_date}\n\nThe leave will go back to "Approved".`
    );
    if (!confirmed) return;

    try {
      setSubmitting(true);

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'Approved',
          updated_at: new Date().toISOString(),
        })
        .eq('id', leave.id)
        .eq('employee_id', user?.id);

      if (error) throw error;

      toast.success('✅ Revoke cancelled — leave restored to Approved');
      fetchLeaves();
    } catch (error) {
      console.error('Error cancelling revoke:', error);
      toast.error(error.message || 'Failed to cancel revoke');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // HELPERS
  // ============================================
  const getStatusFilteredLeaves = () => {
    if (statusFilter === 'pending')
      return leaves.filter((l) => l.status === 'Pending' || l.status === 'pending');
    if (statusFilter === 'approved')
      return leaves.filter((l) => l.status === 'Approved' || l.status === 'approved');
    if (statusFilter === 'rejected')
      return leaves.filter((l) => l.status === 'Rejected' || l.status === 'rejected');
    if (statusFilter === 'revoke')
      return leaves.filter((l) => l.status === 'Revoke Requested');
    return leaves;
  };

  const filteredLeaves = getStatusFilteredLeaves();
  const pendingCount = leaves.filter(
    (l) => l.status === 'Pending' || l.status === 'pending'
  ).length;
  const revokeRequestedCount = leaves.filter(
    (l) => l.status === 'Revoke Requested'
  ).length;

  const getLeaveTypeStyle = (type) => {
    return (
      leaveTypes.find(
        (t) =>
          t.full.toLowerCase() === (type || '').toLowerCase() ||
          t.label.toLowerCase() === (type || '').toLowerCase()
      ) || { color: '#16A34A', bg: '#F0FDF4', code: 'LV', label: 'Leave' }
    );
  };

  const calculateDays = () => {
    if (!formData.fromDate || !formData.toDate) return 0;
    const from = new Date(formData.fromDate + 'T00:00:00+05:30');
    const to = new Date(formData.toDate + 'T00:00:00+05:30');
    if (isNaN(from.getTime()) || isNaN(to.getTime())) return 0;
    const diffDays = Math.round((to - from) / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays + 1);
  };

  // ============================================
  // LOADING
  // ============================================
  if (loading) {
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
          <p style={{ marginTop: '16px', color: textSecondary, fontSize: '14px' }}>
            Loading...
          </p>
        </div>
      </div>
    );
  }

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
                  LEAVE PORTAL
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
                  TIME OFF & BALANCE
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

          {/* Bottom Subtitle & Available Balance Pill */}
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
              📅 Apply and track your leave requests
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
              {leaveBalance.availableBalance.toFixed(1)}d Left
            </span>
          </div>
        </div>
      </div>

      {/* LEAVE BALANCE CARD */}
      <div style={{ padding: '0 16px 14px' }}>
        <div
          style={{
            background: cardBg,
            borderRadius: '20px',
            padding: '16px',
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -20,
              right: -20,
              fontSize: '80px',
              opacity: 0.05,
              pointerEvents: 'none',
            }}
          >
            🌴
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                background: 'rgba(22, 163, 74, 0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '16px',
              }}
            >
              ⚖️
            </div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: textPrimary }}>
                Paid Leave Balance
              </div>
              <div style={{ fontSize: '10px', color: textSecondary, fontWeight: 600 }}>
                No salary deduction
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <div
                style={{
                  fontSize: '11px',
                  color: textMuted,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Available
              </div>
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: 900,
                  color: '#16A34A',
                  lineHeight: 1.1,
                  marginTop: '2px',
                }}
              >
                {leaveBalance.availableBalance.toFixed(1)}{' '}
                <span style={{ fontSize: '14px', fontWeight: 700 }}>days</span>
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '11px', color: textSecondary, fontWeight: 600 }}>
              <div style={{ marginBottom: '4px' }}>
                Accrued: <strong style={{ color: textPrimary }}>{leaveBalance.totalAccrued}</strong>
              </div>
              <div>
                Used/Pending: <strong style={{ color: THEME.amber }}>{leaveBalance.usedLeaves}</strong>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: '12px',
              fontSize: '11px',
              color: textSecondary,
              fontWeight: 500,
              lineHeight: 1.4,
            }}
          >
            - 2.5 days accrued per month. Unused days carry forward. Excludes Sundays & Holidays.
          </div>
        </div>
      </div>

      {/* TABS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'flex',
            gap: '4px',
            padding: '4px',
            background: pillTrackBg,
            borderRadius: THEME.radiusPill,
            border: `1px solid ${border}`,
          }}
        >
          {[
            { key: 'apply', label: 'Apply Leave', icon: '✍️' },
            { key: 'my', label: 'My Leaves', icon: '📋' },
          ].map((v) => {
            const active = activeTab === v.key;
            return (
              <button
                key={v.key}
                onClick={() => {
                  setActiveTab(v.key);
                  setStatusFilter('all');
                }}
                style={{
                  flex: 1,
                  padding: '10px 6px',
                  borderRadius: THEME.radiusPill,
                  border: 'none',
                  background: active ? pillActiveBg : 'transparent',
                  color: active ? '#16A34A' : textSecondary,
                  fontWeight: active ? 800 : 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: active ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
                  fontFamily: THEME.font,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <span style={{ fontSize: '13px' }}>{v.icon}</span>
                {v.label}
                {v.key === 'my' && pendingCount > 0 && (
                  <span
                    style={{
                      background: THEME.amber,
                      color: '#FFFFFF',
                      fontSize: '9px',
                      fontWeight: 800,
                      padding: '1px 6px',
                      borderRadius: '8px',
                      marginLeft: '2px',
                    }}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB: APPLY */}
      {activeTab === 'apply' && (
        <div style={{ padding: '0 16px 16px' }}>
          {/* Reminder banner */}
          <div
            style={{
              padding: '12px 14px',
              marginBottom: '12px',
              borderRadius: THEME.radiusMd,
              background: dark ? 'rgba(59,130,246,0.12)' : '#EFF6FF',
              border: `1px solid ${dark ? 'rgba(59,130,246,0.3)' : '#BFDBFE'}`,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
            }}
          >
            <span
              style={{
                fontSize: '15px',
                flexShrink: 0,
                lineHeight: 1.25,
              }}
            >
              📩
            </span>
            <div
              style={{
                fontSize: '11px',
                color: dark ? '#93C5FD' : '#1E40AF',
                fontWeight: 500,
                lineHeight: 1.55,
              }}
            >
              <strong style={{ color: dark ? '#DBEAFE' : '#1E3A8A' }}>
                Reminder:
              </strong>{' '}
              After you <strong>apply</strong>, <strong>edit</strong>, or{' '}
              <strong>request a revoke</strong>, please inform the admin
              personally so they can review and approve your request.
            </div>
          </div>

          {/* Info banner */}
          <div
            style={{
              background: editingLeaveId
                ? dark
                  ? 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(245,158,11,0.06))'
                  : 'linear-gradient(135deg, #FEF3C7, #FDE68A)'
                : dark
                ? 'linear-gradient(135deg, rgba(59,130,246,0.12), rgba(59,130,246,0.06))'
                : 'linear-gradient(135deg, #EFF6FF, #DBEAFE)',
              borderRadius: THEME.radiusLg,
              padding: '14px 16px',
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              border: `1px solid ${
                editingLeaveId
                  ? dark
                    ? 'rgba(245,158,11,0.3)'
                    : '#FBBF24'
                  : dark
                  ? 'rgba(59,130,246,0.22)'
                  : '#BFDBFE'
              }`,
            }}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                background: editingLeaveId ? THEME.amber : THEME.blue,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                flexShrink: 0,
                boxShadow: editingLeaveId
                  ? '0 4px 10px rgba(245,158,11,0.3)'
                  : '0 4px 10px rgba(59,130,246,0.3)',
              }}
            >
              {editingLeaveId ? '✏️' : '📝'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 800,
                  color: editingLeaveId
                    ? dark
                      ? '#FDE68A'
                      : '#92400E'
                    : dark
                    ? '#DBEAFE'
                    : '#1E40AF',
                  marginBottom: '2px',
                }}
              >
                {editingLeaveId ? 'Editing Leave Request' : 'Apply for Leave'}
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: editingLeaveId
                    ? dark
                      ? '#FCD34D'
                      : '#78350F'
                    : dark
                    ? '#93C5FD'
                    : '#3B82F6',
                  fontWeight: 500,
                  lineHeight: 1.3,
                }}
              >
                {editingLeaveId
                  ? editingWasApproved
                    ? 'Saving will send it back to admin for re-approval'
                    : 'Change the details and save'
                  : 'Fill in the details to apply for leave'}
              </div>
            </div>
          </div>

          {/* Leave Type */}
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
              Leave Type
            </label>
            <select
              value={formData.leaveType}
              onChange={(e) =>
                setFormData({ ...formData, leaveType: e.target.value })
              }
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                cursor: 'pointer',
                appearance: 'none',
                backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 14px center',
                backgroundSize: '16px',
                paddingRight: '42px',
                boxSizing: 'border-box',
              }}
            >
              {leaveTypes.map((type) => (
                <option key={type.code} value={type.full}>
                  {type.full}
                </option>
              ))}
            </select>
          </div>

          {/* Dates */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <div>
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
                From Date
              </label>
              <input
                type="date"
                value={formData.fromDate}
                onChange={(e) =>
                  setFormData({ ...formData, fromDate: e.target.value })
                }
                style={{
                  width: '100%',
                  padding: '13px 14px',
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

            <div>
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
                To Date
              </label>
              <input
                type="date"
                value={formData.toDate}
                onChange={(e) =>
                  setFormData({ ...formData, toDate: e.target.value })
                }
                style={{
                  width: '100%',
                  padding: '13px 14px',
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
          </div>

          {/* Total Days */}
          <div
            style={{
              padding: '12px 16px',
              background: dark ? 'rgba(22, 163, 74, 0.12)' : '#F0FDF4',
              borderRadius: THEME.radiusMd,
              border: '1px solid rgba(22, 163, 74, 0.3)',
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: textSecondary,
              }}
            >
              Total Days
            </span>
            <span
              style={{
                fontSize: '18px',
                fontWeight: 800,
                color: '#16A34A',
              }}
            >
              {calculateDays()}
            </span>
          </div>

          {/* Reason */}
          <div style={{ marginBottom: '16px' }}>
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
              Reason
            </label>
            <textarea
              value={formData.reason}
              onChange={(e) =>
                setFormData({ ...formData, reason: e.target.value })
              }
              rows="3"
              placeholder="Enter reason for leave..."
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontSize: '13px',
                outline: 'none',
                fontFamily: THEME.font,
                resize: 'vertical',
                minHeight: '70px',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Submit / Save Edit */}
          <button
            onClick={editingLeaveId ? handleSaveEdit : handleSubmit}
            disabled={submitting}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: THEME.radiusMd,
              border: 'none',
              background: submitting
                ? '#64748B'
                : editingWasApproved
                ? `linear-gradient(135deg, ${THEME.amber}, #D97706)`
                : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '14px',
              cursor: submitting ? 'not-allowed' : 'pointer',
              boxShadow: submitting
                ? 'none'
                : editingWasApproved
                ? '0 4px 14px rgba(245,158,11,0.4)'
                : '0 4px 14px rgba(22, 163, 74, 0.35)',
              fontFamily: THEME.font,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              letterSpacing: '0.3px',
            }}
          >
            <span>{editingLeaveId ? '💾' : '📤'}</span>
            {submitting
              ? 'Saving...'
              : editingLeaveId
              ? editingWasApproved
                ? 'Save & Request Re-Approval'
                : 'Save Changes'
              : 'Submit Leave Request'}
          </button>

          {/* Cancel Edit */}
          {editingLeaveId && (
            <button
              onClick={handleCancelEdit}
              disabled={submitting}
              style={{
                width: '100%',
                padding: '12px',
                marginTop: '10px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: 'transparent',
                color: textSecondary,
                fontWeight: 700,
                fontSize: '13px',
                cursor: submitting ? 'not-allowed' : 'pointer',
                fontFamily: THEME.font,
              }}
            >
              Cancel Edit
            </button>
          )}

          {/* Leave Types Reference */}
          <div style={{ marginTop: '20px' }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: textSecondary,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '10px',
              }}
            >
              Leave Types
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
              }}
            >
              {leaveTypes.slice(0, 4).map((type) => (
                <div
                  key={type.code}
                  style={{
                    padding: '10px 12px',
                    background: dark ? cardBg : type.bg,
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${
                      dark ? border : type.color + '30'
                    }`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    boxShadow: cardShadow,
                  }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '10px',
                      background: type.color + '20',
                      color: type.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '11px',
                      fontWeight: 800,
                      flexShrink: 0,
                      letterSpacing: '0.3px',
                    }}
                  >
                    {type.code}
                  </div>
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: textPrimary,
                      lineHeight: 1.2,
                    }}
                  >
                    {type.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: MY LEAVES */}
      {activeTab === 'my' && (
        <div style={{ padding: '0 16px 16px' }}>
          {/* Status filter pills */}
          {leaves.length > 0 && (
            <div
              style={{
                display: 'flex',
                gap: '6px',
                flexWrap: 'wrap',
                marginBottom: '12px',
              }}
            >
              {[
                {
                  key: 'all',
                  label: 'All',
                  count: leaves.length,
                  color: textSecondary,
                },
                {
                  key: 'pending',
                  label: 'Pending',
                  count: leaves.filter(
                    (l) => l.status === 'Pending' || l.status === 'pending'
                  ).length,
                  color: THEME.amber,
                },
                {
                  key: 'approved',
                  label: 'Approved',
                  count: leaves.filter(
                    (l) => l.status === 'Approved' || l.status === 'approved'
                  ).length,
                  color: '#16A34A',
                },
                {
                  key: 'rejected',
                  label: 'Rejected',
                  count: leaves.filter(
                    (l) => l.status === 'Rejected' || l.status === 'rejected'
                  ).length,
                  color: THEME.red,
                },
                {
                  key: 'revoke',
                  label: 'Revoke Req.',
                  count: revokeRequestedCount,
                  color: THEME.orange,
                },
              ].map((f) => {
                const active = statusFilter === f.key;
                return (
                  <button
                    key={f.key}
                    onClick={() => setStatusFilter(f.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: THEME.radiusPill,
                      border: `1px solid ${active ? f.color + '50' : border}`,
                      background: active ? f.color + '15' : cardBg,
                      color: active ? f.color : textSecondary,
                      fontSize: '10px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {f.label}
                    <span
                      style={{
                        background: active ? f.color : 'transparent',
                        color: active ? '#FFFFFF' : textMuted,
                        padding: '0 5px',
                        borderRadius: '6px',
                        fontSize: '9px',
                        fontWeight: 800,
                        minWidth: '16px',
                        textAlign: 'center',
                      }}
                    >
                      {f.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Leave cards */}
          {filteredLeaves.length === 0 ? (
            <EmptyState
              icon="📋"
              text={
                leaves.length === 0
                  ? 'No leave requests yet'
                  : `No ${statusFilter} leaves`
              }
              subtitle={
                leaves.length === 0
                  ? "Tap 'Apply Leave' to submit your first request"
                  : 'Try changing the filter'
              }
              cardBg={cardBg}
              border={border}
              textSecondary={textSecondary}
              textMuted={textMuted}
            />
          ) : (
            filteredLeaves.map((leave, idx) => {
              const statusColor = getStatusColor(leave.status, theme);
              const statusLabel = getStatusLabel(leave.status);
              const typeStyle = getLeaveTypeStyle(leave.leave_type);

              const todayIST = new Date().toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
              });
              const leaveEndDate = leave.leave_end_date;
              const isPastLeave = !!leaveEndDate && leaveEndDate < todayIST;

              const canEdit =
                (leave.status === 'Pending' ||
                  leave.status === 'Approved') &&
                !isPastLeave;

              const canRevoke =
                (leave.status === 'Pending' ||
                  leave.status === 'Approved') &&
                !isPastLeave;

              const canCancelRevoke = leave.status === 'Revoke Requested';

              return (
                <div
                  key={leave.id || idx}
                  style={{
                    background: cardBg,
                    borderRadius: THEME.radiusLg,
                    padding: '16px',
                    marginBottom: '10px',
                    border: `1px solid ${border}`,
                    boxShadow: cardShadow,
                  }}
                >
                  {/* Header */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '12px',
                          background: typeStyle.color + '20',
                          color: typeStyle.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11px',
                          fontWeight: 800,
                          flexShrink: 0,
                          letterSpacing: '0.3px',
                        }}
                      >
                        {typeStyle.code}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '14px',
                            fontWeight: 800,
                            color: textPrimary,
                          }}
                        >
                          {leave.leave_type || 'Leave'}
                        </div>
                        <div
                          style={{
                            fontSize: '11px',
                            color: textMuted,
                            fontWeight: 500,
                            marginTop: '2px',
                          }}
                        >
                          Requested on{' '}
                          {leave.created_at
                            ? formatDate(leave.created_at)
                            : 'N/A'}
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '5px 12px',
                        borderRadius: THEME.radiusPill,
                        fontSize: '10px',
                        fontWeight: 800,
                        backgroundColor: statusColor + '18',
                        color: statusColor,
                        border: `1px solid ${statusColor}30`,
                        whiteSpace: 'nowrap',
                        marginLeft: '8px',
                      }}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {/* Date range */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '12px 14px',
                      background: surfaceBg,
                      borderRadius: THEME.radiusMd,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          color: textMuted,
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          marginBottom: '3px',
                        }}
                      >
                        From
                      </div>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 800,
                          color: textPrimary,
                        }}
                      >
                        {formatDate(leave.leave_start_date)}
                      </div>
                    </div>
                    <div
                      style={{
                        color: textMuted,
                        fontSize: '16px',
                        fontWeight: 300,
                      }}
                    >
                      →
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          color: textMuted,
                          textTransform: 'uppercase',
                          letterSpacing: '0.4px',
                          marginBottom: '3px',
                        }}
                      >
                        To
                      </div>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 800,
                          color: textPrimary,
                        }}
                      >
                        {formatDate(leave.leave_end_date)}
                      </div>
                    </div>
                  </div>

                  {/* Reason */}
                  {leave.reason && (
                    <div
                      style={{
                        fontSize: '12px',
                        color: textSecondary,
                        padding: '10px 12px',
                        background: surfaceBg,
                        borderRadius: '10px',
                        marginTop: '10px',
                        border: `1px solid ${border}`,
                        lineHeight: 1.4,
                      }}
                    >
                      📝 {leave.reason}
                    </div>
                  )}

                  {/* Rejection */}
                  {leave.rejection_reason && (
                    <div
                      style={{
                        fontSize: '12px',
                        color: THEME.red,
                        padding: '10px 12px',
                        background: THEME.redSoft,
                        borderRadius: '10px',
                        marginTop: '10px',
                        borderLeft: `3px solid ${THEME.red}`,
                        lineHeight: 1.4,
                      }}
                    >
                      <strong>Rejected:</strong> {leave.rejection_reason}
                    </div>
                  )}

                  {/* Revoke Requested Info + Cancel Revoke */}
                  {canCancelRevoke && (
                    <>
                      <div
                        style={{
                          fontSize: '12px',
                          color: THEME.orange,
                          padding: '10px 12px',
                          background: THEME.orangeSoft,
                          borderRadius: '10px',
                          marginTop: '10px',
                          borderLeft: `3px solid ${THEME.orange}`,
                          lineHeight: 1.4,
                          fontWeight: 600,
                        }}
                      >
                        ⏳ Revoke request sent to admin — awaiting approval
                      </div>

                      <button
                        onClick={() => handleCancelRevoke(leave)}
                        disabled={submitting}
                        style={{
                          width: '100%',
                          padding: '10px',
                          marginTop: '10px',
                          borderRadius: THEME.radiusMd,
                          border: '1px solid rgba(22, 163, 74, 0.3)',
                          background: 'rgba(22, 163, 74, 0.1)',
                          color: '#16A34A',
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: submitting ? 'not-allowed' : 'pointer',
                          fontFamily: THEME.font,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          letterSpacing: '0.3px',
                          opacity: submitting ? 0.6 : 1,
                        }}
                      >
                        ↩️ Cancel Revoke Request
                      </button>
                    </>
                  )}

                  {/* Edit + Revoke buttons — only when not past */}
                  {canEdit && canRevoke && (
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        marginTop: '12px',
                      }}
                    >
                      <button
                        onClick={() => handleEditLeave(leave)}
                        disabled={submitting}
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: THEME.radiusMd,
                          border: '1px solid rgba(22, 163, 74, 0.3)',
                          background: 'rgba(22, 163, 74, 0.1)',
                          color: '#16A34A',
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: submitting ? 'not-allowed' : 'pointer',
                          fontFamily: THEME.font,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          letterSpacing: '0.3px',
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        onClick={() => handleRevokeLeave(leave)}
                        disabled={submitting}
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: THEME.radiusMd,
                          border: `1px solid ${THEME.red}30`,
                          background: THEME.red + '10',
                          color: THEME.red,
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: submitting ? 'not-allowed' : 'pointer',
                          fontFamily: THEME.font,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          letterSpacing: '0.3px',
                        }}
                      >
                        {leave.status === 'Approved'
                          ? '🚫 Request Revoke'
                          : '🗑️ Revoke'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// HELPERS
// ============================================
const EmptyState = ({
  icon,
  text,
  subtitle,
  cardBg,
  border,
  textSecondary,
  textMuted,
}) => (
  <div
    style={{
      padding: '48px 24px',
      textAlign: 'center',
      background: cardBg,
      borderRadius: THEME.radiusLg,
      border: `1px solid ${border}`,
    }}
  >
    <div style={{ fontSize: '44px', marginBottom: '12px' }}>{icon}</div>
    <p
      style={{
        fontSize: '14px',
        fontWeight: 700,
        color: textSecondary,
        margin: 0,
      }}
    >
      {text}
    </p>
    {subtitle && (
      <p
        style={{
          fontSize: '12px',
          color: textMuted,
          marginTop: '6px',
          marginBottom: 0,
        }}
      >
        {subtitle}
      </p>
    )}
  </div>
);

export default Leave;