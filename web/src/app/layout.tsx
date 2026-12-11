import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import { ToastHost } from "@/components/ToastHost";
import { BusinessGlossaryModal } from "@/components/BusinessGlossaryModal";
import { ClickSpark } from "@/components/reactbits";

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
    <html lang="th" className="dark">
      <head>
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
      <body className="font-sans antialiased bg-[#060010] text-slate-50 selection:bg-violet-500/35 selection:text-violet-100">
        <AppProvider>
          <ClickSpark>
            {children}
            <ToastHost />
            <BusinessGlossaryModal />
          </ClickSpark>
        </AppProvider>
      </body>
    </html>
  );
}
