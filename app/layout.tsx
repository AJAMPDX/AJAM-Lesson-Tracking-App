import "./style.css";
export const metadata = {
  title: "Alan Jones Academy of Music · Lessons",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AJAM" },
  icons: { apple: "/apple.png?v=2", icon: "/ajam.png" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://use.typekit.net/zly7loz.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
