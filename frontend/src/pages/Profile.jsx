import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import API from "../services/api";
import { getApiErrorMessage } from "../utils/apiError";
import AppLayout from "../components/layout/AppLayout";
import PageHeader from "../components/ui/PageHeader";
import GlassCard from "../components/ui/GlassCard";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import { useToast } from "../context/ToastContext";
import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { compressImageFile } from "../utils/compressImage";

const Profile = () => {
  const navigate = useNavigate();
  const { user, syncUser, refreshUser } = useContext(AuthContext);
  const { setTheme } = useTheme();
  const { i18n } = useTranslation();
  const [preview, setPreview] = useState(user?.profileImage || "");
  const [language, setLanguage] = useState(user?.preferredLanguage || "en");
  const [themePref, setThemePref] = useState(user?.theme || "dark");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    refreshUser()
      .then((data) => {
        if (data?.profileImage) setPreview(data.profileImage);
        if (data?.preferredLanguage) setLanguage(data.preferredLanguage);
        if (data?.theme) setThemePref(data.theme);
      })
      .catch(() => {});
  }, [refreshUser]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Please select an image file", "error");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast("Image must be under 8 MB", "error");
      return;
    }
    try {
      const result = await compressImageFile(file);
      setPreview(result);
      if (user?._id) {
        localStorage.setItem(`profileImage_${user._id}`, result);
      }
    } catch {
      toast("Could not process image", "error");
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        preferredLanguage: language,
        theme: themePref,
      };
      if (preview) {
        payload.profileImage = preview;
      }

      const { data } = await API.put("/auth/profile", payload);

      syncUser({
        ...data,
        approved: data.approved ?? user?.approved,
      });
      setTheme(themePref);
      i18n.changeLanguage(language);
      localStorage.setItem("language", language);
      if (user?._id && preview) {
        localStorage.setItem(`profileImage_${user._id}`, preview);
      }
      toast("Profile saved successfully", "success");
    } catch (err) {
      toast(getApiErrorMessage(err, "Save failed"), "error");
    }
    setSaving(false);
  };

  return (
    <AppLayout title="Settings">
      <div className="max-w-xl mx-auto">
        <PageHeader
          title="Account settings"
          subtitle="Manage your profile photo, language, and display preferences"
        />

        <GlassCard className="space-y-6">
          {user?.role !== "admin" && user?.approved !== true && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="font-semibold">Approval pending</p>
              <p className="mt-1 text-amber-800 dark:text-amber-200/90">
                Profile preferences are saved, but an administrator{" "}
                {user?.role === "student" ? "or proctor " : ""}must activate your
                account before you can access the full workspace.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={async () => {
                  try {
                    const data = await refreshUser();
                    if (data.approved) {
                      toast("Account approved", "success");
                      navigate(data.role === "proctor" ? "/proctor" : "/dashboard");
                    } else {
                      toast("Still pending approval", "warning");
                    }
                  } catch (err) {
                    toast(getApiErrorMessage(err), "error");
                  }
                }}
              >
                Check approval status
              </Button>
            </div>
          )}

          <div className="flex items-center gap-5 border-b border-slate-200 pb-6 dark:border-slate-800">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
              {preview ? (
                <img
                  src={preview}
                  alt="Profile"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-slate-400">
                  {user?.name?.[0]?.toUpperCase() || "U"}
                </div>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {user?.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user?.email}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Badge variant="neutral" className="capitalize">{user?.role}</Badge>
                <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                  Change photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={onFile}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="te">తెలుగు</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Theme
              </label>
              <select
                value={themePref}
                onChange={(e) => setThemePref(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="button" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save preferences"}
            </Button>
          </div>
        </GlassCard>
      </div>
    </AppLayout>
  );
};

export default Profile;
