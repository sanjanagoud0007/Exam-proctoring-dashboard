import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, CheckCircle2, Globe, Moon, Save, ShieldCheck, Sun } from "lucide-react";
import API from "../services/api";
import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { compressImageFile } from "../utils/compressImage";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";

export default function Profile() {
  const { user, syncUser } = useContext(AuthContext);
  const { theme, setTheme } = useTheme();
  const { i18n } = useTranslation();
  const { toast } = useToast();

  const [preferredLanguage, setPreferredLanguage] = useState(
    user?.preferredLanguage || i18n.language || "en"
  );
  const [selectedTheme, setSelectedTheme] = useState(user?.theme || theme || "dark");
  const [profileImage, setProfileImage] = useState(user?.profileImage || null);
  const [saving, setSaving] = useState(false);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 360, 0.82);
      setProfileImage(compressed);
    } catch {
      toast.error("Could not process selected image.");
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.put("/auth/profile", {
        profileImage,
        preferredLanguage,
        theme: selectedTheme,
      });
      syncUser(data);
      setTheme(selectedTheme);
      i18n.changeLanguage(preferredLanguage);
      toast.success("Preferences and profile saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout title="Profile & Settings">
      <PageHeader
        title="Profile & Preferences"
        subtitle="Manage your avatar, workspace appearance, and localization settings."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Identity Summary */}
        <GlassCard className="p-6 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              {profileImage ? (
                <img
                  src={profileImage}
                  alt={user?.name || "Profile"}
                  className="h-24 w-24 rounded-2xl object-cover ring-2 ring-indigo-500/30"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-indigo-600 font-display text-3xl font-bold text-white">
                  {(user?.name || "U").charAt(0).toUpperCase()}
                </div>
              )}

              <label className="absolute -bottom-2 -right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                />
              </label>
            </div>

            <h2 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              {user?.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.email}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Badge variant="info" className="capitalize">
                {user?.role || "student"}
              </Badge>
              <Badge variant={user?.approved ? "success" : "warning"}>
                {user?.approved ? "Verified & Approved" : "Pending Approval"}
              </Badge>
            </div>

            {profileImage && (
              <button
                type="button"
                onClick={() => setProfileImage(null)}
                className="mt-4 text-xs font-semibold text-rose-500 hover:underline"
              >
                Remove avatar photo
              </button>
            )}
          </div>
        </GlassCard>

        {/* Preferences Form */}
        <GlassCard className="p-6 lg:col-span-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Workspace Theme
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose your preferred interface theme across dashboards.
              </p>

              <div className="mt-3 grid grid-cols-2 gap-3">
                {[
                  { id: "light", label: "Porcelain Light", icon: Sun },
                  { id: "dark", label: "Obsidian Dark", icon: Moon },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedTheme(opt.id)}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/12"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${
                          active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"
                        }`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </span>
                      {active && (
                        <CheckCircle2 className="ml-auto h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200/80 pt-5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-indigo-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Display Language
                </h3>
              </div>

              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="mt-3 h-10 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="te">Telugu (te)</option>
              </select>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/80 pt-5 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Synced with your account record
              </span>
              <Button type="submit" variant="primary" size="md" disabled={saving} icon={Save}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </GlassCard>
      </div>
    </AppLayout>
  );
}
