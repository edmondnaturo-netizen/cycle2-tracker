import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerTrigger } from "@/components/ui/drawer";
import { CheckCircle2, Circle, Flame, CalendarDays, BarChart3, ChevronLeft, ChevronRight, Target, Footprints, Moon, Apple, Brain, XCircle, RotateCcw } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";

const STORAGE_KEY = "cycle2-tracker-v2";

const HABITS = [
  { id: "sleep7", label: "Sommeil 7 h ou +", short: "7 h+", icon: Moon, category: "Sommeil" },
  { id: "sleep_before_22", label: "Coucher avant 22 h", short: "Avant 22 h", icon: Moon, category: "Sommeil" },
  { id: "protein", label: "Protéines cibles atteintes", short: "Prot OK", icon: Apple, category: "Nutrition" },
  { id: "yazio_logged", label: "Yazio : données rentrées", short: "Yazio rempli", icon: Target, category: "Nutrition" },
  { id: "deficit", label: "Déficit kcal respecté", short: "Déficit OK", icon: Target, category: "Nutrition" },
  { id: "snackfree", label: "0 grignotage", short: "0 grignotage", icon: Brain, category: "Nutrition" },
  { id: "steps", label: "7000 pas ou +", short: "7000 pas", icon: Footprints, category: "Mouvement" },
  { id: "mobility", label: "Mobilité 10 min", short: "Mobilité", icon: Brain, category: "Mouvement" },
];

