"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { 
  ChevronLeft, BrainCircuit, Presentation, Mic, Award, Compass, 
  Shield, FileText, Users, Mail, Video, Ticket, ArrowRight, 
  Search, Play, CheckCircle2, Sparkles, Check, Flame
} from "lucide-react";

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

// 12 Approved Research Domains
const APPROVED_DOMAINS = [
  "Web App Security (OWASP)",
  "Network Defense & Wireshark",
  "Malware & Ransomware Vectors",
  "Bug Bounty Hunting",
  "Social Engineering",
  "Linux Privilege Escalation",
  "OSINT & Forensics",
  "Cloud Security (AWS/Azure)",
  "Applied Cryptography",
  "Zero Trust Architecture",
  "API Vulnerabilities",
  "Endpoint Detection (EDR)"
];

// 6-Step Presenter Journey Details
const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Register & Verify",
    desc: "Create an account on the portal and verify your institutional credentials.",
    icon: Shield,
    color: "bg-blue-50 text-blue-600 border-blue-200",
    barColor: "bg-blue-600"
  },
  {
    step: "02",
    title: "Topic Selection",
    desc: "Submit the master application and propose your preferred cybersecurity topic.",
    icon: FileText,
    color: "bg-indigo-50 text-indigo-600 border-indigo-200",
    barColor: "bg-indigo-600"
  },
  {
    step: "03",
    title: "The Waiting Queue",
    desc: "Enter our transparent FIFO queue. Every registered student is guaranteed an opportunity.",
    icon: Users,
    color: "bg-amber-50 text-amber-600 border-amber-200",
    barColor: "bg-amber-600"
  },
  {
    step: "04",
    title: "Official Invitation",
    desc: "Receive an official screening invitation via your registered email when your slot arrives.",
    icon: Mail,
    color: "bg-emerald-50 text-emerald-600 border-emerald-200",
    barColor: "bg-emerald-600"
  },
  {
    step: "05",
    title: "Mentorship & Screening",
    desc: "Attend a brief consultation with the core team to refine your presentation structure.",
    icon: BrainCircuit,
    color: "bg-purple-50 text-purple-600 border-purple-200",
    barColor: "bg-purple-600"
  },
  {
    step: "06",
    title: "Studio Recording",
    desc: "Deliver your presentation in our studio. The finalized video is published across official networks.",
    icon: Video,
    color: "bg-rose-50 text-rose-600 border-rose-200",
    barColor: "bg-rose-600"
  }
];

// 4 Core Presenter Benefits
const CORE_BENEFITS = [
  {
    title: "Deep Technical Mastery",
    desc: "Conducting deep-dive research on a specific cybersecurity vector permanently solidifies your foundational knowledge.",
    icon: BrainCircuit,
    color: "bg-blue-50 text-blue-600 border-blue-200"
  },
  {
    title: "Executive Presentation",
    desc: "Collaborate with core mentors to structure high-impact slides, enhancing your ability to articulate complex ideas clearly.",
    icon: Presentation,
    color: "bg-amber-50 text-amber-600 border-amber-200"
  },
  {
    title: "Unshakeable Confidence",
    desc: "Facing a professional camera setup eliminates stage fright, preparing you for high-stakes corporate interviews and meetings.",
    icon: Mic,
    color: "bg-emerald-50 text-emerald-600 border-emerald-200"
  },
  {
    title: "Verifiable Portfolio",
    desc: "Your recorded session is published on official handles, providing a verifiable digital footprint for your Resume and LinkedIn.",
    icon: Award,
    color: "bg-purple-50 text-purple-600 border-purple-200"
  }
];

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
    // Extract shortcode from /p/CODE or /reel/CODE or /tv/CODE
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

// Helper function to get clean external link for button
function formatExternalUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== "string") return "#";
  const trimmed = rawUrl.trim();
  if (trimmed.includes("instagram.com")) {
    return trimmed.split("?")[0].replace(/\/embed\/?$/, "") + "/";
  }
  return trimmed;
}

