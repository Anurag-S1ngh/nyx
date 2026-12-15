import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import "../index.css";
import Header from "@/components/header";
import Providers from "@/components/providers";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "Nyx: the fitting room you can hear",
	description:
		"Virtual try-on for blind and low-vision shoppers. Nyx tells you how a garment fits, and when not to trust the picture.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body
				className={`${geistSans.variable} ${geistMono.variable} antialiased`}
			>
				<Providers>
					<a
						href="#main"
						className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:p-3"
					>
						Skip to content
					</a>
					<div className="grid min-h-svh grid-rows-[auto_1fr]">
						<Header />
						<main
							id="main"
							tabIndex={-1}
							className="mx-auto w-full max-w-3xl px-4 py-8 text-lg outline-none"
						>
							{children}
						</main>
					</div>
					{/* Spoken messages land here when "Nyx voice" is off. */}
					<div
						id="nyx-live"
						aria-live="polite"
						aria-atomic="true"
						className="sr-only"
					/>
				</Providers>
			</body>
		</html>
	);
}
