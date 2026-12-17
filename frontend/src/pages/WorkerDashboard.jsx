import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useLang, LangToggle, getWasteTypeInfo } from '../context/LanguageContext';
import { getWorkerNotifications, markWorkerNotificationsRead } from '../services/api';
import { compressImageForUpload } from '../utils/compressImage';

const BASE_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace('/api', '')
  : '';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const redIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const blueIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const getDistance = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const formatDistance = (distKm) => {
  if (distKm === null || distKm === undefined) return '';
  if (distKm < 1) return `${Math.round(distKm * 1000)} m`;
  return `${distKm.toFixed(2)} km`;
};

const playNotificationSound = () => {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const osc1 = audioContext.createOscillator();
    const gain1 = audioContext.createGain();
    osc1.connect(gain1);
    gain1.connect(audioContext.destination);
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, audioContext.currentTime);
    gain1.gain.setValueAtTime(0.08, audioContext.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.15);
    osc1.start();
    osc1.stop(audioContext.currentTime + 0.15);

    setTimeout(() => {
      const osc2 = audioContext.createOscillator();
      const gain2 = audioContext.createGain();
      osc2.connect(gain2);
      gain2.connect(audioContext.destination);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1046.5, audioContext.currentTime);
      gain2.gain.setValueAtTime(0.08, audioContext.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.25);
      osc2.start();
      osc2.stop(audioContext.currentTime + 0.25);
    }, 120);
  } catch (err) {
    console.error('Error playing notification sound:', err);
  }
};

