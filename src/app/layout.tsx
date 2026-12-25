import "./style.css";
import "./activity.css";
export const metadata = {
  title: "دفتري",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/mark.svg", apple: "/180.png" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f8fd",
  interactiveWidget: "resizes-content",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar-JO" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
