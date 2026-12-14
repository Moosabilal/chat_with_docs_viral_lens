import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ViralLens — Chat with your documents. Get answers with receipts.",
  description:
    "Upload your documents and ask questions in plain language. Every answer is grounded in your files and shows exactly where it came from.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="grain">{children}</body>
    </html>
  );
}