function WorkerDashboard() {
  const { t, lang } = useLang();
  const [requests, setRequests] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [activeTab, setActiveTab] = useState('available'); // 'profile' | 'available' | 'mine' | 'settings'
  const [availableView, setAvailableView] = useState('list');
  const [loading, setLoading] = useState(true);
  const [workerLocation, setWorkerLocation] = useState(null);
  const [acceptingId, setAcceptingId] = useState(null);

  // Direct Worker Notifications (persisted in backend!)
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [liveAlertToast, setLiveAlertToast] = useState(null);

  const [pushNotificationsEnabled, setPushNotificationsEnabled] = useState(() => {
    return localStorage.getItem('safai_notifications_enabled') === 'true';
  });

  const seenNotifIdsRef = useRef(new Set());
  const initialNotifLoadRef = useRef(true);

  const toggleNotifications = async () => {
    if (pushNotificationsEnabled) {
      setPushNotificationsEnabled(false);
      localStorage.setItem('safai_notifications_enabled', 'false');
    } else {
      if (!('Notification' in window)) {
        alert('This browser does not support desktop notifications.');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setPushNotificationsEnabled(true);
        localStorage.setItem('safai_notifications_enabled', 'true');
        playNotificationSound();
      } else {
        alert('Notification permission denied. Please allow notifications in your browser settings.');
      }
    }
  };

  const userJson = localStorage.getItem('safai_user') || localStorage.getItem('user');
  const workerUser = userJson ? JSON.parse(userJson) : {};

  const syncData = async (isInitial = false) => {
    const token = localStorage.getItem('safai_token') || localStorage.getItem('token');
    if (!token) return;
    const workerId = workerUser.id || workerUser._id;

    try {
      const [repRes, notifRes] = await Promise.all([
        fetch(`${BASE_URL}/api/reports`, { headers: { Authorization: 'Bearer ' + token } }).then((r) => r.json()),
        getWorkerNotifications().then((r) => r.data).catch(() => ({ success: false, notifications: [] })),
      ]);

      if (repRes.success && repRes.reports) {
        const reports = repRes.reports;
        const available = reports.filter((r) => (r.status === 'pending' || r.status === 'open') && !r.assignedWorker);
        const mine = reports.filter((r) => {
          const assignedId = r.assignedWorker?._id || r.assignedWorker;
          return String(assignedId) === String(workerId) && r.status !== 'completed' && r.status !== 'done';
        });
        const completed = reports.filter((r) => {
          const assignedId = r.assignedWorker?._id || r.assignedWorker;
          return String(assignedId) === String(workerId) && (r.status === 'completed' || r.status === 'done');
        });

        setRequests(available);
        setMyRequests(mine);
        setCompletedCount(completed.length);
      }

      if (notifRes.success && Array.isArray(notifRes.notifications)) {
        const list = notifRes.notifications;
        if (initialNotifLoadRef.current) {
          list.forEach((n) => seenNotifIdsRef.current.add(n._id));
          initialNotifLoadRef.current = false;
        } else {
          const newItems = list.filter((n) => !seenNotifIdsRef.current.has(n._id));
          if (newItems.length > 0) {
            newItems.forEach((n) => seenNotifIdsRef.current.add(n._id));
            const newest = newItems[0];
            setLiveAlertToast(newest);
            playNotificationSound();

            if (pushNotificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(lang === 'hi' ? newest.titleHi || newest.title : newest.title, {
                body: `${newest.address}`,
              });
            }
          }
        }
        setNotifications(list);
        setUnreadCount(notifRes.unreadCount ?? list.filter((n) => !n.read).length);
      }
    } catch (err) {
      console.error('Error syncing worker data:', err);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('safai_token') || localStorage.getItem('token');
    if (!token || !workerUser || (workerUser.role !== 'worker' && workerUser.role !== 'admin')) {
      window.location.href = '/worker-login';
      return;
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setWorkerLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          fetch(`${BASE_URL}/api/workers/location`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          }).catch(() => {});
        },
        (err) => console.error('Error fetching worker location:', err)
      );
    }

    syncData(true);
    const interval = setInterval(() => syncData(false), 3500);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAllNotifsRead = async () => {
    try {
      await markWorkerNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAccept = async (reportId) => {
    const token = localStorage.getItem('safai_token') || localStorage.getItem('token');
    setAcceptingId(reportId);
    try {
      const response = await fetch(`${BASE_URL}/api/reports/${reportId}/accept`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      });
      if (!response.ok) {
        if (response.status === 409) {
          const data = await response.json();
          alert(data.message || 'Already taken by another worker.');
          setRequests((prev) => prev.filter((r) => r._id !== reportId));
          return;
        }
        throw new Error('Failed to accept report');
      }
      await syncData(false);
      setActiveTab('mine');
    } catch (err) {
      console.error(err);
      alert('Failed to accept task.');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleMarkDone = async (reportId) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      setLoading(true);
      const token = localStorage.getItem('safai_token') || localStorage.getItem('token');
      try {
        const compressed = await compressImageForUpload(file);
        const formData = new FormData();
        formData.append('afterPhoto', compressed || file);
        const res = await fetch(`${BASE_URL}/api/reports/${reportId}/complete`, {
          method: 'PATCH',
          headers: { Authorization: 'Bearer ' + token },
          body: formData,
        });
        const rawText = await res.text();
        let data = {};
        try { data = JSON.parse(rawText); } catch {}
        if (res.ok && data.success) {
          alert(lang === 'hi' ? '✅ सत्यापित! क्षेत्र साफ चिह्नित किया गया।' : '✅ Verified! Area marked as clean.');
          await syncData(false);
        } else {
          alert('❌ ' + (data.message || (res.status === 413 ? 'Image too large; please pick a smaller photo.' : 'Verification failed')));
        }
      } catch (err) {
        console.error(err);
        alert('❌ Error uploading proof of cleanup.');
      } finally {
        setLoading(false);
      }
    };
    input.click();
  };

  const handleLogout = () => {
    localStorage.removeItem('safai_token');
    localStorage.removeItem('safai_user');
    window.location.href = '/worker-login';
  };

  const latestUnread = notifications.find((n) => !n.read);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F3F4F6', fontFamily: "'Inter', sans-serif", paddingBottom: '82px', boxSizing: 'border-box' }}>
      <style>{`
        .worker-bottom-nav {
          position: fixed; bottom: 0; left: 0; right: 0; height: 68px;
          background: rgba(255,255,255,0.97); backdrop-filter: blur(12px);
          border-top: 1px solid #E5E7EB; display: flex; z-index: 200;
          box-shadow: 0 -4px 20px rgba(0,0,0,0.08);
        }
        .w-nav-tab {
          flex: 1; display: flex; flex-direction: column; align-items: center;
          justify-content: center; gap: 3px; cursor: pointer; border: none; background: none; padding: 8px 4px;
        }
        .worker-card {
          background: white; border-radius: 16px; margin-bottom: 12px;
          overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.06); border: 1px solid #E5E7EB;
        }
      `}</style>

      {/* NOTIFICATION DRAWER */}
      {showNotifDrawer && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 500 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowNotifDrawer(false)} />
          <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '92%', maxWidth: '400px', background: '#fff', display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 36px rgba(0,0,0,0.2)' }}>
            <div style={{ padding: '18px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F9FAFB' }}>
              <div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#111827' }}>🔔 {t('workerAlertsTitle')}</div>
                <div style={{ fontSize: '12px', color: '#6B7280' }}>{unreadCount} {t('unread')}</div>
              </div>
              <button onClick={() => setShowNotifDrawer(false)} style={{ border: 'none', background: '#E5E7EB', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 700 }}>✕</button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              {notifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 16px', color: '#6B7280', fontSize: '13px' }}>{t('noNotifications')}</div>
              ) : (
                notifications.map((n) => {
                  const waste = getWasteTypeInfo(n.wasteType, lang);
                  return (
                    <div
                      key={n._id}
                      onClick={() => markWorkerNotificationsRead(n._id).then(() => syncData(false))}
                      style={{
                        padding: '12px',
                        borderRadius: '14px',
                        marginBottom: '10px',
                        background: n.read ? '#F9FAFB' : '#FFF7F5',
                        border: `1px solid ${n.read ? '#E5E7EB' : '#FDBA74'}`,
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#C1440E' }}>
                          {lang === 'hi' ? (n.titleHi || n.title) : n.title}
                        </span>
                        <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '8px', background: waste.bg, color: waste.color, border: `1px solid ${waste.border}` }}>
                          {waste.icon} {waste.shortLabel}
                        </span>
                      </div>

                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#111827', marginTop: '6px' }}>
                        📍 {n.address}
                      </div>

                      {n.lat && n.lng && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' }}>
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              color: '#fff',
                              background: '#16A34A',
                              padding: '6px 10px',
                              borderRadius: '8px',
                              textDecoration: 'none'
                            }}
                          >
                            🧭 {t('navigate')}
                          </a>
                          <span style={{ fontSize: '11px', color: '#6B7280' }}>
                            {Number(n.lat).toFixed(4)}, {Number(n.lng).toFixed(4)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ padding: '14px', borderTop: '1px solid #E5E7EB' }}>
              <button
                onClick={handleMarkAllNotifsRead}
                style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid #D1D5DB', background: '#F9FAFB', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                {t('markAllRead')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NAVBAR */}
      <nav style={{
        height: '64px',
        background: 'linear-gradient(135deg, #164E32 0%, #2D7A2D 100%)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0 14px',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: '0 2px 10px rgba(0,0,0,0.12)'
      }}>
        <span style={{ fontWeight: 800, color: 'white', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          🌿 {t('appName')}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <LangToggle dark />
          <button
            onClick={() => setShowNotifDrawer(true)}
            style={{
              position: 'relative',
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.28)',
              borderRadius: '10px',
              width: '36px',
              height: '36px',
              fontSize: '18px',
              cursor: 'pointer',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            🔔
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-5px',
                right: '-5px',
                background: '#DC2626',
                color: '#fff',
                borderRadius: '10px',
                padding: '1px 5px',
                fontSize: '10px',
                fontWeight: 800,
                border: '2px solid #164E32'
              }}>
                {unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={handleLogout}
            style={{
              backgroundColor: 'rgba(220, 38, 38, 0.28)',
              color: '#FEE2E2',
              border: '1px solid rgba(254, 202, 202, 0.45)',
              borderRadius: '18px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {t('logout')}
          </button>
        </div>
      </nav>

      {/* LIVE DIRECT ALERT BANNER (Shows newest direct alert with full address) */}
      {(liveAlertToast || latestUnread) && (
        <div style={{ maxWidth: '520px', margin: '12px auto 0', padding: '0 14px' }}>
          {(() => {
            const alertItem = liveAlertToast || latestUnread;
            const waste = getWasteTypeInfo(alertItem.wasteType, lang);
            return (
              <div style={{
                background: 'linear-gradient(135deg, #FFF7ED, #FEF2F2)',
                border: '1.5px solid #F97316',
                borderRadius: '14px',
                padding: '12px 14px',
                boxShadow: '0 6px 20px rgba(249,115,22,0.16)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#C2410C' }}>
                    🚨 {lang === 'hi' ? (alertItem.titleHi || alertItem.title) : alertItem.title}
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '8px', background: waste.bg, color: waste.color, border: `1px solid ${waste.border}` }}>
                    {waste.icon} {waste.shortLabel}
                  </span>
                </div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#111827', marginTop: '6px' }}>
                  📍 {alertItem.address}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                  {alertItem.lat && alertItem.lng && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${alertItem.lat},${alertItem.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ background: '#16A34A', color: '#fff', fontSize: '11px', fontWeight: 700, padding: '6px 10px', borderRadius: '8px', textDecoration: 'none' }}
                    >
                      🧭 {t('navigate')}
                    </a>
                  )}
                  <button
                    onClick={() => setShowNotifDrawer(true)}
                    style={{ background: '#fff', border: '1px solid #D1D5DB', color: '#374151', fontSize: '11px', fontWeight: 700, padding: '6px 10px', borderRadius: '8px', cursor: 'pointer' }}
                  >
                    🔔 {t('notifications')} ({unreadCount})
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* MAIN CONTAINER */}
      <main style={{ maxWidth: '520px', margin: '0 auto', boxSizing: 'border-box' }}>
        {loading && (
          <div style={{ textAlign: 'center', padding: '40px 16px', color: '#6B7280', fontWeight: 600 }}>
            🔄 {t('pleaseWait')}
          </div>
        )}

        {/* Live Requests Tab */}
        {!loading && activeTab === 'available' && (
          <div style={{ padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#111827' }}>📋 {t('liveRequests')}</h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#6B7280' }}>
                  {lang === 'hi' ? 'भारत भर में उपलब्ध कचरा सफाई अनुरोध' : 'Open cleanup requests with exact address'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', background: '#E5E7EB', borderRadius: '10px', padding: '3px', marginBottom: '14px' }}>
              <button onClick={() => setAvailableView('list')} style={{ flex: 1, padding: '8px', border: 'none', background: availableView === 'list' ? 'white' : 'transparent', fontWeight: 700, fontSize: '13px', borderRadius: '8px', cursor: 'pointer', color: availableView === 'list' ? '#164E32' : '#6B7280' }}>
                📋 {lang === 'hi' ? 'सूची' : 'List View'}
              </button>
              <button onClick={() => setAvailableView('map')} style={{ flex: 1, padding: '8px', border: 'none', background: availableView === 'map' ? 'white' : 'transparent', fontWeight: 700, fontSize: '13px', borderRadius: '8px', cursor: 'pointer', color: availableView === 'map' ? '#164E32' : '#6B7280' }}>
                🗺️ {lang === 'hi' ? 'मैप' : 'Map View'}
              </button>
            </div>

            {availableView === 'list' ? (
              requests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: '#6B7280', background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB' }}>
                  <div style={{ fontSize: '48px', marginBottom: '12px' }}>✅</div>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#111827' }}>
                    {lang === 'hi' ? 'कोई लंबित अनुरोध नहीं!' : 'No open requests!'}
                  </div>
                  <div style={{ fontSize: '13px', marginTop: '4px' }}>
                    {lang === 'hi' ? 'अपने नियुक्त कार्य देखने के लिए सक्रिय कार्य टैब खोलें।' : 'Check Active Jobs tab for tasks directly assigned to you.'}
                  </div>
                </div>
              ) : (
                requests.map((report) => {
                  const lat = report.location?.lat || report.lat;
                  const lng = report.location?.lng || report.lng;
                  const address = report.location?.address || `GPS ${lat?.toFixed(4)}, ${lng?.toFixed(4)}`;
                  const reason = report.aiResult?.reason || report.aiReason || 'Garbage detected';
                  const waste = getWasteTypeInfo(report.wasteType || report.aiResult?.wasteType, lang);
                  const dist = workerLocation ? getDistance(workerLocation.lat, workerLocation.lng, lat, lng) : null;

                  return (
                    <div key={report._id} className="worker-card">
                      <img src={report.imageUrl} alt="Garbage report" style={{ width: '100%', height: '165px', objectFit: 'cover' }} />
                      <div style={{ padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ background: waste.bg, color: waste.color, border: `1px solid ${waste.border}`, borderRadius: '8px', padding: '3px 9px', fontSize: '11px', fontWeight: 800 }}>
                            {waste.icon} {waste.label}
                          </span>
                          <span style={{ background: '#FEF2F2', color: '#DC2626', borderRadius: '6px', padding: '2px 8px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
                            {report.priority || report.severity}
                          </span>
                        </div>

                        <div style={{ fontSize: '13px', color: '#111827', marginTop: '8px', fontWeight: 700 }}>
                          📍 {address}
                        </div>

                        {dist !== null && (
                          <div style={{ fontSize: '12px', color: '#16A34A', fontWeight: 700, marginTop: '4px' }}>
                            📏 {formatDistance(dist)}
                          </div>
                        )}

                        <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '6px', fontStyle: 'italic' }}>"{reason}"</div>

                        <button
                          onClick={() => handleAccept(report._id)}
                          disabled={acceptingId === report._id}
                          style={{ width: '100%', backgroundColor: '#16A34A', color: 'white', borderRadius: '12px', border: 'none', padding: '12px', fontWeight: 700, marginTop: '10px', cursor: 'pointer' }}
                        >
                          {acceptingId === report._id ? t('accepting') : t('acceptTask')}
                        </button>
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              <div style={{ height: 'calc(100vh - 280px)', borderRadius: '16px', overflow: 'hidden', border: '1px solid #E5E7EB' }}>
                <MapContainer center={workerLocation ? [workerLocation.lat, workerLocation.lng] : [22.5937, 78.9629]} zoom={workerLocation ? 12 : 5} style={{ height: '100%', width: '100%' }}>
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  {workerLocation && (
                    <Marker position={[workerLocation.lat, workerLocation.lng]} icon={blueIcon}>
                      <Popup>Your Location</Popup>
                    </Marker>
                  )}
                  {requests.map((report) => {
                    const lat = report.location?.lat;
                    const lng = report.location?.lng;
                    if (!lat || !lng) return null;
                    return (
                      <Marker key={report._id} position={[lat, lng]} icon={redIcon}>
                        <Popup>
                          <div style={{ width: '180px' }}>
                            <img src={report.imageUrl} alt="Garbage" style={{ width: '100%', height: '80px', objectFit: 'cover', borderRadius: '8px', marginBottom: '6px' }} />
                            <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>📍 {report.location?.address}</div>
                            <button onClick={() => handleAccept(report._id)} style={{ width: '100%', background: '#16A34A', color: '#fff', border: 'none', borderRadius: '8px', padding: '8px', fontWeight: 700, cursor: 'pointer' }}>
                              {t('acceptTask')}
                            </button>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>
              </div>
            )}
          </div>
        )}

        {/* Active Jobs Tab (Assigned directly to this worker!) */}
        {!loading && activeTab === 'mine' && (
          <div style={{ padding: '16px' }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '19px', fontWeight: 800, color: '#111827' }}>✅ {t('activeJobs')} ({myRequests.length})</h2>
            {myRequests.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', color: '#6B7280', background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>🎉</div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#111827' }}>
                  {lang === 'hi' ? 'कोई सक्रिय कार्य नहीं है' : 'No active jobs right now'}
                </div>
              </div>
            ) : (
              myRequests.map((report) => {
                const lat = report.location?.lat || report.lat;
                const lng = report.location?.lng || report.lng;
                const address = report.location?.address || `GPS ${lat?.toFixed(4)}, ${lng?.toFixed(4)}`;
                const reason = report.aiResult?.reason || report.aiReason || 'Garbage detected';
                const waste = getWasteTypeInfo(report.wasteType || report.aiResult?.wasteType, lang);

                return (
                  <div key={report._id} className="worker-card">
                    <img src={report.imageUrl} alt="Garbage report" style={{ width: '100%', height: '165px', objectFit: 'cover' }} />
                    <div style={{ padding: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ background: waste.bg, color: waste.color, border: `1px solid ${waste.border}`, borderRadius: '8px', padding: '3px 9px', fontSize: '11px', fontWeight: 800 }}>
                          {waste.icon} {waste.label}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#16A34A' }}>{waste.bin}</span>
                      </div>

                      <div style={{ fontSize: '14px', color: '#111827', marginTop: '8px', fontWeight: 700 }}>
                        📍 {address}
                      </div>
                      <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '5px', fontStyle: 'italic' }}>"{reason}"</div>

                      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                        <button
                          onClick={() => window.open(`https://maps.google.com/?q=${lat},${lng}`, '_blank')}
                          style={{ flex: 1, backgroundColor: '#111827', color: 'white', borderRadius: '10px', border: 'none', padding: '11px', fontWeight: 700, cursor: 'pointer', fontSize: '13px' }}
                        >
                          🧭 {t('navigate')}
                        </button>
                        <button
                          onClick={() => handleMarkDone(report._id)}
                          style={{ flex: 1.4, backgroundColor: '#16A34A', color: 'white', borderRadius: '10px', border: 'none', padding: '11px', fontWeight: 700, cursor: 'pointer', fontSize: '13px' }}
                        >
                          ✅ {t('markDone')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Profile Tab */}
        {!loading && activeTab === 'profile' && (
          <div style={{ paddingBottom: '24px' }}>
            <div style={{ background: 'linear-gradient(135deg, #164E32, #2D7A2D)', padding: '28px 20px 36px', textAlign: 'center', color: 'white' }}>
              <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', border: '3px solid rgba(255,255,255,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px', fontSize: '32px', fontWeight: 800 }}>
                {workerUser.name?.[0]?.toUpperCase() || 'W'}
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{workerUser.name}</div>
              <div style={{ fontSize: '13px', opacity: 0.82, marginTop: '4px' }}>📍 {workerUser.ward || t('allIndia')}</div>
            </div>

            <div style={{ margin: '-18px 16px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ background: 'white', borderRadius: '14px', padding: '16px', textAlign: 'center', boxShadow: '0 4px 14px rgba(0,0,0,0.06)' }}>
                <div style={{ fontSize: '26px', fontWeight: 800, color: '#C1440E' }}>{myRequests.length}</div>
                <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 600 }}>{t('activeJobs')}</div>
              </div>
              <div style={{ background: 'white', borderRadius: '14px', padding: '16px', textAlign: 'center', boxShadow: '0 4px 14px rgba(0,0,0,0.06)' }}>
                <div style={{ fontSize: '26px', fontWeight: 800, color: '#16A34A' }}>{completedCount}</div>
                <div style={{ fontSize: '12px', color: '#6B7280', fontWeight: 600 }}>{t('cleaned')}</div>
              </div>
            </div>

            <div style={{ margin: '0 16px', background: 'white', borderRadius: '16px', padding: '16px', border: '1px solid #E5E7EB' }}>
              <div style={{ fontSize: '12px', color: '#6B7280' }}>{t('phone')}</div>
              <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>📞 {workerUser.phone}</div>
              <div style={{ fontSize: '12px', color: '#6B7280' }}>{t('ward')}</div>
              <div style={{ fontSize: '15px', fontWeight: 700 }}>📍 {workerUser.ward || t('allIndia')}</div>
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {!loading && activeTab === 'settings' && (
          <div style={{ padding: '16px' }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '19px', fontWeight: 800, color: '#111827' }}>⚙️ {t('settings')}</h2>
            <div style={{ background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '14px', fontWeight: 600 }}>
                  {lang === 'hi' ? 'पुश साउंड अलर्ट' : 'Push & Sound Alerts'}
                </span>
                <div
                  onClick={toggleNotifications}
                  style={{
                    width: '48px',
                    height: '24px',
                    borderRadius: '12px',
                    background: pushNotificationsEnabled ? '#16A34A' : '#D1D5DB',
                    padding: '2px',
                    display: 'flex',
                    justifyContent: pushNotificationsEnabled ? 'flex-end' : 'flex-start',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'white' }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F3F4F6', paddingTop: '12px' }}>
                <span style={{ fontSize: '14px', fontWeight: 600 }}>{lang === 'hi' ? 'भाषा चुनें' : 'Language'}</span>
                <LangToggle />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* BOTTOM NAVIGATION BAR */}
      <div className="worker-bottom-nav">
        {[
          { id: 'profile', icon: '👤', label: t('profile') },
          { id: 'available', icon: '📋', label: t('liveRequests'), count: requests.length },
          { id: 'mine', icon: '✅', label: t('activeJobs'), count: myRequests.length },
          { id: 'settings', icon: '⚙️', label: t('settings') },
        ].map((tab) => (
          <button
            key={tab.id}
            className="w-nav-tab"
            onClick={() => setActiveTab(tab.id)}
            style={{ color: activeTab === tab.id ? '#16A34A' : '#9CA3AF', position: 'relative' }}
          >
            <span style={{ fontSize: '21px' }}>{tab.icon}</span>
            <span style={{ fontSize: '10px', fontWeight: 700 }}>{tab.label}</span>
            {tab.count > 0 && (
              <span style={{
                position: 'absolute',
                top: '5px',
                right: 'calc(50% - 20px)',
                background: tab.id === 'mine' ? '#C1440E' : '#DC2626',
                color: 'white',
                borderRadius: '10px',
                padding: '1px 5px',
                fontSize: '9px',
                fontWeight: 800
              }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export default WorkerDashboard;
