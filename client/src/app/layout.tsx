import "./globals.css";
import { Providers } from "./components/Providers";
import { ClientLayout } from "./components/ClientLayout";

export const metadata = {
  title: "NAASHYOL | Your kind of find",
  description: "Your kind of find — Shop Fashion, Women, Jewellery, Kids Fashion & more on NAASHYOL",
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
        <link rel="preconnect" href="https://media.naashyol.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://media.naashyol.com" />
        <link rel="preconnect" href="https://naashyol-backend.onrender.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://naashyol-backend.onrender.com" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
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