const TRAINING_DAYS = [1, 3, 5];
const dayNames = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getMonthGrid(year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  const last = new Date(year, monthIndex + 1, 0);
  const startOffset = (first.getDay() + 6) % 7;
  const totalDays = last.getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(new Date(year, monthIndex, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function getColorClass(percent) {
  if (percent >= 90) return "bg-emerald-500 text-white border-emerald-500";
  if (percent >= 70) return "bg-lime-400 text-slate-950 border-lime-400";
  if (percent >= 40) return "bg-amber-400 text-slate-950 border-amber-400";
  if (percent > 0) return "bg-rose-400 text-white border-rose-400";
  return "bg-white/5 text-slate-300 border-white/10";
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { entries: {}, reviews: {} };
    return JSON.parse(raw);
  } catch {
    return { entries: {}, reviews: {} };
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getActiveHabitsForDate() {
  return HABITS;
}

function getDayData(entries, date) {
  const key = formatDateKey(date);
  return entries[key] || {};
}

function computeDayCompletion(entries, date) {
  const activeHabits = getActiveHabitsForDate(date);
  const data = getDayData(entries, date);
  const done = activeHabits.filter((h) => data[h.id] === "done").length;
  const failed = activeHabits.filter((h) => data[h.id] === "fail").length;
  const total = activeHabits.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  return { done, failed, total, percent };
}

function currentStreak(entries, habitId) {
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const value = getDayData(entries, d)[habitId];
    if (value === "done") streak++;
    else break;
  }
  return streak;
}

function bestStreak(entries, habitId) {
  let best = 0;
  let current = 0;
  for (let i = 364; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const value = getDayData(entries, d)[habitId];
    if (value === "done") {
      current++;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

function scoreToday(entries, date) {
  return computeDayCompletion(entries, date).percent;
}

function toggleHabit(entries, date, habitId) {
  const key = formatDateKey(date);
  const current = entries[key]?.[habitId] || "pending";
  const next = current === "pending" ? "done" : current === "done" ? "fail" : "pending";
  return {
    ...entries,
    [key]: {
      ...(entries[key] || {}),
      [habitId]: next,
    },
  };
}

function setAllDay(entries, date, value) {
  const key = formatDateKey(date);
  const active = getActiveHabitsForDate(date);
  const nextDay = { ...(entries[key] || {}) };
  active.forEach((habit) => {
    nextDay[habit.id] = value;
  });
  return { ...entries, [key]: nextDay };
}

function weekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getWeekKey(date) {
  return formatDateKey(weekStart(date));
}

function weeklyData(entries) {
  const out = [];
  for (let i = 5; i >= 0; i--) {
    const start = weekStart(new Date());
    start.setDate(start.getDate() - i * 7);
    let totalPct = 0;
    let count = 0;
    for (let j = 0; j < 7; j++) {
      const d = new Date(start);
      d.setDate(start.getDate() + j);
      totalPct += scoreToday(entries, d);
      count++;
    }
    out.push({ week: `S${6 - i}`, score: Math.round(totalPct / Math.max(count, 1)) });
  }
  return out;
}

function updateReview(reviews, weekKey, patch) {
  return {
    ...reviews,
    [weekKey]: {
      weight: "",
      waist: "",
      energy: "",
      done: false,
      ...(reviews[weekKey] || {}),
      ...patch,
    },
  };
}

export default function Cycle2TrackerApp() {
  const [state, setState] = useState({ entries: {}, reviews: {} });
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [monthCursor, setMonthCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  useEffect(() => {
    setState(loadState());
  }, []);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const dateKey = formatDateKey(selectedDate);
  const weekKey = getWeekKey(selectedDate);
  const weeklyReview = state.reviews[weekKey] || { weight: "", waist: "", energy: "", done: false };
  const activeHabits = getActiveHabitsForDate(selectedDate);
  const todaySummary = computeDayCompletion(state.entries, selectedDate);
  const monthGrid = getMonthGrid(monthCursor.getFullYear(), monthCursor.getMonth());
  const weekly = weeklyData(state.entries);

  const monthStats = useMemo(() => {
    const days = monthGrid.filter(Boolean);
    const values = days.map((d) => computeDayCompletion(state.entries, d).percent);
    const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
    const greenDays = values.filter((v) => v >= 80).length;
    return { average, greenDays, totalDays: values.length };
  }, [monthGrid, state.entries]);

  const globalStats = useMemo(() => {
    const today = new Date();
    const last30 = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      last30.push(d);
    }
    const scores = last30.map((d) => computeDayCompletion(state.entries, d).percent);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const strongDays = scores.filter((v) => v >= 80).length;
    return { avg, strongDays };
  }, [state.entries]);

  const quickHabits = HABITS;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <div className="mx-auto w-full max-w-md px-4 pb-28 pt-4">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-emerald-400">Cycle 2</p>
            <h1 className="text-2xl font-semibold tracking-tight">Tracker personnel</h1>
            <p className="mt-1 text-sm text-slate-400">Pensé pour être utilisé d’un clic, chaque jour, sur téléphone.</p>
          </div>
          <Badge className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-100">
            {scoreToday(state.entries, new Date())}% aujourd’hui
          </Badge>
        </div>

        <Card className="mb-4 rounded-3xl border-white/10 bg-white/5 shadow-2xl shadow-black/20 backdrop-blur">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span>{dayNames[selectedDate.getDay()]} {selectedDate.getDate()} {monthNames[selectedDate.getMonth()]}</span>
              <span className="text-sm text-slate-400">{todaySummary.done}/{todaySummary.total}</span>
            </CardTitle>
            <CardDescription>Appuie une fois pour vert. Une deuxième fois pour rouge. Une troisième fois pour remettre à zéro.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex items-center gap-2">
              <Button size="sm" variant="secondary" className="rounded-2xl bg-emerald-500/90 text-white hover:bg-emerald-500" onClick={() => setState((s) => ({ ...s, entries: setAllDay(s.entries, selectedDate, "done") }))}>
                Tout en vert
              </Button>
              <Button size="sm" variant="secondary" className="rounded-2xl bg-rose-500/90 text-white hover:bg-rose-500" onClick={() => setState((s) => ({ ...s, entries: setAllDay(s.entries, selectedDate, "fail") }))}>
                Tout en rouge
              </Button>
              <Button size="icon" variant="ghost" className="rounded-2xl text-slate-300 hover:bg-white/10" onClick={() => setState((s) => ({ ...s, entries: setAllDay(s.entries, selectedDate, "pending") }))}>
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {quickHabits.map((habit) => {
                const value = state.entries[dateKey]?.[habit.id] || "pending";
                const Icon = habit.icon;
                const styles = value === "done"
                  ? "border-emerald-400/60 bg-emerald-500 text-white"
                  : value === "fail"
                  ? "border-rose-400/60 bg-rose-500 text-white"
                  : "border-white/10 bg-white/5 text-slate-100";
                return (
                  <button
                    key={habit.id}
                    onClick={() => setState((s) => ({ ...s, entries: toggleHabit(s.entries, selectedDate, habit.id) }))}
                    className={`rounded-3xl border p-4 text-left transition active:scale-[0.98] ${styles}`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <Icon className="h-5 w-5" />
                      {value === "done" ? <CheckCircle2 className="h-5 w-5" /> : value === "fail" ? <XCircle className="h-5 w-5" /> : <Circle className="h-5 w-5 opacity-70" />}
                    </div>
                    <div className="text-sm font-medium leading-tight">{habit.short}</div>
                  </button>
                );
              })}
            </div>

            <Drawer>
              <DrawerTrigger asChild>
                <Button variant="ghost" className="mt-4 w-full rounded-2xl border border-white/10 bg-white/5 text-slate-100 hover:bg-white/10">
                  Voir tous les critères du jour
                </Button>
              </DrawerTrigger>
              <DrawerContent className="border-white/10 bg-slate-950 text-slate-50">
                <DrawerHeader>
                  <DrawerTitle>Habitudes du {dayNames[selectedDate.getDay()]} {selectedDate.getDate()} {monthNames[selectedDate.getMonth()]}</DrawerTitle>
                  <DrawerDescription>Une pression = fait. Deux = raté. Trois = neutre.</DrawerDescription>
                </DrawerHeader>
                <div className="space-y-3 px-4 pb-6">
                  {activeHabits.map((habit) => {
                    const value = state.entries[dateKey]?.[habit.id] || "pending";
                    const Icon = habit.icon;
                    const chip = value === "done"
                      ? "bg-emerald-500 text-white"
                      : value === "fail"
                      ? "bg-rose-500 text-white"
                      : "bg-white/5 text-slate-300";
                    return (
                      <button
                        key={habit.id}
                        onClick={() => setState((s) => ({ ...s, entries: toggleHabit(s.entries, selectedDate, habit.id) }))}
                        className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-left active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-2xl bg-white/5 p-2">
                            <Icon className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="text-sm font-medium">{habit.label}</div>
                            <div className="text-xs text-slate-400">{habit.category}</div>
                          </div>
                        </div>
                        <div className={`rounded-full px-3 py-1 text-xs font-medium ${chip}`}>
                          {value === "done" ? "Vert" : value === "fail" ? "Rouge" : "Vide"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </DrawerContent>
            </Drawer>
          </CardContent>
        </Card>

        <Tabs defaultValue="calendar" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-white/5">
            <TabsTrigger value="calendar" className="rounded-2xl">Calendrier</TabsTrigger>
            <TabsTrigger value="stats" className="rounded-2xl">Stats</TabsTrigger>
            <TabsTrigger value="rules" className="rounded-2xl">Règles</TabsTrigger>
          </TabsList>

          <TabsContent value="calendar" className="space-y-4">
            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <Button size="icon" variant="ghost" className="rounded-2xl" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <CardTitle className="text-base">{monthNames[monthCursor.getMonth()]} {monthCursor.getFullYear()}</CardTitle>
                  <Button size="icon" variant="ghost" className="rounded-2xl" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <CardDescription>{monthStats.greenDays} jours forts sur {monthStats.totalDays} • moyenne {monthStats.average}%</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-3 grid grid-cols-7 gap-2 text-center text-xs text-slate-400">
                  {["L", "M", "M", "J", "V", "S", "D"].map((d, idx) => (
                    <div key={`${d}-${idx}`}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {monthGrid.map((cell, index) => {
                    if (!cell) return <div key={index} className="aspect-square rounded-2xl bg-transparent" />;
                    const { percent } = computeDayCompletion(state.entries, cell);
                    const selected = formatDateKey(cell) === formatDateKey(selectedDate);
                    return (
                      <button
                        key={formatDateKey(cell)}
                        onClick={() => setSelectedDate(cell)}
                        className={`aspect-square rounded-2xl border text-sm font-medium transition ${getColorClass(percent)} ${selected ? "ring-2 ring-white" : ""}`}
                      >
                        {cell.getDate()}
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Légende visuelle</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-2xl border border-white/10 bg-emerald-500/90 px-3 py-2">90–100% fort</div>
                <div className="rounded-2xl border border-white/10 bg-lime-400 px-3 py-2 text-slate-950">70–89% solide</div>
                <div className="rounded-2xl border border-white/10 bg-amber-400 px-3 py-2 text-slate-950">40–69% fragile</div>
                <div className="rounded-2xl border border-white/10 bg-rose-500/90 px-3 py-2">1–39% dérive</div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Revue hebdomadaire</CardTitle>
                <CardDescription>Poids, tour de taille, énergie sur 10, et validation de la revue.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="text-sm text-slate-300">Poids</label>
                    <input
                      value={weeklyReview.weight}
                      onChange={(e) => setState((s) => ({ ...s, reviews: updateReview(s.reviews, weekKey, { weight: e.target.value }) }))}
                      inputMode="decimal"
                      placeholder="ex. 102.4"
                      className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-slate-50 outline-none placeholder:text-slate-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-slate-300">Tour de taille</label>
                    <input
                      value={weeklyReview.waist}
                      onChange={(e) => setState((s) => ({ ...s, reviews: updateReview(s.reviews, weekKey, { waist: e.target.value }) }))}
                      inputMode="decimal"
                      placeholder="ex. 104"
                      className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-slate-50 outline-none placeholder:text-slate-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-slate-300">Énergie /10</label>
                    <input
                      value={weeklyReview.energy}
                      onChange={(e) => setState((s) => ({ ...s, reviews: updateReview(s.reviews, weekKey, { energy: e.target.value }) }))}
                      inputMode="numeric"
                      placeholder="ex. 7"
                      className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-slate-50 outline-none placeholder:text-slate-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-slate-300">Revue faite</label>
                    <button
                      onClick={() => setState((s) => ({ ...s, reviews: updateReview(s.reviews, weekKey, { done: !weeklyReview.done }) }))}
                      className={`w-full rounded-2xl border px-4 py-3 text-sm font-medium ${weeklyReview.done ? "border-emerald-400/60 bg-emerald-500 text-white" : "border-white/10 bg-white/5 text-slate-200"}`}
                    >
                      {weeklyReview.done ? "Oui" : "Non"}
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card className="rounded-3xl border-white/10 bg-white/5">
                <CardContent className="p-4">
                  <div className="mb-2 flex items-center gap-2 text-slate-400"><BarChart3 className="h-4 w-4" /> 30 jours</div>
                  <div className="text-3xl font-semibold">{globalStats.avg}%</div>
                  <div className="text-sm text-slate-400">moyenne globale</div>
                </CardContent>
              </Card>
              <Card className="rounded-3xl border-white/10 bg-white/5">
                <CardContent className="p-4">
                  <div className="mb-2 flex items-center gap-2 text-slate-400"><Flame className="h-4 w-4" /> Jours forts</div>
                  <div className="text-3xl font-semibold">{globalStats.strongDays}</div>
                  <div className="text-sm text-slate-400">≥ 80% sur 30 jours</div>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Tendance hebdomadaire</CardTitle>
                <CardDescription>Lecture simple : tu montes, tu tiens, ou tu dérives.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weekly}>
                      <XAxis dataKey="week" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
                      <Tooltip contentStyle={{ background: '#020617', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16 }} />
                      <Bar dataKey="score" radius={[12, 12, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Streaks utiles</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {["sleep7", "sleep_before_22", "protein", "yazio_logged", "deficit", "snackfree", "steps"].map((id) => {
                  const habit = HABITS.find((h) => h.id === id);
                  if (!habit) return null;
                  return (
                    <div key={id} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span>{habit.short}</span>
                        <span className="text-slate-400">actuel {currentStreak(state.entries, id)} j • meilleur {bestStreak(state.entries, id)} j</span>
                      </div>
                      <Progress value={Math.min(currentStreak(state.entries, id) * 10, 100)} className="h-2 bg-white/10" />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="rules" className="space-y-4">
            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="text-base">Les règles fixes du cycle</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-slate-200">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">1. Sommeil de 7 h ou plus</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">2. Coucher avant 22 h</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">3. Protéines cibles atteintes</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">4. Yazio rempli et déficit kcal respecté</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">5. 0 grignotage et 7000 pas ou plus</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">6. Mobilité 10 min et revue hebdo le dimanche</div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="text-base">Semaine fixe</CardTitle>
                <CardDescription>Lundi, mercredi, vendredi = salle. Le reste sert à récupérer, marcher et tenir le cadre.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-200">
                <div className="rounded-2xl border border-white/10 p-3">Lundi : séance salle</div>
                <div className="rounded-2xl border border-white/10 p-3">Mardi : marche active + mobilité</div>
                <div className="rounded-2xl border border-white/10 p-3">Mercredi : séance salle</div>
                <div className="rounded-2xl border border-white/10 p-3">Jeudi : marche active + mobilité</div>
                <div className="rounded-2xl border border-white/10 p-3">Vendredi : séance salle</div>
                <div className="rounded-2xl border border-white/10 p-3">Samedi : marche longue / récupération</div>
                <div className="rounded-2xl border border-white/10 p-3">Dimanche : repos actif + revue</div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="text-base">Protocole anti-dérive</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-slate-200">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">Tu dérapes ? Tu ne refonds pas le plan. Tu reprends au prochain repas.</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">Tu rates une journée ? Règle des 48 h : reprise sans négociation.</div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">Tu es fatigué ? Minimum vital : protéines, marche, coucher, pas d’abandon total.</div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-md border-t border-white/10 bg-slate-950/90 px-4 py-3 backdrop-blur-xl">
          <div className="grid grid-cols-3 gap-2">
            <Button className="rounded-2xl bg-white/5 text-slate-100 hover:bg-white/10" onClick={() => setSelectedDate(new Date())}>
              <CalendarDays className="mr-2 h-4 w-4" /> Aujourd’hui
            </Button>
            <Button className="rounded-2xl bg-white/5 text-slate-100 hover:bg-white/10" onClick={() => {
              const d = new Date(selectedDate);
              d.setDate(d.getDate() - 1);
              setSelectedDate(d);
            }}>
              -1 jour
            </Button>
            <Button className="rounded-2xl bg-white/5 text-slate-100 hover:bg-white/10" onClick={() => {
              const d = new Date(selectedDate);
              d.setDate(d.getDate() + 1);
              setSelectedDate(d);
            }}>
              +1 jour
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
