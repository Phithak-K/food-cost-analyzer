import type { Metadata } from "next";
import { Prompt } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import { ToastHost } from "@/components/ToastHost";
import { BusinessGlossaryModal } from "@/components/BusinessGlossaryModal";

const promptFont = Prompt({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-prompt",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MenuEng Pro — Next.js + FastAPI Food Cost & Menu Engineering",
  description:
    "Modern Restaurant Menu Engineering, Live Food Costing, Quick POS, Real-Time KDS, Big Screen TV Display, and Python NumPy AI Demand Forecast.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${promptFont.variable} dark`}>
      <body className="font-sans antialiased bg-[#0B0F19] text-slate-50 selection:bg-emerald-500/30 selection:text-emerald-200">
        <AppProvider>
          {children}
          <ToastHost />
          <BusinessGlossaryModal />
        </AppProvider>
      </body>
    </html>
  );
}
