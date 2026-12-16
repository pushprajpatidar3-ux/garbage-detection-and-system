import React, { useEffect, useState } from 'react';
import { getAdminDashboard } from '../services/api';
import { useLang, LangToggle, getWasteTypeInfo } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboard() {
  const { t, lang } = useLang();
  const { logout } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    getAdminDashboard()
      .then((r) => setData(r.data.dashboard))
      .catch((e) => setErr(e.response?.data?.message || 'Admin access required'));
  }, []);

  if (err) return <div style={{ padding: 40, fontFamily: 'Inter, system-ui' }}>❌ {err}</div>;
  if (!data) return <div style={{ padding: 40, fontFamily: 'Inter, system-ui' }}>{t('pleaseWait')}</div>;

  const cards = [
    [t('totalReports'), data.total, '📋', '#C1440E'],
    [t('openActive'), data.open, '🚨', '#D97706'],
    [t('urgent'), data.urgent, '🔥', '#DC2626'],
    [t('completed'), data.completed, '✅', '#16A34A'],
    [t('activeWorkers'), data.workers, '👷', '#2563EB'],
  ];

  const wasteTypes = data.wasteTypeCounts || [];

  return (
    <div style={{ minHeight: '100vh', background: '#F3F4F6', fontFamily: 'Inter, system-ui' }}>
      <nav
        style={{
          background: 'linear-gradient(135deg, #164E32 0%, #C1440E 100%)',
          color: '#fff',
          padding: '14px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
        }}
      >
        <div>
          <div style={{ fontSize: '18px', fontWeight: 800 }}>🇮🇳 {t('appName')}</div>
          <div style={{ fontSize: '12px', opacity: 0.88 }}>{t('adminDashboard')}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <LangToggle dark />
          <button
            onClick={() => (window.location.href = '/worker')}
            style={{
              background: 'rgba(255,255,255,0.18)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: '10px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            🧹 {t('worker')}
          </button>
          <button
            onClick={logout}
            style={{
              background: 'rgba(220,38,38,0.85)',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {t('logout')}
          </button>
        </div>
      </nav>

      <div style={{ maxWidth: 1120, margin: 'auto', padding: '24px 20px' }}>
        <p style={{ color: '#4B5563', margin: '0 0 18px', fontWeight: 500 }}>{t('adminSubtitle')}</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 24 }}>
          {cards.map(([label, val, icon, accent]) => (
            <div
              key={label}
              style={{
                background: '#fff',
                border: '1px solid #E5E7EB',
                borderTop: `4px solid ${accent}`,
                borderRadius: 16,
                padding: 18,
                boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
              }}
            >
              <div style={{ fontSize: 26 }}>{icon}</div>
              <div style={{ color: '#6B7280', fontSize: 13, fontWeight: 600, marginTop: 6 }}>{label}</div>
              <b style={{ fontSize: 30, color: '#111827' }}>{val}</b>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
          <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 16, padding: 22, boxShadow: '0 4px 14px rgba(0,0,0,0.04)' }}>
            <h2 style={{ marginTop: 0, fontSize: 17, color: '#111827' }}>♻️ {t('dryVsWet')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {wasteTypes.map((wt) => {
                const info = getWasteTypeInfo(wt._id, lang);
                return (
                  <div
                    key={wt._id}
                    style={{
                      background: info.bg,
                      border: `1px solid ${info.border}`,
                      borderRadius: 12,
                      padding: 14,
                    }}
                  >
                    <div style={{ fontSize: 20 }}>{info.icon}</div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: info.color, marginTop: 4 }}>{info.shortLabel}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: '#111827', marginTop: 2 }}>{wt.count}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 16, padding: 22, boxShadow: '0 4px 14px rgba(0,0,0,0.04)' }}>
            <h2 style={{ marginTop: 0, fontSize: 17, color: '#111827' }}>📊 {t('garbageCategories')}</h2>
            {data.categoryCounts.length === 0 ? (
              <div style={{ padding: '24px 8px', color: '#6B7280', fontSize: 14, textAlign: 'center' }}>
                {t('noReportsYet')}
              </div>
            ) : data.categoryCounts.map((x) => (
              <div
                key={x._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '10px 4px',
                  borderBottom: '1px solid #F3F4F6',
                  textTransform: 'capitalize',
                }}
              >
                <span style={{ color: '#374151', fontWeight: 500 }}>{x._id || 'mixed'}</span>
                <b style={{ color: '#111827' }}>{x.count}</b>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
          <button
            onClick={() => (window.location.href = '/map')}
            style={{
              padding: '12px 20px',
              border: 0,
              borderRadius: 12,
              background: '#C1440E',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(193,68,14,0.3)',
            }}
          >
            🗺️ {t('openMap')}
          </button>
          <button
            onClick={() => (window.location.href = '/')}
            style={{
              padding: '12px 20px',
              border: '1px solid #D1D5DB',
              borderRadius: 12,
              background: '#fff',
              color: '#111827',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            📷 {t('report')}
          </button>
        </div>
      </div>
    </div>
  );
}
