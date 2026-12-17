import { useRef, useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLang, LangToggle, getWasteTypeInfo } from '../context/LanguageContext';
import { submitReport, deleteReport } from '../services/api';
import { compressImageForUpload } from '../utils/compressImage';
import { analyzeImageInBrowser, warmUpVisionModel } from '../utils/visionPrecheck';

const INDIA_CITIES = [
  { name: 'New Delhi', lat: 28.6139, lng: 77.2090 },
  { name: 'Mumbai', lat: 19.0760, lng: 72.8777 },
  { name: 'Indore', lat: 22.7196, lng: 75.8577 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Hyderabad', lat: 17.3850, lng: 78.4867 },
  { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { name: 'Patna', lat: 25.5941, lng: 85.1376 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
];

const BASE_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace('/api', '')
  : '';

const playChimeSound = () => {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const osc1 = audioContext.createOscillator();
    const gain1 = audioContext.createGain();
    osc1.connect(gain1);
    gain1.connect(audioContext.destination);
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, audioContext.currentTime);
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
      osc2.frequency.setValueAtTime(880, audioContext.currentTime);
      gain2.gain.setValueAtTime(0.08, audioContext.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.3);
      osc2.start();
      osc2.stop(audioContext.currentTime + 0.3);
    }, 100);
  } catch (err) {
    console.error('Error playing notification sound:', err);
  }
};

