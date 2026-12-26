import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CategoryProvider } from "@/components/shared/CategoryContext";
import { LocaleProvider } from "@/components/shared/LocaleContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext", "vietnamese"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "NEXIS HUB — English Practice",
    template: "%s | NEXIS HUB",
  },
  description:
    "Practice exams and build your vocabulary across Starters, Movers, Flyers, KET, PET, IELTS, and School grades 1–12.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <LocaleProvider>
          <CategoryProvider>{children}</CategoryProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