// Video Archive Repository
const VIDEO_ARCHIVE = [
  {
    id: 2,
    title: "Bulletin in Ai Version",
    presenter: "AI Anchor / Special Edition",
    type: "instagram",
    tag: "General Scams",
    url: "https://www.instagram.com/p/DfZ_fn0y507/embed/"
  },
  {
    id: 4,
    title: "All About URL Scams",
    presenter: "Shrey Pandey & Shivanshi singh",
    type: "instagram",
    tag: "Forensics",
    url: "https://www.instagram.com/p/DekdEaWzhSa/embed/"
  }
];

interface InitiativeSPAProps {
  onBack: () => void;
  activeSlot?: any;
  officialReelUrl?: string;
  registeredCount?: number;
}

export default function InitiativeSPA({
  onBack,
  officialReelUrl = "https://www.instagram.com/p/DekdEaWzhSa/embed/",
  registeredCount = 0
}: InitiativeSPAProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | "INSTAGRAM" | "YOUTUBE">("ALL");

  // 🟢 UX FIX: Reset scroll position to top whenever InitiativeSPA mounts
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, []);

  const filteredVideos = useMemo(() => {
    return VIDEO_ARCHIVE.filter(video => {
      const matchesSearch = 
        video.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        video.presenter.toLowerCase().includes(searchQuery.toLowerCase()) ||
        video.tag.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesType = 
        filterType === "ALL" || 
        (filterType === "INSTAGRAM" && video.type === "instagram") ||
        (filterType === "YOUTUBE" && video.type === "youtube");

      return matchesSearch && matchesType;
    });
  }, [searchQuery, filterType]);

  return (
    <motion.div
      key="initiative-spa"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="w-full pb-24"
    >
      {/* 1. TOP BREADCRUMB & BACK ACTION BAR */}
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-4 sm:pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4 py-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white text-slate-700 hover:text-blue-600 font-black text-xs border border-slate-200/80 shadow-sm hover:shadow transition-all hover:-translate-x-0.5 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Back to Club Home
          </button>
          
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-50 text-red-600 border border-red-200">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" /> Live Initiative
            </span>
            <Link
              href="/login"
              className="bg-[#0F2547] hover:bg-blue-600 text-white px-5 py-2.5 rounded-2xl text-xs font-black shadow-sm transition-all flex items-center gap-2"
            >
              <Ticket className="w-3.5 h-3.5 text-amber-400" /> Enroll in Queue
            </Link>
          </div>
        </div>
      </section>

      {/* 2. PROGRAM HERO BANNER */}
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-6 sm:pt-10">
        <div className="clay-card p-8 sm:p-12 md:p-16 rounded-[40px] relative overflow-hidden shadow-[inset_0px_-10px_20px_rgba(0,0,0,0.03),_10px_10px_30px_rgba(200,208,230,0.5)] border-2 border-white/90">
          <div className="absolute top-0 right-0 w-[550px] h-[550px] bg-gradient-to-br from-blue-400/20 to-indigo-400/10 rounded-full blur-[100px] pointer-events-none translate-x-1/4 -translate-y-1/4" />
          <div className="absolute bottom-0 left-0 w-[450px] h-[450px] bg-amber-400/10 rounded-full blur-[80px] pointer-events-none -translate-x-1/4 translate-y-1/4" />

          <div className="relative z-10 space-y-6 sm:space-y-8 max-w-4xl">
            <div className="inline-flex flex-wrap items-center gap-3">
              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-4 py-1.5 rounded-full text-xs font-black tracking-widest uppercase flex items-center gap-2 shadow-xs">
                <Shield className="w-4 h-4 text-blue-600" /> Student Video Initiative
              </span>
              <span className="bg-amber-50 text-amber-700 border border-amber-200 px-4 py-1.5 rounded-full text-xs font-black tracking-wider uppercase flex items-center gap-2 shadow-xs">
                <Flame className="w-4 h-4 text-amber-600" /> 2 Slots / Week
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-[#0F2547] tracking-tight leading-[1.1]">
                Weekly Video <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600">
                  Bulletin Program
                </span>
              </h1>
              <p className="text-slate-600 text-sm sm:text-lg leading-relaxed max-w-3xl font-medium">
                A student-led initiative empowering club members to explore exciting cybersecurity domains, gain stage confidence with teacher & senior peer mentorship, and publish practical tech videos on our club channels.
              </p>
            </div>

            {/* Quick Feature Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="bg-white/80 border border-slate-200/80 p-4 rounded-2xl shadow-xs">
                <p className="text-xs font-black text-[#0F2547]">Transparent FIFO</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Equal queue for all students</p>
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-4 rounded-2xl shadow-xs">
                <p className="text-xs font-black text-[#0F2547]">In-House Studio</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Pro mic, lights & teleprompter</p>
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-4 rounded-2xl shadow-xs">
                <p className="text-xs font-black text-[#0F2547]">Core Mentorship</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">1-on-1 slide review & rehearsal</p>
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-4 rounded-2xl shadow-xs">
                <p className="text-xs font-black text-[#0F2547]">Public Legacy</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Shareable portfolio proof</p>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-4">
              <Link
                href="/login"
                className="bg-[#0F2547] hover:bg-blue-600 text-white px-8 py-4 rounded-2xl text-sm font-black flex items-center justify-center gap-2 shadow-xl hover:-translate-y-0.5 transition-all"
              >
                Enroll in Queue <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#archive-gallery"
                className="bg-white text-slate-700 border-2 border-slate-200 hover:border-blue-600 hover:text-blue-600 px-8 py-4 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-sm"
              >
                <Play className="w-4 h-4 text-blue-600" /> Watch Published Broadcasts
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CORE BENEFITS (WHY BECOME A PRESENTER?) */}
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-20">
        <div className="max-w-3xl space-y-4 mb-10">
          <span className="text-xs font-black text-blue-600 uppercase tracking-widest bg-blue-50 px-3.5 py-1.5 rounded-full border border-blue-200 inline-block shadow-xs">
            Why Become A Presenter?
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#0F2547] tracking-tight">
            A Platform Built by Students, for Students
          </h2>
          <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
            A friendly club initiative designed to help you explore tech topics deeply, eliminate stage fear, and build public presentation skills with guidance from peers and teachers.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {CORE_BENEFITS.map((benefit, idx) => {
            const Icon = benefit.icon;
            return (
              <div
                key={idx}
                className="clay-card p-7 rounded-[32px] border-2 border-white/90 shadow-sm hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className={`w-13 h-13 rounded-2xl ${benefit.color} border flex items-center justify-center mb-5 shadow-xs`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-extrabold text-[#0F2547] text-lg mb-2">
                    {benefit.title}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium leading-relaxed">
                    {benefit.desc}
                  </p>
                </div>
                <div className="pt-2 flex items-center gap-1.5 text-[11px] font-bold text-blue-600">
                  <Check className="w-3.5 h-3.5" /> Verified Outcome
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. FOCUS RESEARCH DOMAINS */}
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-20">
        <div className="clay-card p-8 sm:p-12 rounded-[40px] shadow-sm border-2 border-white/90 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center border border-indigo-100 shadow-xs">
              <Compass className="w-7 h-7" />
            </div>
            <span className="text-xs font-black text-indigo-600 uppercase tracking-widest bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200 inline-block">
              Curriculum & Topics
            </span>
            <h2 className="text-3xl font-black text-[#0F2547] tracking-tight leading-tight">
              Approved Research Domains
            </h2>
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              We cover a broad spectrum of information security disciplines. Whether you are a beginner exploring the fundamentals or an advanced researcher diving into cryptography, you can select or propose a topic tailored to your ambitions.
            </p>
            <div className="pt-2">
              <Link
                href="/login"
                className="text-indigo-600 hover:text-indigo-800 font-extrabold text-sm inline-flex items-center gap-2 transition-colors"
              >
                Submit your proposed topic in Student Portal <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="flex flex-wrap gap-2.5 sm:gap-3">
              {APPROVED_DOMAINS.map((domain, i) => (
                <span
                  key={i}
                  className="text-xs font-bold text-slate-700 bg-white/80 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 px-4 py-2.5 rounded-2xl border border-slate-200/80 transition-all cursor-default shadow-xs"
                >
                  {domain}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. THE 6-STEP PRESENTER JOURNEY */}
      <section id="journey" className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-xs font-black text-amber-600 uppercase tracking-widest flex items-center gap-2 mb-2 bg-amber-50 px-3.5 py-1 rounded-full border border-amber-200 w-max shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-amber-600" /> How The Program Works
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#0F2547] tracking-tight">
              The Presenter Journey
            </h2>
          </div>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
            From Topic Choice to Studio Video
          </p>
        </div>

        {/* 6-Step Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 relative">
          {JOURNEY_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="clay-card p-7 sm:p-8 rounded-[36px] border-2 border-white/90 shadow-sm relative group hover:-translate-y-2 transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                {/* Large Background Watermark Number */}
                <div className="absolute top-3 right-5 text-6xl sm:text-7xl font-black text-slate-200/70 select-none pointer-events-none group-hover:scale-110 group-hover:text-blue-100 transition-all duration-300">
                  {item.step}
                </div>

                <div className="relative z-10">
                  <div className={`w-14 h-14 rounded-2xl ${item.color} border flex items-center justify-center mb-6 shadow-xs`}>
                    <Icon className="w-7 h-7" />
                  </div>

                  <h3 className="font-extrabold text-[#0F2547] text-xl mb-2.5">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed mb-6">
                    {item.desc}
                  </p>
                </div>

                <div className="relative z-10 w-full pt-2">
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full w-0 group-hover:w-full transition-all duration-700 ease-out ${item.barColor}`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. REDESIGNED CTA: SWEET SOFT CLAYMORPHISM CARD (Replacing dark blue) */}
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-20">
        <div className="clay-card p-8 sm:p-12 md:p-16 rounded-[40px] relative overflow-hidden border-2 border-white/90 shadow-[12px_16px_35px_rgba(15,37,71,0.08),-8px_-8px_20px_rgba(255,255,255,0.95),inset_3px_3px_6px_rgba(255,255,255,0.9),inset_-4px_-5px_10px_rgba(37,99,235,0.06)]">
          {/* Subtle Ambient Glow Elements */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-gradient-to-br from-blue-200/35 via-indigo-100/20 to-transparent rounded-full blur-[90px] pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-gradient-to-tr from-amber-200/30 via-emerald-100/20 to-transparent rounded-full blur-[80px] pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-10">
            
            {/* Left Content */}
            <div className="space-y-5 max-w-2xl text-center lg:text-left">
              <span className="bg-blue-50/90 text-blue-700 border border-blue-200/80 px-4 py-1.5 rounded-full text-xs font-black tracking-wider uppercase inline-flex items-center gap-2 shadow-xs">
                <Sparkles className="w-4 h-4 text-amber-500" /> Start Your Broadcast Journey
              </span>
              
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-[#0F2547] leading-tight">
                Ready to Claim Your <br className="hidden sm:inline" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-800">
                  Presentation Slot?
                </span>
              </h2>
              
              <p className="text-slate-600 text-sm sm:text-base font-medium leading-relaxed max-w-xl">
                Join our transparent waiting queue. Every registered club member gets peer mentorship, slide preparation guidance, and a scheduled slot to record in our campus studio.
              </p>
              
              {/* Feature Chips */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/90 border border-emerald-200/80 text-emerald-800 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 100% Free & Open
                </span>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/90 border border-blue-200/80 text-blue-800 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" /> Transparent FIFO Queue
                </span>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/90 border border-purple-200/80 text-purple-800 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-purple-600" /> Verified Certificate
                </span>
              </div>
            </div>

            {/* Right Action Button */}
            <div className="w-full lg:w-auto flex flex-col items-center lg:items-end gap-3 shrink-0">
              <Link
                href="/login"
                className="w-full sm:w-auto bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-9 py-4.5 rounded-2xl text-sm sm:text-base font-black flex items-center justify-center gap-3 shadow-[0_10px_25px_-5px_rgba(37,99,235,0.4)] hover:shadow-[0_14px_30px_-5px_rgba(37,99,235,0.5)] hover:-translate-y-0.5 active:translate-y-0 transition-all text-center group cursor-pointer"
              >
                <Ticket className="w-5 h-5 text-amber-300 group-hover:rotate-12 transition-transform" />
                <span>Register Now / Enroll in Queue</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <p className="text-[11px] text-slate-500 font-semibold text-center lg:text-right">
                Institutional ID verification required via Student Portal
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* 7. VIDEO ARCHIVE GALLERY */}
      <section id="archive-gallery" className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 pt-24 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <span className="text-xs font-black text-rose-600 uppercase tracking-widest flex items-center gap-2 mb-2 bg-rose-50 px-3.5 py-1 rounded-full border border-rose-200 w-max shadow-xs">
              <Video className="w-4 h-4 text-rose-600" /> Media Archive
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#0F2547] tracking-tight">
              Tech Bulletin Gallery
            </h2>
            <p className="text-sm text-slate-600 font-medium mt-2 max-w-2xl">
              Watch technical presentations and quick tips researched and delivered by our club students.
            </p>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            {/* Filter Buttons */}
            <div className="bg-white/90 p-1 rounded-2xl border border-slate-200/80 shadow-xs flex items-center">
              {(["ALL", "INSTAGRAM", "YOUTUBE"] as const).map(type => (
                <button
                  key={type}
                  onClick={() => setFilterType(type)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                    filterType === type 
                      ? "bg-[#0F2547] text-white shadow-xs" 
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {type === "ALL" ? "All" : type === "INSTAGRAM" ? "Reels" : "YouTube"}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="bg-white/90 px-3.5 py-2.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search topic or speaker..."
                className="w-full text-xs font-bold text-slate-800 placeholder:text-slate-400 bg-transparent outline-none"
              />
            </div>
          </div>
        </div>

        {/* Video Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          {filteredVideos.map((video) => {
            const embedSrc = formatEmbedUrl(video.url);
            const externalHref = formatExternalUrl(video.url);

            return (
              <div
                key={video.id}
                className="clay-card rounded-[32px] overflow-hidden border-2 border-white/90 shadow-sm hover:shadow-xl transition-all group flex flex-col justify-between"
              >
                {/* Media Player Frame */}
                <div className="w-full aspect-[9/14] bg-slate-100 relative overflow-hidden">
                  <iframe
                    src={embedSrc}
                    className="w-full h-full absolute inset-0 border-0"
                    scrolling="no"
                    allow="encrypted-media; autoplay"
                  />
                </div>

                {/* Episode Metadata */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider ${
                        video.type === "instagram" ? "bg-pink-50 text-pink-600 border border-pink-100" : "bg-red-50 text-red-600 border border-red-100"
                      }`}>
                        {video.type === "instagram" ? "Instagram Reel" : "YouTube Stream"}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {video.tag}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-[#0F2547] text-base leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">
                      {video.title}
                    </h3>

                    <p className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-blue-500" /> Presenter: {video.presenter || "Special Broadcast"}
                    </p>
                  </div>

                  <a
                    href={externalHref}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 rounded-xl bg-white/90 border border-slate-200/80 text-xs font-black text-slate-700 hover:bg-[#0F2547] hover:text-white transition-colors text-center flex items-center justify-center gap-2 shadow-xs"
                  >
                    <Play className="w-3.5 h-3.5" /> Watch External Episode
                  </a>
                </div>
              </div>
            );
          })}

          {filteredVideos.length === 0 && (
            <div className="col-span-full py-16 text-center clay-card rounded-[32px] border-2 border-white/90 shadow-xs space-y-3">
              <p className="text-base font-extrabold text-slate-700">No episodes matched your query</p>
              <p className="text-xs text-slate-500">Try searching for a different keyword or reset the category filter.</p>
              <button
                onClick={() => { setSearchQuery(""); setFilterType("ALL"); }}
                className="mt-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Channel Follow Callout */}
        <div className="mt-12 text-center">
          <p className="text-xs font-bold text-slate-500">
            Episodes are produced and added weekly. Follow <a href="https://www.instagram.com/uiet.cybersecurityclub" target="_blank" rel="noreferrer" className="text-blue-600 font-black hover:underline">@uiet.cybersecurityclub</a> for instant broadcasts.
          </p>
        </div>
      </section>
    </motion.div>
  );
}
