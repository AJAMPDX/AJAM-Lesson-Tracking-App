import "./style.css";
export const metadata = {
  title: "AJAM · Lesson Tracking",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AJAM" },
  icons: { apple: "/apple.png" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f8f7f2",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
