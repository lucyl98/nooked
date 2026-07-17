import type { Metadata, Viewport } from "next";
import {
  Baloo_2,
  Silkscreen,
  Inter,
  Patrick_Hand,
  Caveat,
  DM_Serif_Display,
} from "next/font/google";
import "./globals.css";

const baloo = Baloo_2({
  subsets: ["latin"],
  variable: "--font-baloo",
  weight: ["400", "500", "600", "700", "800"],
});

const silkscreen = Silkscreen({
  subsets: ["latin"],
  variable: "--font-silkscreen",
  weight: ["400", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

// selectable note fonts
const patrickHand = Patrick_Hand({
  subsets: ["latin"],
  variable: "--font-hand",
  weight: "400",
});

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-script",
  weight: ["400", "700"],
});

const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: "400",
});

export const metadata: Metadata = {
  title: "Nooked",
  description: "A cozy collaborative mood board for you and your friends",
};

// Lock browser zoom so two-finger pinch drives the canvas, not the whole page,
// and let the app draw into the notch / home-indicator safe areas.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#F3ECDD",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${baloo.variable} ${silkscreen.variable} ${inter.variable} ${patrickHand.variable} ${caveat.variable} ${dmSerif.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
