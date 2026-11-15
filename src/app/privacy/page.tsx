import Link from "next/link";
import { 
  ShieldCheck, 
  Lock, 
  Eye, 
  Database, 
  UserCheck, 
  FileText, 
  ArrowLeft, 
  Bell, 
  Key, 
  CheckCircle2, 
  GraduationCap,
  Scale,
  Mail,
  MapPin,
  Sparkles,
  HelpCircle,
  ExternalLink,
  ChevronRight
} from "lucide-react";

export const metadata = {
  title: "Privacy Policy & Data Charter | CyberKrisp Security Club",
  description: "Official Data Protection, Privacy Policy, and Student Charter for the Cybersecurity Club of UIET, CSJM University Kanpur.",
};

export default function PrivacyPolicyPage() {
  const lastUpdated = "November 14, 2026";

  const dataPurposes = [
    {
      title: "Full Name & Official College Email",
      purpose: "Account authentication, event confirmation passes, secure one-time codes, and official session communications.",
      access: "Authorized Club Leads & Direct Verification",
      icon: UserCheck,
      badge: "Identity Verification"
    },
    {
      title: "University Roll Number & Student ID",
      purpose: "Verifying active enrollment to keep workshops, presentations, and cyber lab access exclusive to verified UIET CSJMU students.",
      access: "Verification Desk & Faculty Mentors",
      icon: GraduationCap,
      badge: "Eligibility Guard"
    },
    {
      title: "Academic Department & Semester Year",
      purpose: "Organizing targeted technical batches, domain-specific cyber workshops, and generating personalized participation records.",
      access: "Event Coordination Leads",
      icon: Database,
      badge: "Session Batching"
    },
    {
      title: "Verified Attendance Logs & Check-Ins",
      purpose: "Maintaining transparent, tamper-proof attendance records for workshops and seminars so your participation credit is documented.",
      access: "Your Personal Dashboard & Event Hosts",
      icon: Key,
      badge: "Academic Credit"
    },
    {
      title: "Presenter Submissions & Task Uploads",
      purpose: "Reviewing student applications for technical talks, video showcases, and club roles. Your project links and documents stay confidential.",
      access: "Student Review Panel",
      icon: FileText,
      badge: "Confidential Review"
    },
    {
      title: "Browser Push Notification Tokens",
      purpose: "Delivering real-time alerts when live attendance sessions open, registration portals drop, or interview shortlists are declared.",
      access: "Encrypted Push Relay (Optional)",
      icon: Bell,
      badge: "Real-time Alerts"
    }
  ];

  const securityPillars = [
    {
      title: "One-Way Password Encryption",
      desc: "All passwords are cryptographically hashed before saving. No human—including developers and club leads—can ever view or decrypt your actual password.",
      icon: Lock,
    },
    {
      title: "Encrypted In-Transit (TLS/HTTPS)",
      desc: "Every interaction between your browser and our platform travels over encrypted secure channels, protecting you on campus Wi-Fi and public hotspots.",
      icon: ShieldCheck,
    },
    {
      title: "Role-Scoped Operational Access",
      desc: "Club coordinators are granted access strictly according to their assigned duty. General student entries are restricted and never exposed publicly.",
      icon: CheckCircle2,
    },
    {
      title: "Two-Factor Coordinator Verification",
      desc: "Administrative and coordination workstations require multi-step verification to eliminate unauthorized access or account takeover risks.",
      icon: Key,
    }
  ];

  const studentRights = [
    {
      num: "01",
      title: "Instant Verification Visibility",
      desc: "Inspect your attendance check-ins, application history, and approval statuses anytime directly through your personal Student Dashboard."
    },
    {
      num: "02",
      title: "Correction & Profile Updates",
      desc: "If your roll number, academic department, or full name needs updating, you can contact the coordination team for instant profile rectification."
    },
    {
      num: "03",
      title: "Granular Notification Controls",
      desc: "Browser push notifications are 100% voluntary. You can activate or revoke notification permissions anytime directly in your browser settings."
    },
    {
      num: "04",
      title: "Record Archival Upon Graduation",
      desc: "Graduating seniors may request account deactivation and removal of internal application files by contacting the student support desk."
    }
  ];

  return (
    <div className="w-full min-h-screen bg-[#F0F4F8] text-[#0F2547] selection:bg-blue-200 overflow-x-hidden font-sans">
      
      {/* Outer Widescreen Responsive Wrapper */}
      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-10 xl:px-14 py-6 sm:py-10 space-y-8 sm:space-y-10 animate-in fade-in duration-500">
        
        {/* ========================================================= */}
        {/* TOP BAR: NAVIGATION & POLICY STATUS                       */}
        {/* ========================================================= */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link 
              href="/" 
              className="clay-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-[20px] text-xs sm:text-sm font-black text-slate-700 hover:text-blue-600 shadow-sm transition-all"
            >
              <ArrowLeft className="w-4 h-4 text-blue-600" />
              <span>Return to Portal</span>
            </Link>

            <div className="hidden md:flex items-center gap-2 text-xs font-bold text-slate-500 bg-white/60 px-3.5 py-2 rounded-full border border-slate-200/80 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>CyberKrisp Community Hub</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-800 bg-blue-100/80 border border-blue-200/80 px-3 py-1.5 rounded-full shadow-xs">
              Session 2026–2027
            </span>
            <span className="text-[11px] font-bold text-slate-600 bg-white/80 border border-slate-200/80 px-3.5 py-1.5 rounded-full shadow-xs">
              Updated: {lastUpdated}
            </span>
          </div>
        </header>

        {/* ========================================================= */}
        {/* HERO SECTION: EXPANSIVE CLAY BANNER                       */}
        {/* ========================================================= */}
        <section className="clay-card p-6 sm:p-10 lg:p-12 xl:p-14 rounded-[36px] sm:rounded-[44px] border-2 border-white/95 relative overflow-hidden shadow-[inset_0px_-10px_20px_rgba(0,0,0,0.03),_10px_10px_30px_rgba(200,208,230,0.5)]">
          {/* Subtle Ambient Glows */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-gradient-to-br from-blue-400/15 via-indigo-400/10 to-transparent rounded-full blur-[100px] pointer-events-none translate-x-1/4 -translate-y-1/4" />
          <div className="absolute bottom-0 left-0 w-[450px] h-[450px] bg-gradient-to-tr from-emerald-400/15 via-teal-300/10 to-transparent rounded-full blur-[90px] pointer-events-none -translate-x-1/4 translate-y-1/4" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            
            {/* Left Hero Content */}
            <div className="lg:col-span-8 space-y-4 sm:space-y-5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="clay-badge-blue text-[11px] font-black uppercase tracking-wider px-3.5 py-1 rounded-full shadow-xs flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                  Official Student Charter
                </span>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider bg-white/70 px-3 py-1 rounded-full border border-slate-200/70">
                  UIET • CSJM University Kanpur
                </span>
                <span className="clay-badge-amber text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-xs">
                  Zero Monetization
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#0F2547] tracking-tight leading-[1.15]">
                Student Data Protection &amp; Privacy Charter
              </h1>

              <p className="text-xs sm:text-sm lg:text-base text-slate-600 font-medium leading-relaxed max-w-3xl">
                The <strong>Cybersecurity Club of UIET, CSJM University Kanpur</strong> is a non-profit, student-driven academic community operating under faculty mentorship. This charter establishes our institutional commitment to safeguarding your identity, respecting your rights, and ensuring that every piece of student data remains protected, confidential, and completely free from commercial use.
              </p>

              <div className="flex items-center gap-3 pt-2 flex-wrap">
                <div className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200/80 text-emerald-800 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Campus-Only Verification</span>
                </div>
                <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200/80 text-blue-800 px-3.5 py-1.5 rounded-xl text-xs font-black shadow-xs">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>100% Non-Commercial Platform</span>
                </div>
              </div>
            </div>

            {/* Right Hero Highlights Grid */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-3.5">
              <div className="clay-inset p-4 rounded-2xl bg-white/75 border border-white/90 space-y-1.5 text-center">
                <p className="text-2xl sm:text-3xl font-black text-blue-600">0%</p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-700 leading-snug">Third-Party Tracking or Ads</p>
              </div>
              <div className="clay-inset p-4 rounded-2xl bg-white/75 border border-white/90 space-y-1.5 text-center">
                <p className="text-2xl sm:text-3xl font-black text-emerald-600">100%</p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-700 leading-snug">Student Academic Privacy</p>
              </div>
              <div className="clay-inset p-4 rounded-2xl bg-white/75 border border-white/90 space-y-1.5 text-center">
                <p className="text-2xl sm:text-3xl font-black text-indigo-600">256b</p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-700 leading-snug">Encrypted Transit Security</p>
              </div>
              <div className="clay-inset p-4 rounded-2xl bg-white/75 border border-white/90 space-y-1.5 text-center">
                <p className="text-2xl sm:text-3xl font-black text-amber-600">1-Click</p>
                <p className="text-[11px] sm:text-xs font-bold text-slate-700 leading-snug">Notification Opt-Out Anytime</p>
              </div>
            </div>

          </div>
        </section>

        {/* ========================================================= */}
        {/* MAIN TWO-COLUMN RESPONSIVE WORKSPACE                      */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          
          {/* ========================================================= */}
          {/* LEFT COLUMN: PRIMARY CHARTER SECTIONS (8 COLUMNS)          */}
          {/* ========================================================= */}
          <main className="lg:col-span-8 space-y-8">

            {/* SECTION 1: NON-COMMERCIAL PLEDGE */}
            <article className="clay-card p-6 sm:p-8 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 bg-gradient-to-br from-emerald-50/70 via-white/80 to-blue-50/40 space-y-3.5 shadow-md">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 shadow-xs border border-emerald-200/60">
                  <Scale className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Foundational Principle</span>
                  <h2 className="text-lg sm:text-xl font-black text-[#0F2547]">
                    1. Our Absolute Pledge: Zero Commercial Exploitation
                  </h2>
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 font-medium leading-relaxed sm:pl-14">
                <p>
                  The UIET Cybersecurity Club exists purely as a collaborative technical ecosystem for engineering students. We are <strong>not a commercial enterprise or corporation</strong>.
                </p>
                <p>
                  Your academic records, email addresses, phone contacts, and project materials are <strong>never sold, traded, rented, monetized, or shared with commercial marketers, ad networks, or data brokers</strong>. All information provided to our platform is utilized strictly for organizing sessions, recording legitimate attendance, and coordinating workshops.
                </p>
              </div>
            </article>

            {/* SECTION 2: WHAT WE COLLECT & WHY (2-COLUMN GRID) */}
            <article className="clay-card p-6 sm:p-10 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 space-y-6 shadow-md">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <Eye className="w-5 h-5" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">
                      2. Information We Collect &amp; Why It Is Needed
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    We adhere to strict data-minimization: we collect only what is essential to run campus activities effectively.
                  </p>
                </div>
              </div>

              {/* 2-Column Responsive Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {dataPurposes.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div 
                      key={idx} 
                      className="clay-inset p-5 rounded-[24px] bg-white/75 border border-white/90 space-y-3 flex flex-col justify-between hover:shadow-sm transition-shadow"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60">
                            {item.badge}
                          </span>
                        </div>
                        <h3 className="text-sm font-black text-[#0F2547] leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-600 font-medium leading-relaxed">
                          {item.purpose}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/70 text-[11px] font-semibold text-slate-500">
                        <span className="text-blue-700 font-bold">Authorized Access:</span> {item.access}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            {/* SECTION 3: HOW YOUR DATA IS PROTECTED */}
            <article className="clay-card p-6 sm:p-10 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 space-y-6 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">
                    3. How Your Information Is Safeguarded
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    We maintain secure technical and procedural safeguards to ensure your account integrity:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {securityPillars.map((pillar, idx) => {
                  const Icon = pillar.icon;
                  return (
                    <div 
                      key={idx} 
                      className="clay-inset p-5 rounded-[24px] bg-white/75 border border-white/90 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <h3 className="text-xs sm:text-sm font-black text-[#0F2547]">
                          {pillar.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">
                        {pillar.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </article>

            {/* SECTION 4: YOUR RIGHTS AS A STUDENT */}
            <article className="clay-card p-6 sm:p-10 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 space-y-6 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#0F2547]">
                    4. Your Rights &amp; Data Control
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">
                    As a verified participant, you maintain absolute visibility and control over your records:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {studentRights.map((right, idx) => (
                  <div key={idx} className="clay-inset p-5 rounded-[24px] bg-white/75 border border-white/90 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-black text-blue-600">{right.num}</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                    <h3 className="text-xs sm:text-sm font-black text-[#0F2547]">
                      {right.title}
                    </h3>
                    <p className="text-xs text-slate-600 font-medium leading-relaxed">
                      {right.desc}
                    </p>
                  </div>
                ))}
              </div>
            </article>

          </main>

          {/* ========================================================= */}
          {/* RIGHT COLUMN: INSTITUTIONAL CONTACT & SUPPORT (4 COLUMNS)  */}
          {/* ========================================================= */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-8">

            {/* CARD 1: INSTITUTIONAL QUESTIONS & SUPPORT (FIXED CONTRAST & LIGHT CLAY) */}
            <div className="clay-card p-6 sm:p-8 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 space-y-5 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 shadow-xs">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-700">Official Helpdesk</span>
                  <h2 className="text-lg sm:text-xl font-black text-[#0F2547]">
                    Questions &amp; Support
                  </h2>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                If you have questions about this policy, want to rectify your student information, or need technical assistance with your account, contact our coordination desk:
              </p>

              {/* Verified Contact Card (Clay Inset) */}
              <div className="clay-inset p-5 rounded-[24px] bg-white/80 border border-slate-200/80 space-y-3.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#0F2547]">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Cybersecurity Club — UIET</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    CSJM University Kanpur, Uttar Pradesh
                  </p>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-600 font-medium pt-1">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>UIET Campus, CSJM University, Kalyanpur, Kanpur — 208024</span>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-600 font-medium">
                  <Mail className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Official Club Desk</p>
                    <a 
                      href="mailto:cybersecurity.uiet@csjmu.ac.in" 
                      className="text-blue-700 font-bold hover:underline break-all"
                    >
                      cybersecurity.uiet@csjmu.ac.in
                    </a>
                  </div>
                </div>

                <a 
                  href="mailto:cybersecurity.uiet@csjmu.ac.in?subject=Student%20Data%20%26%20Privacy%20Inquiry"
                  className="clay-btn-primary w-full py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-2 rounded-xl shadow-md transition-all"
                >
                  <Mail className="w-4 h-4" />
                  <span>Send Direct Email</span>
                </a>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200/70 text-[11px] text-blue-900 font-medium leading-relaxed">
                <strong>Faculty Oversight:</strong> Managed under the guidance of faculty coordinators, Department of Computer Science &amp; Engineering, UIET CSJMU.
              </div>
            </div>

            {/* CARD 2: QUICK HIGHLIGHTS SUMMARY */}
            <div className="clay-soft-blue p-6 sm:p-7 rounded-[32px] sm:rounded-[36px] border-2 border-white/95 space-y-4 shadow-sm">
              <h3 className="text-xs sm:text-sm font-black text-[#0F2547] uppercase tracking-wider flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-blue-600" />
                Charter at a Glance
              </h3>

              <ul className="space-y-2.5 text-xs text-slate-700 font-medium">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>No data sold, shared, or leased to third-party ad networks.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Attendance and participation logs are tamper-resistant.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Voluntary browser alerts with one-click revocation.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Encrypted end-to-end transport across all interactions.</span>
                </li>
              </ul>
            </div>

            {/* CARD 3: QUICK NAVIGATION */}
            <div className="clay-card p-6 rounded-[32px] border-2 border-white/95 space-y-3 shadow-xs">
              <p className="text-xs font-black text-[#0F2547] uppercase tracking-wider">Quick Actions</p>
              
              <div className="space-y-2">
                <Link 
                  href="/" 
                  className="w-full clay-btn py-2.5 px-4 text-xs font-bold flex items-center justify-between text-slate-700 hover:text-blue-600"
                >
                  <span>Club Portal Homepage</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>

                <Link 
                  href="/#events" 
                  className="w-full clay-btn py-2.5 px-4 text-xs font-bold flex items-center justify-between text-slate-700 hover:text-blue-600"
                >
                  <span>Upcoming Workshops &amp; Events</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>
              </div>
            </div>

          </aside>

        </div>

        {/* ========================================================= */}
        {/* FOOTER BAR                                                */}
        {/* ========================================================= */}
        <footer className="pt-8 pb-12 border-t border-slate-200/90 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-bold text-slate-500">
          <p>&copy; 2026 Cybersecurity Club, UIET CSJM University Kanpur. All rights reserved.</p>
          <div className="flex items-center gap-4 text-slate-600">
            <span>Non-Profit Student Initiative</span>
            <span>•</span>
            <span>Academic Community Charter</span>
          </div>
        </footer>

      </div>

    </div>
  );
}
