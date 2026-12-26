/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "media.naashyol.com",
        pathname: "/api/upload/file/**",
      },
      {
        protocol: "https",
        hostname: "naashyol-backend.onrender.com",
        pathname: "/api/upload/file/**",
      },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns", "@radix-ui/react-icons"],
  },
  async headers() {
    return [
      {
        source: "/(logo|logo-dark|logo-loader|logo-loader-dark|favicon|naashyol-invoice-logo)\\.(png|ico|webp|svg)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
