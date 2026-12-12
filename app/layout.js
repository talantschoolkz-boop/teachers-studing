import "./globals.css";
import Nav from "@/components/Nav";

export const metadata = { title: "Talant School — обучение сотрудников" };
export const dynamic = "force-dynamic";
export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );
}
