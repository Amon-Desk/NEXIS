import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { CategoryProvider } from "@/components/shared/CategoryContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Luyện thi tiếng Anh",
    template: "%s | Luyện thi tiếng Anh",
  },
  description: "Luyện thi tiếng Anh theo cấp độ Starters, Movers, Flyers, KET, PET, IELTS.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-zinc-100">
        <CategoryProvider>{children}</CategoryProvider>
      </body>
    </html>
  );
}
