import type { Metadata } from "next";
import { Be_Vietnam_Pro, Geist_Mono } from "next/font/google";
import { CategoryProvider } from "@/components/shared/CategoryContext";
import { HubThemeProvider } from "@/components/shared/HubThemeContext";
import { LocaleProvider } from "@/components/shared/LocaleContext";
import ThemeBackdrop from "@/components/shared/ThemeBackdrop";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-sans-app",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "NEXIS HUB — Cambridge YLE, KET & PET",
    template: "%s | NEXIS HUB",
  },
  description:
    "Practice exams and build your vocabulary across Starters, Movers, Flyers, KET, and PET.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${beVietnamPro.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <LocaleProvider>
          <HubThemeProvider>
            <ThemeBackdrop />
            <div className="relative z-10 flex min-h-full flex-1 flex-col">
              <CategoryProvider>{children}</CategoryProvider>
            </div>
          </HubThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
