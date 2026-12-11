import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import { ToastHost } from "@/components/ToastHost";
import { BusinessGlossaryModal } from "@/components/BusinessGlossaryModal";

export const metadata: Metadata = {
  title: "MenuEng Pro — Next.js + FastAPI Food Cost & Menu Engineering",
  description:
    "Modern Restaurant Menu Engineering, Live Food Costing, Quick POS, Real-Time KDS, Big Screen TV Display, and Python NumPy AI Demand Forecast.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('menueng_theme');var el=document.documentElement;if(t==='light'){el.classList.add('light');el.classList.remove('dark');}else{el.classList.add('dark');el.classList.remove('light');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Prompt:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="font-sans antialiased bg-[#060010] text-slate-50 selection:bg-emerald-500/30 selection:text-emerald-100">
        <AppProvider>
          {children}
          <ToastHost />
          <BusinessGlossaryModal />
        </AppProvider>
      </body>
    </html>
  );
}
