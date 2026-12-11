import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "Life Inbox — Empty your mind. Find clarity.",
  description:
    "Life Inbox es tu espacio personal para vaciar la mente: captura ideas, pendientes, promesas y recuerdos; se organizan solos, se conectan en un universo mental y revelan tus patrones en un Life Recap.",
  openGraph: {
    title: "Life Inbox — Empty your mind. Find clarity.",
    description: "Captura todo lo que tienes en mente. Se organiza solo y se conecta en tu universo mental.",
    images: ["/shots/space.jpg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="h-full" suppressHydrationWarning>{children}</body>
    </html>
  );
}
