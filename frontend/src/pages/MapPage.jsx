import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import { useAuth } from '../context/AuthContext';
import { useLang, LangToggle, getWasteTypeInfo } from '../context/LanguageContext';
import { getAllReports, getStats } from '../services/api';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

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

const orangeIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-orange.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const greenIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

function MapViewportController({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, zoom, { duration: 1.0 });
    }
  }, [center, zoom, map]);
  return null;
}

const INDIA_HUBS = [
  { label: '🇮🇳 All India', labelHi: '🇮🇳 संपूर्ण भारत', center: [22.5937, 78.9629], zoom: 5 },
  { label: 'Delhi', labelHi: 'दिल्ली', center: [28.6315, 77.2167], zoom: 12 },
  { label: 'Mumbai', labelHi: 'मुंबई', center: [19.0760, 72.8777], zoom: 12 },
  { label: 'Bengaluru', labelHi: 'बेंगलुरु', center: [12.9784, 77.6408], zoom: 12 },
  { label: 'Jaipur', labelHi: 'जयपुर', center: [26.9124, 75.7873], zoom: 12 },
  { label: 'Indore', labelHi: 'इंदौर', center: [22.7196, 75.8577], zoom: 12 },
  { label: 'Hyderabad', labelHi: 'हैदराबाद', center: [17.3850, 78.4867], zoom: 12 },
];

