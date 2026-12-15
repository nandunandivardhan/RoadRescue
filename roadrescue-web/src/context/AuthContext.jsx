import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  login as apiLogin,
  register as apiRegister,
  loginWithGoogleWeb,
  resolveGoogleRedirectResult,
  logoutFirebase
} from '../services/api';

const AuthContext = createContext(null);

const clearRoleNavigationKeys = () => {
  localStorage.removeItem('activeRole');
  localStorage.removeItem('dashboardType');
  localStorage.removeItem('lastPortal');
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const persistSession = (authData) => {
    localStorage.setItem('jwt_token', authData.token);

    const userProfile = {
      id: authData.id,
      name: authData.name,
      email: authData.email,
      role: authData.role,
      phone: authData.phone,
      avatarUrl: authData.avatarUrl
    };
    localStorage.setItem('user', JSON.stringify(userProfile));

    setToken(authData.token);
    setUser(userProfile);
    return userProfile;
  };

  // Load user session from localStorage and handle any pending Google redirect sign-in on load
  useEffect(() => {
    let isMounted = true;

    const initSession = async () => {
      try {
        const redirectProfile = await resolveGoogleRedirectResult();
        if (redirectProfile && isMounted) {
          clearRoleNavigationKeys();
          persistSession(redirectProfile);
          return;
        }

        const savedToken = localStorage.getItem('jwt_token');
        const savedUser = localStorage.getItem('user');
        if (savedToken && savedUser && savedUser !== 'undefined' && isMounted) {
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
        }
      } catch (e) {
        console.error('Session load error:', e);
        if (e?.message && isMounted) {
          setAuthError(e.message);
        }
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('user');
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initSession();

    // Setup global listener for auth session expiry (axios 401)
    const handleExpiry = () => {
      logoutUser();
    };
    window.addEventListener('auth_session_expired', handleExpiry);
    return () => {
      isMounted = false;
      window.removeEventListener('auth_session_expired', handleExpiry);
    };
  }, []);

  const loginUser = async (email, password) => {
    setAuthError('');
    try {
      clearRoleNavigationKeys();
      const response = await apiLogin(email, password);
      // Backend returns AuthResponse: { token, id, name, email, role, phone, avatarUrl }
      return persistSession(response.data);
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const registerUser = async (userData) => {
    setAuthError('');
    try {
      clearRoleNavigationKeys();
      const response = await apiRegister(userData);
      // If registration returns JWT immediately
      if (response.data && response.data.token) {
        return persistSession(response.data);
      }
      return response.data;
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  };

  const loginUserWithGoogle = async (role) => {
    setAuthError('');
    try {
      clearRoleNavigationKeys();
      const response = await loginWithGoogleWeb(role);
      if (response.redirected || !response.data) {
        return null;
      }
      return persistSession(response.data);
    } catch (error) {
      console.error('Google Auth error:', error);
      throw error;
    }
  };

  const logoutUser = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user');
    clearRoleNavigationKeys();
    localStorage.removeItem('adminSessionToken');
    localStorage.removeItem('adminSessionExpiry');
    localStorage.removeItem('adminUser');
    localStorage.removeItem('rr_mechanic_approved');
    localStorage.removeItem('rr_mechanic_profile');
    setToken(null);
    setUser(null);
    logoutFirebase().catch(() => {});
  };

  const updatePhoneInSession = (newPhone, newAvatar, newName) => {
    if (user) {
      const updatedUser = { 
        ...user, 
        phone: newPhone, 
        phoneNumber: newPhone,
        ...(newAvatar ? { avatarUrl: newAvatar, avatar: newAvatar } : {}),
        ...(newName ? { name: newName } : {})
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
  };

  const updateRoleInSession = (newRole) => {
    if (user) {
      const updatedUser = { 
        ...user, 
        role: newRole.toUpperCase()
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, authError, clearAuthError: () => setAuthError(''), loginUser, registerUser, loginUserWithGoogle, logoutUser, updatePhoneInSession, updateRoleInSession }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
