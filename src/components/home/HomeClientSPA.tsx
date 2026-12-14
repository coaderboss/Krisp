"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Shield, Users, Play, Tv, ArrowRight, BrainCircuit,
  Compass, Calendar, Layers, ExternalLink, GraduationCap,
  Building2, Quote, Flame, Terminal, QrCode, Sparkles,
  CheckCircle2, Globe, Check, Radio, Award, Activity,
  Smartphone, Download, BellRing, Zap, WifiOff
} from "lucide-react";
import InitiativeSPA from "@/components/home/InitiativeSPA";

// Inline Instagram SVG Icon
function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

// Helper function to auto-format Instagram and YouTube URLs for strict iframe embedding
function formatEmbedUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();

  // Auto-format Instagram URLs
  if (trimmed.includes("instagram.com")) {
    const cleanUrl = trimmed.split("?")[0].replace(/\/$/, "");
    if (cleanUrl.endsWith("/embed")) {
      return cleanUrl + "/";
    }
    const match = cleanUrl.match(/instagram\.com\/(?:p|reel|tv)\/([^/?#]+)/i);
    if (match && match[1]) {
      return `https://www.instagram.com/p/${match[1]}/embed/`;
    }
    return cleanUrl + "/embed/";
  }

  // Auto-format YouTube URLs
  if (trimmed.includes("youtube.com") || trimmed.includes("youtu.be")) {
    if (trimmed.includes("/embed/")) return trimmed;
    const shortMatch = trimmed.match(/youtu\.be\/([^/?#]+)/i);
    if (shortMatch && shortMatch[1]) {
      return `https://www.youtube.com/embed/${shortMatch[1]}`;
    }
    const watchMatch = trimmed.match(/[?&]v=([^&#]+)/i);
    if (watchMatch && watchMatch[1]) {
      return `https://www.youtube.com/embed/${watchMatch[1]}`;
    }
    const shortsMatch = trimmed.match(/youtube\.com\/shorts\/([^/?#]+)/i);
    if (shortsMatch && shortsMatch[1]) {
      return `https://www.youtube.com/embed/${shortsMatch[1]}`;
    }
  }

  return trimmed;
}

interface HomeClientSPAProps {
  registeredCount: number;
  activeSlot?: any;
  pastSlots?: any[];
  activeForms?: any[];
  totalCommunityReach: number;
  officialReelUrl: string;
}

export default function HomeClientSPA({ 
  registeredCount = 0, 
  activeSlot, 
  pastSlots = [], 
  activeForms = [], 
  totalCommunityReach = 0, 
  officialReelUrl = "https://www.instagram.com/p/DekdEaWzhSa/embed/"
}: HomeClientSPAProps) {
  
  // SPA View state: Main landing page ("HOME") vs Deep Video Presenter Program ("PRESENTER")
  const [activeView, setActiveView] = useState<"HOME" | "PRESENTER">("HOME");

  // PWA Install Prompt State
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [isIOSDevice, setIsIOSDevice] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
      if (isStandalone) setIsAppInstalled(true);

      const userAgent = window.navigator.userAgent.toLowerCase();
      setIsIOSDevice(/iphone|ipad|ipod/.test(userAgent));

      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        setDeferredInstallPrompt(e);
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstall);
      window.addEventListener("appinstalled", () => {
        setIsAppInstalled(true);
        setDeferredInstallPrompt(null);
      });

      return () => {
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }
  }, []);

  const handleTriggerInstall = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsAppInstalled(true);
        setDeferredInstallPrompt(null);
      }
    } else if (isIOSDevice) {
      alert("📱 To Install on iPhone / iPad:\n\n1. Tap the Share button (⎋) at the bottom of Safari.\n2. Scroll down and tap 'Add to Home Screen' (➕).\n3. Tap 'Add' in the top right corner.\n\nNow launch CyberKrisp directly from your home screen!");
    } else {
      alert("To install this app on your device:\nIn your browser menu (⋮ or ⋯), click 'Install CyberKrisp' or 'Add to Home Screen'.");
    }
  };

  // Sync state with URL hash (e.g. /#bulletins) safely on client side
  useEffect(() => {
    const handleHash = () => {
      if (typeof window !== "undefined") {
        if (window.location.hash === "#bulletins") {
          setActiveView("PRESENTER");
          window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        } else if (window.location.hash === "#home" || window.location.hash === "") {
          setActiveView("HOME");
          window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        }
      }
    };

    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  // 🟢 UX FIX: Reset scroll position to top whenever active SPA view switches
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      const timer = setTimeout(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [activeView]);

  const openPresenterProgram = () => {
    setActiveView("PRESENTER");
    if (typeof window !== "undefined") {
      try {
        window.history.pushState(null, "", "#bulletins");
      } catch {}
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  };

  const backToHome = () => {
    setActiveView("HOME");
    if (typeof window !== "undefined") {
      try {
        window.history.pushState(null, "", window.location.pathname);
      } catch {}
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  };

  return (
    <div className="w-full min-h-screen font-sans selection:bg-blue-200 text-[#0F2547] overflow-x-hidden">
      
      <AnimatePresence mode="wait">
        
        {/* ========================================================= */}
        {/* VIEW 1: THE GRAND CYBERSECURITY COMMAND HUB               */}
        {/* ========================================================= */}
        {activeView === "HOME" ? (
          <motion.div 
            key="home-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full pb-20"
          >
            
            {/* 1. HERO SECTION: THE CYBERSECURITY OPERATIONS HUB */}
            <section className="relative pt-3 sm:pt-6 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto z-10">
              <div className="clay-card p-6 sm:p-10 md:p-14 lg:p-16 rounded-[36px] sm:rounded-[44px] relative overflow-hidden shadow-[inset_0px_-10px_20px_rgba(0,0,0,0.03),_10px_10px_30px_rgba(200,208,230,0.5)] border-2 border-white/95">
                
                {/* Ethereal Glow Elements */}
                <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gradient-to-br from-blue-400/20 via-indigo-400/10 to-transparent rounded-full blur-[100px] pointer-events-none translate-x-1/4 -translate-y-1/4" />
                <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-gradient-to-tr from-amber-300/15 via-emerald-300/10 to-transparent rounded-full blur-[90px] pointer-events-none -translate-x-1/4 translate-y-1/4" />

                <div className="relative z-10 text-center max-w-4xl mx-auto space-y-6 sm:space-y-8">
                  
                  {/* Status Badges Ribbon */}
                  <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                    <span className="bg-blue-50/90 text-blue-700 border border-blue-200 px-3.5 py-1.5 rounded-full text-[10px] sm:text-xs font-black tracking-wider shadow-xs flex items-center gap-2 uppercase">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Official Student Club • Active Community
                    </span>
                    <span className="bg-amber-50/90 text-amber-700 border border-amber-200 px-3.5 py-1.5 rounded-full text-[10px] sm:text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shadow-xs">
                      <Shield className="w-3.5 h-3.5 text-amber-600" /> UIET • CSJM University Kanpur
                    </span>
                  </div>

                  {/* Main Punchy Cyber Headline */}
                  <div className="space-y-3">
                    <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-[#0F2547] tracking-tight leading-[1.08]">
                      Learn Cybersecurity, <br />
                      <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-800">
                        Build Skills, Lead Together.
                      </span>
                    </h1>
                    <p className="text-slate-600 text-xs sm:text-base md:text-lg leading-relaxed max-w-3xl mx-auto font-medium pt-1">
                      The official student-led Cybersecurity Club of UIET, CSJM University Kanpur. Run passionately by students under the mentorship of expert faculty, we help peers master ethical hacking, compete in CTFs, gain presentation confidence, and champion digital safety across campus.
                    </p>
                  </div>

                  {/* High-Impact Value Badges */}
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-1 text-[11px] sm:text-xs font-bold text-slate-600">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/80 border border-slate-200/80 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Hands-On Workshops & CTFs
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/80 border border-slate-200/80 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Student Video Presenter Initiative
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/80 border border-slate-200/80 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Faculty Guidance & Peer Mentorship
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 pt-3">
                    <Link 
                      href="/login" 
                      className="w-full sm:w-auto bg-[#0F2547] hover:bg-slate-800 text-white px-7 py-3.5 sm:px-8 sm:py-4 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-xl hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                    >
                      <Users className="w-4 h-4" /> Enter Student Portal <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button 
                      onClick={openPresenterProgram} 
                      className="w-full sm:w-auto bg-white/95 text-[#0F2547] border-2 border-slate-200 hover:border-blue-600 hover:text-blue-700 px-7 py-3.5 sm:px-8 sm:py-4 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-sm hover:shadow hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                    >
                      <Play className="w-4 h-4 text-blue-600" /> Watch Video Bulletins
                    </button>
                  </div>

                </div>
              </div>
            </section>

            {/* 2. REAL-TIME OPERATIONS TELEMETRY (Data Ribbon) */}
            <section className="relative z-20 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 -mt-6 sm:-mt-8">
              <div className="clay-card p-4 sm:p-6 rounded-[28px] border-2 border-white/95 shadow-xl grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                
                <div className="text-center p-2 sm:px-4">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Shield className="w-4 h-4 text-blue-600" />
                    <span className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-wider">Members</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-[#0F2547]">{registeredCount}</p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Enrolled Student Members</p>
                </div>

                <div className="text-center p-2 sm:px-4">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Tv className="w-4 h-4 text-amber-500" />
                    <span className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-wider">Frequency</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-amber-600">2 <span className="text-base sm:text-lg font-bold text-slate-400">/week</span></p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Weekly Video Bulletins</p>
                </div>

                <div className="text-center p-2 sm:px-4">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    <span className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-wider">Activities</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-600">{activeForms.length}</p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Live Events & Workshops</p>
                </div>

                <div className="text-center p-2 sm:px-4">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Globe className="w-4 h-4 text-purple-600" />
                    <span className="text-[10px] sm:text-xs font-black text-slate-400 uppercase tracking-wider">Reach</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-purple-600">{totalCommunityReach}</p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Campus Community Reach</p>
                </div>

              </div>
            </section>

            {/* 3. ABOUT OUR STUDENT-RUN CLUB */}
            <section className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                
                {/* Left Description */}
                <div className="lg:col-span-5 space-y-5">
                  <span className="text-xs font-black text-indigo-700 uppercase tracking-wider bg-indigo-50/90 px-3.5 py-1.5 rounded-full border border-indigo-200 shadow-xs inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-indigo-600" /> About Our Club
                  </span>
                  
                  <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#0F2547] tracking-tight leading-tight">
                    A Student-Driven Community, <br />
                    <span className="text-blue-600">Guided by Faculty Experts.</span>
                  </h2>
                  
                  <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
                    Founded on <strong className="text-[#0F2547] font-black">27th March 2026</strong> at UIET CSJM University, our club is completely run by enthusiastic students with active mentorship from expert teachers. We organize practical workshops, ethical hacking study sessions, and public awareness campaigns to help fellow students prepare for exciting tech careers.
                  </p>

                  <div className="pt-2 space-y-2.5">
                    <div className="flex items-center gap-3 text-xs sm:text-sm font-bold text-slate-700">
                      <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                      <span>100% Student-led initiative with expert faculty mentorship</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs sm:text-sm font-bold text-slate-700">
                      <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                      <span>Open to all branches & batches — zero prerequisites, just enthusiasm to learn</span>
                    </div>
                  </div>
                </div>

                {/* Right 3 Micro-Mission Cards */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
                  
                  <div className="clay-card p-6 sm:p-7 rounded-[32px] shadow-sm border-2 border-white/90 hover:-translate-y-1.5 transition-all">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-4 shadow-xs border border-emerald-100">
                      <Shield className="w-6 h-6" />
                    </div>
                    <h3 className="font-extrabold text-[#0F2547] text-base mb-1.5">Campus Awareness</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                      Helping students, teachers, and everyday internet users stay safe from phishing, online scams, and social engineering.
                    </p>
                  </div>

                  <div className="clay-card p-6 sm:p-7 rounded-[32px] shadow-sm border-2 border-white/90 hover:-translate-y-1.5 transition-all">
                    <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-4 shadow-xs border border-blue-100">
                      <BrainCircuit className="w-6 h-6" />
                    </div>
                    <h3 className="font-extrabold text-[#0F2547] text-base mb-1.5">Hands-On Learning</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                      Peer-to-peer practical sessions exploring Linux basics, networking fundamentals, web security, and CTFs.
                    </p>
                  </div>

                  <div className="clay-card p-6 sm:p-7 rounded-[32px] shadow-sm border-2 border-white/90 hover:-translate-y-1.5 transition-all">
                    <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mb-4 shadow-xs border border-amber-100">
                      <Award className="w-6 h-6" />
                    </div>
                    <h3 className="font-extrabold text-[#0F2547] text-base mb-1.5">Public Speaking</h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed">
                      Building stage confidence through our weekly video bulletins, tech talks, and verified public credentials.
                    </p>
                  </div>

                </div>

              </div>
            </section>

            {/* 4. THE THREE PILLARS OF LEARNING (All in Pure Claymorphism) */}
            <section className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto">
              <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12 space-y-2">
                <span className="text-xs font-black text-blue-600 uppercase tracking-widest bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200 shadow-xs inline-block">
                  Club Initiatives
                </span>
                <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#0F2547] tracking-tight">
                  Three Pillars of Learning
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  The student-led activities that make our club special.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
                
                {/* Pillar 1: Hands-On Tech & CTF Jams */}
                <div className="clay-card p-7 sm:p-9 rounded-[36px] sm:rounded-[40px] border-2 border-white/90 shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 transition-all">
                  <div className="space-y-4">
                    <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center border border-blue-100 shadow-xs">
                      <Terminal className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                        Technical Wing
                      </span>
                      <h3 className="text-2xl font-black text-[#0F2547] tracking-tight">Hands-On Tech & CTFs</h3>
                    </div>
                    <p className="text-slate-600 text-xs sm:text-sm font-medium leading-relaxed">
                      Students learning together — exploring Kali Linux, network security, web app vulnerabilities, and solving Capture-The-Flag (CTF) challenges as a collaborative team.
                    </p>
                    
                    {/* Tech Tags */}
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {["CTF Challenges", "Kali Linux", "Wireshark", "Web Security"].map((tag, i) => (
                        <span key={i} className="text-[10px] font-bold text-slate-600 bg-white/80 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-black text-blue-600 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5" /> Weekly Study Jams
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">Beginner Friendly</span>
                  </div>
                </div>

                {/* Pillar 2: Bulletin Program */}
                <div className="clay-card p-7 sm:p-9 rounded-[36px] sm:rounded-[40px] border-2 border-white/90 shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 transition-all">
                  <div className="space-y-4">
                    <div className="w-14 h-14 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center border border-red-100 shadow-xs">
                      <Tv className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-red-600 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-100">
                        Student Presenters
                      </span>
                      <h3 className="text-2xl font-black text-[#0F2547] tracking-tight">Video Bulletin Initiative</h3>
                    </div>
                    <p className="text-slate-600 text-xs sm:text-sm font-medium leading-relaxed">
                      Our signature creative project. Pick a tech topic you love, rehearse with senior student mentors, and record a professional short video in our university studio.
                    </p>
                    
                    {/* Tech Tags */}
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {["Student Presenters", "Senior Mentors", "Studio Recording", "Public Portfolio"].map((tag, i) => (
                        <span key={i} className="text-[10px] font-bold text-slate-600 bg-white/80 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button 
                    onClick={openPresenterProgram} 
                    className="mt-8 w-full py-3.5 bg-red-50 hover:bg-red-600 hover:text-white text-red-600 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    Explore Student Bulletins <ArrowRight className="w-4 h-4"/>
                  </button>
                </div>

                {/* Pillar 3: Community & Events Desk */}
                <div className="clay-card p-7 sm:p-9 rounded-[36px] sm:rounded-[40px] border-2 border-white/90 shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 transition-all">
                  <div className="space-y-4">
                    <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center border border-emerald-100 shadow-xs">
                      <QrCode className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
                        Club Activities
                      </span>
                      <h3 className="text-2xl font-black text-[#0F2547] tracking-tight">Community & Events Desk</h3>
                    </div>
                    <p className="text-slate-600 text-xs sm:text-sm font-medium leading-relaxed">
                      Built by students for students — managing workshop signups, smart QR attendance verification, and instant digital certificates for seamless club events.
                    </p>
                    
                    {/* Tech Tags */}
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {["QR Attendance", "Workshop Signups", "Instant Certs", "Student Portal"].map((tag, i) => (
                        <span key={i} className="text-[10px] font-bold text-slate-600 bg-white/80 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <Link 
                    href="/login" 
                    className="mt-8 w-full py-3.5 bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-2 text-center shadow-xs"
                  >
                    Open Student Portal <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

              </div>
            </section>

            {/* 5. MEDIA HUB: BROADCAST SPOTLIGHT */}
            <section className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto">
              <div className="clay-card p-6 sm:p-10 md:p-14 rounded-[36px] sm:rounded-[44px] border-2 border-white/90 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center shadow-lg">
                
                <div className="lg:col-span-6 space-y-6">
                  <span className="text-xs font-black text-pink-600 uppercase tracking-widest flex items-center gap-2 bg-pink-50 w-max px-3.5 py-1.5 rounded-full border border-pink-100 shadow-xs">
                    <InstagramIcon className="w-4 h-4 text-pink-600"/> Latest Weekly Video Bulletin
                  </span>
                  
                  <div className="space-y-2">
                    <h2 className="text-3xl sm:text-4xl font-black text-[#0F2547] tracking-tight leading-tight">
                      Featured Student Video Bulletin
                    </h2>
                    <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
                      Watch how our student presenters explain practical cybersecurity tips and concepts in under 90 seconds. Recorded in our campus studio with faculty and peer mentorship, and published on our club Instagram.
                    </p>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button 
                      onClick={openPresenterProgram} 
                      className="bg-[#0F2547] text-white px-7 py-3.5 rounded-2xl text-xs sm:text-sm font-black shadow-lg hover:bg-blue-600 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Layers className="w-4 h-4" /> Open Full Video Archive
                    </button>
                    <a 
                      href="https://www.instagram.com/uiet.cybersecurityclub" 
                      target="_blank" 
                      rel="noreferrer" 
                      className="bg-white/95 border-2 border-slate-200 text-slate-700 px-7 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold shadow-xs hover:border-blue-600 hover:text-blue-600 transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" /> Follow @uiet.cybersecurityclub
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-6 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[310px] sm:max-w-[330px] aspect-[9/16] bg-slate-900 rounded-[44px] p-2.5 shadow-2xl relative overflow-hidden flex items-center justify-center border-4 border-slate-800">
                    <div className="absolute top-2 inset-x-0 h-5 flex justify-center z-20 pointer-events-none">
                      <div className="w-28 h-4 bg-slate-900 rounded-b-xl" />
                    </div>
                    <div className="w-full h-full relative z-10 bg-white rounded-[34px] overflow-hidden">
                      <iframe 
                        src={formatEmbedUrl(officialReelUrl)}
                        className="w-full h-full absolute inset-0 border-0"
                        scrolling="no"
                        allow="encrypted-media"
                      />
                    </div>
                  </div>
                </div>

              </div>
            </section>

            {/* 6. ACTIVE REGISTRATION DESK (Intakes & Forms) */}
            <section id="forms-desk" className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto scroll-mt-20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div>
                  <span className="text-xs font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2 mb-2 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 w-max shadow-xs">
                    <Layers className="w-4 h-4"/> Club Registration Desk
                  </span>
                  <h2 className="text-3xl font-black text-[#0F2547] tracking-tight">Active Forms & Event Signups</h2>
                </div>
                <Link 
                  href="/login" 
                  className="bg-white border-2 border-slate-200 shadow-xs hover:border-emerald-300 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 px-6 py-3 rounded-2xl text-xs font-black transition-all flex items-center gap-2 w-max"
                >
                  Access Student Portal <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
                {activeForms.map((form: any) => (
                  <div key={form.id} className="clay-card p-6 rounded-[32px] shadow-sm border-2 border-white/90 flex flex-col justify-between hover:border-emerald-300 transition-colors h-full space-y-4">
                    <div className="space-y-3">
                      <span className={`text-[9px] font-black px-3 py-1 rounded-lg uppercase tracking-wider inline-block ${form.isMaster ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-emerald-50 text-emerald-700 border border-emerald-100"}`}>
                        {form.isMaster ? "⭐ Flagship Form" : "📅 Event Form"}
                      </span>
                      <h3 className="font-extrabold text-[#0F2547] text-base leading-snug line-clamp-2">{form.title}</h3>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {form.questions?.length || 0} questions
                      </p>
                    </div>
                    <Link 
                      href="/login" 
                      className="w-full bg-slate-50 hover:bg-[#0F2547] hover:text-white text-slate-700 py-3 rounded-xl text-xs font-black transition-colors text-center border border-slate-200 shadow-xs"
                    >
                      Login to Register
                    </Link>
                  </div>
                ))}

                {activeForms.length === 0 && (
                  <div className="col-span-full py-14 text-center clay-card rounded-[32px] border-2 border-white/90 text-slate-500 font-bold text-sm space-y-2">
                    <p className="text-base font-extrabold text-[#0F2547]">No Active Registration Forms Right Now</p>
                    <p className="text-xs text-slate-400">Keep an eye out! New workshop and club registrations will appear here soon.</p>
                  </div>
                )}
              </div>
            </section>

            {/* 6.5. PWA NATIVE APP EXPERIENCE HUB */}
            <section className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto">
              <div className="clay-card p-6 sm:p-10 md:p-12 lg:p-14 rounded-[36px] sm:rounded-[44px] border-2 border-white/95 shadow-[inset_0px_-10px_20px_rgba(0,0,0,0.03),_10px_10px_30px_rgba(200,208,230,0.5)] relative overflow-hidden bg-gradient-to-br from-white via-[#F4F8FD] to-[#E9F2FD]">
                
                {/* Ethereal Glow Background */}
                <div className="absolute top-0 right-0 w-[450px] h-[450px] bg-gradient-to-br from-blue-400/15 via-indigo-400/10 to-transparent rounded-full blur-[80px] pointer-events-none translate-x-1/4 -translate-y-1/4" />
                <div className="absolute bottom-0 left-0 w-[350px] h-[350px] bg-gradient-to-tr from-emerald-400/15 via-teal-300/10 to-transparent rounded-full blur-[70px] pointer-events-none -translate-x-1/4 translate-y-1/4" />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center relative z-10">
                  
                  {/* Left Column: Visual Mockup / Badge */}
                  <div className="lg:col-span-5 flex flex-col items-center justify-center text-center space-y-4">
                    <div className="relative group">
                      <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-white p-3.5 shadow-xl border-4 border-white/90 clay-card flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Image src="/cyberpng.png" alt="CyberKrisp Icon" width={110} height={110} className="w-full h-full object-contain" />
                      </div>
                      <span className="absolute -top-2.5 -right-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-200" /> PWA 2.0
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-xl sm:text-2xl font-black text-[#0F2547]">CyberKrisp Official App</h3>
                      <p className="text-xs font-bold text-slate-500">Universal Progressive Web App (iOS, Android & PC)</p>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                      <span>Instant Install</span> • <span>Zero Storage</span> • <span>Offline Ready</span>
                    </div>
                  </div>

                  {/* Right Column: Value Proposition & Action Button */}
                  <div className="lg:col-span-7 space-y-6 text-left">
                    <div className="space-y-2">
                      <span className="bg-blue-100 text-blue-800 text-[10px] sm:text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full border border-blue-200 inline-flex items-center gap-1.5 shadow-xs">
                        <Smartphone className="w-3.5 h-3.5 text-blue-600" /> Add to Home Screen
                      </span>
                      <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-[#0F2547] tracking-tight leading-tight">
                        Install CyberKrisp for 1-Tap Access & Priority Alerts
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                        No App Store or Play Store downloads needed. Install directly to your device home screen for lightning-fast launch, live attendance check-ins, and real-time shortlist push notifications.
                      </p>
                    </div>

                    {/* 3 Irresistible Perks */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="clay-inset p-3.5 rounded-2xl space-y-1 bg-white/70">
                        <div className="flex items-center gap-1.5 text-blue-700 font-black text-xs">
                          <Zap className="w-3.5 h-3.5 text-blue-600 shrink-0" /> 1-Tap Launch
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold leading-snug">
                          No typing URLs. Launches full-screen like a native app.
                        </p>
                      </div>

                      <div className="clay-inset p-3.5 rounded-2xl space-y-1 bg-white/70">
                        <div className="flex items-center gap-1.5 text-emerald-700 font-black text-xs">
                          <BellRing className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Priority Alerts
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold leading-snug">
                          Instant push alerts when shortlisted or live codes drop.
                        </p>
                      </div>

                      <div className="clay-inset p-3.5 rounded-2xl space-y-1 bg-white/70">
                        <div className="flex items-center gap-1.5 text-indigo-700 font-black text-xs">
                          <WifiOff className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> Campus Offline
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold leading-snug">
                          Cached schedules & guidelines work on spotty Wi-Fi.
                        </p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {isAppInstalled ? (
                        <div className="clay-card bg-emerald-50 border-2 border-emerald-200 px-6 py-3.5 rounded-2xl flex items-center gap-2.5 text-emerald-800 font-black text-xs sm:text-sm shadow-xs">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          <span>App is Installed & Active on this Device</span>
                        </div>
                      ) : (
                        <button
                          onClick={handleTriggerInstall}
                          className="clay-btn-primary px-7 py-3.5 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-blue-200" />
                          <span>{isIOSDevice ? "Install on iPhone / iPad" : "Install Official App (1-Click)"}</span>
                        </button>
                      )}

                      <Link
                        href="/login"
                        className="bg-white hover:bg-slate-50 text-[#0F2547] border-2 border-slate-200 px-6 py-3.5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 shadow-xs cursor-pointer"
                      >
                        <span>Access Student Portal</span>
                        <ArrowRight className="w-4 h-4 text-slate-400" />
                      </Link>
                    </div>

                  </div>

                </div>

              </div>
            </section>

            {/* 7. ADVISORY BOARD & PATRONS */}
            <section className="pt-20 sm:pt-24 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1400px] mx-auto text-center">
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 block">Under the guidance of</span>
              <h2 className="text-3xl sm:text-4xl font-black text-[#0F2547] tracking-tight mb-10 sm:mb-12">Faculty Mentors & Academic Leadership</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10">
                {/* VC Sir Card */}
                <div className="flex flex-col items-center group">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white border-4 border-white shadow-xl mb-4 overflow-hidden flex items-center justify-center clay-card group-hover:scale-105 transition-transform">
                    <Building2 className="w-12 h-12 text-slate-300" /> 
                  </div>
                  <h3 className="text-lg font-black text-[#0F2547]">Prof. Vinay Kumar Pathak</h3>
                  <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-3">Hon'ble Vice Chancellor, CSJM University</p>
                  <div className="relative clay-card p-5 rounded-2xl border-2 border-white/90 shadow-sm max-w-sm">
                    <Quote className="w-5 h-5 text-blue-200 absolute -top-2.5 -left-2.5" />
                    <p className="text-xs text-slate-600 font-medium italic leading-relaxed">
                      "Student-driven clubs foster practical innovation and leadership. When students learn, teach, and build together, great ideas turn into real impact."
                    </p>
                  </div>
                </div>

                {/* HOD / Faculty Advisors Card */}
                <div className="flex flex-col items-center group">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white border-4 border-white shadow-xl mb-4 overflow-hidden flex items-center justify-center clay-card group-hover:scale-105 transition-transform">
                    <GraduationCap className="w-12 h-12 text-slate-300" />
                  </div>
                  <h3 className="text-lg font-black text-[#0F2547]">Faculty Advisors & Mentors</h3>
                  <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-3">UIET, CSJM University Kanpur</p>
                  <div className="relative clay-card p-5 rounded-2xl border-2 border-white/90 shadow-sm max-w-sm">
                    <Quote className="w-5 h-5 text-emerald-200 absolute -top-2.5 -left-2.5" />
                    <p className="text-xs text-slate-600 font-medium italic leading-relaxed">
                      "Our club bridges the gap between classroom concepts and hands-on cyber skills through student enthusiasm and faculty mentorship."
                    </p>
                  </div>
                </div>
              </div>
            </section>

          </motion.div>
        ) : (
          /* ========================================================= */
          /* VIEW 2: MODULAR VIDEO PRESENTER PROGRAM SPA VIEW          */
          /* ========================================================= */
          <InitiativeSPA 
            onBack={backToHome}
            activeSlot={activeSlot}
            officialReelUrl={officialReelUrl}
            registeredCount={registeredCount}
          />
        )}

      </AnimatePresence>

      {/* ========================================================= */}
      {/* PROFESSIONAL FOOTER                                       */}
      {/* ========================================================= */}
      <footer className="mt-12 px-3 sm:px-6 lg:px-10 xl:px-14 w-full max-w-[1600px] mx-auto relative z-20">
        <div className="clay-card p-8 sm:p-12 rounded-[36px] sm:rounded-[44px] shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)] border-2 border-white/90 grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-10">
          
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/90 p-2 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-center">
                <Image src="/cyberpng.png" alt="Club Logo" width={50} height={50} className="w-full h-full object-contain" />
              </div>
              <div>
                <h3 className="font-black text-base sm:text-lg text-[#0F2547] tracking-tight">CYBERSECURITY CLUB</h3>
                <p className="text-[10px] font-bold text-slate-500 tracking-widest uppercase">UIET • CSJM University Kanpur</p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed max-w-sm">
              The official Cybersecurity Club of UIET, CSJM University Kanpur. Built and led by students, guided by teachers, and open to all learners across all batches and branches.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Quick Navigation</h4>
            <ul className="space-y-2.5 text-xs sm:text-sm font-bold text-slate-600">
              <li>
                <Link href="/login" className="hover:text-blue-600 transition-colors">
                  Student Portal
                </Link>
              </li>
              <li>
                <button 
                  onClick={openPresenterProgram} 
                  className="hover:text-blue-600 transition-colors cursor-pointer text-left"
                >
                  Video Bulletin Archive
                </button>
              </li>
              <li>
                <button 
                  onClick={backToHome} 
                  className="hover:text-blue-600 transition-colors cursor-pointer text-left"
                >
                  Club Home
                </button>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-blue-600 transition-colors">
                  Privacy Policy &amp; Charter
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Connect With Us</h4>
            <a 
              href="https://www.instagram.com/uiet.cybersecurityclub?stkn=MXBub2VyN3plMGN3cg==" 
              target="_blank" 
              rel="noreferrer" 
              className="block bg-gradient-to-br from-pink-50/80 to-amber-50/80 p-4 sm:p-5 rounded-2xl border border-pink-100 hover:scale-[1.01] transition-transform"
            >
              <div className="flex items-center gap-2.5 mb-2">
                <InstagramIcon className="w-5 h-5 text-pink-600" />
                <span className="font-black text-sm text-[#0F2547]">@uiet.cybersecurityclub</span>
              </div>
              <p className="text-xs font-medium text-slate-600">
                Follow our official Instagram for weekly student video bulletins, workshop announcements, and club highlights.
              </p>
            </a>
          </div>

        </div>

        <div className="text-center pt-6 pb-6 text-[11px] sm:text-xs font-bold text-slate-400 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <span>&copy; {new Date().getFullYear()} Cybersecurity Club, UIET CSJM University Kanpur. All rights reserved.</span>
          <span className="hidden sm:inline">•</span>
          <Link href="/privacy" className="hover:text-blue-600 transition-colors underline underline-offset-2">
            Privacy Policy &amp; Governance
          </Link>
        </div>
      </footer>

    </div>
  );
}
