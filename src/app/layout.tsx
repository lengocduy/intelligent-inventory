import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Intelligent Inventory Dashboard",
  description:
    "Dealership inventory management dashboard for tracking aging stock and logging operational actions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-surface-canvas text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
