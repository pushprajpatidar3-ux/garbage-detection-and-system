import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLang, LangToggle } from '../context/LanguageContext';
import { loginUser, registerUser } from '../services/api';

function LoginPage() {
  const { login } = useAuth();
  const { t, lang } = useLang();

  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('user');
  const [form, setForm] = useState({
    name: '',
    password: '',
    confirmPassword: '',
    phone: '',
    ward: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const hasMinLength = form.password.length >= 6;
  const hasNumber = /\d/.test(form.password);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const quickFillDemo = (phone, password) => {
    setMode('login');
    setError('');
    setForm((prev) => ({ ...prev, phone, password }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'login') {
        if (!form.phone || !form.password) {
          throw new Error(lang === 'hi' ? 'फ़ोन नंबर और पासवर्ड आवश्यक है' : 'Phone number and password are required');
        }
        const response = await loginUser({
          phone: form.phone,
          password: form.password
        });

        if (response.data.success) {
          const { user, token } = response.data;
          login(user, token);
          if (user.role === 'admin') {
            window.location.href = '/admin';
          } else if (user.role === 'worker') {
            window.location.href = '/worker';
          } else {
            window.location.href = '/';
          }
        } else {
          throw new Error(response.data.message || 'Login failed');
        }
      } else {
        if (!form.name || !form.password || !form.phone) {
          throw new Error(lang === 'hi' ? 'नाम, फ़ोन नंबर और पासवर्ड आवश्यक है' : 'Name, Phone number, and Password are required');
        }
        if (form.password !== form.confirmPassword) {
          throw new Error(lang === 'hi' ? 'पासवर्ड मेल नहीं खाते' : 'Passwords do not match');
        }
        if (!hasMinLength || !hasNumber) {
          throw new Error(lang === 'hi' ? 'पासवर्ड नियमों को पूरा नहीं करता' : 'Password does not meet requirements');
        }
        if (role === 'worker' && !form.ward) {
          throw new Error(lang === 'hi' ? 'सफाई कर्मचारी के लिए शहर / वार्ड आवश्यक है' : 'City / Ward is required for Safai Karamcharis');
        }

        const payload = {
          name: form.name,
          phone: form.phone,
          password: form.password,
          role: role === 'worker' ? 'worker' : 'user',
          ...(role === 'worker' ? { ward: form.ward } : {})
        };

        const response = await registerUser(payload);

        if (response.data.success) {
          const { user, token } = response.data;
          login(user, token);
          if (user.role === 'worker' || user.role === 'admin') {
            window.location.href = '/worker';
          } else {
            window.location.href = '/';
          }
        } else {
          throw new Error(response.data.message || 'Registration failed');
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = (newMode) => {
    setMode(newMode);
    setError('');
    setForm({ name: '', password: '', confirmPassword: '', phone: '', ward: '' });
  };

  const handleRoleChange = (newRole) => {
    setRole(newRole);
    setError('');
    setForm({ name: '', password: '', confirmPassword: '', phone: '', ward: '' });
  };

  return (
    <div style={{
      minHeight: '100vh',
      width: '100%',
      background: 'linear-gradient(135deg, #164E32 0%, #0F3D2E 45%, #C1440E 100%)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '20px',
      boxSizing: 'border-box',
      fontFamily: "'Inter', system-ui, sans-serif"
    }}>
      <style>{`
        .login-card {
          width: 100%;
          max-width: 440px;
          background: rgba(255,255,255,0.98);
          border-radius: 24px;
          padding: 28px;
          box-shadow: 0 24px 64px rgba(0,0,0,0.32);
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .form-label {
          font-size: 11px;
          font-weight: 700;
          color: #4B5563;
          letter-spacing: 0.04em;
          margin-bottom: 6px;
          text-transform: uppercase;
          display: block;
        }
        .form-input {
          width: 100%;
          border: 1.5px solid #E5E7EB;
          border-radius: 12px;
          padding: 13px 15px;
          font-size: 15px;
          box-sizing: border-box;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
          outline: none;
          color: #111827;
          background: #FAFAFA;
        }
        .form-input:focus {
          border-color: #C1440E;
          background: #FFFFFF;
          box-shadow: 0 0 0 3px rgba(193, 68, 14, 0.12);
        }
        .submit-btn {
          width: 100%;
          height: 50px;
          border-radius: 14px;
          background: linear-gradient(135deg, #C1440E, #9A3412);
          color: #FFFFFF;
          border: none;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(193, 68, 14, 0.38);
          transition: all 0.2s ease;
          display: flex;
          justify-content: center;
          align-items: center;
        }
        .submit-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 22px rgba(193, 68, 14, 0.5);
        }
        .submit-btn:disabled {
          background: #E5E7EB;
          color: #9CA3AF;
          box-shadow: none;
          cursor: not-allowed;
        }
        .password-container { position: relative; width: 100%; }
        .password-toggle {
          position: absolute;
          right: 14px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: none;
          cursor: pointer;
          color: #9CA3AF;
          font-size: 18px;
          padding: 0;
        }
        .tab-btn {
          flex: 1;
          background: none;
          border: none;
          padding: 11px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          color: #9CA3AF;
          transition: all 0.2s ease;
          text-align: center;
        }
        .tab-btn.active {
          border-bottom: 2.5px solid #C1440E;
          color: #C1440E;
        }
        .pill-btn {
          flex: 1;
          border: none;
          border-radius: 20px;
          padding: 8px 12px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }
        .pill-btn.active { background-color: #C1440E; color: #FFFFFF; }
        .pill-btn.inactive { background-color: #F3F4F6; color: #4B5563; }
        .demo-chip {
          border: 1px solid #E5E7EB;
          background: #F9FAFB;
          border-radius: 10px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 600;
          color: #374151;
          cursor: pointer;
          transition: all 0.15s;
        }
        .demo-chip:hover {
          border-color: #C1440E;
          background: #FFF7F5;
          color: #C1440E;
        }
      `}</style>

      <div className="login-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{
            fontSize: '11px',
            fontWeight: 700,
            color: '#15803D',
            background: '#F0FDF4',
            border: '1px solid #BBF7D0',
            padding: '4px 10px',
            borderRadius: '20px'
          }}>
            {t('indiaBadge')}
          </span>
          <LangToggle />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #C1440E, #16A34A)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            color: '#FFFFFF',
            fontWeight: 'bold',
            fontSize: '26px',
            boxShadow: '0 8px 20px rgba(193,68,14,0.28)'
          }}>
            ♻️
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#111827', lineHeight: 1.25 }}>
              {t('appName')}
            </h1>
            <span style={{ fontSize: '12px', color: '#6B7280', fontWeight: 600 }}>
              {lang === 'hi'
                ? 'सूखा एवं गीला कचरा पहचान • सीधी सफाई कर्मी सूचना'
                : 'Dry & Wet Waste AI • Direct Worker Alert System'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', borderBottom: '1px solid #E5E7EB' }}>
          <button type="button" className={`tab-btn ${mode === 'login' ? 'active' : ''}`} onClick={() => toggleMode('login')}>
            {t('login')}
          </button>
          <button type="button" className={`tab-btn ${mode === 'register' ? 'active' : ''}`} onClick={() => toggleMode('register')}>
            {t('register')}
          </button>
        </div>

        {mode === 'register' && (
          <div style={{ display: 'flex', gap: '8px', backgroundColor: '#F3F4F6', padding: '4px', borderRadius: '24px' }}>
            <button type="button" className={`pill-btn ${role === 'user' ? 'active' : 'inactive'}`} onClick={() => handleRoleChange('user')}>
              👤 {t('citizen')}
            </button>
            <button type="button" className={`pill-btn ${role === 'worker' ? 'active' : 'inactive'}`} onClick={() => handleRoleChange('worker')}>
              🧹 {t('worker')}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="new-password" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {mode === 'register' && (
            <div>
              <label className="form-label">{t('fullName')}</label>
              <input
                type="text"
                name="name"
                required
                autoComplete="off"
                className="form-input"
                placeholder={lang === 'hi' ? 'अपना पूरा नाम लिखें' : 'Enter your name'}
                value={form.name}
                onChange={handleInputChange}
              />
            </div>
          )}

          <div>
            <label className="form-label">{t('phone')}</label>
            <input
              type="tel"
              name="phone"
              required
              pattern="[0-9]{10}"
              title="Phone number must be exactly 10 digits"
              autoComplete="off"
              className="form-input"
              placeholder={lang === 'hi' ? '10 अंकों का मोबाइल नंबर' : '10-digit mobile number'}
              value={form.phone}
              onChange={handleInputChange}
            />
          </div>

          {mode === 'register' && role === 'worker' && (
            <div>
              <label className="form-label">{t('ward')}</label>
              <input
                type="text"
                name="ward"
                required
                autoComplete="off"
                className="form-input"
                placeholder={lang === 'hi' ? 'जैसे: दिल्ली वार्ड 15 / मुंबई' : 'e.g. Delhi Ward 15 / Mumbai'}
                value={form.ward}
                onChange={handleInputChange}
              />
            </div>
          )}

          <div>
            <label className="form-label">{t('password')}</label>
            <div className="password-container">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                autoComplete="new-password"
                className="form-input"
                placeholder="••••••••"
                value={form.password}
                onChange={handleInputChange}
              />
              <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>

            {mode === 'register' && form.password.length > 0 && (
              <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', color: hasMinLength ? '#16A34A' : '#DC2626' }}>
                  {hasMinLength ? '✓' : '✗'} {lang === 'hi' ? 'कम से कम 6 अक्षर' : 'At least 6 characters'}
                </span>
                <span style={{ fontSize: '11px', color: hasNumber ? '#16A34A' : '#DC2626' }}>
                  {hasNumber ? '✓' : '✗'} {lang === 'hi' ? 'कम से कम 1 संख्या' : 'Contains a number'}
                </span>
              </div>
            )}
          </div>

          {mode === 'register' && (
            <div>
              <label className="form-label">{t('confirmPassword')}</label>
              <input
                type="password"
                name="confirmPassword"
                required
                autoComplete="new-password"
                className="form-input"
                placeholder="••••••••"
                value={form.confirmPassword}
                onChange={handleInputChange}
              />
            </div>
          )}

          {error && (
            <div style={{
              backgroundColor: '#FEF2F2',
              color: '#DC2626',
              borderRadius: '10px',
              padding: '10px 14px',
              fontSize: '13px',
              border: '1px solid #FECACA',
              textAlign: 'center'
            }}>
              ⚠️ {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="submit-btn">
            {loading ? `⏳ ${t('pleaseWait')}` : mode === 'login' ? t('login') : t('createAccount')}
          </button>
        </form>

        {mode === 'login' && (
          <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '12px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#9CA3AF', marginBottom: '8px', textAlign: 'center' }}>
              {lang === 'hi' ? 'त्वरित डेमो लॉगिन (Quick Demo Fill)' : 'QUICK DEMO FILL'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              <button type="button" className="demo-chip" onClick={() => quickFillDemo('9876543210', 'user123')}>
                👤 {lang === 'hi' ? 'नागरिक' : 'Citizen'}
              </button>
              <button type="button" className="demo-chip" onClick={() => quickFillDemo('9111111111', 'worker123')}>
                🧹 {lang === 'hi' ? 'कर्मचारी' : 'Worker'}
              </button>
              <button type="button" className="demo-chip" onClick={() => quickFillDemo('9000000000', 'admin123')}>
                🛡️ Admin
              </button>
            </div>
          </div>
        )}

        <div style={{ textAlign: 'center', fontSize: '14px', color: '#4B5563' }}>
          {mode === 'login' ? (
            <>
              {t('noAccount')}{' '}
              <span style={{ color: '#C1440E', cursor: 'pointer', fontWeight: 700 }} onClick={() => toggleMode('register')}>
                {t('register')}
              </span>
            </>
          ) : (
            <>
              {t('haveAccount')}{' '}
              <span style={{ color: '#C1440E', cursor: 'pointer', fontWeight: 700 }} onClick={() => toggleMode('login')}>
                {t('login')}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