function ReportPage() {
  const { user, logout } = useAuth();
  const { t, lang } = useLang();

  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const gateFileInputRef = useRef(null);
  const cameraFallbackInputRef = useRef(null);
  const streamRef = useRef(null);

  const [stream, setStream] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [capturedPreview, setCapturedPreview] = useState('');
  const [location, setLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'idle' | 'checking' | 'granted' | 'approx' | 'manual'
  const [gpsCityHint, setGpsCityHint] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);
  const [view, setView] = useState('camera'); // 'camera' | 'preview' | 'result'
  const [facingMode, setFacingMode] = useState('environment');
  const [isHovered, setIsHovered] = useState(false);
  const [permissionRequested, setPermissionRequested] = useState(false);

  const queryParams = new URLSearchParams(window.location.search);
  const initialPage = queryParams.get('page') || 'camera';
  const [activePage, setActivePage] = useState(initialPage);
  const [myReports, setMyReports] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [workersLoading, setWorkersLoading] = useState(false);

  const [notifications, setNotifications] = useState(() => {
    const saved = localStorage.getItem('safai_user_notifications');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse notifications', e);
      }
    }
    return [];
  });
  const [showNotif, setShowNotif] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const isInitialLoadRef = useRef(true);
  const prevReportsRef = useRef([]);

  const handleReportsUpdate = (newReports) => {
    if (isInitialLoadRef.current) {
      prevReportsRef.current = newReports;
      isInitialLoadRef.current = false;
      return;
    }

    const prevReportsMap = new Map(prevReportsRef.current.map((r) => [r._id, r]));
    const pendingNewNotifs = [];
    let shouldPlaySound = false;

    newReports.forEach((report) => {
      const prevReport = prevReportsMap.get(report._id);
      if (prevReport) {
        const prevStatus = prevReport.status;
        const newStatus = report.status;
        const wasPending = prevStatus === 'open' || prevStatus === 'pending';
        const isAssigned = newStatus === 'assigned' || newStatus === 'accepted';
        const wasNotCompleted = prevStatus !== 'completed' && prevStatus !== 'done';
        const isCompleted = newStatus === 'completed' || newStatus === 'done';

        const lat = report.location?.lat || report.lat;
        const lng = report.location?.lng || report.lng;
        const addr =
          report.location?.address ||
          (lat && lng ? `${Number(lat).toFixed(4)}°N, ${Number(lng).toFixed(4)}°E` : 'Location saved');

        if (wasPending && isAssigned) {
          const workerName = report.assignedWorker?.name || 'Safai Karamchari';
          const text = `Report at ${addr} was accepted by ${workerName}!`;
          pendingNewNotifs.push({
            id: Date.now() + '-' + Math.random().toString(36).slice(2, 9),
            text,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false,
            icon: '🚗',
            timestamp: new Date().toISOString()
          });
          shouldPlaySound = true;
        } else if (wasNotCompleted && isCompleted) {
          const text = `Report at ${addr} has been marked as cleaned!`;
          pendingNewNotifs.push({
            id: Date.now() + '-' + Math.random().toString(36).slice(2, 9),
            text,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false,
            icon: '✅',
            timestamp: new Date().toISOString()
          });
          shouldPlaySound = true;
        }
      }
    });

    if (pendingNewNotifs.length > 0) {
      setNotifications((prev) => {
        const updated = [...pendingNewNotifs, ...prev];
        localStorage.setItem('safai_user_notifications', JSON.stringify(updated));
        return updated;
      });
      if (shouldPlaySound) playChimeSound();
    }

    prevReportsRef.current = newReports;
  };

  const handleDeleteAccount = async () => {
    const token = localStorage.getItem('safai_token');
    setDeleting(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/me`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token }
      });
      const data = await res.json();
      if (data.success) {
        localStorage.removeItem('safai_token');
        localStorage.removeItem('safai_user');
        localStorage.removeItem('safai_user_notifications');
        localStorage.removeItem('safai_notifications_enabled');
        window.location.href = '/';
      } else {
        alert('Failed to delete account: ' + (data.message || 'Unknown error'));
        setDeleting(false);
        setShowDeleteConfirm(false);
      }
    } catch (err) {
      console.error(err);
      alert('Network error. Please try again.');
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleDeleteReport = async (id) => {
    if (!window.confirm(lang === 'hi' ? 'क्या आप यह रिपोर्ट हटाना चाहते हैं?' : 'Are you sure you want to delete this report?')) return;
    try {
      setReportsLoading(true);
      await deleteReport(id);
      setMyReports((prev) => prev.filter((r) => r._id !== id));
    } catch (err) {
      console.error(err);
      alert('Failed to delete report.');
    } finally {
      setReportsLoading(false);
    }
  };

  useEffect(() => {
    setReportsLoading(true);
    fetch(`${BASE_URL}/api/reports`)
      .then((r) => r.json())
      .then((d) => {
        setMyReports(d.reports || []);
        setReportsLoading(false);
        handleReportsUpdate(d.reports || []);
      })
      .catch(() => setReportsLoading(false));
  }, []);

  useEffect(() => {
    if (activePage === 'myreports') {
      setReportsLoading(true);
      fetch(`${BASE_URL}/api/reports`)
        .then((r) => r.json())
        .then((d) => {
          setMyReports(d.reports || []);
          setReportsLoading(false);
          handleReportsUpdate(d.reports || []);
        })
        .catch(() => setReportsLoading(false));
    }
    if (activePage === 'workers') {
      setWorkersLoading(true);
      fetch(`${BASE_URL}/api/workers`)
        .then((r) => r.json())
        .then((d) => {
          setWorkers(d.workers || []);
          setWorkersLoading(false);
        })
        .catch(() => setWorkersLoading(false));
    }
  }, [activePage]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetch(`${BASE_URL}/api/reports`)
        .then((r) => r.json())
        .then((d) => {
          if (d.success && d.reports) {
            setMyReports(d.reports);
            handleReportsUpdate(d.reports);
          }
        })
        .catch((err) => console.error('Error polling reports:', err));
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const getPositionAsync = (options) =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject({ code: 0 });
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

  const resolveLocationSafely = async () => {
    setGpsStatus('checking');
    try {
      const pos = await getPositionAsync({ enableHighAccuracy: true, timeout: 4500, maximumAge: 60000 });
      setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setGpsStatus('granted');
      setGpsCityHint('');
      return;
    } catch (err1) {
      if (err1?.code !== 1) {
        try {
          const pos2 = await getPositionAsync({ enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 });
          setLocation({ lat: pos2.coords.latitude, lng: pos2.coords.longitude });
          setGpsStatus('granted');
          setGpsCityHint('');
          return;
        } catch {}
      }
    }

    // Approximate IP-city fallback when browser blocks GPS or times out indoors
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const resp = await fetch('https://ipapi.co/json/', { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const ip = await resp.json();
        if (ip && typeof ip.latitude === 'number' && typeof ip.longitude === 'number') {
          setLocation({ lat: ip.latitude, lng: ip.longitude });
          setGpsStatus('approx');
          const hint = [ip.city, ip.region].filter(Boolean).join(', ');
          if (hint) setGpsCityHint(hint);
          return;
        }
      }
    } catch {}

    setLocation((prev) => prev || { lat: 28.6139, lng: 77.2090 });
    setGpsStatus('manual');
  };

  useEffect(() => {
    warmUpVisionModel();
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' }).then((res) => {
        if (res.state === 'granted') {
          resolveLocationSafely();
        }
      }).catch(() => {});
    }
  }, []);

  const startCamera = async ({ triggerFallbackOnError = false } = {}) => {
    stopCamera();
    try {
      let mediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      } catch {
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      setStream(mediaStream);
      streamRef.current = mediaStream;
      if (videoRef.current) videoRef.current.srcObject = mediaStream;
      setCameraActive(true);
      return true;
    } catch (err) {
      console.error('Camera error:', err);
      if (triggerFallbackOnError && cameraFallbackInputRef.current) {
        cameraFallbackInputRef.current.click();
      }
      return false;
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setStream(null);
    setCameraActive(false);
  };

  const requestPermissions = async () => {
    setPermissionRequested(true);
    resolveLocationSafely();
    await startCamera({ triggerFallbackOnError: true });
    setPermissionRequested(false);
  };

  const handleGalleryFromGate = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setSubmitError('');
    setCapturedPhoto(file);
    setCapturedPreview(URL.createObjectURL(file));
    if (!location) {
      resolveLocationSafely();
    }
    setView('preview');
  };

  useEffect(() => {
    if (view === 'camera' && location && permissionRequested && activePage === 'camera') {
      startCamera();
    }
    return () => stopCamera();
  }, [facingMode, view, activePage]);

  useEffect(() => {
    if (stream && videoRef.current) videoRef.current.srcObject = stream;
  }, [stream, cameraActive]);

  const capturePhoto = () => {
    if (!videoRef.current || !videoRef.current.videoWidth || !videoRef.current.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `garbage_${Date.now()}.jpg`, { type: 'image/jpeg' });
      setSubmitError('');
      setCapturedPhoto(file);
      setCapturedPreview(URL.createObjectURL(blob));
      stopCamera();
      setView('preview');
    }, 'image/jpeg', 0.85);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) {
      setSubmitError('');
      setCapturedPhoto(file);
      setCapturedPreview(URL.createObjectURL(file));
      stopCamera();
      setView('preview');
    }
  };

  const flipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleSubmit = async () => {
    if (!capturedPhoto) return;
    const coords = location || { lat: 28.6139, lng: 77.2090 };
    setLoading(true);
    setSubmitError('');
    try {
      const uploadFile = await compressImageForUpload(capturedPhoto);
      if (uploadFile && uploadFile.size > 4.2 * 1024 * 1024) {
        setSubmitError(
          lang === 'hi'
            ? 'फोटो बहुत बड़ी है (4 MB से कम फोटो चुनें या कैमरे से फोटो लें)।'
            : 'Photo is too large (over 4 MB). Please retake or select a standard JPEG/PNG photo.'
        );
        return;
      }

      const visionCheck = await analyzeImageInBrowser(uploadFile || capturedPhoto);
      if (visionCheck.rejected) {
        setSubmitError(lang === 'hi' ? visionCheck.reasonHi : visionCheck.reasonEn);
        return;
      }

      const formData = new FormData();
      formData.append('photo', uploadFile || capturedPhoto);
      formData.append('lat', coords.lat);
      formData.append('lng', coords.lng);
      formData.append('address', manualAddress.trim());
      formData.append('gpsManual', String(gpsStatus !== 'granted'));
      if (visionCheck.hint) {
        formData.append('clientHint', visionCheck.hint);
      }

      const res = await submitReport(formData);
      setResult(res.data);
      setView('result');
      setManualAddress('');

      fetch(`${BASE_URL}/api/reports`)
        .then((r) => r.json())
        .then((d) => setMyReports(d.reports || []));
    } catch (err) {
      console.error('Report submit error:', err);
      const status = err.response?.status;
      const data = err.response?.data || {};
      const friendlyMsg =
        status === 413
          ? (lang === 'hi' ? 'फोटो साइज बड़ा है — कृपया छोटी फोटो या कैमरे से दोबारा प्रयास करें।' : 'Photo file is too large for upload. Please retake or pick a smaller photo.')
          : data.notGarbage
          ? (lang === 'hi' ? (data.messageHi || data.message) : data.message)
          : data.message || (lang === 'hi' ? 'फोटो स्कैन करने में समस्या आई। कृपया इंटरनेट चेक करें और दोबारा प्रयास करें।' : 'Failed to scan & submit photo. Please retry.');
      setSubmitError(friendlyMsg);
    } finally {
      setLoading(false);
    }
  };

  const helplines = [
    { name: lang === 'hi' ? 'स्वच्छ भारत राष्ट्रीय हेल्पलाइन' : 'Swachh Bharat National Helpline', phone: '1969', ward: t('allIndia'), emoji: '🇮🇳', bg: '#FFFBEB', border: '#FDE68A', btnBg: '#D97706' },
    { name: lang === 'hi' ? 'राष्ट्रीय नगर निगम हेल्पलाइन' : 'National Municipal Helpline', phone: '1533', ward: lang === 'hi' ? 'सभी नगर निगम' : 'All Municipal Corporations', emoji: '🏛️', bg: '#F0FDF4', border: '#BBF7D0', btnBg: '#16A34A' },
    { name: lang === 'hi' ? 'CPCB ई-कचरा व खतरनाक कचरा' : 'CPCB E-Waste & Hazardous Helpline', phone: '1800-11-0031', ward: lang === 'hi' ? 'केंद्रीय प्रदूषण नियंत्रण बोर्ड' : 'Central Pollution Control Board', emoji: '🔋', bg: '#EFF6FF', border: '#BFDBFE', btnBg: '#2563EB' },
  ];

  return (
    <div style={{ fontFamily: "'Inter',system-ui,sans-serif", minHeight: '100vh', background: '#F3F4F6', position: 'relative' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
        * { box-sizing: border-box; }
        .bnav {
          position:fixed; bottom:0; left:0; right:0; height:68px;
          background:rgba(255,255,255,0.97); backdrop-filter:blur(16px);
          border-top:1px solid #E5E7EB; display:flex; z-index:300;
          padding-bottom:env(safe-area-inset-bottom);
          height:calc(68px + env(safe-area-inset-bottom));
          box-shadow:0 -4px 24px rgba(0,0,0,0.08);
        }
        .bnav-tab {
          flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;
          gap:3px; border:none; background:none; cursor:pointer; position:relative; padding:6px 4px;
        }
        .bnav-tab.act { color:#C1440E; }
        .bnav-tab:not(.act) { color:#9CA3AF; }
        .bnav-tab.act::after {
          content:''; position:absolute; top:0; left:25%; right:25%; height:3px; background:#C1440E; border-radius:0 0 6px 6px;
        }
        .bnav-icon { font-size:21px; line-height:1; }
        .bnav-label { font-size:10px; font-weight:700; }
        .rcard, .wcard {
          background:white; border-radius:18px; margin-bottom:14px; overflow:hidden;
          box-shadow:0 4px 18px rgba(0,0,0,0.06); border:1px solid #E5E7EB;
        }
        .pulse-dot { width:7px; height:7px; border-radius:50%; background:#16A34A; display:inline-block; margin-right:4px; }
        .camera-overlay-bottom {
          position: absolute; bottom: 0; left: 0; right: 0; padding: 24px 20px 40px;
          background: linear-gradient(0deg, rgba(0,0,0,0.75) 0%, transparent 100%);
          display: flex; align-items: center; justify-content: space-between; z-index: 10;
        }
        .camera-overlay-top {
          position: absolute; top: 0; left: 0; right: 0; padding: 18px;
          background: linear-gradient(180deg, rgba(0,0,0,0.55) 0%, transparent 100%);
          display: flex; justify-content: space-between; align-items: center; z-index: 10;
        }
        .icon-btn {
          width: 50px; height: 50px; border-radius: 50%; background: rgba(255,255,255,0.2);
          border: 2px solid rgba(255,255,255,0.5); display: flex; align-items: center; justify-content: center; cursor: pointer;
        }
        .capture-ring {
          width: 78px; height: 78px; border-radius: 50%; border: 3px solid white;
          display: flex; align-items: center; justify-content: center; cursor: pointer; background: none;
        }
        .capture-inner { width: 62px; height: 62px; border-radius: 50%; background: white; }
        .camera-shell {
          display: flex; flex-direction: column; width: 100%; overflow: hidden;
          height: calc(100vh - 68px); height: calc(100dvh - 68px);
        }
        .preview-overlay {
          position: fixed; inset: 0; height: 100vh; height: 100dvh;
          background-color: #111827; z-index: 350;
          display: flex; flex-direction: column; overflow: hidden;
        }
      `}</style>

      {/* NOTIFICATION DRAWER */}
      {showNotif && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} onClick={() => setShowNotif(false)} />
          <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '88%', maxWidth: '360px', background: 'white', boxShadow: '-8px 0 40px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '20px', borderBottom: '1px solid #F0F0F5', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#111827' }}>{t('notifications')}</div>
                <div style={{ fontSize: '12px', color: '#9CA3AF' }}>{unreadCount} {t('unread')}</div>
              </div>
              <button onClick={() => setShowNotif(false)} style={{ background: '#F3F4F6', border: 'none', borderRadius: '50%', width: '34px', height: '34px', cursor: 'pointer', fontWeight: 700 }}>✕</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() =>
                    setNotifications((prev) => {
                      const updated = prev.map((x) => (x.id === n.id ? { ...x, read: true } : x));
                      localStorage.setItem('safai_user_notifications', JSON.stringify(updated));
                      return updated;
                    })
                  }
                  style={{ padding: '12px', borderRadius: '12px', marginBottom: '8px', background: n.read ? '#FAFAFA' : '#FFF7F5', border: `1px solid ${n.read ? '#E5E7EB' : '#FDBA74'}`, cursor: 'pointer', display: 'flex', gap: '10px' }}
                >
                  <span style={{ fontSize: '20px' }}>{n.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: n.read ? 500 : 700, color: '#111827' }}>{n.text}</div>
                    <div style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '3px' }}>{n.time}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ padding: '14px', borderTop: '1px solid #E5E7EB' }}>
              <button
                onClick={() =>
                  setNotifications((prev) => {
                    const updated = prev.map((n) => ({ ...n, read: true }));
                    localStorage.setItem('safai_user_notifications', JSON.stringify(updated));
                    return updated;
                  })
                }
                style={{ width: '100%', background: '#F3F4F6', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '11px', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                {t('markAllRead')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP NAVBAR (non-camera pages) */}
      {activePage !== 'camera' && (
        <nav style={{ position: 'sticky', top: 0, zIndex: 200, height: '64px', background: 'rgba(255,255,255,0.96)', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: 'linear-gradient(135deg,#C1440E,#16A34A)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>♻️</div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 900, color: '#111827' }}>{t('appName')}</div>
              <div style={{ fontSize: '9px', color: '#16A34A', fontWeight: 700 }}>🇮🇳 {t('allIndia')}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <LangToggle />
            <button onClick={() => setShowNotif(true)} style={{ position: 'relative', background: '#F3F4F6', border: '1px solid #E5E7EB', borderRadius: '10px', width: '36px', height: '36px', cursor: 'pointer', fontSize: '17px' }}>
              🔔
              {unreadCount > 0 && (
                <span style={{ position: 'absolute', top: '-4px', right: '-4px', background: '#DC2626', color: 'white', borderRadius: '10px', padding: '1px 5px', fontSize: '9px', fontWeight: 800 }}>
                  {unreadCount}
                </span>
              )}
            </button>
            <button onClick={() => setActivePage('profile')} style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg,#C1440E,#9A3412)', border: 'none', cursor: 'pointer', color: 'white', fontSize: '15px', fontWeight: 800 }}>
              {user?.name?.[0]?.toUpperCase()}
            </button>
          </div>
        </nav>
      )}

      {/* CAMERA VIEW */}
      {activePage === 'camera' && view === 'camera' && (
        <div className="camera-shell">
          <nav style={{ height: '62px', flexShrink: 0, backgroundColor: '#FFFFFF', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 14px', zIndex: 100 }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ color: '#164E32', fontWeight: 800, fontSize: '14px' }}>🌿 {t('appName')}</span>
              <span style={{ fontSize: '9px', color: '#16A34A', fontWeight: 700 }}>🇮🇳 {t('subtitle')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <LangToggle />
              <button onClick={logout} style={{ border: '1px solid #E5E7EB', backgroundColor: '#FFFFFF', color: '#DC2626', borderRadius: '18px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                {t('logout')}
              </button>
            </div>
          </nav>

          {(!cameraActive) ? (
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', backgroundColor: '#F3F4F6', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: '20px', textAlign: 'center' }}>
              <div style={{ maxWidth: '420px', width: '100%', background: '#fff', borderRadius: '24px', padding: '24px 20px', boxShadow: '0 12px 32px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '42px', marginBottom: '10px' }}>📸</div>
                <span style={{ display: 'inline-block', fontSize: '11px', fontWeight: 700, color: '#16A34A', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '20px', padding: '4px 10px', marginBottom: '10px' }}>
                  {lang === 'hi' ? 'सूखा कचरा 📦 + गीला कचरा 🥬 AI पहचान (केवल कचरे की फोटो)' : 'Dry 📦 + Wet 🥬 Garbage-Only AI Detection'}
                </span>
                <h2 style={{ margin: '0 0 8px 0', fontSize: '19px', fontWeight: 800, color: '#111827' }}>{t('cameraPermissionTitle')}</h2>
                <p style={{ margin: '0 0 14px 0', fontSize: '12.5px', color: '#4B5563', lineHeight: 1.5 }}>{t('cameraPermissionDesc')}</p>

                <div style={{ background: gpsStatus === 'granted' ? '#F0FDF4' : '#FFFBEB', border: `1px solid ${gpsStatus === 'granted' ? '#BBF7D0' : '#FDE68A'}`, borderRadius: '10px', padding: '8px 10px', marginBottom: '14px', fontSize: '11.5px', fontWeight: 700, color: gpsStatus === 'granted' ? '#15803D' : '#92400E', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span>
                    {gpsStatus === 'granted'
                      ? (lang === 'hi' ? '🟢 GPS लोकेशन तैयार है' : '🟢 Live GPS Ready')
                      : gpsStatus === 'checking'
                      ? (lang === 'hi' ? '⏳ GPS जाँचा जा रहा है...' : '⏳ Checking GPS...')
                      : gpsStatus === 'approx'
                      ? (lang === 'hi' ? `🟡 अनुमानित लोकेशन: ${gpsCityHint || 'भारत'}` : `🟡 Approx Location: ${gpsCityHint || 'India'}`)
                      : (lang === 'hi' ? '📍 GPS बंद है — आप फोटो के बाद शहर/पता चुन सकते हैं' : '📍 GPS off — you can select city/address after photo')}
                  </span>
                  <button type="button" onClick={resolveLocationSafely} style={{ background: 'white', border: '1px solid #D1D5DB', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                    🔄 {lang === 'hi' ? 'GPS' : 'Retry'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={requestPermissions}
                  disabled={permissionRequested}
                  style={{ background: 'linear-gradient(135deg, #C1440E, #9A3412)', color: 'white', border: 'none', borderRadius: '12px', padding: '13px 18px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', width: '100%', marginBottom: '9px', boxShadow: '0 4px 14px rgba(193,68,14,0.3)' }}
                >
                  📷 {permissionRequested ? t('pleaseWait') : t('enableCameraGps')}
                </button>

                <button
                  type="button"
                  onClick={() => cameraFallbackInputRef.current.click()}
                  style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1.5px solid #BFDBFE', borderRadius: '12px', padding: '12px 18px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer', width: '100%', marginBottom: '9px' }}
                >
                  📱 {lang === 'hi' ? 'सीधे फ़ोन कैमरे से फोटो लें (Instant Camera)' : 'Take Photo Directly (Phone Camera)'}
                </button>

                <button
                  type="button"
                  onClick={() => gateFileInputRef.current.click()}
                  style={{ background: '#F0FDF4', color: '#15803D', border: '1.5px solid #86EFAC', borderRadius: '12px', padding: '12px 18px', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer', width: '100%' }}
                >
                  🖼️ {t('uploadFromGallery')}
                </button>
                <input ref={cameraFallbackInputRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleGalleryFromGate} />
                <input ref={gateFileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleGalleryFromGate} />
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', backgroundColor: 'black' }}>
              <video ref={videoRef} autoPlay playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              <div className="camera-overlay-bottom" style={{ paddingBottom: '26px' }}>
                <div className="icon-btn" onClick={() => fileInputRef.current.click()}>
                  <span style={{ fontSize: '22px' }}>🖼️</span>
                </div>
                <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileChange} />
                <button className="capture-ring" onClick={capturePhoto} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
                  <div className="capture-inner" style={{ backgroundColor: isHovered ? '#f0f0f0' : 'white' }} />
                </button>
                <div className="icon-btn" onClick={flipCamera}>
                  <span style={{ fontSize: '22px' }}>🔄</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PREVIEW VIEW */}
      {activePage === 'camera' && view === 'preview' && (
        <div className="preview-overlay">
          <div style={{ flexShrink: 0, padding: '12px 14px', background: '#111827', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', zIndex: 10 }}>
            <button onClick={() => { setView('camera'); setCapturedPhoto(null); }} style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: 'white', fontSize: '20px', borderRadius: '50%', width: '38px', height: '38px', cursor: 'pointer', flexShrink: 0 }}>←</button>
            <span style={{ color: 'white', fontWeight: 700, fontSize: '15px', textAlign: 'center', flex: 1 }}>{t('reviewPhoto')}</span>
            <LangToggle dark />
          </div>

          <div style={{ flex: '1 1 0%', minHeight: 0, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: '8px' }}>
            <img src={capturedPreview} alt="Captured garbage" style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain', borderRadius: '10px' }} />
          </div>

          <div style={{ flexShrink: 0, background: '#111827', padding: '14px 16px calc(20px + env(safe-area-inset-bottom))', borderTop: '1px solid rgba(255,255,255,0.14)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {submitError && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', fontWeight: 700, textAlign: 'center' }}>
                ⚠️ {submitError}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: gpsStatus === 'granted' ? '#4ADE80' : '#FBBF24' }}>
                {gpsStatus === 'granted'
                  ? (lang === 'hi' ? '🟢 GPS लोकेशन सटीक है' : '🟢 Live GPS Active')
                  : (lang === 'hi' ? '🟡 GPS बंद/अनुमानित — शहर चुनें या पता लिखें' : '🟡 GPS Approx — Select City or Type Address')}
              </span>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <select
                  aria-label="Select City"
                  onChange={(e) => {
                    const c = INDIA_CITIES.find((x) => x.name === e.target.value);
                    if (c) {
                      setLocation({ lat: c.lat, lng: c.lng });
                      setGpsStatus('manual');
                      if (!manualAddress.trim()) setManualAddress(c.name + ', India');
                    }
                  }}
                  defaultValue=""
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 600 }}
                >
                  <option value="" style={{ color: '#111827' }}>{lang === 'hi' ? 'शहर चुनें' : 'Select City'}</option>
                  {INDIA_CITIES.map((c) => (
                    <option key={c.name} value={c.name} style={{ color: '#111827' }}>{c.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={resolveLocationSafely}
                  style={{ background: 'rgba(255,255,255,0.14)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                >
                  📍 {lang === 'hi' ? 'GPS' : 'Retry'}
                </button>
              </div>
            </div>
            <input
              type="text"
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
              placeholder={`📍 ${t('addressPlaceholder')}`}
              style={{ width: '100%', padding: '12px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.09)', color: '#fff', fontSize: '14px', outline: 'none' }}
            />
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => { setSubmitError(''); setView('camera'); setCapturedPhoto(null); }}
                style={{ flex: 1, minHeight: '48px', backgroundColor: 'rgba(255,255,255,0.16)', color: 'white', border: '1px solid rgba(255,255,255,0.28)', borderRadius: '12px', padding: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                ↺ {t('retake')}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                style={{ flex: 1.7, minHeight: '48px', background: loading ? '#6B7280' : 'linear-gradient(135deg, #16A34A, #15803D)', color: 'white', border: 'none', borderRadius: '12px', padding: '12px', fontSize: '15px', fontWeight: 800, cursor: loading ? 'not-allowed' : 'pointer', boxShadow: loading ? 'none' : '0 4px 16px rgba(22,163,74,0.4)' }}
              >
                {loading ? `⏳ ${t('analysing')}` : `🚀 ${t('analyseAndSend')}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESULT VIEW */}
      {activePage === 'camera' && view === 'result' && result && (
        <div style={{ minHeight: '100vh', backgroundColor: '#F3F4F6', display: 'flex', flexDirection: 'column' }}>
          <nav style={{ height: '60px', backgroundColor: '#FFFFFF', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 16px', position: 'sticky', top: 0, zIndex: 100 }}>
            <button onClick={() => { setView('camera'); setResult(null); setCapturedPhoto(null); }} style={{ background: 'none', border: 'none', fontSize: '14px', fontWeight: 700, color: '#4B5563', cursor: 'pointer' }}>← Back</button>
            <span style={{ color: '#C1440E', fontWeight: 800, fontSize: '14px' }}>{t('appName')}</span>
            <LangToggle />
          </nav>

          <main style={{ maxWidth: '500px', width: '100%', margin: '0 auto', padding: '16px 16px 86px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {(() => {
              const waste = getWasteTypeInfo(result.aiResult?.wasteType || result.report?.wasteType, lang);
              const resolvedAddr = result.resolvedAddress || result.report?.location?.address;
              return (
                <>
                  {/* Direct Notification Confirmation Banner */}
                  <div style={{ background: 'linear-gradient(135deg, #DCFCE7, #ECFDF5)', border: '1.5px solid #22C55E', borderRadius: '16px', padding: '14px 16px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#15803D' }}>🔔 {t('directAlertSent')}</div>
                    <div style={{ fontSize: '13px', color: '#111827', fontWeight: 600, marginTop: '4px' }}>
                      📍 {t('addressCaptured')}: {resolvedAddr}
                    </div>
                  </div>

                  {/* AI Card */}
                  <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', border: '1px solid #E5E7EB', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                    <div style={{ height: '6px', backgroundColor: result.aiResult?.detected ? '#C1440E' : '#16A34A' }} />
                    <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '22px' }}>{result.aiResult?.detected ? '🗑️' : '✅'}</span>
                        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#111827' }}>
                          {result.aiResult?.detected ? t('garbageDetected') : t('areaClean')}
                        </h3>
                      </div>

                      {/* Dry vs Wet Waste Showcase */}
                      <div style={{ background: waste.bg, border: `1.5px solid ${waste.border}`, borderRadius: '14px', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: '10px', fontWeight: 800, color: '#6B7280', letterSpacing: '0.06em' }}>{t('wasteType')}</div>
                          <div style={{ fontSize: '16px', fontWeight: 800, color: waste.color, marginTop: '2px' }}>{waste.icon} {waste.label}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '10px', fontWeight: 800, color: '#6B7280', letterSpacing: '0.06em' }}>{t('disposalGuide')}</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: '#111827', marginTop: '2px' }}>{waste.bin}</div>
                        </div>
                      </div>

                      {/* Confidence */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, marginBottom: '5px' }}>
                          <span style={{ color: '#4B5563' }}>{t('aiConfidence')}</span>
                          <span style={{ color: '#C1440E' }}>{Math.round(result.aiResult?.confidence || 0)}%</span>
                        </div>
                        <div style={{ width: '100%', backgroundColor: '#E5E7EB', borderRadius: '6px', height: '8px', overflow: 'hidden' }}>
                          <div style={{ width: `${result.aiResult?.confidence || 0}%`, backgroundColor: '#C1440E', height: '100%' }} />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div style={{ background: '#F9FAFB', borderRadius: '10px', padding: '10px', border: '1px solid #E5E7EB' }}>
                          <div style={{ fontSize: '10px', color: '#9CA3AF', fontWeight: 700 }}>{t('category')}</div>
                          <div style={{ fontSize: '14px', fontWeight: 700, textTransform: 'capitalize' }}>{result.aiResult?.category || 'mixed'}</div>
                        </div>
                        <div style={{ background: '#F9FAFB', borderRadius: '10px', padding: '10px', border: '1px solid #E5E7EB' }}>
                          <div style={{ fontSize: '10px', color: '#9CA3AF', fontWeight: 700 }}>{t('priority')}</div>
                          <div style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: result.aiResult?.priority === 'urgent' ? '#DC2626' : '#D97706' }}>{result.aiResult?.priority || 'normal'}</div>
                        </div>
                      </div>

                      {result.assignedWorker ? (
                        <div style={{ background: '#F9FAFB', borderRadius: '12px', padding: '12px', border: '1px solid #E5E7EB' }}>
                          <div style={{ fontSize: '10px', fontWeight: 800, color: '#9CA3AF' }}>{t('assignedWorker')}</div>
                          <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827', marginTop: '3px' }}>👷 {result.assignedWorker.name}</div>
                          <div style={{ fontSize: '12px', color: '#4B5563' }}>📍 {result.assignedWorker.ward}</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: '#C1440E', marginTop: '3px' }}>📞 {result.assignedWorker.phone}</div>
                        </div>
                      ) : (
                        <div style={{ fontSize: '13px', color: '#D97706', fontWeight: 600 }}>📢 {t('noWorkerFree')}</div>
                      )}

                      {result.aiResult?.reason && (
                        <div style={{ fontSize: '13px', fontStyle: 'italic', color: '#374151', backgroundColor: '#FFF7F5', borderLeft: '3px solid #C1440E', padding: '10px 12px', borderRadius: '0 8px 8px 0' }}>
                          "{result.aiResult.reason}"
                        </div>
                      )}
                    </div>
                  </div>

                  {/* SHARE */}
                  <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E5E7EB', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>📣 {t('shareAuthorities')}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        onClick={() => {
                          const c = location || result.report?.location || {};
                          const msg = `🚨 *Garbage Reported (${waste.shortLabel})*\n📍 Address: ${resolvedAddr}\nMap: https://maps.google.com/?q=${c.lat},${c.lng}\n#SwachhBharat`;
                          window.open(`https://wa.me/919999999999?text=${encodeURIComponent(msg)}`, '_blank');
                        }}
                        style={{ backgroundColor: '#25D366', color: 'white', borderRadius: '10px', padding: '10px', border: 'none', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                      >
                        💬 WhatsApp Helpline
                      </button>
                      <button
                        onClick={() => {
                          const c = location || result.report?.location || {};
                          const text = `Garbage (${waste.shortLabel}) reported at ${resolvedAddr}: https://maps.google.com/?q=${c.lat},${c.lng} @SwachhBharatGov @MoHUA_India`;
                          window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank');
                        }}
                        style={{ backgroundColor: '#1DA1F2', color: 'white', borderRadius: '10px', padding: '10px', border: 'none', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                      >
                        🐦 Tweet @SwachhBharatGov
                      </button>
                    </div>
                  </div>

                  <button onClick={() => { setView('camera'); setResult(null); setCapturedPhoto(null); setActivePage('myreports'); }} style={{ backgroundColor: '#FFF7F5', color: '#C1440E', borderRadius: '12px', padding: '12px', width: '100%', fontWeight: 700, border: '1px solid #C1440E', cursor: 'pointer' }}>
                    {t('viewMyReports')} →
                  </button>
                  <button onClick={() => { setView('camera'); setResult(null); setCapturedPhoto(null); }} style={{ width: '100%', backgroundColor: '#C1440E', color: 'white', borderRadius: '12px', padding: '14px', fontWeight: 700, border: 'none', cursor: 'pointer' }}>
                    📷 {t('reportAnother')}
                  </button>
                </>
              );
            })()}
          </main>
        </div>
      )}

      {/* PROFILE PAGE */}
      {activePage === 'profile' && (
        <div style={{ minHeight: 'calc(100vh - 64px)', paddingBottom: '82px' }}>
          <div style={{ background: 'linear-gradient(135deg,#164E32 0%,#C1440E 100%)', padding: '28px 20px 54px', textAlign: 'center', color: 'white' }}>
            <div style={{ width: '82px', height: '82px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)', border: '3px solid rgba(255,255,255,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontSize: '34px', fontWeight: 900 }}>
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 900 }}>{user?.name}</div>
            <div style={{ fontSize: '13px', opacity: 0.85, marginTop: '4px' }}>📱 {user?.phone}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '10px', margin: '-28px 16px 0' }}>
            {[
              { label: t('totalReports'), value: myReports.length || '0', icon: '📤' },
              { label: t('cleaned'), value: myReports.filter((r) => r.status === 'completed' || r.status === 'done').length || '0', icon: '✅' },
              { label: t('pending'), value: myReports.filter((r) => r.status === 'pending' || r.status === 'open').length || '0', icon: '⏳' },
            ].map((s, i) => (
              <div key={i} style={{ background: 'white', borderRadius: '14px', padding: '12px 8px', textAlign: 'center', boxShadow: '0 6px 20px rgba(0,0,0,0.08)' }}>
                <div style={{ fontSize: '20px' }}>{s.icon}</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#111827' }}>{s.value}</div>
                <div style={{ fontSize: '10px', color: '#6B7280', fontWeight: 700 }}>{s.label}</div>
              </div>
            ))}
          </div>

          <div style={{ margin: '18px 16px', background: 'white', borderRadius: '18px', padding: '18px', border: '1px solid #E5E7EB' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#9CA3AF', marginBottom: '12px' }}>{t('accountInfo')}</div>
            <div style={{ padding: '8px 0', borderBottom: '1px solid #F3F4F6' }}>👤 <strong>{user?.name}</strong></div>
            <div style={{ padding: '8px 0', borderBottom: '1px solid #F3F4F6' }}>📱 {user?.phone}</div>
            <div style={{ padding: '8px 0' }}>🇮🇳 {t('countryRegion')}: <strong>{t('allIndia')}</strong></div>
          </div>

          {user?.role === 'admin' && (
            <div style={{ margin: '0 16px 10px' }}>
              <button onClick={() => (window.location.href = '/admin')} style={{ width: '100%', background: '#111827', color: '#fff', border: 'none', borderRadius: '14px', padding: '14px', fontWeight: 700, cursor: 'pointer' }}>
                🛡️ {t('adminDashboard')}
              </button>
            </div>
          )}

          <div style={{ margin: '0 16px 10px' }}>
            <button onClick={logout} style={{ width: '100%', background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: '14px', padding: '14px', color: '#DC2626', fontWeight: 700, cursor: 'pointer' }}>
              🚪 {t('logout')}
            </button>
          </div>
          <div style={{ margin: '0 16px' }}>
            <button onClick={() => setShowDeleteConfirm(true)} style={{ width: '100%', background: 'transparent', border: '1.5px dashed #FCA5A5', borderRadius: '14px', padding: '12px', color: '#9CA3AF', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>
              🗑️ {lang === 'hi' ? 'अकाउंट हटाएं' : 'Delete Account'}
            </button>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteConfirm && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)' }} onClick={() => !deleting && setShowDeleteConfirm(false)} />
          <div style={{ position: 'relative', zIndex: 1, background: 'white', borderRadius: '20px', padding: '24px', maxWidth: '340px', width: '100%', textAlign: 'center' }}>
            <div style={{ fontSize: '36px', marginBottom: '10px' }}>⚠️</div>
            <h3 style={{ margin: '0 0 8px' }}>{lang === 'hi' ? 'अकाउंट हटाएं?' : 'Delete Account?'}</h3>
            <button onClick={handleDeleteAccount} disabled={deleting} style={{ width: '100%', background: '#DC2626', color: 'white', border: 'none', borderRadius: '12px', padding: '12px', fontWeight: 700, marginBottom: '8px', cursor: 'pointer' }}>
              {deleting ? t('pleaseWait') : (lang === 'hi' ? 'हां, अकाउंट हटाएं' : 'Yes, Delete My Account')}
            </button>
            <button onClick={() => setShowDeleteConfirm(false)} style={{ width: '100%', background: '#F3F4F6', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '12px', fontWeight: 700, cursor: 'pointer' }}>
              {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* MY REPORTS PAGE */}
      {activePage === 'myreports' && (
        <div style={{ minHeight: 'calc(100vh - 64px)', paddingBottom: '82px' }}>
          <div style={{ padding: '18px 16px', background: 'white', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>{t('myReports')}</h2>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6B7280' }}>{myReports.length} {t('totalReports')}</p>
            </div>
            <div style={{ background: '#F0FDF4', borderRadius: '10px', padding: '6px 12px', border: '1px solid #BBF7D0', fontSize: '12px', fontWeight: 700, color: '#16A34A' }}>
              {myReports.filter((r) => r.status === 'completed' || r.status === 'done').length} {t('cleaned')} ✅
            </div>
          </div>

          <div style={{ padding: '16px', maxWidth: '640px', margin: '0 auto' }}>
            {reportsLoading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>{t('pleaseWait')}</div>
            ) : myReports.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '44px 20px', background: 'white', borderRadius: '18px', border: '1px solid #E5E7EB', color: '#6B7280' }}>
                <div style={{ fontSize: '36px', marginBottom: '10px' }}>📭</div>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#374151' }}>{t('noReportsYet')}</div>
              </div>
            ) : myReports.map((report, idx) => {
              const isDone = report.status === 'completed' || report.status === 'done';
              const isProg = report.status === 'accepted' || report.status === 'assigned';
              const waste = getWasteTypeInfo(report.wasteType || report.aiResult?.wasteType, lang);
              const addr = report.location?.address || 'India GPS';
              return (
                <div key={report._id || idx} className="rcard">
                  <div style={{ position: 'relative' }}>
                    <img src={report.imageUrl} alt="garbage" style={{ width: '100%', height: '185px', objectFit: 'cover', display: 'block' }} />
                    <div style={{ position: 'absolute', top: '10px', right: '10px', background: isDone ? '#F0FDF4' : isProg ? '#EFF6FF' : '#FFFBEB', color: isDone ? '#16A34A' : isProg ? '#2563EB' : '#D97706', borderRadius: '20px', padding: '4px 10px', fontSize: '11px', fontWeight: 700 }}>
                      {isDone ? `✅ ${t('cleaned')}` : isProg ? `🚗 ${t('inProgress')}` : `⏳ ${t('pending')}`}
                    </div>
                    <div style={{ position: 'absolute', top: '10px', left: '10px', background: waste.bg, color: waste.color, border: `1px solid ${waste.border}`, borderRadius: '10px', padding: '4px 9px', fontSize: '11px', fontWeight: 800 }}>
                      {waste.icon} {waste.shortLabel}
                    </div>
                  </div>
                  <div style={{ padding: '14px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#111827', marginBottom: '6px' }}>📍 {addr}</div>
                    {report.aiResult?.reason && (
                      <div style={{ background: '#FFF7F5', borderRadius: '8px', padding: '8px 10px', marginBottom: '10px', borderLeft: '3px solid #C1440E', fontSize: '12px', fontStyle: 'italic', color: '#374151' }}>
                        "{report.aiResult.reason}"
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: '#6B7280' }}>{waste.bin}</span>
                      <button onClick={() => handleDeleteReport(report._id)} style={{ background: '#FEE2E2', color: '#DC2626', border: 'none', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                        🗑️ {t('deleteReport')}
                      </button>
                    </div>
                    {report.assignedWorker && (
                      <div style={{ marginTop: '10px', padding: '8px 10px', background: '#F9FAFB', borderRadius: '10px', fontSize: '12px', fontWeight: 700 }}>
                        👷 {report.assignedWorker.name} · 📞 {report.assignedWorker.phone}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WORKERS PAGE (PAN-INDIA) */}
      {activePage === 'workers' && (
        <div style={{ minHeight: 'calc(100vh - 64px)', paddingBottom: '82px' }}>
          <div style={{ background: 'linear-gradient(135deg,#164E32 0%,#2D7A2D 100%)', padding: '22px 16px', color: 'white' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900 }}>🧹 {t('workers')} ({t('allIndia')})</h2>
            <p style={{ margin: '4px 0 0', fontSize: '12px', opacity: 0.82 }}>
              {lang === 'hi' ? 'पूरे भारत के सफाई कर्मचारी एवं राष्ट्रीय हेल्पलाइन' : 'Pan-India Safai Karamcharis & National Helplines'}
            </p>
          </div>

          <div style={{ padding: '16px', maxWidth: '640px', margin: '0 auto' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#6B7280', marginBottom: '10px' }}>{t('helplinesTitle')}</div>
            {helplines.map((c, i) => (
              <div key={i} className="wcard" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '12px', background: c.bg, border: `1px solid ${c.border}` }}>
                <div style={{ fontSize: '24px' }}>{c.emoji}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#111827' }}>{c.name}</div>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>📍 {c.ward}</div>
                </div>
                <a href={`tel:${c.phone}`} style={{ background: c.btnBg, color: 'white', borderRadius: '10px', padding: '8px 12px', fontWeight: 700, fontSize: '12px', textDecoration: 'none' }}>
                  📞 {c.phone}
                </a>
              </div>
            ))}

            <div style={{ fontSize: '11px', fontWeight: 800, color: '#6B7280', margin: '18px 0 10px' }}>
              {t('registeredWorkers')} ({workers.length})
            </div>
            {workersLoading ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#6B7280' }}>{t('pleaseWait')}</div>
            ) : workers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 20px', background: 'white', borderRadius: '16px', border: '1px solid #E5E7EB', color: '#6B7280' }}>
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>👷</div>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#374151' }}>{t('noWorkersYet')}</div>
              </div>
            ) : workers.map((w) => (
              <div key={w._id} className="wcard" style={{ padding: '14px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'linear-gradient(135deg,#C1440E,#16A34A)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px', fontWeight: 900 }}>
                  {w.name?.[0]?.toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#111827' }}>{w.name}</div>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>📍 {w.ward || t('allIndia')}</div>
                  <span style={{ display: 'inline-block', marginTop: '4px', background: w.status === 'available' ? '#F0FDF4' : '#FEF2F2', color: w.status === 'available' ? '#16A34A' : '#DC2626', borderRadius: '16px', padding: '2px 9px', fontSize: '11px', fontWeight: 700 }}>
                    {w.status === 'available' ? `🟢 ${t('available')}` : `🔴 ${t('onTask')}`}
                  </span>
                </div>
                <a href={`tel:${w.phone}`} style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#C1440E', color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  📞
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOTTOM NAV (hidden during fullscreen photo preview so it never blocks submit) */}
      {!(activePage === 'camera' && view === 'preview') && (
      <nav className="bnav">
        {[
          { id: 'camera', icon: '📷', label: t('snap') },
          { id: 'myreports', icon: '📋', label: t('myReports') },
          { id: 'map', icon: '🗺️', label: t('liveMap') },
          { id: 'workers', icon: '👷', label: t('workers') },
          { id: 'profile', icon: '👤', label: t('profile') },
        ].map((tab) => (
          <button
            key={tab.id}
            className={`bnav-tab ${activePage === tab.id ? 'act' : ''}`}
            onClick={() => {
              if (tab.id === 'map') {
                window.location.href = '/map';
                return;
              }
              if (tab.id === 'camera') {
                setActivePage('camera');
                if (view !== 'camera') setView('camera');
                if (!cameraActive && location) startCamera();
                return;
              }
              setActivePage(tab.id);
            }}
          >
            <span className="bnav-icon">{tab.icon}</span>
            <span className="bnav-label">{tab.label}</span>
          </button>
        ))}
      </nav>
      )}
    </div>
  );
}

export default ReportPage;
