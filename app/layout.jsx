import "./globals.css";

export const metadata = {
  title: "Digital Prescription Prototype",
  description: "Local Next.js prototype for handwritten-to-digital prescriptions"
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
