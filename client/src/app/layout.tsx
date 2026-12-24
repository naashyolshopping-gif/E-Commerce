import "./globals.css";
import { Providers } from "./components/Providers";
import { ClientLayout } from "./components/ClientLayout";

export const metadata = {
  title: "NAASHYOL | Your Lifestyle Store",
  description: "for Fashion, Women,Jewellery, Kids Fashion",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://naashyol-backend.onrender.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://naashyol-backend.onrender.com" />
      </head>
      <body
        className="antialiased"
      >
        <Providers>
          <ClientLayout>{children}</ClientLayout>
        </Providers>
      </body>
    </html>
  );
}


