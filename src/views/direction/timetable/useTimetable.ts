import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/views/admin/adminShared";
import { readConfig, type Config, type SchoolClass } from "@/lib/timetable/model";
import type { Stats } from "@/lib/timetable/solver";

export interface Version { id: string; name: string; stats: Partial<Stats>; published_at: string | null; updated_at: string }
export interface TeacherInfo { id: string; name: string; subjects: string[] }
export type SaveState = "saved" | "saving" | "error";

/** Réglages du générateur : lus une fois, enregistrés tout seuls après chaque modification */
export function useTimetable(enabled: boolean) {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<TeacherInfo[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const latest = useRef<Config | null>(null);
  const seen = useRef<string | null>(null);
  const dirty = useRef(false);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (busy.current) return false; // l'enregistrement en cours relancera la suite
    busy.current = true;
    let ok = true;
    while (dirty.current && ok) {
      dirty.current = false;
      setState("saving");
      const { data, error: e } = await db.rpc("dir_tt_save_config", { p_config: latest.current, p_seen: seen.current });
      if (e) { ok = false; dirty.current = true; setSaveError(e.message); setState("error"); }
      else { seen.current = data; setState("saved"); }
    }
    busy.current = false;
    return ok;
  }, []);

  const load = useCallback(async () => {
    if (!enabled) return;
    const { data, error: e } = await db.rpc("dir_tt_load");
    if (e) { setError(e.message); return; }
    setError(null);
    setClasses(data.classes); setTeachers(data.teachers); setVersions(data.versions);
    if (!dirty.current) {
      const c = readConfig(data.config);
      seen.current = data.config_at; latest.current = c;
      setCfg(c); setState("saved");
    }
  }, [enabled]);
  useEffect(() => { void load(); }, [load]);
  // quitter la page n'efface pas la dernière modification
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) { void flush(); e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); void flush(); };
  }, [flush]);

  const update = useCallback((fn: (c: Config) => Config) => {
    if (!latest.current) return;
    latest.current = fn(latest.current);
    dirty.current = true;
    setCfg(latest.current);
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }, [flush]);
  /** Abandonne les modifications non enregistrées et relit la base */
  const discard = useCallback(() => { dirty.current = false; clearTimeout(timer.current); return load(); }, [load]);

  return { cfg, classes, teachers, versions, error, state, saveError, update, reload: load, discard, retry: flush };
}
export type TimetableData = ReturnType<typeof useTimetable>;
