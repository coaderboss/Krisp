import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Providers from "@/components/Providers";
import { auth } from "@/auth";
import { connection } from "next/server";
import PushSubscriber from "@/components/PushSubscriber";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Cybersecurity Club | UIET",
  description: "Official Student Portal",
  manifest: "/manifest.json", 
  icons: {
    icon: [
      { url: "/logo.webp", type: "image/webp" },
      { url: "/logo.png", type: "image/png" },
    ],
    apple: "/logo.png",
  },
};

// Next.js 14+ best practice for theme color
export const viewport = {
  themeColor: "#2563eb",
};

// --- FIX: Next.js ko allow karo ki auth fetch hone tak wait kare ---
export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  
  await connection();
  const session = await auth(); 

  return (
    <html lang="en" className="overflow-x-hidden w-full">
      <body className={`${inter.variable} ${jakarta.variable} ${jetbrains.variable} antialiased font-sans min-w-[320px] w-full overflow-x-hidden`}>
        <Providers session={session}>
          <Navbar />
          <main className="w-full min-h-[calc(100vh-120px)] overflow-x-clip">
            {children}
          </main>
          {/* 🟢 FLOATING PUSH NOTIFICATION WIDGET (Only for authenticated users) */}
          {session?.user && <PushSubscriber />}
        </Providers>
      </body>
    </html>
  );
}