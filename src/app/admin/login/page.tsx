
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

import {
  LockKeyhole,
  Mail,
  ArrowRight,
} from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  // Check existing admin session
  useEffect(() => {
    let active = true;

    async function checkSession() {
      const { data: { user }, error } =
        await supabase.auth.getUser();

      if (!active) return;

      if (!error && user?.app_metadata?.role === "admin") {
        router.replace("/admin");
        return;
      }

      setChecking(false);
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogin(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) throw loginError;

      if (data.user?.app_metadata?.role !== "admin") {
        await supabase.auth.signOut();

        throw new Error(
          "You are not authorized as an admin."
        );
      }

      router.replace("/admin");
      router.refresh();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed. Try again."
      );
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <main className="min-h-screen bg-green-950 flex items-center justify-center">
        <p className="text-white font-semibold">
          Checking admin session...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-green-950 flex items-center justify-center p-4">

      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl">

        {/* Logo and Heading */}
        <div className="text-center mb-8">

          <div className="mx-auto w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center text-3xl">
            🛒
          </div>

          <h1 className="text-3xl font-bold text-green-950 mt-4">
            QuickKart AI
          </h1>

          <p className="text-gray-500 mt-2">
            Admin Portal Login
          </p>

        </div>

        {/* Login Form */}
        <form
          onSubmit={handleLogin}
          className="space-y-5"
        >

          {/* Email */}
          <div>
            <label className="block text-sm font-semibold mb-2">
              Admin Email
            </label>

            <div className="flex items-center border rounded-xl px-3">

              <Mail size={19} className="text-gray-400" />

              <input
                type="email"
                required
                placeholder="Enter admin email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-3 outline-none"
              />

            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-sm font-semibold mb-2">
              Password
            </label>

            <div className="flex items-center border rounded-xl px-3">

              <LockKeyhole
                size={19}
                className="text-gray-400"
              />

              <input
                type="password"
                required
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-3 outline-none"
              />

            </div>
          </div>

          {/* Error */}
          {error && (
            <p className="text-sm text-red-600 bg-red-50 p-3 rounded-xl">
              {error}
            </p>
          )}

          {/* Login Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-green-700 hover:bg-green-800 text-white font-bold p-4 rounded-xl flex justify-center items-center gap-2 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Admin Login"}

            {!loading && <ArrowRight size={18} />}
          </button>

        </form>

        <p className="text-xs text-gray-400 text-center mt-6">
          Authorized administrators only
        </p>

      </div>
    </main>
  );
}
