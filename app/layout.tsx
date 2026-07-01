import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Interview Copilot",
  description: "AI-assisted resume and job description analysis for interview preparation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
