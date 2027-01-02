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
    default: "Yleng — Cambridge YLE, KET & PET",
    template: "%s | Yleng",
  },
  description:
    "Practice exams and build your vocabulary across Starters, Movers, Flyers, KET, and PET.",
};

const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('nexis.hub.theme');var v=['nordic','vice','matrix','cloud9','kitsune'];if(v.indexOf(t)!==-1){document.documentElement.dataset.hubTheme=t;document.documentElement.dataset.colorMode=(t==='cloud9'||t==='kitsune')?'light':'dark';}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${beVietnamPro.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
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
