import "./globals.css";
import { Providers } from "./components/Providers";
import { ClientLayout } from "./components/ClientLayout";

export const metadata = {
  title: "Global Premium - Your One-Stop Shop",
  description: "Shop the best products at Global Premium",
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
    <html lang="en" suppressHydrationWarning>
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


