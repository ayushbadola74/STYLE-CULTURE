import React, { useState, useEffect } from 'react';
import {
  User,
  Bookmark,
  Heart,
  Sparkles,
  Trash2,
  LogOut,
  Edit3,
  AlertCircle,
  Check,
  RefreshCw,
  Package,
  MapPin,
  Bell,
  ShoppingBag,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import AddressesTab from '../components/dashboard/AddressesTab';
import OrdersTab from '../components/dashboard/OrdersTab';
import NotificationsTab from '../components/dashboard/NotificationsTab';
import { useAuth } from '../context/AuthContext';

function parseCommaList(raw) {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatListDisplay(list) {
  if (!Array.isArray(list) || list.length === 0) return 'Not set';
  return list.join(', ');
}

export default function Dashboard({
  savedOutfits = [],
  favorites = [],
  initialTab = 'saved-looks',
  onSelectProduct,
  onRemoveSavedOutfit,
  onRemoveFavorite,
  onMoveFavoriteToCart,
  setActivePage,
  onOpenAuth,
  showToast,
}) {
  const {
    isConfigured,
    isAuthenticated,
    authUser,
    authLoading,
    profile,
    profileLoading,
    profileError,
    signOut,
    updateProfile,
    refreshProfile,
  } = useAuth();

  const [activeTab, setActiveTab] = useState(initialTab || 'saved-looks');
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [formState, setFormState] = useState({
    name: '',
    phone: '',
    gender: '',
    date_of_birth: '',
    height_cm: '',
    preferred_style: '',
    preferred_colors: '',
    preferred_budget: '',
    preferred_occasions: '',
  });

  useEffect(() => {
    if (profile) {
      setFormState({
        name: profile.name || '',
        phone: profile.phone || '',
        gender: profile.gender || '',
        date_of_birth: profile.date_of_birth || '',
        height_cm: profile.height_cm ?? '',
        preferred_style: profile.preferred_style || '',
        preferred_colors: Array.isArray(profile.preferred_colors)
          ? profile.preferred_colors.join(', ')
          : '',
        preferred_budget: profile.preferred_budget ?? '',
        preferred_occasions: Array.isArray(profile.preferred_occasions)
          ? profile.preferred_occasions.join(', ')
          : '',
      });
    }
  }, [profile]);

  const handleLogout = async () => {
    try {
      await signOut();
      setIsEditing(false);
      if (showToast) showToast('Signed out successfully.', 'success');
    } catch (err) {
      if (showToast) showToast(err.message || 'Failed to sign out.', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setFormError('');

    const payload = {};
    if (formState.name.trim()) payload.name = formState.name.trim();
    else {
      setFormError('Full name is required.');
      return;
    }

    payload.phone = formState.phone.trim() || null;
    payload.gender = formState.gender || null;
    payload.date_of_birth = formState.date_of_birth || null;

    if (formState.height_cm !== '') {
      const h = Number(formState.height_cm);
      if (Number.isNaN(h) || h < 100 || h > 250) {
        setFormError('Height must be between 100 and 250 cm.');
        return;
      }
      payload.height_cm = h;
    } else {
      payload.height_cm = null;
    }

    payload.preferred_style = formState.preferred_style.trim() || null;
    payload.preferred_colors = parseCommaList(formState.preferred_colors);

    if (formState.preferred_budget !== '') {
      const b = Number(formState.preferred_budget);
      if (Number.isNaN(b) || b < 0) {
        setFormError('Preferred budget must be a non-negative amount.');
        return;
      }
      payload.preferred_budget = b;
    } else {
      payload.preferred_budget = null;
    }

    payload.preferred_occasions = parseCommaList(formState.preferred_occasions);

    setSaving(true);
    try {
      await updateProfile(payload);
      setIsEditing(false);
      if (showToast) showToast('Profile updated successfully.', 'success');
    } catch (err) {
      setFormError(err.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const displayName =
    profile?.name ||
    authUser?.user_metadata?.full_name ||
    authUser?.email?.split('@')[0] ||
    'Member';

  const displayEmail = profile?.email || authUser?.email || '';

  return (
    <div className="min-h-screen bg-[#F7F7F5] pt-36 pb-12 px-6">
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Profile Banner */}
        <div className="bg-[#181818] text-[#EFEDE8] p-8 md:p-12 border border-[#333333] flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#EFEDE8] bg-[#333333] flex items-center justify-center">
              {profile?.photo_url ? (
                <img
                  src={profile.photo_url}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-[#EFEDE8]/70" />
              )}
            </div>

            {authLoading ? (
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">
                  PERSONALIZED DASHBOARD
                </span>
                <h1 className="font-serif-editorial text-3xl md:text-4xl font-light text-[#EFEDE8]">
                  Loading account...
                </h1>
              </div>
            ) : isAuthenticated ? (
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">
                  PERSONALIZED DASHBOARD
                </span>
                <h1 className="font-serif-editorial text-3xl md:text-4xl font-light text-[#EFEDE8]">
                  Welcome back, {displayName}
                </h1>
                <p className="text-xs text-[#A3A3A3] tracking-wider">
                  {displayEmail} • MY STYLE CULTURE MEMBER
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 font-semibold">
                  MY STYLE CULTURE
                </span>
                <h1 className="font-serif-editorial text-3xl md:text-4xl font-light text-[#EFEDE8]">
                  Sign in to your personal profile
                </h1>
                <p className="text-xs text-[#A3A3A3] uppercase tracking-widest">
                  {isConfigured
                    ? 'Sync your styling preferences securely with Supabase Auth.'
                    : 'Supabase Auth is not configured yet. Add credentials in .env to enable sign-in.'}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {isAuthenticated ? (
              <>
                <button
                  onClick={() => setIsEditing((prev) => !prev)}
                  className="border border-[#EFEDE8]/50 text-[#EFEDE8] px-6 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#EFEDE8]/10 transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>{isEditing ? 'CANCEL EDIT' : 'EDIT PROFILE'}</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="border border-rose-400/50 text-rose-300 px-6 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-rose-500/10 transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>SIGN OUT</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onOpenAuth && onOpenAuth('login')}
                  className="bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#ffffff] transition-colors whitespace-nowrap"
                >
                  SIGN IN
                </button>
                <button
                  onClick={() => onOpenAuth && onOpenAuth('signup')}
                  className="border border-[#EFEDE8]/50 text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#EFEDE8]/10 transition-colors whitespace-nowrap"
                >
                  CREATE ACCOUNT
                </button>
              </>
            )}
            <button
              onClick={() => setActivePage('ai-stylist')}
              className="bg-[#EFEDE8] text-[#000000] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#ffffff] transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>CREATE NEW OUTFIT</span>
            </button>
          </div>
        </div>

        {/* Backend profile error notice (honest reporting when DB or token service unavailable) */}
        {isAuthenticated && profileError && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{profileError}</span>
            </div>
            <button
              onClick={refreshProfile}
              disabled={profileLoading}
              className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold border border-rose-300 px-3 py-1.5 hover:bg-rose-100"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Authenticated Profile Summary Cards */}
        {isAuthenticated && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'PHONE', val: profile?.phone || 'Not set' },
              { label: 'GENDER', val: profile?.gender || 'Not set' },
              {
                label: 'HEIGHT',
                val: profile?.height_cm ? `${profile.height_cm} cm` : 'Not set',
              },
              { label: 'STYLE PROFILE', val: profile?.preferred_style || 'Not set' },
              {
                label: 'TARGET BUDGET',
                val:
                  profile?.preferred_budget !== null && profile?.preferred_budget !== undefined
                    ? `₹${Number(profile.preferred_budget).toLocaleString('en-IN')}`
                    : 'Not set',
              },
              { label: 'DATE OF BIRTH', val: profile?.date_of_birth || 'Not set' },
            ].map((item, idx) => (
              <div key={idx} className="bg-[#EFEDE8]/50 p-4 border border-[#D8D6D1] space-y-1">
                <span className="text-[9px] uppercase tracking-widest text-[#777777] block">
                  {item.label}
                </span>
                <div className="text-xs font-bold text-[#000000] uppercase tracking-wider truncate">
                  {item.val}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Authenticated Color & Occasion Preferences */}
        {isAuthenticated && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#EFEDE8]/50 p-4 border border-[#D8D6D1] space-y-1">
              <span className="text-[9px] uppercase tracking-widest text-[#777777] block">
                PREFERRED COLORS
              </span>
              <div className="text-xs font-semibold text-[#000000]">
                {formatListDisplay(profile?.preferred_colors)}
              </div>
            </div>
            <div className="bg-[#EFEDE8]/50 p-4 border border-[#D8D6D1] space-y-1">
              <span className="text-[9px] uppercase tracking-widest text-[#777777] block">
                PREFERRED OCCASIONS
              </span>
              <div className="text-xs font-semibold text-[#000000]">
                {formatListDisplay(profile?.preferred_occasions)}
              </div>
            </div>
          </div>
        )}

        {/* Profile Edit Form */}
        {isAuthenticated && isEditing && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-[#EFEDE8]/50 border border-[#D8D6D1] p-8 space-y-6"
          >
            <div className="border-b border-[#D8D6D1] pb-4">
              <h2 className="font-serif-editorial text-2xl font-light text-[#000000]">
                Edit Personal Profile
              </h2>
              <p className="text-xs text-[#777777] mt-1">
                Updates are validated and saved strictly to your own PostgreSQL user record.
              </p>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Email (Managed by Auth)
                </label>
                <input
                  type="email"
                  value={displayEmail}
                  disabled
                  className="w-full px-4 py-2.5 bg-[#D8D6D1]/40 border border-[#D8D6D1] text-xs text-[#777777] cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Phone
                </label>
                <input
                  type="tel"
                  value={formState.phone}
                  onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Gender
                </label>
                <select
                  value={formState.gender}
                  onChange={(e) => setFormState((p) => ({ ...p, gender: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                >
                  <option value="">Select gender</option>
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={formState.date_of_birth}
                  onChange={(e) => setFormState((p) => ({ ...p, date_of_birth: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Height (cm)
                </label>
                <input
                  type="number"
                  min="100"
                  max="250"
                  step="0.5"
                  value={formState.height_cm}
                  onChange={(e) => setFormState((p) => ({ ...p, height_cm: e.target.value }))}
                  placeholder="175"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Preferred Style
                </label>
                <input
                  type="text"
                  value={formState.preferred_style}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, preferred_style: e.target.value }))
                  }
                  placeholder="Smart Casual, Minimal, Streetwear"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Preferred Budget (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={formState.preferred_budget}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, preferred_budget: e.target.value }))
                  }
                  placeholder="5000"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Preferred Colors (comma-separated)
                </label>
                <input
                  type="text"
                  value={formState.preferred_colors}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, preferred_colors: e.target.value }))
                  }
                  placeholder="Black, Ivory, Olive"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label className="text-[10px] uppercase tracking-widest font-semibold text-[#333333]">
                  Preferred Occasions (comma-separated)
                </label>
                <input
                  type="text"
                  value={formState.preferred_occasions}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, preferred_occasions: e.target.value }))
                  }
                  placeholder="Office, Dinner, College, Wedding"
                  className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-[#D8D6D1] text-xs text-[#000000] focus:outline-none focus:border-[#000000]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-6 py-3 text-xs uppercase tracking-widest font-semibold border border-[#D8D6D1] text-[#333333] hover:border-[#000000]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-8 py-3 bg-[#000000] text-[#EFEDE8] text-xs uppercase tracking-[0.2em] font-bold hover:bg-[#333333] disabled:opacity-50 inline-flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'SAVING...' : 'SAVE PROFILE'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Dashboard Navigation Tabs */}
        <div className="flex flex-wrap border-b border-[#D8D6D1] text-xs uppercase tracking-widest font-semibold gap-x-8 gap-y-2">
          <button
            onClick={() => setActiveTab('saved-looks')}
            className={`pb-4 transition-colors flex items-center gap-2 ${
              activeTab === 'saved-looks'
                ? 'border-b-2 border-[#000000] text-[#000000]'
                : 'text-[#777777]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>SAVED LOOKS ({savedOutfits.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('favorites')}
            className={`pb-4 transition-colors flex items-center gap-2 ${
              activeTab === 'favorites'
                ? 'border-b-2 border-[#000000] text-[#000000]'
                : 'text-[#777777]'
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>WISHLIST ({favorites.length})</span>
          </button>

          {isAuthenticated && (
            <>
              <button
                onClick={() => setActiveTab('orders')}
                className={`pb-4 transition-colors flex items-center gap-2 ${
                  activeTab === 'orders'
                    ? 'border-b-2 border-[#000000] text-[#000000]'
                    : 'text-[#777777]'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>ORDERS</span>
              </button>
              <button
                onClick={() => setActiveTab('addresses')}
                className={`pb-4 transition-colors flex items-center gap-2 ${
                  activeTab === 'addresses'
                    ? 'border-b-2 border-[#000000] text-[#000000]'
                    : 'text-[#777777]'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>ADDRESSES</span>
              </button>
              <button
                onClick={() => setActiveTab('notifications')}
                className={`pb-4 transition-colors flex items-center gap-2 ${
                  activeTab === 'notifications'
                    ? 'border-b-2 border-[#000000] text-[#000000]'
                    : 'text-[#777777]'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>NOTIFICATIONS</span>
              </button>
            </>
          )}
        </div>

        {/* TAB 1: SAVED LOOKS */}
        {activeTab === 'saved-looks' && (
          <div className="space-y-8">
            {savedOutfits.length === 0 ? (
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl text-[#777777]">
                  No saved outfits yet
                </span>
                <p className="text-xs text-[#777777] uppercase tracking-widest">
                  Use our AI Stylist to curate and save complete outfits staying within your budget
                  target.
                </p>
                <button
                  onClick={() => setActivePage('ai-stylist')}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold"
                >
                  CURATE FIRST LOOK →
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {savedOutfits.map((outfit, index) => (
                  <div key={index} className="bg-[#EFEDE8]/40 border border-[#D8D6D1] p-8 space-y-6">
                    <div className="flex justify-between items-start gap-4 border-b border-[#D8D6D1] pb-6">
                      <div>
                        <span className="text-[10px] uppercase tracking-[0.3em] text-amber-600 font-semibold">
                          SAVED LOOK #{index + 1}
                        </span>
                        <h3 className="font-serif-editorial text-3xl font-light text-[#000000]">
                          {outfit.look_name || 'Smart Casual Edit'}
                        </h3>
                        <p className="text-xs text-[#777777] uppercase tracking-wider mt-1">
                          Occasion: {outfit.occasion || 'Dinner'}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-xs text-[#777777] uppercase">
                            {outfit.total !== null && outfit.total !== undefined
                              ? 'TOTAL'
                              : 'EST. BUDGET'}
                          </div>
                          <div className="font-serif-editorial text-2xl font-bold">
                            ₹
                            {Number(
                              outfit.total ?? outfit.estimated_budget ?? 0
                            ).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <button
                          onClick={() => onRemoveSavedOutfit(index)}
                          className="p-2 border border-[#D8D6D1] text-[#777777] hover:text-rose-600 hover:border-rose-600 transition-colors"
                          title="Remove Outfit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Outfit Products Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                      {outfit.products.map((item, i) => (
                        <div key={i} className="bg-[#F7F7F5] border border-[#D8D6D1] p-4 space-y-2">
                          <div className="aspect-[3/4] overflow-hidden bg-[#D8D6D1]">
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] uppercase tracking-widest text-[#777777]">
                              {item.category}
                            </span>
                            <h4 className="text-xs font-bold text-[#000000] line-clamp-1">
                              {item.name}
                            </h4>
                            <p className="text-xs font-bold text-[#000000] mt-1">
                              ₹{item.price.toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FAVORITE PRODUCTS */}
        {activeTab === 'favorites' && (
          <div>
            {favorites.length === 0 ? (
              <div className="p-16 text-center bg-[#EFEDE8]/30 border border-[#D8D6D1] space-y-4">
                <span className="font-serif-editorial text-3xl text-[#777777]">
                  No favorite products yet
                </span>
                <p className="text-xs text-[#777777] uppercase tracking-widest">
                  Browse our editorial catalog and click the heart icon to save products here.
                </p>
                <button
                  onClick={() => setActivePage('catalog')}
                  className="bg-[#000000] text-[#EFEDE8] px-8 py-4 text-xs uppercase tracking-[0.2em] font-bold"
                >
                  EXPLORE CATALOG →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {favorites.map((product) => (
                  <div key={product.wishlist_id || product.id || product.product_id} className="space-y-2">
                    <ProductCard
                      product={product}
                      onSelect={onSelectProduct}
                      onFavorite={() => onRemoveFavorite(product.id || product.product_id, product.wishlist_id)}
                      isFavorite={true}
                    />
                    {onMoveFavoriteToCart && (
                      <button
                        onClick={() => onMoveFavoriteToCart(product)}
                        className="w-full py-2.5 bg-[#000000] text-[#EFEDE8] text-[10px] uppercase tracking-widest font-bold hover:bg-[#333333] inline-flex items-center justify-center gap-1.5"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Move to Bag</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isAuthenticated && activeTab === 'orders' && <OrdersTab showToast={showToast} />}
        {isAuthenticated && activeTab === 'addresses' && <AddressesTab showToast={showToast} />}
        {isAuthenticated && activeTab === 'notifications' && <NotificationsTab />}
      </div>
    </div>
  );
}
