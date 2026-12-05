import React, { lazy, Suspense, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

const AdvertiseModal = lazy(() => import("./AdvertiseModal"));

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem("soko_theme");
    if (saved) {
      return saved === "dark";
    }
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("soko_theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("soko_theme", "light");
    }
  }, [isDarkMode]);

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <>
      <nav className="sticky top-0 z-40 bg-[#007a3d] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-2.5 py-3 sm:px-4 md:px-6">
          {/* Logo Section */}
          <Link to="/" className="flex shrink-0 items-center gap-1.5 transition hover:opacity-95 sm:gap-2.5">
            <div className="hidden items-center justify-center rounded-lg bg-white p-1 shadow-sm min-[400px]:flex">
              <div className="rounded bg-[#ffb800] px-2 py-0.5 text-[10px] font-black text-black">
                SokoHub
              </div>
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-base font-black tracking-tight text-white sm:text-lg md:text-xl">
                Soko<span className="text-[#ffb800]">Hub</span>
              </span>
              <span className="text-[7px] font-black uppercase tracking-widest text-green-100 md:text-[8px]">
                STUDENT MARKETPLACE
              </span>
            </div>
          </Link>

          {/* Right Action Icons & Buttons */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3 md:gap-4">
            {/* Advertise Button (Yellow pill with megaphone icon) */}
            <button
              onClick={() => setIsAdModalOpen(true)}
              className="flex min-h-11 items-center gap-1 rounded-full bg-[#ffb800] px-2 py-1.5 text-[9px] font-black uppercase tracking-wide text-black shadow-sm transition-all hover:bg-yellow-400 active:scale-95 sm:gap-1.5 sm:px-3.5 sm:text-[10px] sm:tracking-wider md:text-xs"
            >
              <span>📢</span>
              <span>ADVERTISE</span>
            </button>

            {/* Dark/Light Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full p-1.5 text-white transition hover:bg-white/10 active:scale-90"
            >
              {isDarkMode ? (
                <svg className="w-5 h-5 text-[#ffb800] fill-current" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                </svg>
              ) : (
                <svg className="w-5 h-5 fill-current" viewBox="0 0 20 20">
                  <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                </svg>
              )}
            </button>

            {user ? (
              <Link
                to="/profile"
                aria-label="Open profile"
                title="Open profile"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xs font-black text-[#007a3d] shadow-sm transition hover:bg-green-50 active:scale-95 md:hidden"
              >
                {user.displayName?.charAt(0)?.toUpperCase() || "A"}
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-white px-2.5 text-[11px] font-black text-[#007a3d] shadow-sm transition hover:bg-green-50 active:scale-95 md:hidden"
              >
                Login
              </Link>
            )}

            {/* Desktop Auth Links */}
            <div className="hidden md:flex items-center gap-4 pl-2 border-l border-white/20">
              <Link
                to="/post"
                className="text-xs font-black uppercase hover:text-[#ffb800] transition"
              >
                + Post Item
              </Link>

              {user ? (
                <div className="flex items-center gap-3">
                  <Link
                    to="/profile"
                    className="text-xs font-black text-[#ffb800] hover:underline"
                  >
                    {user.displayName?.split(" ")[0] || "Profile"}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="text-[10px] font-bold uppercase text-green-100 hover:text-white"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  className="text-xs font-black uppercase hover:text-[#ffb800] transition"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Advertise Modal */}
      <Suspense fallback={null}>
        <AdvertiseModal
          isOpen={isAdModalOpen}
          onClose={() => setIsAdModalOpen(false)}
        />
      </Suspense>
    </>
  );
}