function MapPage() {
  const { user, logout } = useAuth();
  const { t, lang } = useLang();
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState({ totalReports: 0, resolved: 0, pending: 0, avgResolutionTime: 0 });
  const [loading, setLoading] = useState(true);
  const [wasteFilter, setWasteFilter] = useState('all'); // 'all' | 'dry' | 'wet' | 'hazardous'
  const [viewport, setViewport] = useState({ center: [22.5937, 78.9629], zoom: 5 });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [reportsRes, statsRes] = await Promise.all([getAllReports(), getStats()]);
        setReports(reportsRes.data.reports || []);
        setStats(statsRes.data.stats || { totalReports: 0, resolved: 0, pending: 0, avgResolutionTime: 0 });
      } catch (error) {
        console.error('Error fetching map data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const locateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setViewport({ center: [pos.coords.latitude, pos.coords.longitude], zoom: 14 }),
      () => {}
    );
  };

  const filteredReports = reports.filter((r) => {
    if (wasteFilter === 'all') return true;
    const wt = (r.wasteType || r.aiResult?.wasteType || 'mixed').toLowerCase();
    return wt === wasteFilter;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%', fontFamily: "'Inter', system-ui, sans-serif", overflow: 'hidden', backgroundColor: '#F7F7F8', paddingBottom: '64px', boxSizing: 'border-box' }}>
      <style>{`
        .nav-btn-report { border: 1px solid #E8E8ED; background-color: #FFFFFF; color: #1A1A1A; }
        .nav-btn-workers { background-color: #C1440E; color: #FFFFFF; border: none; }
        .leaflet-popup-content-wrapper { border-radius: 12px !important; padding: 4px !important; border: 1px solid #E8E8ED; box-shadow: 0 4px 20px rgba(0,0,0,0.08) !important; }
        .leaflet-popup-content { margin: 12px 14px !important; line-height: 1.4 !important; }
        @media (max-width: 640px) {
          .nav-user-greeting, .nav-btn-report, .nav-btn-workers { display: none !important; }
          .stats-overlay { top: 56px !important; right: 10px !important; padding: 10px !important; min-width: 135px !important; }
        }
      `}</style>

      {/* NAVBAR */}
      <nav style={{
        height: '60px',
        backgroundColor: '#FFFFFF',
        borderBottom: '1px solid #E8E8ED',
        boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0 16px',
        zIndex: 1000
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }} onClick={() => (window.location.href = '/')}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #C1440E, #16A34A)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            color: '#FFFFFF',
            fontWeight: 'bold',
            fontSize: '16px'
          }}>
            ♻️
          </div>
          <div>
            <div style={{ color: '#1A1A1A', fontWeight: 800, fontSize: '14px' }}>{t('appName')}</div>
            <div style={{ fontSize: '10px', color: '#16A34A', fontWeight: 700 }}>🇮🇳 {t('allIndia')}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LangToggle />
          {user && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="nav-user-greeting" style={{ fontSize: '12px', color: '#6B7280' }}>{user.name}</span>
              <button
                onClick={logout}
                style={{
                  border: '1px solid #E8E8ED',
                  backgroundColor: '#FFFFFF',
                  color: '#CC2222',
                  borderRadius: '20px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {t('logout')}
              </button>
            </div>
          )}
          <button
            onClick={() => (window.location.href = '/')}
            className="nav-btn-report"
            style={{ borderRadius: '20px', padding: '7px 14px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
          >
            📋 {t('report')}
          </button>
          <button
            onClick={() => (window.location.href = '/?page=workers')}
            className="nav-btn-workers"
            style={{ borderRadius: '20px', padding: '7px 14px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
          >
            👷 {t('workers')}
          </button>
        </div>
      </nav>

      {/* PAN-INDIA HUBS + DRY/WET FILTER BAR */}
      <div style={{
        background: '#FFFFFF',
        borderBottom: '1px solid #E5E7EB',
        padding: '8px 12px',
        display: 'flex',
        gap: '8px',
        overflowX: 'auto',
        alignItems: 'center',
        zIndex: 900
      }}>
        <button
          onClick={locateMe}
          style={{
            background: '#16A34A',
            color: '#fff',
            border: 'none',
            borderRadius: '16px',
            padding: '5px 11px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap'
          }}
        >
          📍 {lang === 'hi' ? 'मेरी लोकेशन' : 'My Location'}
        </button>

        {INDIA_HUBS.map((hub) => (
          <button
            key={hub.label}
            onClick={() => setViewport({ center: hub.center, zoom: hub.zoom })}
            style={{
              background: '#F3F4F6',
              color: '#374151',
              border: '1px solid #E5E7EB',
              borderRadius: '16px',
              padding: '5px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {lang === 'hi' ? hub.labelHi : hub.label}
          </button>
        ))}

        <div style={{ width: '1px', height: '20px', background: '#E5E7EB', flexShrink: 0 }} />

        {[
          { id: 'all', label: lang === 'hi' ? 'सभी' : 'All' },
          { id: 'dry', label: lang === 'hi' ? '📦 सूखा' : '📦 Dry' },
          { id: 'wet', label: lang === 'hi' ? '🥬 गीला' : '🥬 Wet' },
          { id: 'hazardous', label: lang === 'hi' ? '🔋 ई-कचरा' : '🔋 Hazardous' },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setWasteFilter(f.id)}
            style={{
              background: wasteFilter === f.id ? '#C1440E' : '#FFF7F5',
              color: wasteFilter === f.id ? '#fff' : '#C1440E',
              border: '1px solid #FDBA74',
              borderRadius: '16px',
              padding: '5px 10px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* MAIN MAP CONTAINER */}
      <div style={{ position: 'relative', flex: 1, width: '100%', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', backgroundColor: '#F7F7F8', fontSize: '16px', fontWeight: 'bold', color: '#5C5C6E' }}>
            🔄 {t('pleaseWait')}
          </div>
        ) : (
          <>
            <MapContainer center={viewport.center} zoom={viewport.zoom} style={{ height: '100%', width: '100%' }}>
              <MapViewportController center={viewport.center} zoom={viewport.zoom} />
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />

              {filteredReports
                .filter((r) => r.location?.lat && r.location?.lng && r.status !== 'done' && r.status !== 'completed')
                .map((report) => {
                  const intensity = report.priority === 'urgent' ? 90 : report.priority === 'high' ? 65 : report.severity === 'high' ? 55 : 35;
                  return (
                    <Circle
                      key={`heat-${report._id}`}
                      center={[report.location.lat, report.location.lng]}
                      radius={Math.max(400, intensity * 20)}
                      pathOptions={{ color: '#C1440E', fillColor: '#C1440E', fillOpacity: 0.14 }}
                    />
                  );
                })}

              {filteredReports.map((report) => {
                const isDone = report.status === 'done' || report.status === 'completed';
                let markerIcon = redIcon;
                if (report.status === 'assigned' || report.status === 'accepted') markerIcon = orangeIcon;
                if (isDone) markerIcon = greenIcon;
                const waste = getWasteTypeInfo(report.wasteType || report.aiResult?.wasteType, lang);

                return (
                  <Marker key={report._id} position={[report.location.lat, report.location.lng]} icon={markerIcon}>
                    <Popup>
                      <div style={{ fontFamily: "'Inter', sans-serif", minWidth: '200px' }}>
                        <h4 style={{ margin: '0 0 6px 0', fontSize: '13px', fontWeight: 700, color: '#1A1A1A' }}>
                          📍 {report.location.address || 'India Location'}
                        </h4>

                        <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            fontSize: '10px',
                            textTransform: 'uppercase',
                            backgroundColor: isDone ? '#E8F5E9' : (report.status === 'assigned' || report.status === 'accepted') ? '#FFF3E0' : '#FFE8E8',
                            color: isDone ? '#1E8C45' : (report.status === 'assigned' || report.status === 'accepted') ? '#E07B00' : '#CC2222'
                          }}>
                            {report.status}
                          </span>
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '10px',
                            backgroundColor: waste.bg,
                            color: waste.color,
                            border: `1px solid ${waste.border}`
                          }}>
                            {waste.icon} {waste.shortLabel}
                          </span>
                        </div>

                        <div style={{ fontSize: '11px', margin: '4px 0', color: '#5C5C6E' }}>
                          <strong>{t('category')}:</strong> {report.category || 'mixed'} &nbsp; <strong>{t('priority')}:</strong> {report.priority || 'normal'}
                        </div>

                        <div style={{ fontSize: '11px', margin: '4px 0', color: '#5C5C6E' }}>
                          <strong>{t('aiConfidence')}:</strong>{' '}
                          <span style={{ color: '#C1440E', fontWeight: 700 }}>{Number(report.aiConfidence || 0).toFixed(0)}%</span>
                        </div>

                        {report.assignedWorker && (
                          <div style={{ fontSize: '11px', margin: '4px 0', borderTop: '1px solid #E8E8ED', paddingTop: '4px', color: '#1A1A1A' }}>
                            <strong>👷 {t('worker')}:</strong> {report.assignedWorker.name}
                          </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                          <img
                            src={report.imageUrl}
                            alt="Garbage before"
                            style={{ width: '100%', borderRadius: '8px', objectFit: 'cover', height: '80px', border: '1px solid #E8E8ED' }}
                          />
                          {isDone && report.completionImageUrl && (
                            <img
                              src={report.completionImageUrl}
                              alt="Garbage after"
                              style={{ width: '100%', borderRadius: '8px', objectFit: 'cover', height: '80px', border: '1px solid #E8E8ED' }}
                            />
                          )}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>

            {/* STATS OVERLAY */}
            <div className="stats-overlay" style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              backgroundColor: 'rgba(255,255,255,0.96)',
              borderRadius: '14px',
              padding: '14px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.12)',
              border: '1px solid #E8E8ED',
              minWidth: '175px',
              zIndex: 1000,
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#1A1A1A' }}>
                📊 {lang === 'hi' ? 'भारत लाइव आंकड़े' : 'India Live Stats'}
              </h4>
              <hr style={{ border: 'none', height: '1px', backgroundColor: '#E8E8ED', margin: 0 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ color: '#5C5C6E' }}>{t('totalReports')}</span>
                <strong style={{ color: '#1A1A1A' }}>{stats.totalReports}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ color: '#5C5C6E' }}>{t('cleaned')}</span>
                <strong style={{ color: '#1E8C45' }}>{stats.resolved}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ color: '#5C5C6E' }}>{t('pending')}</span>
                <strong style={{ color: '#CC2222' }}>{stats.pending}</strong>
              </div>
            </div>

            {/* LEGEND */}
            <div style={{
              position: 'absolute',
              bottom: '20px',
              left: '16px',
              backgroundColor: 'rgba(255,255,255,0.96)',
              borderRadius: '10px',
              padding: '10px 12px',
              border: '1px solid #E8E8ED',
              boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
              zIndex: 1000,
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              fontSize: '12px'
            }}>
              <div>🔴 {t('pending')}</div>
              <div>🟠 {t('inProgress')}</div>
              <div>🟢 {t('cleaned')}</div>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM NAVIGATION BAR */}
      <div style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: '64px',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid #E8E8ED',
        display: 'flex',
        zIndex: 2000,
        boxShadow: '0 -2px 12px rgba(0,0,0,0.08)'
      }}>
        <button onClick={() => (window.location.href = '/?page=camera')} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: 'pointer', border: 'none', background: 'none', fontSize: '10px', fontWeight: 600, color: '#9CA3AF' }}>
          <span style={{ fontSize: '20px' }}>📷</span>
          <span>{t('snap')}</span>
        </button>
        <button onClick={() => (window.location.href = '/?page=myreports')} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: 'pointer', border: 'none', background: 'none', fontSize: '10px', fontWeight: 600, color: '#9CA3AF' }}>
          <span style={{ fontSize: '20px' }}>📋</span>
          <span>{t('myReports')}</span>
        </button>
        <button onClick={() => (window.location.href = '/map')} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: 'pointer', border: 'none', background: 'none', fontSize: '10px', fontWeight: 700, color: '#C1440E' }}>
          <span style={{ fontSize: '20px' }}>🗺️</span>
          <span>{t('liveMap')}</span>
        </button>
        <button onClick={() => (window.location.href = '/?page=workers')} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', cursor: 'pointer', border: 'none', background: 'none', fontSize: '10px', fontWeight: 600, color: '#9CA3AF' }}>
          <span style={{ fontSize: '20px' }}>👷</span>
          <span>{t('workers')}</span>
        </button>
      </div>
    </div>
  );
}

export default MapPage;
