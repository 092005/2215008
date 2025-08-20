import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { nanoid } from "nanoid";
import { QRCodeCanvas } from "qrcode.react";
import { z } from "zod";
import { Clipboard, ClipboardCheck, Link as LinkIcon, Share2, Trash2, QrCode, Moon, Sun } from "lucide-react";

const entrySchema = z.object({
  code: z.string(),
  url: z.string().url(),
  createdAt: z.number(),
  clicks: z.number().int().nonnegative(),
});

const STORAGE_KEY = "url_shortener_entries_v1";

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const safe = z.array(entrySchema).safeParse(parsed);
    return safe.success ? safe.data : [];
  } catch (e) {
    console.warn("Failed to load entries", e);
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function validateURL(value) {
  try {
    const u = new URL(value);
    return [true, u.toString()];
  } catch {
    return [false, value];
  }
}

function baseUrl() {
  return `${window.location.origin}${window.location.pathname.replace(/\/$/, "")}`;
}

function shortLink(code) {
  return `${baseUrl()}/r/${code}`;
}

// ---------- Redirection handler ----------
function useRedirectIfNeeded() {
  useEffect(() => {
    const m = window.location.pathname.match(/\/r\/([A-Za-z0-9_-]+)/);
    if (!m) return;
    const code = m[1];
    const entries = loadEntries();
    const hit = entries.find((e) => e.code === code);
    if (hit) {
      hit.clicks += 1;
      saveEntries(entries);
      window.location.href = hit.url;
    } else {
      const el = document.getElementById("root");
      if (el) {
        el.innerHTML = `
          <div style="display:flex;min-height:100vh;align-items:center;justify-content:center;font-family:sans-serif;">
            <div style="text-align:center;max-width:36rem;padding:1.5rem;">
              <h1> Short link not found</h1>
              <p>This code doesn't exist in your local storage on this device.</p>
              <a href="${baseUrl()}">Go to app</a>
            </div>
          </div>`;
      }
    }
  }, []);
}

// ---------- Main App ----------
export default function App() {
  useRedirectIfNeeded();

  const [entries, setEntries] = useState(loadEntries());
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [copied, setCopied] = useState("");
  const [theme, setTheme] = useState(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light"
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  useEffect(() => saveEntries(entries), [entries]);

  const totalClicks = useMemo(
    () => entries.reduce((a, b) => a + b.clicks, 0),
    [entries]
  );

  function createEntry(e) {
    e.preventDefault();
    const [ok, normalized] = validateURL(url.trim());
    if (!ok) {
      alert("Please enter a valid URL, e.g. https://example.com/page");
      return;
    }
    const code = (alias || nanoid(7)).trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(code)) {
      alert("Alias must be 3-32 chars: letters, numbers, - or _");
      return;
    }
    if (entries.some((e) => e.code === code)) {
      alert("That alias/code is already used.");
      return;
    }
    const next = { code, url: normalized, createdAt: Date.now(), clicks: 0 };
    setEntries([next, ...entries]);
    setUrl("");
    setAlias("");
  }

  function removeEntry(code) {
    setEntries(entries.filter((e) => e.code !== code));
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      alert("Copy failed");
    }
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <header className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">UltraLite URL Shortener</h1>
        <button onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}>
          {theme === "dark" ? <Sun size={20}/> : <Moon size={20}/>}
        </button>
      </header>

      <form onSubmit={createEntry} className="flex gap-2 mb-4">
        <input
          type="url"
          placeholder="Enter URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="border px-3 py-2 flex-1 rounded"
        />
        <input
          type="text"
          placeholder="Alias (optional)"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          className="border px-3 py-2 w-40 rounded"
        />
        <button className="bg-blue-600 text-white px-4 py-2 rounded">
          Shorten
        </button>
      </form>

      <p className="text-sm mb-4">Links: {entries.length} | Total clicks: {totalClicks}</p>

      {entries.length === 0 ? (
        <p>No links yet.</p>
      ) : (
        <table className="w-full border">
          <thead>
            <tr className="bg-gray-200">
              <th className="p-2">Short</th>
              <th className="p-2">Destination</th>
              <th className="p-2">Clicks</th>
              <th className="p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {entries.map((e) => (
                <motion.tr
                  key={e.code}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  className="border-t"
                >
                  <td className="p-2 font-mono">
                    <a href={shortLink(e.code)} target="_blank" rel="noreferrer">
                      /r/{e.code}
                    </a>
                  </td>
                  <td className="p-2 truncate max-w-[200px]">{e.url}</td>
                  <td className="p-2">{e.clicks}</td>
                  <td className="p-2 flex gap-2">
                    <button onClick={() => copy(shortLink(e.code))}>
                      {copied === shortLink(e.code) ? <ClipboardCheck size={16}/> : <Clipboard size={16}/>}
                    </button>
                    <button onClick={() => removeEntry(e.code)}>
                      <Trash2 size={16}/>
                    </button>
                    <button>
                      <QRCodeCanvas value={shortLink(e.code)} size={64}/>
                    </button>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      )}
    </div>
  );
}
